# Blood IDM — UI Specification (phase PB)

**Scope.** The glassmorphism desktop frontend: WebView2 shell + static HTML/CSS/JS, anime.js for motion, no
framework. Screens, item states, design tokens, motion, interaction/accessibility, and performance budget for
Gate PG (`AGENT.md:117-120`).

**Clean-room.** Every screen, layout, icon, label and token in this spec is original. The RE evidence notes are
used only for *behaviour* facts (what a user can do, what states exist). No layout, artwork, name or string from
Internet Download Manager is reproduced (`AGENT.md:22-29`). Traceability citations use the form
`file:line` against this repository.

**Inputs read for this spec:** `AGENT.md`, `ui/assets/LOGO.md`, and all notes in `docs/rea-evidence/`
(`ui-behavior.md`, `queue-and-state.md`, `engine-segmentation.md`, `protocols-and-media.md`,
`browser-integration.md`).

---

## 1. Runtime and code shape

1. **Shell.** A thin WebView2 host window loads `ui/index.html` with a strict CSP
   (`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:`; API origin allowed only in
   `connect-src`). The shell injects the local API endpoint + session token as a config object; it does no
   rendering. All window chrome, menus and dialogs are HTML.
2. **Frontend stack.** Vanilla HTML + CSS + ES modules. One vendored dependency: anime.js, pinned in
   `ui/vendor/anime.min.js` (no CDN — app is offline; no build step required). No framework, no bundler, no
   runtime package manager.
3. **Assets.** Use `ui/assets/logo.svg`, `logo-wordmark.svg`, `favicon.svg` exactly as supplied (native aspect
   ratio, clear space 25% of height, `LOGO.md:118-133`). Below 280 px lockup width use the mark alone
   (`LOGO.md:130`); the 232 px sidebar therefore shows `logo.svg` at 32 px + an HTML text label.
4. **Data ownership.** The engine is authoritative. The UI keeps a read model keyed by item id and sends
   commands; it never computes progress, ETA or queue order locally except for display formatting. Transport
   and message schemas are defined in `engine-spec.md` / `FRD.md`; the UI touches them only through
   `js/api.js`.
5. **Suggested file map** (smallest that works):

```
ui/
  index.html
  styles/tokens.css      # §5 variables only
  styles/app.css         # layout, components, screen styles, reduced-motion rules
  js/app.js              # boot, routing, shell
  js/api.js              # local API adapter + reconnect
  js/store.js            # item/queue/settings read model, rAF batching
  js/render.js           # keyed DOM updates, formatters
  js/motion.js           # single gate for all anime.js calls (§6)
  js/keys.js             # keyboard map + roving focus (§7)
  vendor/anime.min.js
  assets/…               # existing logos
```

**Icons.** Original inline SVG glyphs, 24 px grid, 1.75 px stroke, `currentColor`; every icon-only control
has `aria-label` and a tooltip.

---

## 2. Shell layout and screens

**Window.** Default 1280×800, min 960×600. Regions: left sidebar (232 px) with brand, 6 screen links and an
engine-status footer; top bar (56 px) with the screen title, a search field filtering the current screen, and
the primary **Add URL** button; a scrolling main region. Below 1100 px the inspector becomes an overlay drawer.
Drag-and-drop of a URL onto the window opens the Add URL dialog prefilled (`ui-behavior.md:38`).

**Navigation links:** Dashboard, Active, Completed, Categories, Scheduler, Settings. Active shows a count
badge of downloading + queued items. Each screen is a route hash (`#/dashboard`, `#/active`, …).

### 2.1 Dashboard

- KPI cards: Active (count), Total speed now, Queued (count), Completed (count), and — only when a traffic
  quota is enabled — Today's traffic against the quota as a progress bar
  (`ui-behavior.md:67`; `queue-and-state.md:93-97`).
- **Speed graph**: aggregate speed over the last 60 s, 1 Hz samples, adaptive units (B/s → MB/s → GB/s),
  drawn once on entry then updated in place (§6 M6).
- **Active preview**: up to 5 downloading items, each with name, mini progress bar and pause/resume button;
  a "View all" link goes to Active.
- Quick actions: **Add URL**, **Pause all**, **Resume all**, **Stop all** (`ui-behavior.md:45`).
- Empty state (no items ever): welcome card with Add URL and "drop links here" hint.

### 2.2 Active / Queue

- **List** (semantic table): columns Name (+ state badge), Category, Progress, Speed, ETA, Queue. Sortable by
  activating a column heading with a visible sort indicator (`ui-behavior.md:21`). Filter chips: All /
  Downloading / Queued / Paused / Error; queue filter; text filter from the top bar (`ui-behavior.md:26`).
- **Row**: current state (§3), progress bar, `downloaded of total · %`, formatted rate, ETA (`—` when
  unknown), queue name. Actions enabled/disabled follow the selection (`ui-behavior.md:27,113`).
