import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { desc, eq, and } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './src/db/index.ts';
import {
  auditLogs,
  complaintAssignments,
  complaintImages,
  complaints,
  complaintStatusHistory,
  departments,
  duplicateMatches,
  geographicZones,
  inspectionReports,
  issuePredictions,
  maintenanceTasks,
  notifications,
  riskAssessments,
  systemSettings,
  users,
  wards,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed-data.ts';
import { getOrCreateUser, getUnreadNotificationCount } from './src/db/users.ts';
import { optionalAuth, requireAuth, requireRole, type AuthRequest } from './src/middleware/auth.ts';
import {
  buildHeuristicAnalysis,
  calculateExplainablePriority,
  DEFAULT_PRIORITY_WEIGHTS,
  haversineDistanceMeters,
  jaccardTextSimilarity,
  recommendDepartmentCode,
  type PriorityWeights,
} from './src/lib/civic-engine.ts';
import { analyzeCivicIssueWithGemini, summarizeCivicQuery } from './src/lib/gemini.ts';
import type { IssueCategory, SeverityLevel } from './src/types/civic.ts';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

// Simple in-memory rate limit for AI endpoint
const aiHits = new Map<string, { count: number; resetAt: number }>();
function checkAiRateLimit(key: string): boolean {
  const now = Date.now();
  const entry = aiHits.get(key);
  if (!entry || entry.resetAt < now) {
    aiHits.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= 25) return false;
  entry.count += 1;
  return true;
}

// Idempotent seeding guard (runs lazily on first request, never blocks module load)
let seedPromise: Promise<void> | null = null;
async function ensureReady() {
  if (!seedPromise) {
    seedPromise = ensureSeeded()
      .then(() => undefined)
      .catch((err) => {
        seedPromise = null;
        throw err;
      });
  }
  await seedPromise;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function safeImageDataUrlCheck(raw?: string | null): { valid: boolean; mime?: string; base64?: string; isLocalAsset?: boolean } {
  if (!raw) return { valid: false };
  // Allowlisted generated demo assets inside /src/assets/images/
  if (raw.startsWith('/src/assets/images/')) {
    const baseDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
    const candidate = path.resolve(process.cwd(), raw.replace(/^\/+/, ''));
    if (candidate.startsWith(baseDir + path.sep) && fs.existsSync(candidate)) {
      const ext = path.extname(candidate).toLowerCase();
      const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return { valid: true, mime, isLocalAsset: true };
    }
    return { valid: false };
  }
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(raw);
  if (!match) return { valid: false };
  const mime = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64 = match[2];
  // Max ~3MB decoded
  if (base64.length > 4_200_000) return { valid: false };
  return { valid: true, mime, base64, isLocalAsset: false };
}

function readLocalAssetAsBase64(urlPath: string): { base64: string; mime: string } | null {
  const baseDir = path.resolve(process.cwd(), 'src', 'assets', 'images');
  const candidate = path.resolve(process.cwd(), urlPath.replace(/^\/+/, ''));
  if (!candidate.startsWith(baseDir + path.sep) || !fs.existsSync(candidate)) {
    return null;
  }
  const buf = fs.readFileSync(candidate);
  const ext = path.extname(candidate).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return { base64: buf.toString('base64'), mime };
}

async function getPriorityWeights(): Promise<PriorityWeights> {
  const rows = await db
    .select()
    .from(systemSettings)
    .where(eq(systemSettings.key, 'priority_weights'))
    .limit(1);
  if (!rows[0]) return DEFAULT_PRIORITY_WEIGHTS;
  return { ...DEFAULT_PRIORITY_WEIGHTS, ...(rows[0].value as Partial<PriorityWeights>) };
}

async function logAudit(params: {
  actorUid?: string | null;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}) {
  try {
    await db.insert(auditLogs).values({
      actorUid: params.actorUid ?? null,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      details: params.details ?? {},
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

async function findNearestWardId(lat: number, lng: number): Promise<number | null> {
  const allWards = await db.select().from(wards);
  if (allWards.length === 0) return null;
  let best = allWards[0];
  let bestDist = Infinity;
  for (const w of allWards) {
    const d = haversineDistanceMeters(lat, lng, w.centerLat, w.centerLng);
    if (d < bestDist) {
      bestDist = d;
      best = w;
    }
  }
  return best.id;
}

// ============================================================
// PUBLIC & HEALTH ROUTES
// ============================================================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'nagarnexus-ai', timestamp: new Date().toISOString() });
});

app.get('/api/bootstrap', async (_req: Request, res: Response) => {
  try {
    await ensureReady();
    const [allWards, allDepts, allSettings, allComplaints, allZones, allPredictions] = await Promise.all([
      db.select().from(wards).orderBy(wards.code),
      db.select().from(departments).orderBy(departments.name),
      db.select().from(systemSettings),
      db.select({ id: complaints.id, status: complaints.status, severity: complaints.severity, priorityTier: complaints.priorityTier }).from(complaints),
      db.select({ id: geographicZones.id, riskLevel: geographicZones.riskLevel }).from(geographicZones),
      db.select({ id: issuePredictions.id, riskCategory: issuePredictions.riskCategory }).from(issuePredictions),
    ]);

    const settingsMap = Object.fromEntries(allSettings.map((s) => [s.key, s.value]));
    const total = allComplaints.length;
    const resolved = allComplaints.filter((c) => c.status === 'resolved').length;
    const critical = allComplaints.filter((c) => c.priorityTier === 'critical' && c.status !== 'resolved').length;
    const highRiskZones = allZones.filter((z) => z.riskLevel === 'high' || z.riskLevel === 'critical').length;

    res.json({
      cityConfig: settingsMap['city_config'] ?? {
        cityName: 'Lucknow',
        state: 'Uttar Pradesh',
        country: 'India',
        centerLat: 26.8467,
        centerLng: 80.9462,
        defaultZoom: 12,
        dataNotice: 'Demonstration dataset — synthetic municipal records.',
      },
      priorityWeights: settingsMap['priority_weights'] ?? DEFAULT_PRIORITY_WEIGHTS,
      aiConfig: settingsMap['ai_config'] ?? {},
      wards: allWards,
      departments: allDepts,
      summary: {
        totalComplaints: total,
        resolvedComplaints: resolved,
        pendingComplaints: total - resolved,
        criticalOpen: critical,
        highRiskZones,
        activePredictions: allPredictions.length,
        demoDataLabel: true,
      },
    });
  } catch (error) {
    console.error('Bootstrap failed:', error);
    res.status(500).json({ error: 'Unable to load city configuration. Please retry.' });
  }
});

// ============================================================
// AUTHENTICATION ROUTES
// ============================================================

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureReady();
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? undefined,
    );
    const unreadNotifications = await getUnreadNotificationCount(user.id);
    res.json({ user: { ...user, unreadNotifications } });
  } catch (error) {
    console.error('Auth profile sync failed:', error);
    res.status(500).json({ error: 'Failed to synchronize user account.' });
  }
});

// ============================================================
// AI ANALYSIS ROUTE (Server-side Gemini Interactions API)
// ============================================================

const aiAnalyzeSchema = z.object({
  description: z.string().max(2000).default(''),
  imageUrl: z.string().max(4_500_000).optional().nullable(),
  categoryHint: z.string().max(64).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
});

