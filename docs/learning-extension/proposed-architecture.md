# LIFEBLOCK Learning Extension — Proposed Architecture

## 1. Architectural Principle

Add Learning as an **additive, isolated feature module** (`src/features/learning/`) that integrates with the existing `useLedger` / `tracker` / `Dexie` / `syncEngine` pipeline without altering `FOCUS`/`WALK` semantics or replacing existing screens.

---

## 2. Exact Files to Modify vs. Create

### Existing Files to Modify (Minimal, Additive Only)
1. [src/App.tsx](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/src/App.tsx) — Extend `TabId` with `'learning' | 'curriculum'`, add nav items, render `LearningPage` and `CurriculumPage`, and adjust mobile bottom nav layout for 7 items.
2. [src/db/database.ts](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/src/db/database.ts) — Add **Dexie `.version(2)`** with additive learning tables and extend `SyncEntityType` union.
3. [src/sync/syncEngine.ts](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/src/sync/syncEngine.ts) — Extend `pushQueueItem` and `pullLatestFromServer` for learning entities, preserving `activeSyncPromise` lock and `updated_at` conflict detection.
4. [src/state/useLedger.ts](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/src/state/useLedger.ts) — Expose a `startFocusForLearning(activityId, plannedSessionId)` helper (or return the created `TrackingSession` from `startBlock`) so Learning can create a `LearningSessionLink` without duplicating timer logic.
5. [public/sw.js](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/public/sw.js) — Bump `CACHE_NAME` when releasing.

### New Files to Create
- **Curriculum Ingestion & Seed**:
  - `src/features/learning/data/curriculum-v1.json` (generated from `LIFEBLOCK_Hour_Reconciled_Curriculum.xlsx`)
  - `scripts/generate-curriculum.cjs` (offline build/ingestion script; never run in browser)
- **Domain & Engine**:
  - `src/features/learning/domain/learning.types.ts`
  - `src/features/learning/domain/learning.validation.ts`
  - `src/features/learning/domain/learning.calculations.ts`
  - `src/features/learning/services/learningPlanner.ts`
  - `src/features/learning/services/learningTimeService.ts`
  - `src/features/learning/services/learningAnalyticsService.ts`
- **Persistence & Hook**:
  - `src/features/learning/repositories/learningRepository.ts`
  - `src/features/learning/hooks/useLearning.ts`
- **UI Components & Pages (Neo-Brutalist)**:
  - `src/features/learning/pages/LearningPage.tsx`
  - `src/features/learning/pages/CurriculumPage.tsx`
  - `src/features/learning/components/TrackProgressCard.tsx`
  - `src/features/learning/components/LearningActivityCard.tsx`
  - `src/features/learning/components/LearningActivityDetail.tsx`
  - `src/features/learning/components/LearningBacklog.tsx`
  - `src/features/learning/components/LearningAnalyticsPanel.tsx`
- **Database Migration**:
  - `supabase/migrations/002_learning_extension.sql`
- **Tests**:
  - `src/features/learning/tests/curriculum.test.ts`
  - `src/features/learning/tests/learningPlanner.test.ts`
  - `src/features/learning/tests/learningProgress.test.ts`
  - `src/features/learning/tests/learningAnalytics.test.ts`
  - `src/features/learning/tests/learningMigration.test.ts`

---

## 3. Database Migration & Data Preservation

### 3.1 Dexie v1 → v2 (IndexedDB)
- **Preservation guarantee**: Dexie `this.version(2).stores({...})` **repeats all v1 stores verbatim** (`userSettings`, `scheduleTemplates`, `dailyBlocks`, `trackingSessions`, `syncQueue`, `syncMeta`) and only adds new stores:
  - `learningPrograms`: `&id, userId, status`
  - `plannedLearningSessions`: `&id, userId, programId, activityId, plannedDate, status, [userId+plannedDate]`
  - `learningProgress`: `&id, userId, activityId, status, [userId+activityId]`
  - `learningSessionLinks`: `&id, userId, plannedSessionId, activityId, existingTrackingSessionId`
  - `learningNotes`: `&id, userId, activityId`
  - `optionalStretchSessions`: `&id, userId, programId, plannedDate, status`
- Immutable curriculum seed (`tracks`, `modules`, `activities`) is loaded from versioned `curriculum-v1.json` in memory (no need to bloat IndexedDB sync tables with static read-only curriculum rows).

### 3.2 Supabase `002_learning_extension.sql`
- Additive tables only (`learning_programs`, `planned_learning_sessions`, `learning_progress`, `learning_session_links`, `learning_notes`, `optional_stretch_sessions`).
- Unique constraints:
  - `UNIQUE (user_id, activity_id)` on `learning_progress`
  - `UNIQUE (user_id, activity_id, planned_date)` or deterministic UUIDs for idempotent schedule sync
  - `UNIQUE (existing_tracking_session_id, activity_id)` on `learning_session_links`
- RLS enabled on every table (`auth.uid() = user_id`) + explicit `GRANT SELECT, INSERT, UPDATE, DELETE ... TO authenticated`.

---

## 4. Existing Timer Integration

1. Clicking **Start Focus** on a learning activity calls `ledger.startBlock(null, 'FOCUS')` (or if an active session already exists, prompts the user to continue current or interrupt/complete it first — never creating a second active timer).
2. On success, `learningRepository.linkTrackingSession(...)` records a `LearningSessionLink` referencing `trackingSession.id`.
3. Actual learning time is always computed by summing `TrackingSession.actualDurationSeconds` (or live `getElapsedSeconds`) via `LearningSessionLink` — never accumulated separately.
4. Completing the focus timer does **not** auto-complete `LearningProgress`; the user explicitly marks the activity `COMPLETED` or `PARTIALLY_COMPLETED`.
