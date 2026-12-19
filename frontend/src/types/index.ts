export type AgeCategory = 'child' | 'adult' | 'senior';
export type RSVPStatus = 'confirmed' | 'pending' | 'declined';
export type WeddingSide = 'bride' | 'groom' | 'both';
export type TableZone = 'warm' | 'regular' | 'cold';
export type TableShape = 'round' | 'rect';
export type VenueTemplateId =
  | 'classic_rounds'
  | 'offset_wave'
  | 'serpentine'
  | 'double_imperial'
  | 'horseshoe'
  | 'mixed_rect_round';
export type RuleType = 'keep_apart' | 'keep_together' | 'prefer_near_stage' | 'prefer_zone';

export interface UserProfile {
  user_id: string;
  email: string;
  full_name: string;
  organization: string;
  is_demo: boolean;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  auth_mode: string;
  user: UserProfile;
}

export interface WeddingPreferences {
  family_grouping_weight: number;
  warm_seating_weight: number;
  minimize_changes_weight: number;
  prefer_warm_for_seniors: boolean;
  solver_time_limit_seconds: number;
}

export interface Wedding {
  wedding_id: string;
  owner_id: string;
  wedding_name: string;
  bride_name: string;
  groom_name: string;
  event_date: string;
  venue_name: string;
  expected_guests: number;
  notes: string;
  created_at: string;
  updated_at: string;
  data_version: number;
  current_plan_id: string | null;
  is_demo: boolean;
  preferences: WeddingPreferences;
  venue_decor?: Record<string, any>;
  guest_portal_settings?: Record<string, any>;
}

export interface Guest {
  wedding_id: string;
  guest_id: string;
  full_name: string;
  family_id: string;
  family_name: string;
  wedding_side: WeddingSide;
  age_category: AgeCategory;
  rsvp_status: RSVPStatus;
  wheelchair_required: boolean;
  warm_seating_required: boolean;
  warm_seating_preferred: boolean;
  preferred_zone: string | null;
  notes: string;
  assigned_table_id: string | null;
  assigned_table_name: string | null;
  is_locked: boolean;
  phone_number?: string | null;
  invitation_code?: string;
  party_limit?: number;
  companion_of_guest_id?: string | null;
}

export interface VenueTable {
  wedding_id: string;
  table_id: string;
  table_name: string;
  capacity: number;
  wheelchair_capacity: number;
  companion_capacity?: number;
  zone: TableZone;
  is_accessible: boolean;
  position_x: number;
  position_y: number;
  shape?: TableShape;
  rotation?: number;
  width?: number;
  height?: number;
  is_vip: boolean;
}

export interface SeatingConstraint {
  wedding_id: string;
  rule_id: string;
  rule_type: RuleType;
  guest_ids: string[];
  family_id: string | null;
  target_zone: string | null;
  priority: number;
  is_mandatory: boolean;
  description: string;
}

export interface SeatingAssignment {
  guest_id: string;
  table_id: string;
  is_locked: boolean;
}

export interface PlanStatistics {
  total_guests_considered: number;
  assigned_guests: number;
  unassigned_guests: number;
  total_capacity: number;
  available_seats: number;
  families_total: number;
  families_kept_together: number;
  families_split: number;
  warm_required_satisfied: number;
  warm_required_total: number;
  warm_preferred_satisfied: number;
  warm_preferred_total: number;
  wheelchair_satisfied: number;
  wheelchair_total: number;
  conflicts_violated: number;
  mandatory_violations: number;
  guests_moved: number;
  tables_affected: number;
  moved_guest_ids?: string[];
  newly_assigned_guest_ids?: string[];
  removed_guest_ids?: string[];
}

export interface SeatingPlan {
  wedding_id: string;
  plan_id: string;
  plan_version: number;
  input_data_version: number;
  solver_status: string;
  optimization_score: number | null;
  created_at: string;
  computation_time: number;
  statistics: PlanStatistics;
  diagnostics: string[];
  publication_status: 'proposed' | 'published' | 'archived';
  assignments: SeatingAssignment[];
}

export interface CurrentSeating {
  wedding_id: string;
  data_version: number;
  published_plan: SeatingPlan | null;
  proposed_plan: SeatingPlan | null;
}

export interface OptimizationJob {
  wedding_id: string;
  job_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  solver_status: string | null;
  plan_id: string | null;
  execution_arn: string | null;
  error_message: string | null;
  diagnostics: string[];
  created_at: string;
  completed_at: string | null;
}

export interface ActivityLog {
  wedding_id: string;
  activity_id: string;
  activity_type: string;
  description: string;
  timestamp: string;
}

export interface ChecklistItem {
  key: string;
  label: string;
  completed: boolean;
  detail: string;
}

export interface DashboardData {
  wedding_id: string;
  total_invited_guests: number;
  confirmed_rsvps: number;
  pending_rsvps: number;
  declined_rsvps: number;
  assigned_guests: number;
  unassigned_confirmed_guests: number;
  total_tables: number;
  total_seating_capacity: number;
  available_seats: number;
  elderly_guests: number;
  wheelchair_requirements: number;
  warm_seating_required: number;
  active_conflicts: number;
  accessible_tables_count: number;
  accessible_wheelchair_capacity: number;
  warm_tables_count: number;
  warm_seating_capacity: number;
  constraint_summary: Record<string, any>;
  recent_activity: ActivityLog[];
  readiness_checklist: ChecklistItem[];
}

// ---- Guest Website Types ----
export interface GuestFamilyMemberSummary {
  guest_id: string;
  full_name: string;
  rsvp_status: RSVPStatus;
  assigned_table_id: string | null;
  assigned_table_name: string | null;
}

export interface GuestPortalProfile {
  wedding_id: string;
  wedding_name: string;
  bride_name: string;
  groom_name: string;
  event_date: string;
  venue_name: string;
  welcome_message: string;
  rsvp_deadline: string;
  guest_id: string;
  full_name: string;
  family_name: string;
  rsvp_status: RSVPStatus;
  party_limit: number;
  allow_family_view: boolean;
  family_members: GuestFamilyMemberSummary[];
}

export interface GuestPortalSeating {
  wedding_id: string;
  wedding_name: string;
  bride_name: string;
  groom_name: string;
  event_date: string;
  venue_name: string;
  guest_id: string;
  full_name: string;
  rsvp_status: string;
  assigned_table_id: string | null;
  assigned_table_name: string | null;
  assigned_zone: string | null;
  plan_published: boolean;
  family_assignments: GuestFamilyMemberSummary[];
  tables: VenueTable[];
  venue_decor: Record<string, any>;
}