- **Inspector** (right pane, opens on row activate / double-click, `ui-behavior.md:39`): name, URL with copy
  button, save path, description, category; per-item speed cap in KB/s with an "enabled" toggle and a "keep
  after pause/resume" toggle (`ui-behavior.md:57`); per-segment list — colored start / downloaded / pending
  ranges and a small per-segment bar (`ui-behavior.md:55`); if the server refused ranges, an inline notice that
  the file will restart from the beginning (`ui-behavior.md:49`); actions per state (§3).
- **Queues bar**: list of queues (built-in Download queue, Sync queue, plus user queues, `queue-and-state.md:40-43`),
  each showing item count, concurrency 1–10 (`ui-behavior.md:66`, `queue-and-state.md:68-72`), Start / Stop,
  and a reorderable list of its queued items (drag handle or Alt+↑/↓; `queue-and-state.md:54-56`). "Remove from
  queue" keeps the item in the main list (`queue-and-state.md:57-60`).
- **Add URL dialog** (also opened by Ctrl+N / drop): multiline URL box — one URL per line is a batch add;
  optional username/password; category select with "New category…"; save folder + Browse; description; radio
  Start now / Add to queue; Cancel / Add buttons (`ui-behavior.md:32-35`). While adding, the engine validates
  and returns either the created items or a duplicate conflict. Duplicate dialog: **Save as numbered copy** /
  **Overwrite existing file** / **Resume existing item**, plus a "Remember this choice" checkbox
  (`ui-behavior.md:36`). Validation errors appear inline under the URL box.

### 2.3 Completed

- Sortable/searchable table: Name, Category, Size, Completed at, Folder (`ui-behavior.md:23`).
- Per-row actions: **Open file**, **Open folder** (reveal), **Re-download**, **Properties** (same inspector
  layout), **Remove from list**. Remove dialog has a checkbox "Also delete the file from disk" (unchecked by
  default); incomplete-item removal is a plain confirmation (`ui-behavior.md:47`).
- Bulk **Delete all completed** with a count confirmation (`ui-behavior.md:47`).
- Completion feedback: a toast with Open / Open folder actions (behavioural equivalent of a completion
  summary, `ui-behavior.md:59`).
- Empty state: "Nothing completed yet" + Add URL.

### 2.4 Categories

- Table of categories: name, extension mask, save folder, "Remember last path" switch, optional site-only
  allow list (wildcard tags), item count. Built-in defaults are seeded by the engine: Archives, Documents,
  Audio, Programs, Video (`queue-and-state.md:20-25`).
- Add / Edit opens an inline drawer or dialog with: Name (required), Extensions (comma-separated, e.g.
  `.zip,.rar`, stored as the engine mask), Folder (required, absolute path + Browse), Remember last path
  switch, Site-only switch + wildcard list (`queue-and-state.md:26-37`, `ui-behavior.md:24`).
- Delete asks for confirmation and states that downloaded files are not deleted (`queue-and-state.md:30-33`).

### 2.5 Scheduler

- Queue cards, one per queue: **Start now / Stop** buttons; **Concurrency** 1–10; **Leave queue when
  complete** toggle (completed items leave a normal queue, `ui-behavior.md:64`); schedule section with:
  enabled switch, Start at (HH:MM), Stop at (HH:MM — may be earlier than Start, meaning next day; the engine
  defaults are 23:00/07:30, `queue-and-state.md:80-85`), weekday toggles Mon–Sun, optional one-time date,
  repeat-every N minutes (blank = off), retry cap (blank/0 = unlimited), and a computed "Next start" line
  (`ui-behavior.md:63`, `queue-and-state.md:86-92`).
- **Traffic quota** card (global): enabled switch, "Stop after N MB per H hours", "Warn before stopping"
  switch (`ui-behavior.md:67`, `queue-and-state.md:93-97`).
- **Completion actions** per queue: open a file (path picker), exit app, shut down, hang up
  (`queue-and-state.md:74-75`). Stop-queued actions are skipped for manual stops — stated in a footnote.
- "New queue" / "Delete queue" (confirm; delete removes the queue, not its downloads —
  `queue-and-state.md:57-60`).
- Enforcement is engine-side; this screen only edits settings and issues Start/Stop.

### 2.6 Settings

Sectioned page (section nav on the left of the content). Each control saves immediately on change; a
"Saved" inline tick confirms, and a failed save rolls the control back with an error toast.

