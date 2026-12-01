-- LIFEBLOCK Learning Extension Additive PostgreSQL Migration

-- 1. Learning Programs
CREATE TABLE IF NOT EXISTS learning_programs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  total_core_hours integer NOT NULL DEFAULT 520,
  weekly_core_hours integer NOT NULL DEFAULT 20,
  curriculum_version text NOT NULL DEFAULT 'v1',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'COMPLETED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_programs_user
  ON learning_programs (user_id);

-- 2. Planned Learning Sessions
CREATE TABLE IF NOT EXISTS planned_learning_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  program_id uuid NOT NULL REFERENCES learning_programs(id) ON DELETE CASCADE,
  activity_id text NOT NULL,
  planned_date date NOT NULL,
  planned_start_time text NULL,
  planned_end_time text NULL,
  planned_minutes integer NOT NULL CHECK (planned_minutes > 0),
  status text NOT NULL DEFAULT 'NOT_STARTED',
  original_planned_date date NOT NULL,
  is_manually_rescheduled boolean NOT NULL DEFAULT false,
  reschedule_reason text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, activity_id, original_planned_date)
);

CREATE INDEX IF NOT EXISTS idx_planned_learning_user_date
  ON planned_learning_sessions (user_id, planned_date);

-- 3. Learning Progress
CREATE TABLE IF NOT EXISTS learning_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id text NOT NULL,
  status text NOT NULL DEFAULT 'NOT_STARTED',
  completed_at timestamptz NULL,
  completion_notes text NULL,
  evidence_url text NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, activity_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_progress_user_activity
  ON learning_progress (user_id, activity_id);

-- 4. Learning Session Links (associates LearningActivity with existing TrackingSession)
CREATE TABLE IF NOT EXISTS learning_session_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  planned_session_id text NOT NULL,
  activity_id text NOT NULL,
  existing_tracking_session_id uuid NOT NULL REFERENCES tracking_sessions(id) ON DELETE CASCADE,
  linked_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, existing_tracking_session_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_links_user_activity
  ON learning_session_links (user_id, activity_id);

-- 5. Learning Notes
CREATE TABLE IF NOT EXISTS learning_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_id text NOT NULL,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_learning_notes_user_activity
  ON learning_notes (user_id, activity_id);

-- 6. Optional Stretch Sessions (excluded from 520h core)
CREATE TABLE IF NOT EXISTS optional_stretch_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  program_id uuid NOT NULL REFERENCES learning_programs(id) ON DELETE CASCADE,
  activity_id text NULL,
  planned_date date NOT NULL,
  planned_minutes integer NOT NULL DEFAULT 0,
  actual_minutes integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'NOT_STARTED',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 7. Row Level Security
ALTER TABLE learning_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE planned_learning_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_session_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE optional_stretch_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own learning_programs" ON learning_programs
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own planned_learning_sessions" ON planned_learning_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own learning_progress" ON learning_progress
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own learning_session_links" ON learning_session_links
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own learning_notes" ON learning_notes
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own optional_stretch_sessions" ON optional_stretch_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 8. Explicit Grants for authenticated role
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
  public.learning_programs,
  public.planned_learning_sessions,
  public.learning_progress,
  public.learning_session_links,
  public.learning_notes,
  public.optional_stretch_sessions
TO authenticated;
