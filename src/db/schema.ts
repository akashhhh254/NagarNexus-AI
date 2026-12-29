import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. roles
export const roles = pgTable('roles', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(), // citizen, officer, admin, super_admin
  label: text('label').notNull(),
  description: text('description').notNull(),
  permissions: jsonb('permissions').$type<string[]>().notNull().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. departments
export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  headEmail: text('head_email').notNull(),
  slaHours: integer('sla_hours').notNull().default(48),
  categories: jsonb('categories').$type<string[]>().notNull().default([]),
  activeCrewCount: integer('active_crew_count').notNull().default(4),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. wards
export const wards = pgTable('wards', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  city: text('city').notNull().default('Lucknow'),
  state: text('state').notNull().default('Uttar Pradesh'),
  zone: text('zone').notNull(),
  population: integer('population').notNull().default(45000),
  centerLat: doublePrecision('center_lat').notNull(),
  centerLng: doublePrecision('center_lng').notNull(),
  areaSqKm: doublePrecision('area_sq_km').notNull().default(4.5),
  riskBaseline: integer('risk_baseline').notNull().default(30),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. users
export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    name: text('name').notNull(),
    role: text('role').notNull().default('citizen'), // citizen, officer, admin, super_admin
    departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
    wardId: integer('ward_id').references(() => wards.id, { onDelete: 'set null' }),
    phone: text('phone'),
    isDemoAccount: boolean('is_demo_account').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [index('users_email_idx').on(table.email), index('users_role_idx').on(table.role)],
);

// 5. complaints
export const complaints = pgTable(
  'complaints',
  {
    id: serial('id').primaryKey(),
    complaintNumber: text('complaint_number').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    reporterName: text('reporter_name').notNull().default('Civic Reporter'),
    category: text('category').notNull(), // pothole, road_crack, waterlogging, drainage_blockage, garbage_overflow, streetlight_failure, damaged_footpath, public_infrastructure
    title: text('title').notNull(),
    description: text('description').notNull(),
    imageUrl: text('image_url'),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    address: text('address').notNull(),
    city: text('city').notNull().default('Lucknow'),
    wardId: integer('ward_id').references(() => wards.id, { onDelete: 'set null' }),
    departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
    severity: text('severity').notNull().default('medium'), // low, medium, high, critical
    priorityScore: integer('priority_score').notNull().default(50),
    priorityTier: text('priority_tier').notNull().default('medium'), // low, medium, high, critical
    status: text('status').notNull().default('submitted'), // submitted, under_review, assigned, in_progress, resolved, rejected, linked_duplicate
    source: text('source').notNull().default('web'), // web, voice, demo_seed
    aiAnalyzed: boolean('ai_analyzed').notNull().default(false),
    aiImageVerified: boolean('ai_image_verified').notNull().default(false),
    aiConfidence: doublePrecision('ai_confidence').default(0),
    aiEngineMode: text('ai_engine_mode').default('baseline_heuristic'), // gemini_multimodal, gemini_text, baseline_heuristic
    aiSummary: text('ai_summary'),
    aiExplanation: jsonb('ai_explanation').$type<string[]>().notNull().default([]),
    aiRecommendedAction: text('ai_recommended_action'),
    affectedCitizensEst: integer('affected_citizens_est').notNull().default(120),
    overrideReason: text('override_reason'),
    citizenRating: integer('citizen_rating'),
    citizenFeedback: text('citizen_feedback'),
    isDemoData: boolean('is_demo_data').notNull().default(false),
    duplicateOfId: integer('duplicate_of_id'),
    resolvedAt: timestamp('resolved_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('complaints_category_idx').on(table.category),
    index('complaints_status_idx').on(table.status),
    index('complaints_ward_idx').on(table.wardId),
    index('complaints_dept_idx').on(table.departmentId),
    index('complaints_geo_idx').on(table.latitude, table.longitude),
  ],
);

// 6. complaint_images
export const complaintImages = pgTable('complaint_images', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  mimeType: text('mime_type').notNull().default('image/jpeg'),
  fileSize: integer('file_size').notNull().default(0),
  caption: text('caption'),
  uploadedByUid: text('uploaded_by_uid'),
  isCompletionEvidence: boolean('is_completion_evidence').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. complaint_status_history
export const complaintStatusHistory = pgTable('complaint_status_history', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  fromStatus: text('from_status'),
  toStatus: text('to_status').notNull(),
  actorUid: text('actor_uid'),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull().default('system'),
  note: text('note').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 8. complaint_assignments
export const complaintAssignments = pgTable('complaint_assignments', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'cascade' })
    .notNull(),
  assignedToTeam: text('assigned_to_team').notNull(),
  assignedByUid: text('assigned_by_uid'),
  notes: text('notes'),
  targetDate: text('target_date'),
  status: text('status').notNull().default('active'), // active, completed, reassigned
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. geographic_zones
export const geographicZones = pgTable('geographic_zones', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  wardId: integer('ward_id').references(() => wards.id, { onDelete: 'set null' }),
  zoneType: text('zone_type').notNull().default('risk_zone'), // hotspot, risk_zone, flood_basin
  riskLevel: text('risk_level').notNull().default('medium'), // low, medium, high, critical
  riskScore: integer('risk_score').notNull().default(50),
  centerLat: doublePrecision('center_lat').notNull(),
  centerLng: doublePrecision('center_lng').notNull(),
  radiusMeters: integer('radius_meters').notNull().default(650),
  geojson: jsonb('geojson').$type<Record<string, unknown>>(),
  historicalCount: integer('historical_count').notNull().default(0),
  recentCount30d: integer('recent_count_30d').notNull().default(0),
  primaryCategory: text('primary_category').notNull(),
  recommendedAction: text('recommended_action').notNull(),
  modelType: text('model_type').notNull().default('heuristic_baseline'), // heuristic_baseline, historical_density
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. issue_predictions
export const issuePredictions = pgTable('issue_predictions', {
  id: serial('id').primaryKey(),
  wardId: integer('ward_id').references(() => wards.id, { onDelete: 'cascade' }),
  zoneId: integer('zone_id').references(() => geographicZones.id, { onDelete: 'set null' }),
  category: text('category').notNull(),
  riskCategory: text('risk_category').notNull(), // Low, Medium, High, Critical
  riskScore: integer('risk_score').notNull(),
  confidence: doublePrecision('confidence').notNull().default(0.74),
  modelType: text('model_type').notNull().default('transparent_heuristic_baseline'),
  evidence: jsonb('evidence').$type<string[]>().notNull().default([]),
  recommendedAction: text('recommended_action').notNull(),
  isDemoData: boolean('is_demo_data').notNull().default(true),
  validUntil: text('valid_until'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. risk_assessments
export const riskAssessments = pgTable('risk_assessments', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id').references(() => complaints.id, { onDelete: 'cascade' }),
  wardId: integer('ward_id').references(() => wards.id, { onDelete: 'set null' }),
  severityScore: integer('severity_score').notNull().default(0),
  safetyScore: integer('safety_score').notNull().default(0),
  recurrenceScore: integer('recurrence_score').notNull().default(0),
  durationScore: integer('duration_score').notNull().default(0),
  densityScore: integer('density_score').notNull().default(0),
  weatherMultiplier: doublePrecision('weather_multiplier').notNull().default(1.0),
  compositeScore: integer('composite_score').notNull().default(0),
  explanation: jsonb('explanation').$type<string[]>().notNull().default([]),
  computedAt: timestamp('computed_at').defaultNow().notNull(),
});

// 12. duplicate_matches
export const duplicateMatches = pgTable('duplicate_matches', {
  id: serial('id').primaryKey(),
  sourceComplaintId: integer('source_complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  matchedComplaintId: integer('matched_complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  similarityScore: doublePrecision('similarity_score').notNull(),
  distanceMeters: doublePrecision('distance_meters').notNull(),
  sameCategory: boolean('same_category').notNull().default(false),
  textSimilarity: doublePrecision('text_similarity').notNull().default(0),
  status: text('status').notNull().default('pending_review'), // pending_review, confirmed_duplicate, dismissed
  reviewedByUid: text('reviewed_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. maintenance_tasks
export const maintenanceTasks = pgTable('maintenance_tasks', {
  id: serial('id').primaryKey(),
  taskCode: text('task_code').notNull().unique(),
  complaintId: integer('complaint_id').references(() => complaints.id, { onDelete: 'set null' }),
  wardId: integer('ward_id').references(() => wards.id, { onDelete: 'set null' }),
  departmentId: integer('department_id').references(() => departments.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  taskType: text('task_type').notNull().default('preventive'), // preventive, reactive, inspection
  priority: text('priority').notNull().default('medium'), // low, medium, high, critical
  status: text('status').notNull().default('scheduled'), // scheduled, in_progress, completed, deferred
  scheduledDate: text('scheduled_date').notNull(),
  completedDate: text('completed_date'),
  estimatedCostInr: integer('estimated_cost_inr').notNull().default(25000),
  teamName: text('team_name').notNull(),
  description: text('description').notNull(),
  riskReductionEst: integer('risk_reduction_est').notNull().default(18),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. inspection_reports
export const inspectionReports = pgTable('inspection_reports', {
  id: serial('id').primaryKey(),
  complaintId: integer('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  inspectorUid: text('inspector_uid'),
  inspectorName: text('inspector_name').notNull(),
  findings: text('findings').notNull(),
  recommendedAction: text('recommended_action').notNull(),
  conditionRating: text('condition_rating').notNull().default('poor'), // fair, poor, hazardous
  verifiedSeverity: text('verified_severity').notNull().default('high'),
  evidenceUrl: text('evidence_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull().default('status_update'), // status_update, risk_alert, assignment, duplicate_alert
  complaintId: integer('complaint_id').references(() => complaints.id, { onDelete: 'set null' }),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. audit_logs
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid'),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. system_settings
export const systemSettings = pgTable('system_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull().default({}),
  updatedByUid: text('updated_by_uid'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
