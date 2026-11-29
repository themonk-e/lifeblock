# LIFEBLOCK — Technical Architecture

## 1. High-Level Architecture

LIFEBLOCK is a **local-first, cross-platform time ledger** with a single shared domain engine in TypeScript, local IndexedDB persistence via Dexie, cloud synchronization via Supabase, and a native Android shell + Glance widget via Capacitor.

```
┌─────────────────────────────────────────────────────────────────┐
│                        UI & Platform Layer                      │
│  Web / Capacitor WebView (React + TS + Tailwind + Recharts)     │
│  Android Home Widget (Kotlin + Jetpack Glance)                  │
└───────────────────────────────┬─────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────┐
│                   Shared Tracking Engine (TS)                   │
│  Schedule Generator │ State Machine │ Analytics │ Timezone Utils│
└───────────────────────────────┬─────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────┐
│                    Local-First Persistence                      │
│  Dexie (IndexedDB) + Sync Outbox Queue + Native Widget Bridge   │
└───────────────────────────────┬─────────────────────────────────┘
                                │
┌───────────────────────────────▼─────────────────────────────────┐
│                      Cloud Sync (Supabase)                      │
│  Supabase Auth │ PostgreSQL + RLS │ Atomic Active-Session RPC   │
└─────────────────────────────────────────────────────────────────┘
```

---

## 2. Frontend Stack

- **React 18+ & TypeScript** (strict mode)
- **Vite** (fast builds, configured with relative/repo base path for GitHub Pages and `./` for Capacitor)
- **Tailwind CSS** (neo-brutalist design tokens in `tailwind.config`)
- **Lucide React** (crisp 2px stroke icons)
- **Recharts** (flat bar charts, comparisons, trends)
- **Vitest** (unit & integration tests for the shared tracking engine, schedule generator, timezone boundaries, analytics, and Dexie persistence)

---

## 3. Shared Tracking Engine (`src/core/`)

All business rules live in pure, framework-agnostic TypeScript modules under `src/core/`:
- `schedule.ts`: Dynamic schedule generation from `UserSettings` / `ScheduleTemplate`, lunch exclusion splitting, buffer calculation, and local-date-to-UTC interval mapping.
- `tracker.ts`: Pure state transition functions (`startBlock`, `completeSession`, `interruptSession`, `skipBlock`, `resumeBlock`, `editSession`) enforcing all 12 manual tracking rules.
- `analytics.ts`: Aggregates `TrackingSession` and `DailyBlock` records into Day, Week, Month, Year, and Lifetime metrics grouped by user timezone.
- `timezone.ts`: UTC ↔ IANA local date/time conversion using `Intl.DateTimeFormat` (no heavy moment/dayjs bloat unless needed).

**Key rule:** Neither the React UI nor the Android widget implements separate tracking logic. The React app calls `src/core/` directly; the Android widget performs minimal cached state transitions (`Start` / `Complete`) matching the exact same state contract and writes them to the shared local bridge for the app to reconcile and sync.

---

## 4. Local-First Persistence & Offline Recovery

- **Dexie (IndexedDB)** stores:
  - `userSettings`
  - `scheduleTemplates`
  - `dailyBlocks`
  - `trackingSessions`
  - `syncQueue` (ordered outbox of local mutations: `upsert` / `rpc_start` / `rpc_complete` / `rpc_interrupt`)
- **Immediate writes**: Every user action writes to Dexie inside a transaction *before* returning UI feedback.
- **Reload recovery**: On app boot, `tracker` queries `trackingSessions` where `status === 'active'`. If found, the active session and live elapsed timer resume immediately from `actualStartAt`.
- **Offline operation**: All screens (Today, Dashboard, History, Lifetime, Settings) read exclusively from IndexedDB. Network loss never blocks tracking or loses completed sessions.

---

## 5. Cloud Synchronization & Conflict Resolution

### Supabase Setup
- **Supabase Auth**: Email/password or magic-link authentication; anonymous/local-only mode also works seamlessly until the user signs in, at which point local records are claimed under their `user_id` and synced.
- **Row Level Security (RLS)**: Every table enforces `auth.uid() = user_id`.

### Atomic Single-Active-Session Enforcement
To enforce **at most one active session per user across all devices**, we use:
1. A PostgreSQL partial unique index:
   `CREATE UNIQUE INDEX idx_one_active_session_per_user ON tracking_sessions (user_id) WHERE status = 'active';`
2. A PostgreSQL RPC (`start_tracking_session`) that atomically checks for an existing active session on the server and either rejects with a conflict payload (returning the active session so the UI can prompt the user to resolve it) or inserts the new active session.

### Conflict Detection (Historical Edits)
- Every mutable record carries `updated_at` (UTC) and `device_id`.
- When pushing a historical edit from `syncQueue`, the sync engine compares the local `base_updated_at` against the server's `updated_at`.
- If the server record was modified more recently by another device, **do not silently overwrite**. Surface the conflict in Settings/Sync UI so the user can choose local vs. remote.

---

## 6. Android & Jetpack Glance Widget Architecture

- **Capacitor** wraps the Vite production build (`dist/`) into an Android project (`android/`).
- **Widget Data Bridge**:
  - A lightweight custom Capacitor plugin (`WidgetBridgePlugin.kt`) writes a compact JSON snapshot (`widget_state.json` in `SharedPreferences`) whenever the web app starts, completes, interrupts, skips, or loads Today's schedule.
  - When the user taps **Start** or **Complete** on the Jetpack Glance home-screen widget:
    1. A Glance `ActionCallback` reads `SharedPreferences`, records the exact UTC timestamp (`Instant.now()`), updates the cached widget snapshot (status, `actualStartAt` / `actualEndAt`, today's totals), and queues a pending action in `SharedPreferences` (`pending_widget_actions`).
    2. It immediately calls `LifeBlockWidget().updateAll(context)` so the widget refreshes instantly.
    3. A periodic `WorkManager` / Glance update refreshes elapsed time while a session is active.
    4. When the Capacitor app opens (or resumes), `WidgetBridgePlugin` drains `pending_widget_actions` into the shared TypeScript tracking engine, persists to Dexie, and triggers Supabase sync.
- **Deep linking**: Tapping the widget body launches `MainActivity` with route `/today`.

---

## 7. Deployment

- **Web**: GitHub Actions workflow builds the Vite app and deploys `dist/` to **GitHub Pages** on push to `main`.
- **Android**: `npx cap sync android` updates the native Android project; APK/AAB built via Gradle.