| Section | Fields | Evidence |
|---|---|---|
| Downloads | Default save folder, temp folder, default connections (1–32, default 8), default speed cap KB/s (0 = off), duplicate-address default (Ask / Copy / Overwrite / Resume), clipboard monitoring switch, "Start downloads automatically after Add" switch | `ui-behavior.md:71-78`; `queue-and-state.md:76-79`, `133-137`; `ui-behavior.md:57` |
| Network | Proxy mode (Direct / System / PAC URL / Manual), address + port + credentials (shown for Manual/PAC), bypass list, per-server connection overrides (wildcard host + max connections) | `ui-behavior.md:73-74`; `queue-and-state.md:76-79` |
| Browser capture | Capture enabled toggle, auto-capture file-type list, site exclusion wildcard list, integration status indicator | `ui-behavior.md:72,78` |
| Appearance | Reduce motion (Follow Windows / Always on), glass intensity (Normal / Solid) | §6, §8 |
| About | Version, license (Apache-2.0, `AGENT.md:126`), logo wordmark on a dark glass surface (`LOGO.md:138-152`) | — |

---

## 3. Download item states

Canonical UI states (the five required by the FRD) mapped to the engine vocabulary observed as
stopped, downloading, complete, error, connecting/waiting, rebuilding (`ui-behavior.md:43-44`,
`queue-and-state.md:150-152`).

| UI state | Engine detail shown as sub-label | Badge glyph + text | Progress bar | Row actions | Notes |
|---|---|---|---|---|---|
| **queued** | "Waiting for queue slot" / "Stopped" | clock + "Queued" | static: retained bytes or 0 | Start, Remove, Move to queue, Properties | also covers stopped/queued after pause-all or stop (`ui-behavior.md:45`) |
| **downloading** | "Connecting", "Receiving", "Rebuilding parts" | arrow + "Downloading" | animated fill + shimmer; `aria-valuetext` updated 1 Hz | Pause, Stop, Properties | connecting/waiting/rebuilding are sub-labels, not separate outcomes (`ui-behavior.md:43`) |
| **paused** | "Paused" | pause bars + "Paused" | static: retained bytes | Resume, Stop, Properties | partial data kept; pause ≠ stop (`ui-behavior.md:109-110`) |
| **complete** | "Complete" | check + "Complete" | 100%, no shimmer | Open file, Open folder, Re-download, Properties, Remove | leaves a download queue (`ui-behavior.md:64`) |
| **error** | engine error message (truncated, full in inspector) | warning + "Error" | static: retained bytes | Retry, Properties, Remove | retry re-enters downloading (`ui-behavior.md:43`, `queue-and-state.md:120-127`) |

**Rules.** State is always shown with glyph + text, never color alone. Progress track is fixed-width and the
fill uses `transform: scaleX(var(--p))` with `transform-origin: left center`. `aria-valuenow` is an integer
0–100; unknown total shows an indeterminate bar with `aria-valuetext="size unknown"`.

Valid UI transitions (engine-driven; UI only renders): queued→downloading, downloading→paused,
paused→downloading, downloading→complete, downloading→error, error→downloading, downloading/paused/error→queued,
complete→downloading (re-download). Any state→removed (after confirm).

---

## 4. Loading, empty, error and offline states

Every screen implements all four. Skeletons appear only if the first response takes > 150 ms, and the
container carries `aria-busy="true"`. Skeletons are static blocks (no shimmer when reduced motion).

| Screen | Loading | Empty | Error (API call failed) | Offline (stream lost) |
|---|---|---|---|---|
| Dashboard | 5 skeleton cards + skeleton graph | welcome card, Add URL | inline panel + Retry | banner, KPI values dimmed with "last updated hh:mm:ss" |
| Active | 6 skeleton rows | "No active downloads" + Add URL | inline panel + Retry | banner; controls disabled until reconnect |
| Completed | 5 skeleton rows | "Nothing completed yet" + Add URL | inline panel + Retry | banner, cached rows marked stale |
| Categories | 4 skeleton rows | "No categories" + Restore defaults | inline panel + Retry | banner, editing disabled |
| Scheduler | 2 skeleton queue cards | "No queues" + New queue | inline panel + Retry | banner, Start/Stop disabled |
| Settings | skeleton fields | n/a | inline panel + Retry | banner, fields read-only |

**Offline banner** (all screens, sticky under top bar): "Engine disconnected — retrying in N s", with a
manual Retry button; reconnect attempts back off 1→10 s. The banner is `role="status"`; it disappears on
reconnect and a toast confirms "Reconnected". Action failures (e.g. pause rejected) show an error toast with
the engine message and keep the previous row state. Destructive actions show a busy state on the confirming
button but never block the UI.

---

## 5. Design tokens (CSS variables)

All tokens live in `styles/tokens.css` under `:root`. Colors come from the logo palette
(`ui/assets/LOGO.md:40-54`); nothing is shifted toward orange/pink (`LOGO.md:58-60`).

### 5.1 Color and glass

