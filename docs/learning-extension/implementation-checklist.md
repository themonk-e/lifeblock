# LIFEBLOCK Learning Extension — Implementation Checklist

**Target Branch:** `feature/learning-roadmap`

- [ ] **Phase 0 — Baseline & Branching**
  - [x] Inspect repository, Dexie v1, Supabase `001_initial_schema.sql`, `syncEngine.ts`, `useLedger.ts`.
  - [x] Validate `LIFEBLOCK_Hour_Reconciled_Curriculum.xlsx` (520h, 26w, 182d).
  - [x] Run baseline `npm test` (4 files, 9 tests) and `npm run build`.
  - [ ] Create `feature/learning-roadmap` branch from `main`.

- [ ] **Phase 1 — Curriculum Ingestion**
  - [ ] Generate `src/features/learning/data/curriculum-v1.json` from `LIFEBLOCK_Hour_Reconciled_Curriculum.xlsx`.
  - [ ] Implement `learning.validation.ts` and `curriculum.test.ts` asserting 100h AI course, 160h AI practical, 57h SD course, 203h SD practical, 20h/week × 26w = 520h, 182 days (`2026-12-01`–`2027-05-31`), and 156h optional stretch excluded.

- [ ] **Phase 2 — Domain & Database**
  - [ ] Add `learning.types.ts` (controlled enums: `COURSE`, `CODING`, `EXPERIMENT`, `PROJECT`, `SYSTEM_DESIGN`, `REVISION`, `MOCK_INTERVIEW`, `DOCUMENTATION`; tracks `APPLIED_AI`, `SYSTEM_DESIGN`; statuses `NOT_STARTED`..`RESCHEDULED`).
  - [ ] Add Dexie `.version(2)` migration in `src/db/database.ts` preserving all v1 stores.
  - [ ] Add `learningRepository.ts` with transactional Dexie writes + `syncQueue` outbox entries.
  - [ ] Add `supabase/migrations/002_learning_extension.sql` with RLS + `GRANT`s.
  - [ ] Add `learningMigration.test.ts` verifying v1 → v2 upgrade with pre-existing v1 data intact.

- [ ] **Phase 3 — Planning Engine**
  - [ ] Implement deterministic, idempotent `learningPlanner.ts` (daily schedule generation, missed-after-day-end marking, carry-forward, manual reschedule with reason & `originalPlannedDate`, future-only regeneration).
  - [ ] Add `learningPlanner.test.ts` covering timezone boundaries and idempotency.

- [ ] **Phase 4 — UI (Learning & Curriculum)**
  - [ ] Add `Learning` and `Curriculum` tabs to `src/App.tsx` (desktop sidebar + responsive mobile nav).
  - [ ] Build `LearningPage.tsx` (programme header, AI/SD track cards, today's learning schedule, next activity, backlog).
  - [ ] Build `CurriculumPage.tsx` (Programme → Track → Week → Day → Activity hierarchy, filters, Educative links).
  - [ ] Build `LearningActivityDetail.tsx` (instructions, evidence, notes, explicit completion, reschedule, skip).

- [ ] **Phase 5 — Existing Timer Integration**
  - [ ] Wire `Start Focus` to existing `useLedger.startBlock(null, 'FOCUS')`.
  - [ ] Handle active-session conflict prompt (continue current vs. switch).
  - [ ] Create/unlink/reassign `LearningSessionLink` and derive actual time from `TrackingSession`.
  - [ ] Verify no double-counting in `learningTimeLink.test.ts`.

- [ ] **Phase 6 — Synchronization**
  - [ ] Extend `syncEngine.ts` (`pushQueueItem` + `pullLatestFromServer`) for learning tables with `updated_at` conflict detection.
  - [ ] Verify offline completion, notes, rescheduling, and idempotent sync.

- [ ] **Phase 7 — Learning Analytics**
  - [ ] Implement `learningAnalyticsService.ts` and `LearningAnalyticsPanel.tsx` (planned vs actual course/practical hours, AI & SD completion %, weekly %, backlog hours, optional stretch hours excluded from 520h).

- [ ] **Phase 8 — Final QA**
  - [ ] Run full `npm test`, `tsc -b`, `vite build`, and regression checks on Today, Dashboard, History, Lifetime, Settings, and PWA `sw.js` cache bump.
