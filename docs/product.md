# LIFEBLOCK — Product Requirements Document

## 1. Product Vision

LIFEBLOCK is a personal **lifetime time ledger** — not a conventional Pomodoro timer.

Every day is represented as a chronological sequence of rectangular time blocks. The application records how much time the user **actually** spends focusing and walking across their entire life. Planned blocks provide structure; actual tracking sessions provide the truth.

### Target Platforms
- **Web browsers** (desktop and mobile responsive PWA/SPA, hosted on GitHub Pages)
- **Android phones** (Capacitor-wrapped application)
- **Android home-screen widget** (native Kotlin + Jetpack Glance compact widget)

All platforms synchronize the same personal ledger data across devices via Supabase, operating local-first so the user never loses tracked time offline.

---

## 2. Confirmed Product Decisions (V1 Constraints)

- **Tracking mode:** `MANUAL` only.
- **Android widget:** `COMPACT` layout only (no complex multi-row timeline widget).
- **Tracking categories:** `FOCUS` and `WALK` only. No additional categories or custom-category management in V1.
- **Lunch:** Fixed scheduling exclusion, not a tracked category.
- **No automation:** Never automatically mark a block complete. Never automatically start the next block.
- **No mortality/death-date projection:** Lifetime screen shows accumulated historical totals and heatmaps only.

---

## 3. Dynamic Daily Schedule Generation

All schedule parameters are configurable per user (and via weekday/weekend templates). Blocks are **always generated dynamically** from configuration—never hardcoded.

### Default Daily Schedule
| Parameter | Default Value |
|---|---|
| Day Start | `10:30` (10:30 AM) |
| Day End | `19:30` (7:30 PM) |
| Focus Block Duration | `15` minutes |
| Walk Block Duration | `2` minutes |
| Lunch Exclusion | `14:30` – `15:30` (2:30 PM – 3:30 PM) |
| Timezone | User's IANA timezone (e.g. `Asia/Kolkata`, `America/New_York`) |

### Default Schedule Math Verification
- Total window: `10:30` to `19:30` = **540 minutes** (9 hours).
- Lunch exclusion: `14:30` to `15:30` = **60 minutes**.
- Available tracking window: `480` minutes.
- Cycle length: `15m FOCUS + 2m WALK = 17 minutes`.
- **Morning segment** (`10:30` – `14:30`, 240 min): `floor(240 / 17) = 14` cycles (`238` min) → 14 `FOCUS` + 14 `WALK` blocks ending at `14:28`, leaving **2 minutes** of unallocated buffer before lunch.
- **Afternoon segment** (`15:30` – `19:30`, 240 min): `floor(240 / 17) = 14` cycles (`238` min) → 14 `FOCUS` + 14 `WALK` blocks ending at `19:28`, leaving **2 minutes** of unallocated buffer before day end.
- **Totals:** **28** `FOCUS` blocks, **28** `WALK` blocks, **4 minutes** remaining buffer.

### Generation Rules
1. Split the `[DayStart, DayEnd]` interval by the `[LunchStart, LunchEnd]` exclusion (if lunch overlaps the day window).
2. Within each contiguous available segment, alternate `FOCUS` and `WALK` blocks starting with `FOCUS`.
3. Only emit a block if its full configured duration fits within the remaining segment before lunch or day end (or handle partial trailing gaps as unscheduled buffer).
4. Lunch is rendered on the timeline as a non-trackable exclusion block.

---

## 4. Schedule vs. Actual Tracking

LIFEBLOCK strictly separates **Planned Blocks** from **Actual Sessions**:

- **Planned Block (`DailyBlock`)**:
  - `plannedStartAt` (UTC), `plannedEndAt` (UTC), `category` (`FOCUS` | `WALK`), `status` (`pending` | `active` | `completed` | `skipped` | `interrupted`).
- **Actual Session (`TrackingSession`)**:
  - `actualStartAt` (UTC), `actualEndAt` (UTC, nullable while active), `actualDurationSeconds`, `blockId` (nullable if ad-hoc or linked to planned block), `category`, `status` (`active` | `completed` | `interrupted`).

### Concrete Example
1. A planned 15-minute `FOCUS` block is scheduled for `10:30 AM – 10:45 AM`.
2. User taps **Start** at `10:30 AM`. `actualStartAt = 10:30 AM`.
3. User gets absorbed in work and taps **Complete** at `10:52 AM`. `actualEndAt = 10:52 AM`.
4. Recorded values:
   - Planned duration: `15 minutes`
   - Actual duration: `22 minutes` (`1320 seconds`)
