export type UserRole = 'citizen' | 'officer' | 'admin' | 'super_admin';

export type IssueCategory =
  | 'pothole'
  | 'road_crack'
  | 'waterlogging'
  | 'drainage_blockage'
  | 'garbage_overflow'
  | 'streetlight_failure'
  | 'damaged_footpath'
  | 'public_infrastructure';

export type SeverityLevel = 'low' | 'medium' | 'high' | 'critical';

export type ComplaintStatus =
  | 'submitted'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected'
  | 'linked_duplicate';

export const ISSUE_CATEGORY_LABELS: Record<string, string> = {
  pothole: 'Potholes',
  road_crack: 'Road Cracks',
  waterlogging: 'Waterlogging',
  drainage_blockage: 'Drainage Blockage',
  garbage_overflow: 'Garbage Overflow',
  streetlight_failure: 'Streetlight Failure',
  damaged_footpath: 'Damaged Footpath',
  public_infrastructure: 'Public Infrastructure Damage',
};

export const STATUS_LABELS: Record<string, string> = {
  submitted: 'Submitted',
  under_review: 'Under Review',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
  linked_duplicate: 'Linked Duplicate',
};

export const SAMPLE_CIVIC_PHOTOS = [
  {
    id: 'pothole',
    label: 'Pothole & Cracked Asphalt',
    category: 'pothole' as IssueCategory,
    path: '/src/assets/images/civic_road_pothole_1798547691628.jpg',
    suggestedDesc: 'Deep rainwater-filled pothole with cracking edges along main lane.',
  },
  {
    id: 'waterlogging',
    label: 'Waterlogging & Blocked Drain',
    category: 'waterlogging' as IssueCategory,
    path: '/src/assets/images/civic_waterlogging_1798547692952.jpg',
    suggestedDesc: 'Standing water covering roadway beside choked concrete storm drain.',
  },
  {
    id: 'streetlight',
    label: 'Unlit Streetlight Pole',
    category: 'streetlight_failure' as IssueCategory,
    path: '/src/assets/images/civic_streetlight_night_1798547690991.jpg',
    suggestedDesc: 'Non-functional roadside luminaire pole leaving pedestrian path dark at dusk.',
  },
  {
    id: 'garbage',
    label: 'Overflowing Garbage Bin',
    category: 'garbage_overflow' as IssueCategory,
    path: '/src/assets/images/civic_waste_zone_1798547693544.jpg',
    suggestedDesc: 'Municipal waste container overflowing onto paved urban footpath.',
  },
];

export interface Department {
  id: number;
  code: string;
  name: string;
  description: string;
  headEmail: string;
  slaHours: number;
  categories: string[];
  activeCrewCount: number;
  active: boolean;
}

export interface Ward {
  id: number;
  code: string;
  name: string;
  city: string;
  state: string;
  zone: string;
  population: number;
  centerLat: number;
  centerLng: number;
  areaSqKm: number;
  riskBaseline: number;
}

export interface ComplaintItem {
  id: number;
  complaintNumber: string;
  userId: number | null;
  reporterName: string;
  category: string;
  title: string;
  description: string;
  imageUrl: string | null;
  latitude: number;
  longitude: number;
  address: string;
  city: string;
  wardId: number | null;
  wardName?: string | null;
  departmentId: number | null;
  departmentName?: string | null;
  severity: SeverityLevel;
  priorityScore: number;
  priorityTier: SeverityLevel;
  status: ComplaintStatus;
  source: string;
  aiAnalyzed: boolean;
  aiImageVerified: boolean;
  aiConfidence: number | null;
  aiEngineMode: string | null;
  aiSummary: string | null;
  aiExplanation: string[];
  aiRecommendedAction: string | null;
  affectedCitizensEst: number;
  overrideReason: string | null;
  citizenRating: number | null;
  citizenFeedback: string | null;
  isDemoData: boolean;
  duplicateOfId: number | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GeographicZone {
  id: number;
  name: string;
  wardId: number | null;
  wardName?: string | null;
  zoneType: string;
  riskLevel: SeverityLevel;
  riskScore: number;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  historicalCount: number;
  recentCount30d: number;
  primaryCategory: string;
  recommendedAction: string;
  modelType: string;
}

export interface PredictionItem {
  id: number;
  wardId: number | null;
  wardName?: string | null;
  zoneId: number | null;
  category: string;
  riskCategory: string;
  riskScore: number;
  confidence: number;
  modelType: string;
  evidence: string[];
  recommendedAction: string;
  isDemoData: boolean;
  validUntil: string | null;
  createdAt: string;
}

export interface MaintenanceTaskItem {
  id: number;
  taskCode: string;
  complaintId: number | null;
  wardId: number | null;
  wardName?: string | null;
  departmentId: number | null;
  departmentName?: string | null;
  title: string;
  taskType: string;
  priority: string;
  status: string;
  scheduledDate: string;
  completedDate: string | null;
  estimatedCostInr: number;
  teamName: string;
  description: string;
  riskReductionEst: number;
  isSimulated: boolean;
}

export interface AiAnalysisResponse {
  issue_type: IssueCategory;
  severity: SeverityLevel;
  confidence: number;
  risk_score: number;
  recommended_department: string;
  recommended_action: string;
  structured_description: string;
  explanation: string[];
  image_verified: boolean;
  engine_mode: 'gemini_multimodal' | 'gemini_text' | 'baseline_heuristic';
  model_note: string;
}

export interface AppUserProfile {
  id: number;
  uid: string;
  email: string;
  name: string;
  role: UserRole;
  departmentId: number | null;
  wardId: number | null;
  unreadNotifications: number;
}