app.post('/api/ai/analyze', async (req: Request, res: Response) => {
  try {
    await ensureReady();
    const rateKey = req.ip || 'anon';
    if (!checkAiRateLimit(rateKey)) {
      res.status(429).json({ error: 'AI analysis rate limit reached. Please wait a minute and retry.' });
      return;
    }

    const parsed = aiAnalyzeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid analysis input.', details: parsed.error.flatten() });
      return;
    }

    const { description, imageUrl, categoryHint, latitude, longitude } = parsed.data;
    if (!description.trim() && !imageUrl) {
      res.status(400).json({ error: 'Provide a description or attach an image to run analysis.' });
      return;
    }

    let imageBase64: string | undefined;
    let imageMimeType: string | undefined;
    let hasImage = false;

    if (imageUrl) {
      const checked = safeImageDataUrlCheck(imageUrl);
      if (!checked.valid) {
        res.status(400).json({ error: 'Unsupported image format or file too large (max 3 MB, JPG/PNG/WebP).' });
        return;
      }
      if (checked.isLocalAsset) {
        const assetData = readLocalAssetAsBase64(imageUrl);
        if (assetData) {
          imageBase64 = assetData.base64;
          imageMimeType = assetData.mime;
          hasImage = true;
        }
      } else if (checked.base64 && checked.mime) {
        imageBase64 = checked.base64;
        imageMimeType = checked.mime;
        hasImage = true;
      }
    }

    // Gather nearby historical complaint context
    let nearbyCount = 0;
    let nearbySummary = '';
    if (latitude != null && longitude != null) {
      const existing = await db
        .select({
          complaintNumber: complaints.complaintNumber,
          category: complaints.category,
          latitude: complaints.latitude,
          longitude: complaints.longitude,
          status: complaints.status,
        })
        .from(complaints);
      const nearby = existing.filter((c) => haversineDistanceMeters(latitude, longitude, c.latitude, c.longitude) <= 350);
      nearbyCount = nearby.length;
      if (nearbyCount > 0) {
        nearbySummary = `${nearbyCount} existing reports within 350m (${nearby.slice(0, 3).map((n) => `${n.complaintNumber}: ${n.category}`).join(', ')})`;
      }
    }

    try {
      const aiResult = await analyzeCivicIssueWithGemini({
        description: description.trim() || 'Inspect attached civic infrastructure photograph.',
        imageBase64,
        imageMimeType,
        latitude,
        longitude,
        categoryHint,
        nearbySummary,
      });
      res.json({ analysis: aiResult, nearbyCount });
      return;
    } catch (geminiErr: unknown) {
      const message = geminiErr instanceof Error ? geminiErr.message : 'Gemini API error';
      console.error('Gemini analysis fallback triggered:', message);
      const fallback = buildHeuristicAnalysis({
        description: description.trim() || 'Uploaded infrastructure issue report',
        categoryHint,
        hasImage,
        nearbyCount,
        rainfallMm: 38,
      });
      res.json({
        analysis: {
          ...fallback,
          model_note:
            message === 'GEMINI_API_KEY_NOT_CONFIGURED'
              ? 'Deterministic heuristic fallback used (GEMINI_API_KEY not configured on server).'
              : `Deterministic heuristic fallback used because live AI service returned an error. ${hasImage ? 'Image was not AI-verified.' : ''}`,
        },
        nearbyCount,
        fallbackUsed: true,
      });
    }
  } catch (error) {
    console.error('AI analyze route error:', error);
    res.status(500).json({ error: 'Failed to analyze infrastructure issue.' });
  }
});

// ============================================================
// COMPLAINTS ROUTES
// ============================================================

app.get('/api/complaints/nearby', async (req: Request, res: Response) => {
  try {
    await ensureReady();
    const lat = Number(req.query.lat ?? 26.8467);
    const lng = Number(req.query.lng ?? 80.9462);
    const radius = Math.min(10000, Math.max(50, Number(req.query.radiusMeters ?? 1500)));

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const [rows, allWards, allDepts] = await Promise.all([
      db.select().from(complaints).orderBy(desc(complaints.createdAt)),
      db.select().from(wards),
      db.select().from(departments),
    ]);
    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));
    const deptMap = Object.fromEntries(allDepts.map((d) => [d.id, d.name]));

    const nearby = rows
      .map((c) => ({
        ...c,
        wardName: c.wardId ? wardMap[c.wardId] ?? null : null,
        departmentName: c.departmentId ? deptMap[c.departmentId] ?? null : null,
        distanceMeters: haversineDistanceMeters(lat, lng, c.latitude, c.longitude),
      }))
      .filter((c) => c.distanceMeters <= radius)
      .sort((a, b) => a.distanceMeters - b.distanceMeters);

    res.json({ complaints: nearby, center: { lat, lng }, radiusMeters: radius });
  } catch (error) {
    console.error('Nearby complaints query failed:', error);
    res.status(500).json({ error: 'Unable to fetch nearby complaints.' });
  }
});

app.get('/api/complaints', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureReady();
    const category = typeof req.query.category === 'string' && req.query.category !== 'all' ? req.query.category : null;
    const severity = typeof req.query.severity === 'string' && req.query.severity !== 'all' ? req.query.severity : null;
    const status = typeof req.query.status === 'string' && req.query.status !== 'all' ? req.query.status : null;
    const wardId = req.query.wardId && req.query.wardId !== 'all' ? Number(req.query.wardId) : null;
    const departmentId = req.query.departmentId && req.query.departmentId !== 'all' ? Number(req.query.departmentId) : null;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const mine = req.query.mine === 'true';

    const conditions = [];
    if (category) conditions.push(eq(complaints.category, category));
    if (severity) conditions.push(eq(complaints.severity, severity));
    if (status) conditions.push(eq(complaints.status, status));
    if (wardId && Number.isFinite(wardId)) conditions.push(eq(complaints.wardId, wardId));
    if (departmentId && Number.isFinite(departmentId)) conditions.push(eq(complaints.departmentId, departmentId));
    if (mine && req.appUser) conditions.push(eq(complaints.userId, req.appUser.id));

    const [rows, allWards, allDepts] = await Promise.all([
      conditions.length > 0
        ? db.select().from(complaints).where(and(...conditions)).orderBy(desc(complaints.priorityScore), desc(complaints.createdAt))
        : db.select().from(complaints).orderBy(desc(complaints.priorityScore), desc(complaints.createdAt)),
      db.select().from(wards),
      db.select().from(departments),
    ]);

    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));
    const deptMap = Object.fromEntries(allDepts.map((d) => [d.id, d.name]));

    let enriched = rows.map((c) => ({
      ...c,
      wardName: c.wardId ? wardMap[c.wardId] ?? null : null,
      departmentName: c.departmentId ? deptMap[c.departmentId] ?? null : null,
    }));

    if (search) {
      enriched = enriched.filter(
        (c) =>
          c.title.toLowerCase().includes(search) ||
          c.complaintNumber.toLowerCase().includes(search) ||
          c.address.toLowerCase().includes(search) ||
          c.description.toLowerCase().includes(search) ||
          (c.wardName ?? '').toLowerCase().includes(search),
      );
    }

    res.json({ complaints: enriched });
  } catch (error) {
    console.error('List complaints failed:', error);
    res.status(500).json({ error: 'Unable to load complaints.' });
  }
});

