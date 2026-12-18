export type KpiStatus = 'pending_self' | 'self_submitted' | 'completed';
export type KpiGrade = 'A' | 'B+' | 'B' | 'C' | 'D';
export type KpiQuarter = 'Q1' | 'Q2' | 'Q3' | 'Q4';

export type KpiPeerStrategy =
  | 'balanced_mix'
  | 'same_department_only'
  | 'cross_department_only'
  | 'all_random';

export type KpiPeerRelationshipType =
  | 'same_department'
  | 'cross_department'
  | 'support_partner'
  | 'random';

export interface KpiPeerConfig {
  peers_per_subject: number;
  strategy: KpiPeerStrategy;
  same_dept_count: number;
  cross_dept_count: number;
  prevent_mutual_pair: boolean;
  avoid_previous_cycle: boolean;
  exclude_executives_as_peers: boolean;
  attendance_item_weight: number; // 0..1 (default 0.6)
}

export interface KpiAttendanceSnapshot {
  startDate: string;
  endDate: string;
  presentDays: number;
  elapsedWorkingDays: number;
  lateCount: number;
  absentCount: number;
  leaveCount: number;
  missingCheckoutCount: number;
  earlyLeaveCount: number;
  totalWorkedHours: number;
  expectedWorkedHours: number;
  disciplineScore: number;
  hoursScore: number;
  compositeScore: number; // 0..100
  scale5Score: number; // 0..5
  rank: number | null;
  cohortSize: number;
}

export interface KpiPeerAssignment {
  id: string;
  cycle_id: string;
  evaluation_id: string;
  subject_personnel_id: string;
  reviewer_personnel_id: string;
  relationship_type: KpiPeerRelationshipType;
  status: 'pending' | 'submitted';
  assigned_at: string;
  submitted_at: string | null;
  subject?: {
    id: string;
    name_th: string;
    position_th: string;
    category?: string;
    image_url?: string | null;
  };
  reviewer?: {
    id: string;
    name_th: string;
    position_th: string;
    category?: string;
    image_url?: string | null;
  };
  review?: KpiPeerReview | null;
}

export interface KpiPeerReview {
  id: string;
  assignment_id: string;
  evaluation_id: string;
  scores: Record<string, number>;
  strengths: string | null;
  suggestions: string | null;
  total_score: number;
  created_at: string;
  updated_at: string;
}

export interface KpiPeerSummary {
  peerReviewCount: number;
  minPeerReviews: number;
  isUnlockedForSubject: boolean;
  peerTotalScore: number | null; // 0..100
  questionAverages: Record<string, number>; // 1..5 per peer_1..peer_4
  strengths: string[];
  suggestions: string[];
}

export interface KpiCycle {
  id: string;
  title: string;
  academic_year: string;
  semester: string;
  quarter?: KpiQuarter;
  start_date: string | null;
  end_date: string | null;
  status: 'draft' | 'active' | 'closed';
  supervisor_weight?: number;
  peer_weight?: number;
  peer_enabled?: boolean;
  min_peer_reviews?: number;
  peer_config?: KpiPeerConfig;
  created_at: string;
  updated_at: string;
}

export interface KpiItem {
  id: string;
  code: string;
  title: string;
  description: string;
  max_score: number;
  weight?: number; // item-specific weight in percent (e.g. 5)
  evidence?: string; // evidence source (e.g. แผนการสอน)
  evaluator_role?: string; // primary evaluator reference (e.g. หัวหน้าวิชาการ)
}

export interface KpiSection {
  id: string;
  title: string;
  weight: number; // percentage (e.g. 40)
  items: KpiItem[];
}

export interface KpiTemplate {
  id: string;
  title: string;
  description: string | null;
  target_role: 'teacher' | 'staff' | 'executive' | 'all';
  sections: KpiSection[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface KpiEvaluation {
  id: string;
  cycle_id: string;
  personnel_id: string;
  template_id: string | null;
  status: KpiStatus;

  // Self assessment
  self_scores: Record<string, number>; // { [itemId]: 1-5 }
  self_notes: Record<string, string>; // { [sectionId]: evidence text }
  self_overall_comment: string | null;
  self_total_score: number | null;
  self_submitted_at: string | null;

  // Supervisor assignment & assessment (Supports multiple evaluators)
  assigned_evaluator_id: string | null;
  assigned_evaluator_ids?: string[];
  supervisor_id: string | null;
  supervisor_scores: Record<string, number>; // { [itemId]: 1-5 } (Averaged across all evaluators)
  supervisor_feedback: Record<string, string>; // { [sectionId]: feedback text }
  supervisor_overall_comment: string | null;
  supervisor_strengths: string | null;
  supervisor_improvements: string | null;
  supervisor_total_score: number | null;
  supervisor_submitted_at: string | null;

  // Attendance & Peer Evaluation
  attendance_score?: number | null;
  attendance_snapshot?: KpiAttendanceSnapshot | null;
  peer_total_score?: number | null;
  peer_review_count?: number;
  peer_summary?: KpiPeerSummary | null;

  // Final results
  final_score: number | null;
  final_grade: KpiGrade | null;

  // Anonymous email notification tracking
  email_notified_at: string | null;
  email_notified_status: 'pending' | 'sent' | 'failed';

  created_at: string;
  updated_at: string;

  // Joined personnel details
  personnel?: {
    id: string;
    name_th: string;
    name_en: string;
    position_th: string;
    position_en: string;
    category: string;
    email: string | null;
    image_url: string | null;
    user_id: string | null;
  };

  // Joined cycle details
  cycle?: KpiCycle;

  // Joined template details
  template?: KpiTemplate;

  // Joined assigned evaluator details (legacy single)
  assigned_evaluator?: {
    id: string;
    name_th: string;
    name_en?: string;
    position_th: string;
    category?: string;
    email?: string | null;
    image_url?: string | null;
  };

  // Joined assigned evaluators (multiple)
  assigned_evaluators?: {
    id: string;
    name_th: string;
    name_en?: string;
    position_th: string;
    category?: string;
    email?: string | null;
    image_url?: string | null;
  }[];

  // Individual evaluator reviews
  reviews?: KpiEvaluatorReview[];
}

export interface KpiEvaluatorReview {
  id: string;
  evaluation_id: string;
  evaluator_id: string;
  status: 'draft' | 'submitted';
  scores: Record<string, number>;
  feedback: Record<string, string>;
  overall_comment: string | null;
  strengths: string | null;
  improvements: string | null;
  total_score: number | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  evaluator?: {
    id: string;
    name_th: string;
    name_en?: string;
    position_th: string;
    category?: string;
    email?: string | null;
    image_url?: string | null;
  };
}

export interface SectionScoreSummary {
  sectionId: string;
  sectionTitle: string;
  weight: number;
  selfAvg: number; // average 1-5
  selfScoreWeighted: number; // scaled to weight
  supervisorAvg: number; // average 1-5
  supervisorScoreWeighted: number; // scaled to weight
  gap: number; // supervisorAvg - selfAvg
}

export interface KpiUserContext {
  userId: string | null;
  personnelId: string | null;
  isAdmin: boolean;
  isExecutive: boolean;
  canViewAll: boolean;
}
