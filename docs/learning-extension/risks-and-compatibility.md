# LIFEBLOCK Learning Extension — Risks & Compatibility

## 1. Identified Conflicts Between Specification and Repository

| Area | Spec Assumption | Actual Repository Reality | Smallest Compatible Resolution |
|---|---|---|---|
| **Routing** | References route-like pages (`LearningPage`, `CurriculumPage`) | [src/App.tsx](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/src/App.tsx) uses local `TabId` state without `react-router-dom`. | Extend `TabId` with `'learning' | 'curriculum'` rather than introducing a router dependency; preserves `base: './'` for GitHub Pages and Capacitor. |
| **Mobile Bottom Nav** | Add `Learning` and `Curriculum` (7 total tabs) | Mobile nav in `App.tsx` is `grid-cols-5` fixed bottom bar. | Update mobile bottom nav to horizontally scrollable `flex overflow-x-auto` or `grid-cols-7` compact tabs with clear active state so all 7 tabs fit touch-friendly on 360px screens. |
| **Curriculum Storage** | Mentions `learningModules` / `learningActivities` Dexie indexes | `curriculum-v1.json` is immutable versioned seed data. | Bundle `curriculum-v1.json` as static ES module data (instant offline load, zero sync bloat) and store only user-owned mutable state (`learningPrograms`, `plannedLearningSessions`, `learningProgress`, `learningSessionLinks`, `learningNotes`, `optionalStretchSessions`) in Dexie + Supabase. |
| **Supabase Permissions** | Assumes `authenticated` can query new tables after RLS | Project has *"Grant API access to new tables automatically"* disabled (caused `42501` earlier). | Explicitly include `GRANT USAGE ON SCHEMA public TO authenticated;` and `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE ... TO authenticated;` in `002_learning_extension.sql`. |
| **`startBlock` Return Value** | Learning needs `TrackingSession.id` to create `LearningSessionLink` | `useLedger.startBlock()` currently returns `Promise<void>`. | Update `startBlock` in `useLedger.ts` to return `Promise<TrackingSession | null>` (non-breaking for existing callers). |
| **PWA Service Worker Cache** | New JS/JSON assets must reach installed PWAs | [public/sw.js](file:///C:/Users/MaheshM/.gemini/antigravity/scratch/lifeblock/public/sw.js) uses `CACHE_NAME = 'lifeblock-shell-v4'`. | Bump `CACHE_NAME` to `'lifeblock-shell-v5'` upon release so installed mobile PWAs purge stale bundles. |

---

## 2. Key Risks & Mitigations

1. **Dexie Migration Data Loss**: If v2 `.stores()` omits a v1 table or changes a primary key, Dexie may fail or drop data. **Mitigation**: Copy v1 store definitions verbatim into `.version(2)` and test with a pre-populated v1 fixture in `learningMigration.test.ts`.
2. **Duplicate Planned Learning Sessions Across Devices**: If Phone and Laptop both generate `PlannedLearningSession` rows offline with random UUIDs, syncing could create duplicates. **Mitigation**: Use deterministic UUIDs (or unique constraint `(user_id, activity_id, planned_date)`) and pull before generating, matching the pattern already used in `useLedger.ts`.
3. **Double-Counting Focus Time**: Linking multiple activities or re-linking could inflate actual hours. **Mitigation**: Enforce 1:1 / unique `(existing_tracking_session_id, activity_id)` in `LearningSessionLink` and always derive actual seconds from `TrackingSession.actualDurationSeconds`.
4. **Optional Stretch Contaminating 520h Core %**: **Mitigation**: Keep optional stretch in `optionalStretchSessions` (separate from `plannedLearningSessions`) and assert `isMandatory === true` in all core percentage calculations.