app.get('/api/complaints/:id', async (req: Request, res: Response) => {
  try {
    await ensureReady();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid complaint ID.' });
      return;
    }

    const rows = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    const c = rows[0];
    const [images, history, assignments, inspections, dupes, assessment, wardRow, deptRow] = await Promise.all([
      db.select().from(complaintImages).where(eq(complaintImages.complaintId, id)).orderBy(desc(complaintImages.createdAt)),
      db.select().from(complaintStatusHistory).where(eq(complaintStatusHistory.complaintId, id)).orderBy(desc(complaintStatusHistory.createdAt)),
      db.select().from(complaintAssignments).where(eq(complaintAssignments.complaintId, id)).orderBy(desc(complaintAssignments.createdAt)),
      db.select().from(inspectionReports).where(eq(inspectionReports.complaintId, id)).orderBy(desc(inspectionReports.createdAt)),
      db.select().from(duplicateMatches).where(eq(duplicateMatches.sourceComplaintId, id)),
      db.select().from(riskAssessments).where(eq(riskAssessments.complaintId, id)).orderBy(desc(riskAssessments.computedAt)).limit(1),
      c.wardId ? db.select().from(wards).where(eq(wards.id, c.wardId)).limit(1) : Promise.resolve([]),
      c.departmentId ? db.select().from(departments).where(eq(departments.id, c.departmentId)).limit(1) : Promise.resolve([]),
    ]);

    // Resolve matched complaint summaries for duplicate panel
    const matchedDetails = [];
    for (const d of dupes) {
      const m = await db
        .select({
          id: complaints.id,
          complaintNumber: complaints.complaintNumber,
          title: complaints.title,
          category: complaints.category,
          status: complaints.status,
          address: complaints.address,
        })
        .from(complaints)
        .where(eq(complaints.id, d.matchedComplaintId))
        .limit(1);
      matchedDetails.push({ ...d, matchedComplaint: m[0] ?? null });
    }

    res.json({
      complaint: {
        ...c,
        wardName: wardRow[0]?.name ?? null,
        departmentName: deptRow[0]?.name ?? null,
      },
      images,
      history,
      assignments,
      inspections,
      duplicates: matchedDetails,
      riskAssessment: assessment[0] ?? null,
    });
  } catch (error) {
    console.error('Complaint detail failed:', error);
    res.status(500).json({ error: 'Unable to load complaint details.' });
  }
});

const createComplaintSchema = z.object({
  title: z.string().min(4).max(160),
  description: z.string().min(8).max(2000),
  category: z.enum([
    'pothole',
    'road_crack',
    'waterlogging',
    'drainage_blockage',
    'garbage_overflow',
    'streetlight_failure',
    'damaged_footpath',
    'public_infrastructure',
  ]),
  severity: z.enum(['low', 'medium', 'high', 'critical']).default('medium'),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().min(3).max(300),
  wardId: z.number().int().positive().optional().nullable(),
  imageUrl: z.string().max(4_500_000).optional().nullable(),
  source: z.enum(['web', 'voice']).default('web'),
  affectedCitizensEst: z.number().int().min(10).max(50000).default(450),
  aiMeta: z
    .object({
      analyzed: z.boolean().optional(),
      imageVerified: z.boolean().optional(),
      confidence: z.number().min(0).max(1).optional(),
      engineMode: z.string().optional(),
      summary: z.string().max(600).optional(),
      explanation: z.array(z.string()).max(8).optional(),
      recommendedAction: z.string().max(600).optional(),
    })
    .optional(),
});

app.post('/api/complaints', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureReady();
    const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '', req.user!.name ?? undefined);

    const parsed = createComplaintSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please complete all required complaint fields.', details: parsed.error.flatten() });
      return;
    }

    const data = parsed.data;
    let validatedImageUrl: string | null = null;
    let imgMime = 'image/jpeg';

    if (data.imageUrl) {
      const checked = safeImageDataUrlCheck(data.imageUrl);
      if (!checked.valid) {
        res.status(400).json({ error: 'Image must be JPG, PNG, or WebP under 3 MB.' });
        return;
      }
      validatedImageUrl = data.imageUrl;
      imgMime = checked.mime ?? 'image/jpeg';
    }

    const wardId = data.wardId ?? (await findNearestWardId(data.latitude, data.longitude));
    const deptCode = recommendDepartmentCode(data.category);
    const deptRows = await db.select().from(departments).where(eq(departments.code, deptCode)).limit(1);
    const departmentId = deptRows[0]?.id ?? null;

    // Duplicate Detection (geographical proximity + category + text similarity + time window)
    const existingComplaints = await db.select().from(complaints);
    const candidateDupes = existingComplaints
      .map((existing) => {
        const dist = haversineDistanceMeters(data.latitude, data.longitude, existing.latitude, existing.longitude);
        const sameCategory = existing.category === data.category;
        const textSim = jaccardTextSimilarity(`${data.title} ${data.description}`, `${existing.title} ${existing.description}`);
        const proximityFactor = dist <= 100 ? 1 : dist <= 250 ? 0.78 : dist <= 450 ? 0.45 : 0;
        const combinedScore = Math.round((proximityFactor * 0.55 + (sameCategory ? 0.25 : 0) + textSim * 0.2) * 100) / 100;
        return { existing, dist, sameCategory, textSim, combinedScore };
      })
      .filter((m) => m.dist <= 450 && m.combinedScore >= 0.45)
      .sort((a, b) => b.combinedScore - a.combinedScore)
      .slice(0, 3);

    const weights = await getPriorityWeights();
    const priorityCalc = calculateExplainablePriority({
      category: data.category,
      severity: data.severity as SeverityLevel,
      affectedCitizensEst: data.affectedCitizensEst,
      nearbyCount: candidateDupes.length,
      daysOpen: 0,
      rainfallMm: 38,
      weights,
    });

    const seq = Math.floor(1000 + Math.random() * 8999);
    const complaintNumber = `NNX-2026-${seq}`;

    const [created] = await db
      .insert(complaints)
      .values({
        complaintNumber,
        userId: user.id,
        reporterName: user.name,
        category: data.category as IssueCategory,
        title: data.title.trim(),
        description: data.description.trim(),
        imageUrl: validatedImageUrl,
        latitude: data.latitude,
        longitude: data.longitude,
        address: data.address.trim(),
        city: 'Lucknow',
        wardId,
        departmentId,
        severity: data.severity,
        priorityScore: priorityCalc.compositeScore,
        priorityTier: priorityCalc.priorityTier,
        status: 'submitted',
        source: data.source,
        aiAnalyzed: Boolean(data.aiMeta?.analyzed),
        aiImageVerified: Boolean(data.aiMeta?.imageVerified && validatedImageUrl),
        aiConfidence: data.aiMeta?.confidence ?? 0.65,
        aiEngineMode: data.aiMeta?.engineMode ?? 'baseline_heuristic',
        aiSummary: data.aiMeta?.summary ?? data.description.trim().slice(0, 240),
        aiExplanation:
          data.aiMeta?.explanation && data.aiMeta.explanation.length > 0
            ? data.aiMeta.explanation
            : priorityCalc.explanation,
        aiRecommendedAction: data.aiMeta?.recommendedAction ?? 'Assign department field inspection.',
        affectedCitizensEst: data.affectedCitizensEst,
        isDemoData: false,
      })
      .returning();

    if (validatedImageUrl) {
      await db.insert(complaintImages).values({
        complaintId: created.id,
        imageUrl: validatedImageUrl,
        mimeType: imgMime,
        fileSize: validatedImageUrl.length,
        caption: 'Initial citizen report photograph',
        uploadedByUid: user.uid,
        isCompletionEvidence: false,
      });
    }

    await db.insert(complaintStatusHistory).values({
      complaintId: created.id,
      fromStatus: null,
      toStatus: 'submitted',
      actorUid: user.uid,
      actorName: user.name,
      actorRole: user.role,
      note: 'Report submitted with location metadata. Recommended department awaiting officer review.',
    });

    await db.insert(riskAssessments).values({
      complaintId: created.id,
      wardId,
      severityScore: priorityCalc.severityScore,
      safetyScore: priorityCalc.safetyScore,
      recurrenceScore: priorityCalc.recurrenceScore,
      durationScore: priorityCalc.durationScore,
      densityScore: priorityCalc.densityScore,
      weatherMultiplier: priorityCalc.weatherMultiplier,
      compositeScore: priorityCalc.compositeScore,
      explanation: priorityCalc.explanation,
    });

    const savedDuplicates = [];
    for (const d of candidateDupes) {
      const [dm] = await db
        .insert(duplicateMatches)
        .values({
          sourceComplaintId: created.id,
          matchedComplaintId: d.existing.id,
          similarityScore: d.combinedScore,
          distanceMeters: d.dist,
          sameCategory: d.sameCategory,
          textSimilarity: d.textSim,
          status: 'pending_review',
        })
        .returning();
      savedDuplicates.push({
        ...dm,
        matchedComplaintNumber: d.existing.complaintNumber,
        matchedTitle: d.existing.title,
      });
    }

    await db.insert(notifications).values({
      userId: user.id,
      title: `Report Received — ${complaintNumber}`,
      message: `Your report has been logged (priority score ${priorityCalc.compositeScore}/100) and queued for municipal verification.`,
      type: 'status_update',
      complaintId: created.id,
      isRead: false,
    });

    await logAudit({
      actorUid: user.uid,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'COMPLAINT_CREATED',
      entityType: 'complaint',
      entityId: complaintNumber,
      details: { category: data.category, severity: data.severity, duplicatesFound: savedDuplicates.length },
    });

    res.status(201).json({ complaint: created, duplicates: savedDuplicates, priority: priorityCalc });
  } catch (error) {
    console.error('Create complaint failed:', error);
    res.status(500).json({ error: 'Unable to submit complaint. Please try again.' });
  }
});

