# LIFEBLOCK — Implementation Plan

## Repository Structure

```
lifeblock/
├── docs/                        # Product, UI, Architecture, Schema, Plan
├── supabase/
│   └── migrations/              # SQL migrations, RLS, RPCs
├── src/
│   ├── core/                    # Pure TS shared tracking engine (tested by Vitest)
│   │   ├── types.ts
│   │   ├── timezone.ts
│   │   ├── schedule.ts
│   │   ├── tracker.ts
│   │   └── analytics.ts
│   ├── db/                      # Dexie IndexedDB schema, migrations, repositories
│   ├── sync/                    # Supabase client, outbox sync engine, conflict handler
│   ├── bridge/                  # Capacitor widget bridge interface & web no-op fallback
│   ├── components/              # Neo-brutalist UI primitives & layout shell
│   ├── screens/                 # Today, Dashboard, History, Lifetime, Settings
│   └── App.tsx
├── android/                     # Capacitor Android project + Jetpack Glance widget
├── .github/workflows/           # CI test + GitHub Pages deploy
└── package.json
```

---

## Phased Delivery

### Phase 1: Project Scaffold, UI Design System & Today Timeline Shell
- Initialize Vite + React + TypeScript + Tailwind CSS + Lucide + Vitest.
- Configure neo-brutalist tokens (`#F4F0E6`, `#171717`, `#315BFF`, `#B8E5C5`, `#FFD35B`, `#B9D8FF`, `#F28B72`), hard-offset shadows, and `tabular-nums`.
- Build responsive App Shell (mobile bottom nav + desktop sidebar) and reusable `TimeBlockCard`, `Button`, `MetricCard`, and `Modal` primitives.

### Phase 2: Schedule Generation & Manual Tracking Engine
- Implement `src/core/timezone.ts`, `src/core/schedule.ts` (dynamic generation, lunch exclusion, 28/28/4m verification), `src/core/tracker.ts` (12 manual rules, Start/Complete/Skip/Interrupt/Resume/Edit).
- Wire **Today** screen to the real tracking engine with live elapsed timer, next-block highlight, and historical session editing on Today.
- Write comprehensive Vitest unit tests for schedule generation, lunch exclusion, partial blocks, manual state transitions, duplicate start prevention, and duration math.

### Phase 3: Dashboard, History & Lifetime Analytics
- Implement `src/core/analytics.ts` (Day/Week/Month/Year aggregations, completion %, timezone-grouped daily buckets, lifetime totals & heatmap).
- Build **Dashboard** (filters, KPIs, Recharts bar/comparison charts, monthly heatmap, drill-down to History).
- Build **History** (calendar navigation, daily timeline + actual sessions, historical edit modal).
- Build **Lifetime** (total tracked days, lifetime focus/walk hours, completed blocks, lifetime heatmap — no death date).
- Build **Settings** (schedule params, weekday/weekend templates, timezone, targets, JSON export/import).
- Write Vitest tests for analytics calculations and timezone boundary grouping.

### Phase 4: IndexedDB Persistence & Offline Recovery
- Implement Dexie `lifeblock_db` with versioned migrations and repositories.
- Persist all settings, templates, daily blocks, tracking sessions, and `syncQueue` immediately.
- Implement reload/crash recovery for active sessions.
- Write tests for offline persistence and reload recovery.

### Phase 5: Supabase Authentication & Synchronization
- Write Supabase SQL migration (`user_settings`, `schedule_templates`, `daily_blocks`, `tracking_sessions`, RLS policies, partial unique index, `start_tracking_session` RPC).
- Implement Supabase Auth UI in Settings and `src/sync/` outbox processor with conflict detection and cross-device active-session guard.

### Phase 6: Capacitor Android Application
- Initialize Capacitor (`@capacitor/core`, `@capacitor/android`) and configure Android app ID, icons, and deep link `/today`.
- Implement `WidgetBridgePlugin` for Android `SharedPreferences` sync.

### Phase 7: Compact Native Android Widget (Jetpack Glance)
- Implement `LifeBlockWidget` (`GlanceAppWidget`), `LifeBlockWidgetReceiver`, and `ActionCallback` handlers for `Start` and `Complete`.
- Implement periodic refresh while tracking and tap-to-open Today.

### Phase 8: GitHub Pages Deployment & End-to-End Verification
- Add `.github/workflows/deploy.yml` (runs `npm test`, `npm run build`, deploys to GitHub Pages).
- Run full test suite and verify all requirements from Section 13.
