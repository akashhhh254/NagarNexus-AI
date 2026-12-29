import type { IssueCategory, SeverityLevel } from '../types/civic.ts';

export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

const CATEGORY_TO_DEPT_CODE: Record<string, string> = {
  pothole: 'RD-MNT',
  road_crack: 'RD-MNT',
  drainage_blockage: 'DRN-OPS',
  waterlogging: 'WTR-MGT',
  garbage_overflow: 'SAN-CLN',
  streetlight_failure: 'ELC-LGT',
  damaged_footpath: 'PWD-CIV',
  public_infrastructure: 'PWD-CIV',
};

export function recommendDepartmentCode(category: string): string {
  return CATEGORY_TO_DEPT_CODE[category] ?? 'PWD-CIV';
}

export function normalizeCategory(input: string): IssueCategory {
  const raw = input.toLowerCase();
  if (raw.includes('pothole')) return 'pothole';
  if (raw.includes('crack')) return 'road_crack';
  if (raw.includes('waterlog') || raw.includes('flood') || raw.includes('stagnant')) return 'waterlogging';
  if (raw.includes('drain') || raw.includes('culvert') || raw.includes('sewer')) return 'drainage_blockage';
  if (raw.includes('garbage') || raw.includes('waste') || raw.includes('trash') || raw.includes('dump')) return 'garbage_overflow';
  if (raw.includes('light') || raw.includes('lamp') || raw.includes('dark') || raw.includes('pole')) return 'streetlight_failure';
  if (raw.includes('footpath') || raw.includes('sidewalk') || raw.includes('paver')) return 'damaged_footpath';
  return 'public_infrastructure';
}

export function jaccardTextSimilarity(a: string, b: string): number {
  const tokenize = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2),
    );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const word of setA) {
    if (setB.has(word)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : Math.round((intersection / union) * 100) / 100;
}

export interface PriorityWeights {
  severity: number;
  publicSafety: number;
  recurrence: number;
  duration: number;
  density: number;
  criticalThreshold: number;
  highThreshold: number;
  mediumThreshold: number;
}

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  severity: 0.35,
  publicSafety: 0.25,
  recurrence: 0.2,
  duration: 0.1,
  density: 0.1,
  criticalThreshold: 82,
  highThreshold: 65,
  mediumThreshold: 40,
};

export function calculateExplainablePriority(params: {
  category: string;
  severity: SeverityLevel;
  affectedCitizensEst: number;
  nearbyCount: number;
  daysOpen: number;
  rainfallMm?: number;
  weights?: Partial<PriorityWeights>;
}) {
  const w: PriorityWeights = { ...DEFAULT_PRIORITY_WEIGHTS, ...(params.weights ?? {}) };

  const severityBase =
    params.severity === 'critical' ? 95 : params.severity === 'high' ? 78 : params.severity === 'medium' ? 54 : 30;

  const isDrainageOrWater = params.category === 'waterlogging' || params.category === 'drainage_blockage';
  const isSafetyCritical =
    params.category === 'pothole' || params.category === 'streetlight_failure' || params.category === 'waterlogging';

  const safetyBase = Math.min(
    100,
    Math.round((isSafetyCritical ? 65 : 42) + Math.min(35, params.affectedCitizensEst / 80)),
  );
  const recurrenceBase = Math.min(100, 22 + params.nearbyCount * 22);
  const durationBase = Math.min(100, 15 + params.daysOpen * 10);
  const densityBase = Math.min(100, 25 + params.nearbyCount * 20);

  let rawScore =
    severityBase * w.severity +
    safetyBase * w.publicSafety +
    recurrenceBase * w.recurrence +
    durationBase * w.duration +
    densityBase * w.density;

  const weatherMultiplier =
    isDrainageOrWater && (params.rainfallMm ?? 0) >= 20 ? 1.12 : isDrainageOrWater && (params.rainfallMm ?? 0) >= 5 ? 1.05 : 1.0;

  const compositeScore = Math.min(100, Math.max(10, Math.round(rawScore * weatherMultiplier)));

  const priorityTier: SeverityLevel =
    compositeScore >= w.criticalThreshold
      ? 'critical'
      : compositeScore >= w.highThreshold
      ? 'high'
      : compositeScore >= w.mediumThreshold
      ? 'medium'
      : 'low';

  const explanation: string[] = [
    `Severity factor (${severityBase}/100, weight ${Math.round(w.severity * 100)}%) reflects ${params.severity} issue classification`,
    `Public safety estimate (${safetyBase}/100) accounts for ~${params.affectedCitizensEst.toLocaleString()} affected commuters`,
  ];

  if (params.nearbyCount > 0) {
    explanation.push(`${params.nearbyCount} nearby complaint${params.nearbyCount === 1 ? '' : 's'} detected in proximity cluster`);
  }
  if (params.daysOpen > 0) {
    explanation.push(`Open for ${params.daysOpen} day${params.daysOpen === 1 ? '' : 's'} without final resolution`);
  }
  if (weatherMultiplier > 1.0) {
    explanation.push(`Weather modifier (${weatherMultiplier.toFixed(2)}x) applied for drainage/waterlogging sensitivity (${params.rainfallMm}mm rainfall)`);
  }

  return {
    severityScore: severityBase,
    safetyScore: safetyBase,
    recurrenceScore: recurrenceBase,
    durationScore: durationBase,
    densityScore: densityBase,
    weatherMultiplier,
    compositeScore,
    priorityTier,
    explanation,
  };
}