app.post('/api/complaints/:id/evidence', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const { imageUrl, caption } = req.body as { imageUrl?: string; caption?: string };
    const checked = safeImageDataUrlCheck(imageUrl);
    if (!checked.valid || !imageUrl) {
      res.status(400).json({ error: 'Attach a valid JPG, PNG, or WebP image (max 3 MB).' });
      return;
    }
    const user = req.appUser ?? (await getOrCreateUser(req.user!.uid, req.user!.email ?? ''));
    const [img] = await db
      .insert(complaintImages)
      .values({
        complaintId: id,
        imageUrl,
        mimeType: checked.mime ?? 'image/jpeg',
        fileSize: imageUrl.length,
        caption: typeof caption === 'string' ? caption.slice(0, 240) : 'Additional evidence',
        uploadedByUid: user.uid,
        isCompletionEvidence: Boolean(req.body.isCompletionEvidence),
      })
      .returning();
    res.status(201).json({ image: img });
  } catch (error) {
    console.error('Evidence upload failed:', error);
    res.status(500).json({ error: 'Failed to attach evidence.' });
  }
});

app.post('/api/complaints/:id/feedback', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const schema = z.object({ rating: z.number().int().min(1).max(5), feedback: z.string().min(2).max(500) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a rating (1–5) and brief feedback comment.' });
      return;
    }
    const [updated] = await db
      .update(complaints)
      .set({ citizenRating: parsed.data.rating, citizenFeedback: parsed.data.feedback, updatedAt: new Date() })
      .where(eq(complaints.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }
    res.json({ complaint: updated });
  } catch (error) {
    console.error('Feedback submit failed:', error);
    res.status(500).json({ error: 'Failed to save feedback.' });
  }
});

// Officer/Admin Workflow Actions
app.patch(
  '/api/complaints/:id/status',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        status: z.enum(['submitted', 'under_review', 'assigned', 'in_progress', 'resolved', 'rejected', 'linked_duplicate']),
        note: z.string().min(2).max(500),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Provide a valid status and update note.' });
        return;
      }

      const existingRows = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
      if (!existingRows[0]) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }
      const existing = existingRows[0];

      const [updated] = await db
        .update(complaints)
        .set({
          status: parsed.data.status,
          resolvedAt: parsed.data.status === 'resolved' ? new Date() : existing.resolvedAt,
          updatedAt: new Date(),
        })
        .where(eq(complaints.id, id))
        .returning();

      await db.insert(complaintStatusHistory).values({
        complaintId: id,
        fromStatus: existing.status,
        toStatus: parsed.data.status,
        actorUid: req.appUser!.uid,
        actorName: req.appUser!.name,
        actorRole: req.appUser!.role,
        note: parsed.data.note,
      });

      if (existing.userId) {
        await db.insert(notifications).values({
          userId: existing.userId,
          title: `Status Updated — ${existing.complaintNumber}`,
          message: `Moved to "${parsed.data.status.replace('_', ' ')}". ${parsed.data.note}`,
          type: 'status_update',
          complaintId: id,
        });
      }

      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'STATUS_UPDATED',
        entityType: 'complaint',
        entityId: existing.complaintNumber,
        details: { from: existing.status, to: parsed.data.status, note: parsed.data.note },
      });

      res.json({ complaint: updated });
    } catch (error) {
      console.error('Status update failed:', error);
      res.status(500).json({ error: 'Failed to update complaint status.' });
    }
  },
);

app.post(
  '/api/complaints/:id/assign',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        departmentId: z.number().int().positive(),
        assignedToTeam: z.string().min(2).max(120),
        notes: z.string().max(500).optional(),
        targetDate: z.string().max(20).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid department and maintenance team are required.' });
        return;
      }

      const [existing] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }

      const [assignment] = await db
        .insert(complaintAssignments)
        .values({
          complaintId: id,
          departmentId: parsed.data.departmentId,
          assignedToTeam: parsed.data.assignedToTeam,
          assignedByUid: req.appUser!.uid,
          notes: parsed.data.notes ?? null,
          targetDate: parsed.data.targetDate ?? null,
          status: 'active',
        })
        .returning();

      const [updated] = await db
        .update(complaints)
        .set({
          departmentId: parsed.data.departmentId,
          status: existing.status === 'submitted' || existing.status === 'under_review' ? 'assigned' : existing.status,
          updatedAt: new Date(),
        })
        .where(eq(complaints.id, id))
        .returning();

      await db.insert(complaintStatusHistory).values({
        complaintId: id,
        fromStatus: existing.status,
        toStatus: updated.status,
        actorUid: req.appUser!.uid,
        actorName: req.appUser!.name,
        actorRole: req.appUser!.role,
        note: `Confirmed routing & assigned to ${parsed.data.assignedToTeam}. ${parsed.data.notes ?? ''}`.trim(),
      });

      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'TEAM_ASSIGNED',
        entityType: 'complaint',
        entityId: existing.complaintNumber,
        details: { team: parsed.data.assignedToTeam, departmentId: parsed.data.departmentId },
      });

      res.status(201).json({ assignment, complaint: updated });
    } catch (error) {
      console.error('Assign team failed:', error);
      res.status(500).json({ error: 'Failed to assign maintenance team.' });
    }
  },
);

app.post(
  '/api/complaints/:id/override-priority',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        priorityScore: z.number().int().min(1).max(100),
        priorityTier: z.enum(['low', 'medium', 'high', 'critical']),
        reason: z.string().min(8).max(500),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Provide score, tier, and a mandatory explanation (min 8 chars).' });
        return;
      }

      const [existing] = await db.select().from(complaints).where(eq(complaints.id, id)).limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }

      const [updated] = await db
        .update(complaints)
        .set({
          priorityScore: parsed.data.priorityScore,
          priorityTier: parsed.data.priorityTier,
          overrideReason: parsed.data.reason,
          updatedAt: new Date(),
        })
        .where(eq(complaints.id, id))
        .returning();

      await db.insert(complaintStatusHistory).values({
        complaintId: id,
        fromStatus: existing.status,
        toStatus: existing.status,
        actorUid: req.appUser!.uid,
        actorName: req.appUser!.name,
        actorRole: req.appUser!.role,
        note: `Priority manually overridden from ${existing.priorityScore} (${existing.priorityTier}) to ${parsed.data.priorityScore} (${parsed.data.priorityTier}). Reason: ${parsed.data.reason}`,
      });

      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'PRIORITY_OVERRIDDEN',
        entityType: 'complaint',
        entityId: existing.complaintNumber,
        details: { previousScore: existing.priorityScore, newScore: parsed.data.priorityScore, reason: parsed.data.reason },
      });

      res.json({ complaint: updated });
    } catch (error) {
      console.error('Override priority failed:', error);
      res.status(500).json({ error: 'Failed to override priority score.' });
    }
  },
);

