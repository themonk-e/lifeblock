# LIFEBLOCK — Database Schema (IndexedDB & PostgreSQL)

All primary keys are **UUID v4** (`uuid`).
All timestamps are stored in **UTC** (`ISO-8601` strings in IndexedDB, `TIMESTAMPTZ` in PostgreSQL).
Calendar date grouping (`YYYY-MM-DD`) is always computed dynamically in the user's configured **local timezone**.

---

## 1. PostgreSQL Schema (Supabase)

### 1.1 `user_settings`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `user_id` | `uuid` | `PK, REFERENCES auth.users(id) ON DELETE CASCADE` | 1:1 with user |
| `start_time` | `text` | `NOT NULL DEFAULT '10:30'` | `HH:mm` 24h |
| `end_time` | `text` | `NOT NULL DEFAULT '19:30'` | `HH:mm` 24h |
| `focus_duration_minutes` | `integer` | `NOT NULL DEFAULT 15 CHECK (focus_duration_minutes > 0)` | |
| `walk_duration_minutes` | `integer` | `NOT NULL DEFAULT 2 CHECK (walk_duration_minutes > 0)` | |
| `lunch_start` | `text` | `NOT NULL DEFAULT '14:30'` | `HH:mm` |
| `lunch_end` | `text` | `NOT NULL DEFAULT '15:30'` | `HH:mm` |
| `timezone` | `text` | `NOT NULL DEFAULT 'UTC'` | IANA timezone |
| `daily_focus_target` | `integer` | `NOT NULL DEFAULT 420` | Minutes |
| `daily_movement_target` | `integer` | `NOT NULL DEFAULT 56` | Minutes |
| `notifications_enabled` | `boolean` | `NOT NULL DEFAULT false` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

### 1.2 `schedule_templates`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | `PK DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | |
| `name` | `text` | `NOT NULL` | e.g. `Weekday`, `Weekend` |
| `configuration` | `jsonb` | `NOT NULL` | `{ startTime, endTime, focusDurationMinutes, walkDurationMinutes, lunchStart, lunchEnd, daysOfWeek[] }` |
| `is_default` | `boolean` | `NOT NULL DEFAULT false` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

### 1.3 `daily_blocks`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | `PK DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | |
| `planned_start_at` | `timestamptz` | `NOT NULL` | UTC |
| `planned_end_at` | `timestamptz` | `NOT NULL` | UTC |
| `category` | `text` | `NOT NULL CHECK (category IN ('FOCUS', 'WALK'))` | |
| `status` | `text` | `NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'completed', 'skipped', 'interrupted'))` | |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

Indexes:
- `idx_daily_blocks_user_start ON daily_blocks (user_id, planned_start_at)`

### 1.4 `tracking_sessions`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `uuid` | `PK DEFAULT gen_random_uuid()` | |
| `user_id` | `uuid` | `NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE` | |
| `block_id` | `uuid` | `NULL REFERENCES daily_blocks(id) ON DELETE SET NULL` | Associated planned block |
| `category` | `text` | `NOT NULL CHECK (category IN ('FOCUS', 'WALK'))` | |
| `actual_start_at` | `timestamptz` | `NOT NULL` | UTC |
| `actual_end_at` | `timestamptz` | `NULL` | `NULL` while `active` |
| `actual_duration_seconds` | `integer` | `NOT NULL DEFAULT 0 CHECK (actual_duration_seconds >= 0)` | Calculated from timestamps |
| `status` | `text` | `NOT NULL CHECK (status IN ('active', 'completed', 'interrupted'))` | |
| `device_id` | `text` | `NOT NULL` | Originating device UUID |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | |

Indexes & Constraints:
- `idx_tracking_sessions_user_start ON tracking_sessions (user_id, actual_start_at)`
- **Atomic single-active-session enforcement**:
  `CREATE UNIQUE INDEX idx_one_active_session_per_user ON tracking_sessions (user_id) WHERE status = 'active';`

---

## 2. Row Level Security (RLS)

Enabled on all 4 tables:
```sql
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own settings" ON user_settings
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
-- Same pattern for schedule_templates, daily_blocks, tracking_sessions
```

---

## 3. Atomic Server-Side RPC (`start_tracking_session`)

```sql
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
```

---

## 4. IndexedDB Schema (Dexie)

Dexie database `lifeblock_db` (supports versioned `.version(n).stores(...)` migrations):

- `userSettings`: `&userId`
- `scheduleTemplates`: `&id, userId, isDefault`
- `dailyBlocks`: `&id, userId, plannedStartAt, status, [userId+plannedStartAt]`
- `trackingSessions`: `&id, userId, blockId, status, actualStartAt, [userId+status], [userId+actualStartAt]`
- `syncQueue`: `++seq, entityType, entityId, operation, createdAt, status`
- `syncMeta`: `&key` (stores `deviceId`, `lastSyncedAt`, `conflicts[]`)
