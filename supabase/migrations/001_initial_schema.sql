-- LIFEBLOCK Initial PostgreSQL Schema & RLS Migration

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User Settings
CREATE TABLE IF NOT EXISTS user_settings (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  start_time text NOT NULL DEFAULT '10:30',
  end_time text NOT NULL DEFAULT '19:30',
  focus_duration_minutes integer NOT NULL DEFAULT 15 CHECK (focus_duration_minutes > 0),
  walk_duration_minutes integer NOT NULL DEFAULT 2 CHECK (walk_duration_minutes > 0),
  lunch_start text NOT NULL DEFAULT '14:30',
  lunch_end text NOT NULL DEFAULT '15:30',
  timezone text NOT NULL DEFAULT 'UTC',
  daily_focus_target integer NOT NULL DEFAULT 420,
  daily_movement_target integer NOT NULL DEFAULT 56,
  notifications_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Schedule Templates
CREATE TABLE IF NOT EXISTS schedule_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  configuration jsonb NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_schedule_templates_user
  ON schedule_templates (user_id);

-- 3. Daily Planned Blocks
CREATE TABLE IF NOT EXISTS daily_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  planned_start_at timestamptz NOT NULL,
  planned_end_at timestamptz NOT NULL,
  category text NOT NULL CHECK (category IN ('FOCUS', 'WALK')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'skipped', 'interrupted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_blocks_user_start
  ON daily_blocks (user_id, planned_start_at);

-- 4. Actual Tracking Sessions
CREATE TABLE IF NOT EXISTS tracking_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  block_id uuid NULL REFERENCES daily_blocks(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('FOCUS', 'WALK')),
  actual_start_at timestamptz NOT NULL,
  actual_end_at timestamptz NULL,
  actual_duration_seconds integer NOT NULL DEFAULT 0 CHECK (actual_duration_seconds >= 0),
  status text NOT NULL CHECK (status IN ('active', 'completed', 'interrupted')),
  device_id text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tracking_sessions_user_start
  ON tracking_sessions (user_id, actual_start_at);

-- Atomic single-active-session constraint per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_active_session_per_user
  ON tracking_sessions (user_id)
  WHERE status = 'active';

-- 5. Row Level Security
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE schedule_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracking_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own settings" ON user_settings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own templates" ON schedule_templates
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own blocks" ON daily_blocks
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users manage own sessions" ON tracking_sessions
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 5b. Grant API role permissions (needed if auto-grant was unchecked on project creation)
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE user_settings, schedule_templates, daily_blocks, tracking_sessions TO authenticated;

-- 6. Atomic Server-Side Start RPC
CREATE OR REPLACE FUNCTION start_tracking_session(
  p_session_id uuid,
  p_block_id uuid,
  p_category text,
  p_actual_start_at timestamptz,
  p_device_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_existing tracking_sessions%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO v_existing
  FROM tracking_sessions
  WHERE user_id = v_user_id AND status = 'active'
  LIMIT 1;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'conflict', true,
      'active_session', to_jsonb(v_existing)
    );
  END IF;

  INSERT INTO tracking_sessions (
    id, user_id, block_id, category, actual_start_at, actual_duration_seconds, status, device_id, updated_at
  ) VALUES (
    p_session_id, v_user_id, p_block_id, p_category, p_actual_start_at, 0, 'active', p_device_id, now()
  );

  IF p_block_id IS NOT NULL THEN
    UPDATE daily_blocks SET status = 'active', updated_at = now()
    WHERE id = p_block_id AND user_id = v_user_id;
  END IF;

  RETURN jsonb_build_object('ok', true, 'conflict', false);
END;
$$;