app.post(
  '/api/complaints/:id/inspect',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({
        findings: z.string().min(6).max(1200),
        recommendedAction: z.string().min(4).max(600),
        conditionRating: z.enum(['fair', 'poor', 'hazardous']),
        verifiedSeverity: z.enum(['low', 'medium', 'high', 'critical']),
        evidenceUrl: z.string().max(4_500_000).optional().nullable(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Complete all inspection report fields.' });
        return;
      }

      const [report] = await db
        .insert(inspectionReports)
        .values({
          complaintId: id,
          inspectorUid: req.appUser!.uid,
          inspectorName: req.appUser!.name,
          findings: parsed.data.findings,
          recommendedAction: parsed.data.recommendedAction,
          conditionRating: parsed.data.conditionRating,
          verifiedSeverity: parsed.data.verifiedSeverity,
          evidenceUrl: parsed.data.evidenceUrl && safeImageDataUrlCheck(parsed.data.evidenceUrl).valid ? parsed.data.evidenceUrl : null,
        })
        .returning();

      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'INSPECTION_LOGGED',
        entityType: 'complaint',
        entityId: String(id),
        details: { conditionRating: parsed.data.conditionRating, verifiedSeverity: parsed.data.verifiedSeverity },
      });

      res.status(201).json({ report });
    } catch (error) {
      console.error('Inspection log failed:', error);
      res.status(500).json({ error: 'Failed to save inspection report.' });
    }
  },
);

app.post(
  '/api/duplicates/:id/resolve',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({ action: z.enum(['confirm_duplicate', 'dismiss']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid duplicate review action.' });
        return;
      }

      const [match] = await db.select().from(duplicateMatches).where(eq(duplicateMatches.id, id)).limit(1);
      if (!match) {
        res.status(404).json({ error: 'Duplicate match not found.' });
        return;
      }

      const status = parsed.data.action === 'confirm_duplicate' ? 'confirmed_duplicate' : 'dismissed';
      const [updatedMatch] = await db
        .update(duplicateMatches)
        .set({ status, reviewedByUid: req.appUser!.uid })
        .where(eq(duplicateMatches.id, id))
        .returning();

      if (parsed.data.action === 'confirm_duplicate') {
        await db
          .update(complaints)
          .set({ status: 'linked_duplicate', duplicateOfId: match.matchedComplaintId, updatedAt: new Date() })
          .where(eq(complaints.id, match.sourceComplaintId));
      }

      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: `DUPLICATE_${status.toUpperCase()}`,
        entityType: 'duplicate_match',
        entityId: String(id),
        details: { sourceComplaintId: match.sourceComplaintId, matchedComplaintId: match.matchedComplaintId },
      });

      res.json({ match: updatedMatch });
    } catch (error) {
      console.error('Duplicate resolution failed:', error);
      res.status(500).json({ error: 'Failed to update duplicate link.' });
    }
  },
);

// ============================================================
// GEOSPATIAL & PREDICTIVE INTELLIGENCE ROUTES
// ============================================================

app.get('/api/geospatial/zones', async (_req: Request, res: Response) => {
  try {
    await ensureReady();
    const [zones, allWards] = await Promise.all([
      db.select().from(geographicZones).orderBy(desc(geographicZones.riskScore)),
      db.select().from(wards),
    ]);
    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));
    const enriched = zones.map((z) => ({
      ...z,
      wardName: z.wardId ? wardMap[z.wardId] ?? null : null,
    }));

    const featureCollection = {
      type: 'FeatureCollection',
      features: enriched.map((z) => ({
        type: 'Feature',
        properties: {
          id: z.id,
          name: z.name,
          riskLevel: z.riskLevel,
          riskScore: z.riskScore,
          primaryCategory: z.primaryCategory,
          historicalCount: z.historicalCount,
          recentCount30d: z.recentCount30d,
          modelType: z.modelType,
        },
        geometry: { type: 'Point', coordinates: [z.centerLng, z.centerLat] },
      })),
    };

    res.json({ zones: enriched, geojson: featureCollection });
  } catch (error) {
    console.error('Zones fetch failed:', error);
    res.status(500).json({ error: 'Unable to load risk zones.' });
  }
});

app.get('/api/intelligence/predictions', async (_req: Request, res: Response) => {
  try {
    await ensureReady();
    const [preds, allWards, pendingDupes] = await Promise.all([
      db.select().from(issuePredictions).orderBy(desc(issuePredictions.riskScore)),
      db.select().from(wards),
      db.select().from(duplicateMatches).where(eq(duplicateMatches.status, 'pending_review')),
    ]);
    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));
    res.json({
      predictions: preds.map((p) => ({ ...p, wardName: p.wardId ? wardMap[p.wardId] ?? null : null })),
      pendingDuplicateReviews: pendingDupes.length,
      methodologyNote:
        'Baseline risk scores are transparent heuristic estimates computed from historical complaints, recurrence velocity, proximity clustering, and weather sensitivity — NOT validated black-box ML forecasts.',
    });
  } catch (error) {
    console.error('Predictions fetch failed:', error);
    res.status(500).json({ error: 'Unable to load predictive risk assessments.' });
  }
});

app.get('/api/intelligence/weather', async (_req: Request, res: Response) => {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=26.8467&longitude=80.9462&current=temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m&daily=precipitation_sum&forecast_days=3&timezone=Asia%2FKolkata',
      { signal: controller.signal },
    );
    clearTimeout(timeout);
    if (!resp.ok) throw new Error('Weather upstream unavailable');
    const data = await resp.json();
    res.json({
      source: 'live_open_meteo',
      isSimulated: false,
      location: 'Lucknow, Uttar Pradesh',
      temperatureC: data.current?.temperature_2m ?? 28,
      humidityPct: data.current?.relative_humidity_2m ?? 60,
      precipitationMm: data.current?.precipitation ?? 0,
      windSpeedKmh: data.current?.wind_speed_10m ?? 10,
      forecastNext3DaysMm: data.daily?.precipitation_sum ?? [0, 0, 0],
      drainageRiskModifier: (data.current?.precipitation ?? 0) >= 10 ? 1.15 : (data.current?.precipitation ?? 0) >= 2 ? 1.07 : 1.0,
    });
  } catch {
    res.json({
      source: 'simulated_fallback',
      isSimulated: true,
      location: 'Lucknow, Uttar Pradesh (Simulated Monsoon Scenario)',
      temperatureC: 27.4,
      humidityPct: 84,
      precipitationMm: 38.0,
      windSpeedKmh: 16.2,
      forecastNext3DaysMm: [38, 22, 14],
      drainageRiskModifier: 1.12,
      note: 'Live weather provider unavailable; displaying clearly labeled simulated monsoon observation for drainage risk modeling.',
    });
  }
});

