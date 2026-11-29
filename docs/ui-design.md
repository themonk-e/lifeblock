# LIFEBLOCK — Neo-Brutalist UI Design System

## 1. Design Philosophy

LIFEBLOCK looks and feels like a **tactile personal time ledger** — crisp, high-contrast, unapologetically rectangular, and free of generic SaaS gradients or soft shadows. Every block of time is a physical-feeling card with thick ink borders and hard-offset shadows.

### Core Principles
- **Rectangular block-based UI**: Time is spatial and geometric.
- **Thick black borders**: `2px` or `3px solid #171717` on all cards, buttons, inputs, and chart containers.
- **Hard-offset shadows**: `4px 4px 0px #171717` (cards), `2px 2px 0px #171717` (buttons/badges). Active/pressed state translates `(2px, 2px)` and reduces shadow.
- **Minimal corner rounding**: `0px` to `2px` (`rounded-none` / `rounded-[2px]`).
- **Flat colors only**: Zero gradients, zero glassmorphism, zero blur backdrops.
- **Bold typography & tabular numerals**: All clocks, durations, counters, and timestamps use `font-variant-numeric: tabular-nums` so ticking timers never jitter horizontally.
- **Mobile-first responsive**: Single-column thumb-friendly layout on phones (`< 768px`) with bottom navigation; multi-column ledger + sticky active-session panel on desktop (`>= 768px`).

---

## 2. Color Palette

| Token | Hex | Usage |
|---|---|---|
| `--bg-canvas` | `#F4F0E6` | Warm paper/ledger background |
| `--fg-ink` | `#171717` | Primary text, borders, hard shadows |
| `--primary` | `#315BFF` | Primary CTAs (Start, Save, active nav, focus highlights) |
| `--focus` | `#B8E5C5` | `FOCUS` blocks, focus metric cards, focus chart series |
| `--walk` | `#FFD35B` | `WALK` blocks, walking metric cards, walk chart series |
| `--break` | `#B9D8FF` | Lunch exclusion, unallocated buffer/gap blocks |
| `--interrupted` | `#F28B72` | `INTERRUPTED` sessions, warnings, destructive/stop actions |
| `--surface` | `#FFFFFF` | Elevated cards, inputs, modals |
| `--muted` | `#E5E0D3` | Skipped blocks, inactive tabs, subtle dividers |

### Accessibility & Contrast
- Text on `#B8E5C5`, `#FFD35B`, `#B9D8FF`, `#F28B72`, `#F4F0E6`, and `#FFFFFF` is always `#171717` (AAA/AA contrast).
- Text on `#315BFF` primary buttons is `#FFFFFF`.

---

## 3. Typography

- **Display / Headings**: Space Grotesk or Inter Bold/Black (`700`–`900`), tight tracking (`-0.02em`), uppercase labels for ledger metadata (`tracking-wider text-xs font-bold uppercase`).
- **Body**: Inter / system-ui (`400`–`600`).
- **Time & Metrics**: JetBrains Mono or `tabular-nums` sans-serif (`font-variant-numeric: tabular-nums`), large hero counters (`text-4xl` to `text-6xl font-black`) for elapsed timer and daily/lifetime totals.

---

## 4. Component Specifications

### 4.1 Rectangular Time Block (`TimeBlockCard`)
- **Structure**: Left category color strip or full tinted background (`#B8E5C5` for `FOCUS`, `#FFD35B` for `WALK`, `#B9D8FF` for `LUNCH`, `#E5E0D3` for `SKIPPED`).
- **Content**:
  - Planned interval (`10:30 – 10:45`) in tabular mono
  - Category badge (`FOCUS` / `WALK` / `LUNCH`)
  - Status pill (`PENDING`, `ACTIVE`, `DONE 22m`, `SKIPPED`, `INTERRUPTED 8m`)
  - Inline action buttons on the active or next pending block (`Start`, `Complete`, `Interrupt`, `Skip`, `Resume`, `Edit`).
- **Active Block**: Thick `3px` border, `#315BFF` accent indicator, live ticking elapsed counter (`MM:SS` or `HH:MM:SS`), elevated `4px 4px 0 #171717` shadow.

### 4.2 Today Sticky Header / Active Controller
- Displays: Current Date, Live Clock, Today's `FOCUS` total, Today's `WALK` total, Completed / Total blocks (`12 / 56`).
- **When idle**: Shows "NEXT UP" card with next pending block + **START** (`#315BFF`) and **SKIP** (`#FFFFFF`) buttons.
- **When active**: Shows "TRACKING NOW" card with category tint, live elapsed timer, **COMPLETE** (`#B8E5C5` or `#315BFF`) and **INTERRUPT** (`#F28B72`) buttons.

### 4.3 Navigation
- **Mobile (`< 768px`)**: Fixed bottom bar with 5 crisp rectangular tabs (`Today`, `Dashboard`, `History`, `Lifetime`, `Settings`) with `2px` top border.
- **Desktop (`>= 768px`)**: Left sidebar (`220px`) with `LIFEBLOCK` wordmark, sync status badge, and vertical navigation.

### 4.4 Charts (Recharts)
- Flat bars with `2px solid #171717` strokes, no rounded bar corners (`radius={0}`), crisp dashed or solid `#171717` gridlines at low opacity, custom neo-brutalist tooltip (`#FFFFFF` background, `2px solid #171717`, `3px 3px 0 #171717` shadow).
- Heatmaps (Monthly & Lifetime): Crisp square cells (`2px` gap, `1px solid #171717` border) scaled across `#FFFFFF` → `#B8E5C5` → `#315BFF` intensity steps.

### 4.5 Android Compact Widget (Jetpack Glance)
- **Container**: `#F4F0E6` background, `2dp` `#171717` border, rectangular corners (`0dp`–`4dp`).
- **Top Row**: `LIFEBLOCK` bold label + Category pill (`FOCUS` `#B8E5C5` / `WALK` `#FFD35B`).
- **Middle Row**:
  - Active: Large tabular elapsed time (`12:34`) + `ACTIVE` tag.
  - Idle: Next block interval (`10:30 - 10:45`) + `NEXT` tag.
- **Bottom Row**: Today's totals (`F: 2h 15m | W: 18m`) + single primary action button (`START` in `#315BFF` or `COMPLETE` in `#B8E5C5`).
- Tap anywhere outside the action button → launches Capacitor app directly to **Today**.