```css
:root {
  /* Brand palette — ui/assets/LOGO.md §2 */
  --crimson-700: #C1121F;
  --crimson-500: #E5383B;
  --crimson-300: #FF6B6E;
  --rose-200:    #FFB3B5;
  --blush-100:   #FFD9DA;
  --mist-200:    #F0CFD2;
  --white:       #FFFFFF;
  --ink-900:     #07080C;
  --ink-800:     #101218;
  --ink-700:     #1C1E29;
  --wine-900:    #0A070C;
  --wine-800:    #1E0D13;

  /* App background and glass surfaces */
  --bg-app: radial-gradient(120% 90% at 12% 0%, #1E0D13 0%, transparent 55%), var(--ink-900);
  --glass-panel:   rgba(16, 18, 24, 0.62);   /* sidebar, top bar, dialogs, inspector */
  --glass-card:    rgba(28, 30, 41, 0.55);   /* cards — no backdrop blur on rows/cards */
  --glass-hover:   rgba(255, 255, 255, 0.06);
  --glass-pressed: rgba(255, 255, 255, 0.10);
  --glass-solid:   #14161E;                  /* no-blur / reduced-transparency fallback */
  --glass-scrim:   rgba(11, 12, 16, 0.80);   /* modal scrim, LOGO.md:145 */

  /* Borders, sheen, blur */
  --border-1: rgba(255, 255, 255, 0.14);
  --border-2: rgba(255, 255, 255, 0.26);
  --border-rim: linear-gradient(135deg,
                  rgba(255,255,255,0.38), rgba(255,255,255,0.07) 45%, rgba(255,255,255,0.16));
  --sheen-top: inset 0 1px 0 rgba(255, 255, 255, 0.18);
  --blur-panel: 24px;
  --blur-overlay: 32px;
  --saturate-glass: 140%;

  /* Text */
  --text-1: #FFFFFF;
  --text-2: #F0CFD2;   /* Mist */
  --text-3: #A7AAB8;   /* muted metadata */
  --text-on-accent: #FFFFFF;
  --text-on-accent-dark: #07080C;

  /* State colors (text + icon on glass; see contrast table) */
  --state-queued:      #8CCBFF;
  --state-downloading: #FF6B6E;
  --state-paused:      #FFD166;
  --state-complete:    #4CD995;
  --state-error:       #FF8A8C;
  --accent: var(--crimson-500);
  --accent-strong: var(--crimson-700);

  /* Focus */
  --focus-ring: #FFD9DA;
  --focus-width: 2px;
  --focus-offset: 2px;
}
```

**Glass recipe.** Surfaces = `background: var(--glass-*)` + `border: 1px solid var(--border-1)` +
`box-shadow: var(--sheen-top), var(--shadow-1)`; a pseudo-element rim uses `--border-rim` as a 1 px
gradient border. `backdrop-filter: blur(var(--blur-*)) saturate(var(--saturate-glass))` is applied **only** to
the sidebar, the top bar and the currently open overlay (dialog / inspector drawer) — never to list rows,
table cells or dashboard cards (§8). `@supports not (backdrop-filter: blur(1px))` and
`prefers-reduced-transparency: reduce` fall back to `--glass-solid`.

**Radius, shadow, blur, spacing, layout:**

```css
:root {
  --radius-xs: 6px; --radius-sm: 10px; --radius-md: 14px;
  --radius-lg: 20px; --radius-xl: 28px; --radius-pill: 999px;

  --shadow-1: 0 2px 10px rgba(0, 0, 0, 0.35);
  --shadow-2: 0 12px 32px rgba(0, 0, 0, 0.45);
  --shadow-glow: 0 0 22px rgba(229, 56, 59, 0.28);

  --space-1: 4px;  --space-2: 8px;  --space-3: 12px; --space-4: 16px;
  --space-5: 24px; --space-6: 32px; --space-7: 48px;

  --sidebar-w: 232px; --topbar-h: 56px; --row-h: 56px;
  --control-h: 36px;  --icon-btn: 32px;
  --z-sticky: 10; --z-menu: 100; --z-dialog: 200; --z-toast: 300;
}
```

### 5.2 Typography

```css
:root {
  --font-ui: "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
  --font-display: "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif;
  --font-mono: "Cascadia Mono", Consolas, ui-monospace, monospace;

  --text-xs:   0.75rem;   /* 12/16  badges, captions (tracking .04em when uppercase) */
  --text-sm:   0.8125rem; /* 13/18  dense table numbers */
  --text-base: 0.875rem;  /* 14/22  body, table text */
  --text-md:   1rem;      /* 16/24  inputs, emphasized body */
  --text-lg:   1.125rem;  /* 18/24  section titles */
  --text-xl:   1.375rem;  /* 22/28  panel titles */
  --text-2xl:  1.75rem;   /* 28/34  page titles */
  --text-3xl:  2.25rem;   /* 36/42  KPI values */

  --weight-regular: 400; --weight-semibold: 600; --weight-bold: 700;
  --leading-tight: 1.2; --leading-body: 1.5;
}
```