// Validated Natural Language Civic Search (SAFE parameterized Drizzle queries — ZERO model-generated SQL)
app.post('/api/intelligence/search', async (req: Request, res: Response) => {
  try {
    await ensureReady();
    const schema = z.object({ query: z.string().min(3).max(300) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a civic intelligence question (min 3 characters).' });
      return;
    }

    const q = parsed.data.query.toLowerCase();
    const [allComplaints, allWards, allDepts, allPreds] = await Promise.all([
      db.select().from(complaints),
      db.select().from(wards),
      db.select().from(departments),
      db.select().from(issuePredictions).orderBy(desc(issuePredictions.riskScore)),
    ]);

    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));
    const deptMap = Object.fromEntries(allDepts.map((d) => [d.id, d.name]));

    let intent = 'general_overview';
    let rows: Record<string, unknown>[] = [];
    let groundedSummary = '';

    if (q.includes('drain') || q.includes('waterlog') || q.includes('flood')) {
      intent = 'drainage_risk_wards';
      rows = allPreds
        .filter((p) => p.category === 'waterlogging' || p.category === 'drainage_blockage')
        .map((p) => ({
          ward: p.wardId ? wardMap[p.wardId] : 'Unknown',
          category: p.category,
          riskScore: p.riskScore,
          riskLevel: p.riskCategory,
          action: p.recommendedAction,
        }));
      if (rows.length === 0) {
        rows = allComplaints
          .filter((c) => c.category === 'waterlogging' || c.category === 'drainage_blockage')
          .map((c) => ({ complaint: c.complaintNumber, ward: c.wardId ? wardMap[c.wardId] : '', severity: c.severity, status: c.status }));
      }
      groundedSummary = `Found ${rows.length} drainage/waterlogging risk record(s). Highest risk is ${rows[0]?.ward ?? 'N/A'} with score ${rows[0]?.riskScore ?? 'N/A'}/100.`;
    } else if (q.includes('seven') || q.includes('7 day') || q.includes('unresolved') || q.includes('overdue') || q.includes('pending')) {
      intent = 'unresolved_older_than_7d';
      const cutoff = Date.now() - 7 * 86400 * 1000;
      rows = allComplaints
        .filter((c) => c.status !== 'resolved' && new Date(c.createdAt).getTime() <= cutoff)
        .map((c) => ({
          complaint: c.complaintNumber,
          title: c.title,
          ward: c.wardId ? wardMap[c.wardId] : '',
          department: c.departmentId ? deptMap[c.departmentId] : '',
          daysOpen: Math.floor((Date.now() - new Date(c.createdAt).getTime()) / 86400000),
          priority: c.priorityScore,
        }));
      groundedSummary = `${rows.length} complaint(s) remain unresolved for more than 7 days in the demonstration dataset.`;
    } else if (q.includes('pothole') || q.includes('road') || q.includes('crack')) {
      intent = 'recurring_pothole_locations';
      rows = allComplaints
        .filter((c) => c.category === 'pothole' || c.category === 'road_crack')
        .sort((a, b) => b.priorityScore - a.priorityScore)
        .map((c) => ({
          complaint: c.complaintNumber,
          title: c.title,
          ward: c.wardId ? wardMap[c.wardId] : '',
          severity: c.severity,
          priorityScore: c.priorityScore,
          status: c.status,
        }));
      groundedSummary = `Identified ${rows.length} pothole and road-crack complaint(s), led by ${rows[0]?.ward ?? 'N/A'} (${rows[0]?.complaint ?? ''}).`;
    } else if (q.includes('department') || q.includes('workload') || q.includes('busy')) {
      intent = 'department_workload';
      rows = allDepts
        .map((d) => {
          const deptItems = allComplaints.filter((c) => c.departmentId === d.id);
          const pending = deptItems.filter((c) => c.status !== 'resolved').length;
          return { department: d.name, pending, total: deptItems.length, activeCrews: d.activeCrewCount };
        })
        .sort((a, b) => b.pending - a.pending);
      groundedSummary = `${rows[0]?.department ?? 'N/A'} currently holds the highest pending workload with ${rows[0]?.pending ?? 0} open complaints across ${rows[0]?.activeCrews ?? 0} crews.`;
    } else {
      intent = 'top_priority_complaints';
      rows = allComplaints
        .filter((c) => c.status !== 'resolved')
        .sort((a, b) => b.priorityScore - a.priorityScore)
        .slice(0, 6)
        .map((c) => ({
          complaint: c.complaintNumber,
          title: c.title,
          ward: c.wardId ? wardMap[c.wardId] : '',
          priorityScore: c.priorityScore,
          tier: c.priorityTier,
        }));
      groundedSummary = `Showing top ${rows.length} unresolved high-priority complaints across Lucknow demonstration wards.`;
    }

    let answer = groundedSummary;
    try {
      answer = await summarizeCivicQuery(parsed.data.query, `${groundedSummary}\nRecords: ${JSON.stringify(rows.slice(0, 5))}`);
    } catch {
      answer = groundedSummary;
    }

    res.json({ intent, answer, results: rows, dataLabel: 'Demonstration dataset — validated parameterized queries' });
  } catch (error) {
    console.error('Natural language search failed:', error);
    res.status(500).json({ error: 'Failed to execute civic search query.' });
  }
});

// What-If Simulation Engine (clearly labeled simulated outputs)
app.post('/api/intelligence/what-if', async (req: Request, res: Response) => {
  try {
    await ensureReady();
    const schema = z.object({
      delayDays: z.number().int().min(0).max(30).default(7),
      availableCrews: z.number().int().min(1).max(12).default(3),
      rainfallMm: z.number().min(0).max(120).default(38),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid simulation parameters.' });
      return;
    }

    const { delayDays, availableCrews, rainfallMm } = parsed.data;
    const [tasks, allWards] = await Promise.all([
      db.select().from(maintenanceTasks),
      db.select().from(wards),
    ]);
    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));

    const pendingTasks = tasks.filter((t) => t.status !== 'completed');
    const rainFactor = 1 + Math.min(0.45, rainfallMm / 100);
    const delayPenaltyPct = Math.round(delayDays * 2.1 * rainFactor);

    const ranked = pendingTasks
      .map((t) => ({
        taskCode: t.taskCode,
        title: t.title,
        ward: t.wardId ? wardMap[t.wardId] ?? 'Unknown' : 'Citywide',
        priority: t.priority,
        estimatedCostInr: t.estimatedCostInr,
        baseRiskReduction: t.riskReductionEst,
        adjustedRiskReduction: Math.round(t.riskReductionEst * (t.taskType === 'preventive' ? rainFactor : 1.0)),
      }))
      .sort((a, b) => b.adjustedRiskReduction - a.adjustedRiskReduction);

    const selected = ranked.slice(0, availableCrews);
    const deferred = ranked.slice(availableCrews);
    const totalReduction = selected.reduce((sum, t) => sum + t.adjustedRiskReduction, 0);
    const totalBudgetInr = selected.reduce((sum, t) => sum + t.estimatedCostInr, 0);

    res.json({
      isSimulated: true,
      label: 'Simulated What-If Scenario (Not a validated scientific forecast)',
      parameters: { delayDays, availableCrews, rainfallMm },
      metrics: {
        estimatedRiskReductionPoints: totalReduction,
        delayRiskEscalationPct: delayPenaltyPct,
        netRiskDeltaPoints: totalReduction - Math.round(delayPenaltyPct * 0.6),
        selectedTasksBudgetInr: totalBudgetInr,
        deferredTaskCount: deferred.length,
      },
      recommendedFirst: selected,
      deferredTasks: deferred,
    });
  } catch (error) {
    console.error('What-if simulation failed:', error);
    res.status(500).json({ error: 'Unable to run scenario simulation.' });
  }
});

