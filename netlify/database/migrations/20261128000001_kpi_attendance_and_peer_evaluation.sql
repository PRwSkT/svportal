-- ============================================================================
-- Migration: 20261128000001_kpi_attendance_and_peer_evaluation.sql
-- Description:
--   1. Extend public.kpi_cycles with supervisor/peer weights & randomizer config.
--   2. Extend public.kpi_evaluations with attendance snapshot & peer summary.
--   3. Create public.kpi_peer_assignments & public.kpi_peer_reviews for
--      anonymous 360-degree peer evaluation.
-- ============================================================================

ALTER TABLE IF EXISTS public.kpi_cycles
  ADD COLUMN IF NOT EXISTS supervisor_weight NUMERIC(5,2) NOT NULL DEFAULT 85,
  ADD COLUMN IF NOT EXISTS peer_weight NUMERIC(5,2) NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS peer_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS min_peer_reviews INTEGER NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS peer_config JSONB NOT NULL DEFAULT '{"peers_per_subject":3,"strategy":"balanced_mix","same_dept_count":2,"cross_dept_count":1,"prevent_mutual_pair":true,"avoid_previous_cycle":true,"exclude_executives_as_peers":true,"attendance_item_weight":0.6}'::jsonb;

ALTER TABLE IF EXISTS public.kpi_evaluations
  ADD COLUMN IF NOT EXISTS attendance_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS attendance_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS peer_total_score NUMERIC(5,2),
  ADD COLUMN IF NOT EXISTS peer_review_count INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.kpi_peer_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id UUID NOT NULL REFERENCES public.kpi_cycles(id) ON DELETE CASCADE,
  evaluation_id UUID NOT NULL REFERENCES public.kpi_evaluations(id) ON DELETE CASCADE,
  subject_personnel_id UUID NOT NULL,
  reviewer_personnel_id UUID NOT NULL,
  relationship_type TEXT NOT NULL DEFAULT 'same_department'
    CHECK (relationship_type IN ('same_department', 'cross_department', 'support_partner', 'random')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'submitted')),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  submitted_at TIMESTAMPTZ,
  CONSTRAINT kpi_peer_assignments_eval_reviewer_key UNIQUE (evaluation_id, reviewer_personnel_id),
  CONSTRAINT kpi_peer_no_self_review_chk CHECK (subject_personnel_id <> reviewer_personnel_id)
);

CREATE INDEX IF NOT EXISTS idx_kpi_peer_assign_cycle
  ON public.kpi_peer_assignments (cycle_id, status);

CREATE INDEX IF NOT EXISTS idx_kpi_peer_assign_reviewer
  ON public.kpi_peer_assignments (reviewer_personnel_id, cycle_id);

CREATE INDEX IF NOT EXISTS idx_kpi_peer_assign_subject
  ON public.kpi_peer_assignments (subject_personnel_id, cycle_id);

CREATE TABLE IF NOT EXISTS public.kpi_peer_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID UNIQUE NOT NULL REFERENCES public.kpi_peer_assignments(id) ON DELETE CASCADE,
  evaluation_id UUID NOT NULL REFERENCES public.kpi_evaluations(id) ON DELETE CASCADE,
  scores JSONB NOT NULL DEFAULT '{}'::jsonb,
  strengths TEXT,
  suggestions TEXT,
  total_score NUMERIC(5,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_kpi_peer_reviews_eval
  ON public.kpi_peer_reviews (evaluation_id);

ALTER TABLE public.kpi_peer_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_peer_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kpi_peer_assign_admin_all" ON public.kpi_peer_assignments;
CREATE POLICY "kpi_peer_assign_admin_all"
  ON public.kpi_peer_assignments FOR ALL TO authenticated
  USING (public.get_user_role() IN ('admin', 'executive'))
  WITH CHECK (public.get_user_role() IN ('admin', 'executive'));

DROP POLICY IF EXISTS "kpi_peer_reviews_admin_read" ON public.kpi_peer_reviews;
CREATE POLICY "kpi_peer_reviews_admin_read"
  ON public.kpi_peer_reviews FOR SELECT TO authenticated
  USING (public.get_user_role() IN ('admin', 'executive'));