5. Analytics use **22 minutes** (actual duration).
6. The next planned block (`10:45 AM – 10:47 AM WALK`) remains `pending` until the user manually starts or skips it.

---

## 5. Manual Tracking State Machine & Rules

### Supported Actions
- **Start**: Begin tracking a planned block (or resume/start next).
- **Complete**: Finish the active session, computing `actualDurationSeconds = actualEndAt - actualStartAt`.
- **Skip**: Mark a pending planned block as `skipped` (contributes `0` actual duration).
- **Interrupt**: End the active session early as `interrupted`, recording elapsed actual duration up to the interruption timestamp.
- **Resume**: Start a new session linked to an interrupted block (or continue tracking) — creates/updates session cleanly without losing the interrupted record.
- **Edit historical session**: Adjust `actualStartAt`, `actualEndAt`, `category`, or `status` on past records with immediate recalculation and sync queueing.

### 12 Invariant Rules
1. **Single active session:** At most one `active` tracking session per user across all devices.
2. **Conflict guard:** Starting a new block requires resolving (completing or interrupting) any currently active session first.
3. **Start timestamp:** Starting a block records `actualStartAt = now()`.
4. **End timestamp:** Completing or interrupting a session records `actualEndAt = now()`.
5. **Timestamp-derived duration:** `actualDurationSeconds` is always derived from `actualEndAt - actualStartAt`.
6. **No auto-complete:** A session never completes automatically when its planned end time passes.
7. **No auto-start:** Completing or skipping a block never starts the next block automatically.
8. **Zero-duration skips:** Skipped blocks have `0` actual duration and do not create completed `TrackingSession` time.
9. **Separate interrupted tracking:** Interrupted sessions are tracked and counted separately from completed sessions.
10. **Pending default:** Unstarted blocks remain `pending` (`unstarted`).
11. **Crash/reload recovery:** Reloading the browser or restarting the app immediately restores the active session from local persistence (`IndexedDB`) with live elapsed timer.
12. **Immediate persistence:** Every manual action persists to local storage immediately before any network sync.

When no session is active, Today and the Android widget highlight the **next pending planned block**.

---

## 6. Screens & Functional Scope

### 6.1 Today
- Current date and live clock (tabular numerals).
- Daily progress summary: Focused duration, Walking duration, Completed blocks, Remaining planned blocks.
- Active session banner (when tracking) with live elapsed time + **Complete** and **Interrupt** actions.
- Next planned block card (when idle) with **Start** and **Skip** actions.
- Chronological timeline of all planned blocks, lunch exclusion, buffer, and actual sessions.
- Inline/modal editing for historical sessions on Today.

### 6.2 Dashboard
- Period filters: `DAY`, `WEEK`, `MONTH`, `YEAR`.
- Metrics: Actual focused hours, Actual walking minutes, Completed focus blocks, Completed walking blocks, Interrupted sessions, Skipped blocks, Completion percentage (`completed planned blocks / total scheduled blocks`), Consistency trends.
- Charts (Recharts): Focus time, Walking time, Daily comparison, Weekly comparison, Monthly heatmap, Annual trends.
- Drill-down: Clicking a date/bar navigates to that date in History/Timeline.

### 6.3 History
- Calendar navigation to browse any past date.
- View daily planned timeline alongside actual sessions.
- Edit historical session start/end times or status.

### 6.4 Lifetime
- Total tracked days.
- Lifetime focus hours.
- Lifetime walking hours.
- Total completed blocks.
- Lifetime calendar heatmap.
- Explicitly **no** predicted death date or life-expectancy countdown.

### 6.5 Settings
- Daily start/end time, Focus duration, Walking duration, Lunch interval.
- Weekday / Weekend schedule templates.
- Timezone selector (IANA).
- Daily Focus target & Daily Walking target.
- Notification preferences (reminder preferences only; never auto-start/auto-stop).
- JSON Data Export / Import.
- Sync status indicator & manual sync trigger.
- Explicitly **no** custom-category management in V1.

---

## 7. Android Compact Widget

Built natively with **Kotlin + Jetpack Glance**:
- Displays: `LIFEBLOCK` label, current/next category (`FOCUS` / `WALK`), elapsed time (when active) or scheduled interval (when idle), primary action button (**Start** or **Complete**), and today's Focus & Walk totals.
- Reads from locally cached data shared with the Capacitor app.
- Executes **Start** / **Complete** via native Glance `ActionCallback`, updates local cache immediately, refreshes widget UI, and queues sync for when connectivity is available.
- Periodically refreshes elapsed display while a session is active.
- Tapping the widget body opens the **Today** screen.