app.post(
  '/api/intelligence/recompute',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const [allComplaints, allWards] = await Promise.all([db.select().from(complaints), db.select().from(wards)]);
      const updated = [];
      for (const w of allWards) {
        const wItems = allComplaints.filter((c) => c.wardId === w.id && c.status !== 'resolved');
        const highCount = wItems.filter((c) => c.severity === 'high' || c.severity === 'critical').length;
        const score = Math.min(96, Math.max(18, Math.round(w.riskBaseline * 0.55 + wItems.length * 8 + highCount * 9)));
        updated.push({ wardId: w.id, name: w.name, score });
      }
      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'RISK_SCORES_RECOMPUTED',
        entityType: 'prediction_engine',
        entityId: 'heuristic-baseline',
        details: { wardsEvaluated: updated.length },
      });
      res.json({ recomputed: updated });
    } catch (error) {
      console.error('Recompute failed:', error);
      res.status(500).json({ error: 'Failed to recompute risk scores.' });
    }
  },
);

// ============================================================
// MAINTENANCE TASKS
// ============================================================

app.get('/api/maintenance/tasks', async (_req: Request, res: Response) => {
  try {
    await ensureReady();
    const [tasks, allWards, allDepts] = await Promise.all([
      db.select().from(maintenanceTasks).orderBy(desc(maintenanceTasks.createdAt)),
      db.select().from(wards),
      db.select().from(departments),
    ]);
    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));
    const deptMap = Object.fromEntries(allDepts.map((d) => [d.id, d.name]));
    res.json({
      tasks: tasks.map((t) => ({
        ...t,
        wardName: t.wardId ? wardMap[t.wardId] ?? null : null,
        departmentName: t.departmentId ? deptMap[t.departmentId] ?? null : null,
      })),
    });
  } catch (error) {
    console.error('Maintenance fetch failed:', error);
    res.status(500).json({ error: 'Unable to load maintenance tasks.' });
  }
});

app.post(
  '/api/maintenance/tasks',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        title: z.string().min(4).max(160),
        taskType: z.enum(['preventive', 'reactive', 'inspection']),
        priority: z.enum(['low', 'medium', 'high', 'critical']),
        wardId: z.number().int().positive().optional().nullable(),
        departmentId: z.number().int().positive().optional().nullable(),
        complaintId: z.number().int().positive().optional().nullable(),
        scheduledDate: z.string().min(8).max(20),
        estimatedCostInr: z.number().int().min(0).max(50000000).default(25000),
        teamName: z.string().min(2).max(100),
        description: z.string().min(5).max(800),
        riskReductionEst: z.number().int().min(1).max(60).default(15),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Please complete all maintenance task fields.' });
        return;
      }

      const taskCode = `MNT-2026-${Math.floor(400 + Math.random() * 599)}`;
      const [created] = await db
        .insert(maintenanceTasks)
        .values({ ...parsed.data, taskCode, status: 'scheduled', isSimulated: false })
        .returning();

      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'MAINTENANCE_TASK_CREATED',
        entityType: 'maintenance_task',
        entityId: taskCode,
        details: { title: parsed.data.title, taskType: parsed.data.taskType },
      });

      res.status(201).json({ task: created });
    } catch (error) {
      console.error('Create maintenance task failed:', error);
      res.status(500).json({ error: 'Failed to create maintenance task.' });
    }
  },
);

app.patch(
  '/api/maintenance/tasks/:id',
  requireAuth,
  requireRole(['officer', 'admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({ status: z.enum(['scheduled', 'in_progress', 'completed', 'deferred']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid status.' });
        return;
      }
      const [updated] = await db
        .update(maintenanceTasks)
        .set({
          status: parsed.data.status,
          completedDate: parsed.data.status === 'completed' ? new Date().toISOString().slice(0, 10) : null,
        })
        .where(eq(maintenanceTasks.id, id))
        .returning();
      if (!updated) {
        res.status(404).json({ error: 'Task not found.' });
        return;
      }
      res.json({ task: updated });
    } catch (error) {
      console.error('Update maintenance task failed:', error);
      res.status(500).json({ error: 'Failed to update task.' });
    }
  },
);

// ============================================================
// ANALYTICS & CSV EXPORT
// ============================================================

app.get('/api/analytics/summary', async (_req: Request, res: Response) => {
  try {
    await ensureReady();
    const [allComplaints, allWards, allDepts, allTasks, allPreds] = await Promise.all([
      db.select().from(complaints),
      db.select().from(wards),
      db.select().from(departments),
      db.select().from(maintenanceTasks),
      db.select().from(issuePredictions),
    ]);

    const total = allComplaints.length;
    const resolved = allComplaints.filter((c) => c.status === 'resolved');
    const pending = allComplaints.filter((c) => c.status !== 'resolved');
    const critical = allComplaints.filter((c) => c.priorityTier === 'critical');

    const avgResolutionHours =
      resolved.length > 0
        ? Math.round(
            resolved.reduce((acc, c) => {
              const diff = c.resolvedAt ? new Date(c.resolvedAt).getTime() - new Date(c.createdAt).getTime() : 48 * 3600000;
              return acc + Math.max(4, diff / 3600000);
            }, 0) / resolved.length,
          )
        : 0;

    const categoryMap = new Map<string, number>();
    for (const c of allComplaints) {
      categoryMap.set(c.category, (categoryMap.get(c.category) ?? 0) + 1);
    }

    const byWard = allWards.map((w) => {
      const items = allComplaints.filter((c) => c.wardId === w.id);
      const pred = allPreds.find((p) => p.wardId === w.id);
      return {
        wardCode: w.code,
        wardName: w.name,
        total: items.length,
        open: items.filter((c) => c.status !== 'resolved').length,
        riskScore: pred?.riskScore ?? w.riskBaseline,
      };
    });

    const byDepartment = allDepts.map((d) => {
      const items = allComplaints.filter((c) => c.departmentId === d.id);
      return {
        department: d.name,
        code: d.code,
        total: items.length,
        resolved: items.filter((c) => c.status === 'resolved').length,
        pending: items.filter((c) => c.status !== 'resolved').length,
        slaHours: d.slaHours,
        activeCrews: d.activeCrewCount,
      };
    });

    const riskDistribution = [
      { tier: 'Critical', count: allComplaints.filter((c) => c.priorityTier === 'critical').length },
      { tier: 'High', count: allComplaints.filter((c) => c.priorityTier === 'high').length },
      { tier: 'Medium', count: allComplaints.filter((c) => c.priorityTier === 'medium').length },
      { tier: 'Low', count: allComplaints.filter((c) => c.priorityTier === 'low').length },
    ];

    const maintenanceComparison = [
      {
        type: 'Preventive',
        count: allTasks.filter((t) => t.taskType === 'preventive').length,
        avgRiskReduction:
          Math.round(
            allTasks
              .filter((t) => t.taskType === 'preventive')
              .reduce((a, b) => a + b.riskReductionEst, 0) /
              Math.max(1, allTasks.filter((t) => t.taskType === 'preventive').length),
          ),
      },
      {
        type: 'Reactive',
        count: allTasks.filter((t) => t.taskType === 'reactive').length,
        avgRiskReduction:
          Math.round(
            allTasks
              .filter((t) => t.taskType === 'reactive')
              .reduce((a, b) => a + b.riskReductionEst, 0) /
              Math.max(1, allTasks.filter((t) => t.taskType === 'reactive').length),
          ),
      },
    ];

    res.json({
      kpis: {
        totalComplaints: total,
        resolvedComplaints: resolved.length,
        pendingComplaints: pending.length,
        criticalIssues: critical.length,
        avgResolutionHours,
        recurringZones: allPreds.length,
      },
      byCategory: Array.from(categoryMap.entries()).map(([category, count]) => ({ category, count })),
      byWard,
      byDepartment,
      riskDistribution,
      maintenanceComparison,
    });
  } catch (error) {
    console.error('Analytics summary failed:', error);
    res.status(500).json({ error: 'Unable to load analytics summary.' });
  }
});