Rules: rem units so Windows text scaling (200%) works; sizes are UI text (no fluid clamp); all rates, sizes,
percentages, ETA and clock values use `font-variant-numeric: tabular-nums` and a fixed `min-width` so updates
never reflow; URLs and paths use `--font-mono` and truncate with ellipsis + full value in `title` and the
inspector.

### 5.3 Contrast verification (WCAG 2.2 AA)

Ratios computed with the WCAG relative-luminance formula during this spec's authoring (see §9 check C1).
Surfaces tested against `--ink-700` (#1C1E29), the lightest glass composite, and `--ink-800` (#101218).

| Foreground | Background | Ratio | Requirement | Use |
|---|---|---|---|---|
| `--text-1` #FFFFFF | #1C1E29 | 16.57:1 | ≥4.5 | primary text |
| `--text-2` #F0CFD2 | #1C1E29 | 11.49:1 | ≥4.5 | secondary text |
| `--text-3` #A7AAB8 | #1C1E29 | 7.17:1 | ≥4.5 | metadata |
| `--state-queued` #8CCBFF | #1C1E29 / #101218 | 9.55 / 10.79 | ≥4.5 | badge text |
| `--state-downloading` #FF6B6E | #1C1E29 / #101218 | 5.98 / 6.76 | ≥4.5 | badge text, accent labels |
| `--state-paused` #FFD166 | #1C1E29 | 11.49:1 | ≥4.5 | badge text |
| `--state-complete` #4CD995 | #1C1E29 / #101218 | 9.21 / 10.40 | ≥4.5 | badge text |
| `--state-error` #FF8A8C | #1C1E29 / #101218 | 7.31 / 8.26 | ≥4.5 | badge text |
| #FFFFFF | `--crimson-700` #C1121F | 6.22:1 | ≥4.5 | primary button |
| #07080C | `--crimson-500` #E5383B | 4.73:1 | ≥4.5 | pressed state / dark-on-accent |
| #FFFFFF | `--crimson-500` #E5383B | 4.23:1 | **fails AA normal text** | only ≥18.66 px bold or ≥24 px, or non-text |
| `--focus-ring` #FFD9DA | #1C1E29 / #07080C | 12.78 / 15.43 | ≥3:1 | focus ring |
| #07080C | `--crimson-300` #FF6B6E | 7.23:1 | ≥4.5 | chips / highlights with dark text |

Rule: `--crimson-500` as a fill never carries white body text; primary buttons use `--crimson-700` with
`--text-on-accent`. `--crimson-300` is a highlight only (`LOGO.md:59`).

---

## 6. Motion specification

Principles: motion explains state change, never decorates idle UI; only `transform` and `opacity` are
animated; one accent (crimson glow) per moment; durations short enough to stay out of the way.

### 6.1 Tokens

```css
:root {
  --dur-press: 90ms; --dur-fast: 160ms; --dur-base: 180ms;
  --dur-enter: 240ms; --dur-draw: 400ms; --dur-shimmer: 1400ms; --dur-pulse: 2400ms;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --ease-in: cubic-bezier(0.4, 0, 1, 1);
  --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1);
}
```

### 6.2 Motion catalog

anime.js handles discrete/state animations; continuous or looping effects that can run on the compositor
use CSS animations. All anime.js calls go through `js/motion.js` (`motion.run(el, spec)`).

| ID | Motion | Trigger | Animated properties | Engine | Duration / easing |
|---|---|---|---|---|---|
| M1 | Screen enter | route change | content `opacity 0→1`, `translateY 8px→0`; up to 6 child sections stagger 20 ms | anime.js | 180 ms `--ease-out` |
| M2 | Panel / drawer / dialog | open / close | `opacity 0→1`, `scale 0.98→1` (dialog) or `translateX 12px→0` (drawer); exit reverse | anime.js | enter 240 ms `--ease-out`; exit 160 ms `--ease-in` |
| M3 | Row enter / remove | item added / removed | `opacity`, `translateY 4px→0`; list update is in place (no height animation) | anime.js | 160 ms `--ease-out` |
| M4 | Progress shimmer | state = downloading | bar `::after` gradient sweep `translateX(-100%→200%)`, linear infinite | CSS animation | 1400 ms linear |
| M5 | Progress fill | progress event | `--p` on fill → `transform: scaleX(var(--p))`; CSS `transition: transform 240ms linear` | CSS | 240 ms linear |
| M6 | Speed graph draw | Dashboard enter / graph first shows | SVG line `stroke-dashoffset: len→0` (400 ms `--ease-out`); area fill `opacity 0→1` (300 ms); later updates paint points only | anime.js once, then plain SVG updates | 400 ms |
| M7 | Button press / hover | pointer | press `scale 0.97`; hover border + `--shadow-glow` fade | anime.js (press) / CSS (hover) | 90 ms `--ease-out` / 120 ms |
| M8 | State badge change | item state changes | `scale 1.12→1` + `opacity` | anime.js | 180 ms `--ease-spring` |
| M9 | Switch toggle | toggle | knob `translateX`; track color | CSS | 150 ms `--ease-out` |
| M10 | Toast | notification | enter `opacity 0→1`, `translateY 12px→0`; exit reverse | anime.js | in 240 ms `--ease-out`, out 160 ms `--ease-in`; auto-dismiss 4 s (paused on hover/focus) |
| M11 | KPI count-up | Dashboard first mount | number text 0→value (skip for values > 9999 or unknown) | anime.js | 320 ms `--ease-out` |
| M12 | Logo glow pulse | Dashboard hero, idle only | glow layer `opacity 0.7→1→0.7` alternate, infinite | CSS animation | 2400 ms ease-in-out |
| M13 | Arrow nudge | hover on Add URL / drop zone | arrow `translateY 0→2px→0` once | anime.js | 180 ms `--ease-out` |

`LOGO.md:172` permits gentle glow/sheen pulses and a short arrow nudge; morphing or spinning the logo is
forbidden.

### 6.3 Reduced motion

- Source of truth: `prefers-reduced-motion: reduce` OR the Appearance setting "Reduce motion = Always on"
  (which sets `<html data-motion="reduced">`). CSS:

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 1ms !important; animation-iteration-count: 1 !important;
    transition-duration: 1ms !important; scroll-behavior: auto !important;
  }
}
[data-motion="reduced"] *, [data-motion="reduced"] *::before, [data-motion="reduced"] *::after {
  animation-duration: 1ms !important; animation-iteration-count: 1 !important;
  transition-duration: 1ms !important;
}
```

- `js/motion.js` checks the same condition and, when reduced, sets final values synchronously and returns
  without creating an anime.js instance. Callers never branch on it.
- M4 shimmer, M6 draw (show completed line), M11 count-up, M12 pulse, M13 nudge are disabled entirely under
  reduced motion. Progress fills (M5) and M3/M8 update instantly.
- M4 also pauses when `document.hidden` (CSS `animation-play-state: paused` via a `data-hidden` attribute) to
  avoid background compositing.

---

## 7. Interaction and accessibility

### 7.1 Pointer and context actions

- Single click selects a row; Ctrl+click toggles selection; Shift+click selects a range.
- Double-click or Enter opens the inspector (properties, `ui-behavior.md:39`).
- Right-click on a selected row (Windows) or **Shift+F10 / Menu key** opens the context menu, built from the
  selection: single item → actions of its state (§3) plus "Move to queue…", "Copy URL", "Properties"; multiple
  → Pause, Resume, Stop, Remove, Move to queue (`ui-behavior.md:113`). The menu is `role="menu"`; arrow keys
  move, Enter activates, Esc closes and returns focus to the row. Disabled commands have `aria-disabled="true"`
  with a reason in `title`.
- Sortable column headers are `<button>` inside `<th>`; activating toggles asc/desc and sets `aria-sort`.
- Drag-and-drop: URLs dropped anywhere on the window open Add URL prefilled (`ui-behavior.md:38`); queue
  handles reorder queued items.

### 7.2 Keyboard map

| Scope | Keys | Action |
|---|---|---|
| Global | Tab / Shift+Tab | move focus in DOM order; sidebar → top bar → list → inspector |
| Global | Ctrl+N | open Add URL dialog |
| Global | Ctrl+F or `/` | focus the screen search field |
| Global | Alt+1 … Alt+6 | Dashboard, Active, Completed, Categories, Scheduler, Settings |
| Global | Esc | close top-most dialog / menu / drawer and restore focus |
| Table | ↑ / ↓, Home / End | move row focus (roving `tabindex`, single tab stop per table) |
| Table | Space | toggle row selection |
| Table | Ctrl+A | select all rows in the current view |
| Table | Enter | open inspector for focused row |
| Table | P | pause / resume focused (or selected) items |
| Table | Delete | remove focused (or selected) items, with confirmation |
| Table | Shift+F10 / Menu | open context menu |
| Queue bar | Alt+↑ / Alt+↓ | move focused queued item up / down |
| Dialog | Enter / Esc | submit primary action / cancel |
| Menu | ↑ ↓ Home End, Enter, Esc | navigate, activate, close |

Shortcuts do not fire while focus is in a text input or while a modal is open.

### 7.3 Focus

- `:focus-visible` outline: `2px solid var(--focus-ring)` with `2px` offset (and a `--shadow-glow` only on
  dark controls if needed). Focus outline is never removed. Contrast ≥3:1 (§5.3).
- Roving `tabindex` in tables and menus; exactly one tab stop per widget. After closing a dialog/menu, focus
  returns to the invoking element. When a row is removed, focus moves to the next row or the table container.
- Focused rows that update in place keep DOM identity (keyed by id), so focus is never lost during 4 Hz
  progress updates.
- Icon buttons are 32×32 (`--icon-btn`); inline row action buttons are at least 24×24, meeting WCAG 2.2
  target size.

### 7.4 ARIA and semantics

| Element | Markup |
|---|---|
| Shell | `<nav aria-label="Primary">` with `aria-current="page"` on the active link; `<header>`, `<main>`, `<h1>` per screen |
| Tables | native `<table>`; `<th scope="col" aria-sort="…">`; rows `tabindex="-1"` + `aria-selected`; visible caption (screen name + item count) |
| Progress | `role="progressbar"` `aria-valuemin="0"` `aria-valuemax="100"` `aria-valuenow` `aria-valuetext="42 percent, 420 MB of 1 GB"` `aria-label="<file name>"`; `aria-valuenow` refreshed ≤1 Hz |
| State badge | icon `aria-hidden="true"` + text label; state also in row's `aria-describedby` / accessible name |
| Context menu | `role="menu"`, `role="menuitem"`, `role="menuitemcheckbox"` (speed cap), `role="separator"`, roving focus |
| Dialogs | native `<dialog>` + `aria-labelledby`; destructive confirm names the item count |
| Toggles | `<button role="switch" aria-checked>` or checkbox |
| Speed graph | `<svg role="img" aria-label="Total download speed, last 60 seconds, now 12.4 MB/s">` plus a visually hidden 12-row table (5 s samples) |
| Toasts | container `role="status" aria-live="polite"`; error toasts use `role="alert"` with deduplication |
| Live announcements | one polite live region per screen; batch status changes at most once per 2 s ("2 downloads completed", "1 download failed") — never per progress tick |
| Icons | decorative `aria-hidden="true"`; logo `alt="Blood IDM"`, or `aria-hidden="true"` when adjacent to the heading (`LOGO.md:148-150`) |
| Skip link | visually hidden "Skip to main content" as first focusable element |
| Labels | every input has a visible `<label>`; errors linked with `aria-describedby` and `aria-invalid` |

**Accessibility requirements (Gate PG):** WCAG 2.2 AA contrast (§5.3), full keyboard operation of every
action, visible focus, no color-only information, 200% text scaling with no loss of content (scrolling
allowed), 960×600 minimum layout usable, `forced-colors: active` uses system colors and drops glass/blur,
`prefers-reduced-transparency` uses `--glass-solid`. No keyboard trap; no autoplay; no flashing above 3 Hz.

---

## 8. Performance specification

**Target (Gate PG):** 60 fps while **100 concurrent downloading items** each update at 10 Hz
(`AGENT.md:117-120`).

1. **Ingest + batching.** API progress events update a `Map` in `js/store.js` and mark item ids dirty; one
   `requestAnimationFrame` callback per frame writes the DOM for dirty rows. No DOM writes outside rAF.
2. **Compositor-only progress.** Each row has a fixed-width track (`height: 6px`) and a fill using
   `transform: scaleX(var(--p)); transform-origin: left center;`. JS writes `--p` (0–1) with
   `el.style.setProperty`. No `width`, `height`, `left`, `top`, `margin` or text-size changes per tick.
   No layout reads (`offsetWidth`, `getBoundingClientRect`) in the update path.
3. **Text throttling.** Rate, ETA, downloaded bytes and percentages are re-rendered at most 1 Hz per row (and
   `aria-valuenow` at 1 Hz). Numbers use tabular numerals and fixed/min widths so values do not shift columns.
4. **Offscreen work.** Rows use `content-visibility: auto; contain-intrinsic-size: auto 56px;` and
   `contain: layout paint style`. Updates for rows outside the viewport only write to the store and mark the
   row dirty; the DOM is synced when the row scrolls in (IntersectionObserver or `contentvisibilityautostatechange`).
   The shimmer pseudo-element runs only on visible downloading rows.
5. **Backdrop blur budget.** `backdrop-filter` is limited to the sidebar, the top bar and the currently open
   overlay (dialog / inspector drawer). List rows, table cells and dashboard cards never use `backdrop-filter`
   (their glass look comes from translucent fill + border + sheen). At most 3 blurred surfaces are live at
   once; blur radii are fixed tokens (no animation of blur or filter values).
6. **Speed graph.** One `<svg>` with a fixed 60-sample ring buffer; `polyline.points` and the area `d`
   attribute update at 1 Hz for the aggregate graph and, in the inspector, at 1 Hz for the item. No per-sample
   DOM nodes. Intro draw runs once (M6).
7. **Animation hygiene.** Only `transform` and `opacity` are animated; list changes are keyed (in-place
   patching, no full innerHTML re-render); anime.js instances are created only on discrete events. `will-change`
   is applied only while an animation is active and removed on completion. At most 3 concurrent anime.js
   instances.
8. **Shell cost.** Static assets total ≤ 120 KB excluding `anime.min.js`; no web fonts; no images beyond the
   three SVGs; startup renders the shell and the active screen from cached-state request in one round trip.
9. **Verification (Gate PG).** `playwright test tests/ui` covers the flows and accessibility checks; the
   performance test `tests/ui/perf-100-items.spec.ts` seeds 100 downloading items updated at 10 Hz for 10 s in
   WebView2/Chromium and asserts: ≥95% frames ≤ 16.7 ms over the run, no long task > 50 ms, dropped-frame ratio
   < 5%, DOM node count < 4 000, and no more than 3 elements with a non-none `backdrop-filter` in any viewed
   screen. Axe-core scan in the same run asserts zero serious/critical violations.

---

## 9. Acceptance criteria (Gate PB → PG)

- **AC-UI-1** All six screens exist with the content, fields and actions of §2; every action that the engine
  exposes is reachable by pointer and keyboard.
- **AC-UI-2** All five item states (§3) render distinct glyph + text + progress behavior, and actions are
  enabled per state.
- **AC-UI-3** Every screen implements loading, empty, error and offline states (§4) and exposes them to
  screen readers.
- **AC-UI-4** All colors, spacing, radius, blur, shadow, type and motion values come from §5–§6 CSS variables;
  no hard-coded hex in component CSS.
- **AC-UI-5** Contrast pairs in §5.3 pass WCAG AA; automated axe scan reports zero serious/critical issues;
  check C1 confirms the ratio table.
- **AC-UI-6** Keyboard-only run completes: navigate, add URL, pause/resume, delete with confirm, edit a
  category, start/stop a queue, edit settings — with visible focus at every step.
- **AC-UI-7** Context menu opens by right-click and Shift+F10, exposes only valid actions for the selection,
  and returns focus on Esc.
- **AC-UI-8** With `prefers-reduced-motion: reduce` (and with the Appearance setting), M4, M6 draw, M11,
  M12, M13 do not run and all transitions complete synchronously.
- **AC-UI-9** Performance test (§8.9) passes: 100 items at 10 Hz, ≥95% frames ≤ 16.7 ms, no long task > 50 ms.
- **AC-UI-10** No framework or runtime dependency beyond vendored anime.js; CSP has no `unsafe-inline` /
  `unsafe-eval`; assets are the three original SVGs.
- **AC-UI-11** Logos follow `LOGO.md` clear-space and minimum-size rules; wordmark only on dark glass.
- **AC-UI-12** The UI shows engine-supplied errors verbatim (truncated with full text in inspector/title) and
  never invents success states.

**Check C1 (run before freeze):** a one-off script verifies every foreground/background pair in §5.3 with
the WCAG relative-luminance formula (backgrounds #1C1E29, #101218, #07080C, #C1121F, #E5383B) and asserts
the stated thresholds (4.5:1 text, 3:1 focus/UI) and that #FFFFFF on #E5383B is flagged as large-text-only.

---

## 10. Traceability and non-goals

| UI area | Behaviour source |
|---|---|
| Item list, sorting, selection-dependent commands, search/filter | `ui-behavior.md:20-27,113` |
| Add URL, batch, duplicate handling, drag-drop | `ui-behavior.md:31-40` |
| Item states, status detail, actions, delete, properties, resume notice | `ui-behavior.md:43-49`, `queue-and-state.md:100-110` |
| Per-segment progress, speed cap | `ui-behavior.md:53-57`, `engine-segmentation.md:16-111` (segment model, server range refusal) |
| Completion feedback | `ui-behavior.md:59` |
| Queues, ordering, concurrency, Start/Stop | `ui-behavior.md:62-66`, `queue-and-state.md:40-75` |
| Scheduler fields, traffic quota | `ui-behavior.md:63,67`, `queue-and-state.md:80-97` |
| Categories (defaults, mask, folder, site list, remember path) | `queue-and-state.md:20-37`, `ui-behavior.md:24` |
| Settings areas (downloads, network/proxy, browser capture, clipboard) | `ui-behavior.md:71-81`, `queue-and-state.md:76-79,133-137` |
| Visual tokens | `ui/assets/LOGO.md:40-60,118-172` |
| Gate PG requirements | `AGENT.md:117-120` |

**Non-goals for v1 UI:** column show/hide/reorder/width persistence (fixed six columns, sortable only);
Site Grabber wizard; tip-of-the-day, update and registration dialogs; dial-up/VPN and sound settings;
in-page video panel (extension surfaces — `browser-integration.md:89-95,138`); tray menu and
minimised-progress window (shell, not HTML); light theme.

**Open questions for the engine/spec owners (resolved at PG kickoff):** exact local API transport and event
envelope names (engine-spec/FRD); whether the engine returns duplicate-conflict codes or the UI must detect
them; exact category mask syntax accepted by the engine; whether the engine or UI formats ETA/rate strings
(spec assumes UI formats bytes/seconds provided as numbers).