export function buildHeuristicAnalysis(input: {
  description: string;
  categoryHint?: string;
  hasImage: boolean;
  nearbyCount: number;
  rainfallMm?: number;
}) {
  const category = input.categoryHint
    ? normalizeCategory(input.categoryHint)
    : normalizeCategory(input.description);

  const descLower = input.description.toLowerCase();
  let severity: SeverityLevel = 'medium';
  if (
    descLower.includes('severe') ||
    descLower.includes('deep') ||
    descLower.includes('collapse') ||
    descLower.includes('flood') ||
    descLower.includes('accident') ||
    descLower.includes('underpass')
  ) {
    severity = 'critical';
  } else if (
    descLower.includes('block') ||
    descLower.includes('overflow') ||
    descLower.includes('dark') ||
    descLower.includes('broken') ||
    descLower.includes('hazard') ||
    descLower.includes('water')
  ) {
    severity = 'high';
  }

  const deptMap: Record<IssueCategory, { dept: string; action: string }> = {
    pothole: {
      dept: 'Road Maintenance',
      action: 'Place reflective cones, drain standing water, mill damaged edges, and apply hot-mix patch.',
    },
    road_crack: {
      dept: 'Road Maintenance',
      action: 'Inspect sub-base integrity and seal longitudinal fissures before water ingress.',
    },
    waterlogging: {
      dept: 'Water Management',
      action: 'Deploy mobile sump pump and inspect downstream storm drain grate clearance.',
    },
    drainage_blockage: {
      dept: 'Drainage Department',
      action: 'Schedule vacuum desilting and remove solid waste obstructing culvert inlet.',
    },
    garbage_overflow: {
      dept: 'Sanitation Department',
      action: 'Dispatch compactor truck within 6 hours and evaluate secondary evening pickup slot.',
    },
    streetlight_failure: {
      dept: 'Electrical Department',
      action: 'Inspect feeder pillar relay, test circuit phase, and replace faulty LED drivers.',
    },
    damaged_footpath: {
      dept: 'Public Works',
      action: 'Measure missing curb/paver stretch and schedule interlocking tile restoration.',
    },
    public_infrastructure: {
      dept: 'Public Works',
      action: 'Secure damaged structural bracket and assign field inspection engineer.',
    },
  };

  const priority = calculateExplainablePriority({
    category,
    severity,
    affectedCitizensEst: severity === 'critical' ? 1500 : severity === 'high' ? 850 : 400,
    nearbyCount: input.nearbyCount,
    daysOpen: 0,
    rainfallMm: input.rainfallMm,
  });

  const info = deptMap[category];
  return {
    issue_type: category,
    severity,
    confidence: input.hasImage ? 0.68 : 0.62,
    risk_score: priority.compositeScore,
    recommended_department: info.dept,
    recommended_action: info.action,
    structured_description: input.description.trim().slice(0, 320),
    explanation: [
      input.hasImage
        ? 'Deterministic fallback active (visual model unavailable) — image was attached but not AI-verified.'
        : 'Text-only heuristic classification — attach a photograph for visual verification.',
      ...priority.explanation,
    ],
    image_verified: false,
    engine_mode: 'baseline_heuristic' as const,
    model_note: input.hasImage
      ? 'Fallback heuristic engine used because Gemini visual API was unavailable. Image verification did NOT run.'
      : 'Baseline text classification used without image verification.',
  };
}