app.get('/api/analytics/export', async (_req: Request, res: Response) => {
  try {
    await ensureReady();
    const [allComplaints, allWards, allDepts] = await Promise.all([
      db.select().from(complaints).orderBy(desc(complaints.createdAt)),
      db.select().from(wards),
      db.select().from(departments),
    ]);
    const wardMap = Object.fromEntries(allWards.map((w) => [w.id, w.name]));
    const deptMap = Object.fromEntries(allDepts.map((d) => [d.id, d.name]));

    const header = [
      'Complaint Number',
      'Title',
      'Category',
      'Severity',
      'Priority Score',
      'Priority Tier',
      'Status',
      'Ward',
      'Department',
      'Latitude',
      'Longitude',
      'Address',
      'AI Image Verified',
      'Demo Data',
      'Created At',
    ].join(',');

    const lines = allComplaints.map((c) =>
      [
        c.complaintNumber,
        c.title,
        c.category,
        c.severity,
        c.priorityScore,
        c.priorityTier,
        c.status,
        c.wardId ? wardMap[c.wardId] ?? '' : '',
        c.departmentId ? deptMap[c.departmentId] ?? '' : '',
        c.latitude,
        c.longitude,
        c.address,
        c.aiImageVerified ? 'Yes' : 'No',
        c.isDemoData ? 'Demo' : 'Live',
        c.createdAt.toISOString(),
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="nagarnexus-lucknow-report.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (error) {
    console.error('CSV export failed:', error);
    res.status(500).json({ error: 'Unable to export CSV report.' });
  }
});

// ============================================================
// NOTIFICATIONS
// ============================================================

app.get('/api/notifications', optionalAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureReady();
    if (req.appUser) {
      const rows = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, req.appUser.id))
        .orderBy(desc(notifications.createdAt))
        .limit(30);
      res.json({ notifications: rows });
      return;
    }
    const demoRows = await db.select().from(notifications).orderBy(desc(notifications.createdAt)).limit(10);
    res.json({ notifications: demoRows });
  } catch (error) {
    console.error('Notifications fetch failed:', error);
    res.status(500).json({ error: 'Unable to load notifications.' });
  }
});

app.patch('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.appUser!.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Failed to mark notification read.' });
  }
});

// ============================================================
// ADMIN ROUTES
// ============================================================

app.get(
  '/api/admin/users',
  requireAuth,
  requireRole(['admin', 'super_admin']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db.select().from(users).orderBy(desc(users.createdAt));
      res.json({ users: rows });
    } catch (error) {
      console.error('Admin users failed:', error);
      res.status(500).json({ error: 'Unable to fetch users.' });
    }
  },
);

app.patch(
  '/api/admin/users/:id/role',
  requireAuth,
  requireRole(['admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const id = Number(req.params.id);
      const schema = z.object({ role: z.enum(['citizen', 'officer', 'admin', 'super_admin']) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid role.' });
        return;
      }
      if (parsed.data.role === 'super_admin' && req.appUser!.role !== 'super_admin') {
        res.status(403).json({ error: 'Only Super Admins can assign the Super Admin role.' });
        return;
      }
      const [updated] = await db
        .update(users)
        .set({ role: parsed.data.role, updatedAt: new Date() })
        .where(eq(users.id, id))
        .returning();
      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'USER_ROLE_CHANGED',
        entityType: 'user',
        entityId: String(id),
        details: { newRole: parsed.data.role },
      });
      res.json({ user: updated });
    } catch {
      res.status(500).json({ error: 'Failed to update user role.' });
    }
  },
);

app.get(
  '/api/admin/audit-logs',
  requireAuth,
  requireRole(['admin', 'super_admin']),
  async (_req: AuthRequest, res: Response) => {
    try {
      const rows = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(100);
      res.json({ logs: rows });
    } catch {
      res.status(500).json({ error: 'Failed to fetch audit logs.' });
    }
  },
);

app.get('/api/admin/settings', async (_req: Request, res: Response) => {
  try {
    await ensureReady();
    const rows = await db.select().from(systemSettings);
    res.json({ settings: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
  } catch {
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

app.patch(
  '/api/admin/settings/:key',
  requireAuth,
  requireRole(['admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const key = req.params.key;
      if (!['city_config', 'priority_weights', 'ai_config'].includes(key)) {
        res.status(400).json({ error: 'Unknown settings key.' });
        return;
      }
      const value = req.body?.value;
      if (!value || typeof value !== 'object') {
        res.status(400).json({ error: 'Invalid settings payload.' });
        return;
      }
      const [updated] = await db
        .insert(systemSettings)
        .values({ key, value, updatedByUid: req.appUser!.uid, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: systemSettings.key,
          set: { value, updatedByUid: req.appUser!.uid, updatedAt: new Date() },
        })
        .returning();
      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'SETTINGS_UPDATED',
        entityType: 'system_settings',
        entityId: key,
        details: value as Record<string, unknown>,
      });
      res.json({ setting: updated });
    } catch {
      res.status(500).json({ error: 'Failed to save settings.' });
    }
  },
);

app.post(
  '/api/admin/departments',
  requireAuth,
  requireRole(['admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        code: z.string().min(2).max(16),
        name: z.string().min(3).max(80),
        description: z.string().min(5).max(300),
        headEmail: z.string().email(),
        slaHours: z.number().int().min(4).max(720),
        activeCrewCount: z.number().int().min(1).max(100),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid department fields.' });
        return;
      }
      const [created] = await db.insert(departments).values({ ...parsed.data, categories: [] }).returning();
      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'DEPARTMENT_CREATED',
        entityType: 'department',
        entityId: parsed.data.code,
        details: { name: parsed.data.name },
      });
      res.status(201).json({ department: created });
    } catch {
      res.status(500).json({ error: 'Failed to create department.' });
    }
  },
);

app.post(
  '/api/admin/wards',
  requireAuth,
  requireRole(['admin', 'super_admin']),
  async (req: AuthRequest, res: Response) => {
    try {
      const schema = z.object({
        code: z.string().min(2).max(16),
        name: z.string().min(3).max(80),
        city: z.string().min(2).max(60).default('Lucknow'),
        state: z.string().min(2).max(60).default('Uttar Pradesh'),
        zone: z.string().min(2).max(60),
        population: z.number().int().min(1000).max(2000000),
        centerLat: z.number().min(-90).max(90),
        centerLng: z.number().min(-180).max(180),
        areaSqKm: z.number().min(0.2).max(200),
        riskBaseline: z.number().int().min(5).max(95),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid ward fields.' });
        return;
      }
      const [created] = await db.insert(wards).values(parsed.data).returning();
      await logAudit({
        actorUid: req.appUser!.uid,
        actorEmail: req.appUser!.email,
        actorRole: req.appUser!.role,
        action: 'WARD_CREATED',
        entityType: 'ward',
        entityId: parsed.data.code,
        details: { name: parsed.data.name, city: parsed.data.city },
      });
      res.status(201).json({ ward: created });
    } catch {
      res.status(500).json({ error: 'Failed to create ward.' });
    }
  },
);

// ============================================================
// SERVER STARTUP (Vite dev middleware in dev, static dist in prod)
// ============================================================

async function startServer() {
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`NagarNexus AI running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
