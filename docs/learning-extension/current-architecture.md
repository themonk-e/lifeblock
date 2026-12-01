# LIFEBLOCK — Current Architecture

## 1. Runtime & Layering

```
index.html
  └── src/main.tsx (registers ./sw.js)
        └── src/App.tsx (TabId state: today | dashboard | history | lifetime | settings)
              └── src/state/useLedger.ts (React state + auto-sync on load/focus/online)
                    ├── src/core/* (pure TS: types, timezone, schedule, tracker, analytics)
                    ├── src/db/repository.ts -> src/db/database.ts (Dexie v1: lifeblock_db)
                    ├── src/sync/syncEngine.ts -> src/sync/supabaseClient.ts
                    └── src/bridge/widgetBridge.ts (Capacitor native bridge; no-op on web)
```

## 2. State Management & Data Flow

- **No external state library**: `useLedger()` in [src/state/useLedger.ts](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/src/state/useLedger.ts) holds `settings`, `templates`, `blocks`, `sessions`, `syncStatus`, `conflicts`, and `errorBanner`.
- **Local-first write path**:
  1. UI calls a `useLedger` action (e.g. `startBlock`, `completeActive`).
  2. `LifeBlockRepository` executes a Dexie `rw` transaction updating `trackingSessions` / `dailyBlocks` and appending a `SyncQueueItem` (`pending`) to `syncQueue`.
  3. `reloadAll()` refreshes React state from IndexedDB and triggers `runSyncCycle(userId)` asynchronously.
- **Auto-sync triggers**: Initial mount, `window` `focus` / `online`, and `document` `visibilitychange` (`visible`).

## 3. Existing Database & Sync Contract

- **IndexedDB (`lifeblock_db` v1)**:
  - `userSettings`, `scheduleTemplates`, `dailyBlocks`, `trackingSessions`, `syncQueue`, `syncMeta`.
- **Supabase (`public` schema)**:
  - `user_settings`, `schedule_templates`, `daily_blocks`, `tracking_sessions` with RLS (`auth.uid() = user_id`), explicit `GRANT`s to `authenticated`, and `start_tracking_session` RPC enforcing at most one `active` session per user via `idx_one_active_session_per_user`.
