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

1. **Shell and document origin.** The engine's loopback listener serves the static frontend on the API
   listener itself: `GET http://127.0.0.1:<port>/ui/…` (no auth, `GET` only, `Cache-Control: no-store`, CSP
   response header on every `.html`; `FR-04`, `engine-spec §6.1`, `UI_PATH_PREFIX "/ui/"`). The thin WebView2
   host window loads `http://127.0.0.1:<port>/ui/index.html` (bare `/ui` or `/ui/` also maps to
   `index.html`); the page's origin is therefore `http://127.0.0.1:<port>` — the same authority as
   `POST /rpc` — so every fetch is same-origin and carries `Origin: http://127.0.0.1:<port>` and
   `Host: 127.0.0.1:<port>`, exactly what the origin guard accepts (`FR-35` AC2). The UI must never be loaded
   from `file://`, `data:`, a virtual host, or a separate UI port/listener: those send `Origin: null` or a
   non-matching origin and get HTTP 403. The CSP is
   `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'`. The
   shell injects the API base URL + session token as a config object and exposes a tiny bridge
   (`window.bloodShell`) for the actions the page cannot do itself: open a file, reveal in folder, Browse path
   picker, and shell-preference get/set (§2.6). It does no rendering; all window chrome, menus and dialogs are
   HTML. Every API call is a same-origin `POST /rpc` with `Content-Type: application/json` and
   `Authorization: Bearer <token>`.
2. **Frontend stack.** Vanilla HTML + CSS + ES modules. One vendored dependency: anime.js, pinned in
   `ui/vendor/anime.min.js` (no CDN — app is offline; no build step required). No framework, no bundler, no
   runtime package manager.
3. **Assets.** Use `ui/assets/logo.svg`, `logo-wordmark.svg`, `favicon.svg` exactly as supplied (native aspect
   ratio, clear space 25% of height, `LOGO.md:118-133`). Below 280 px lockup width use the mark alone
   (`LOGO.md:130`); the 232 px sidebar therefore shows `logo.svg` at 32 px + an HTML text label.
4. **Data and polling.** The engine is authoritative. There is no server-push channel in v1.0 (`FR-37`): the UI
   polls `job.list` at up to 10 Hz, reads `job.details` for the selected item at 1 Hz while the inspector is
   open, and interpolates progress between samples for display. It never computes authoritative progress,
   queue order or state locally, and never shows a state the engine did not report. The UI touches the API
   only through `js/api.js`; schemas and method names are those of `engine-spec §6.5` / `FRD.md`.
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
  quota is enabled — quota usage as a progress bar from `quota.status` (`usedBytes` / `limitBytes`, rolling
  window `limits.quota_window_hours`, `exceeded` state; `ui-behavior.md:67`; `queue-and-state.md:93-97`).
- **Speed graph**: aggregate speed over the last 60 s, 1 Hz samples, adaptive units (B/s → MB/s → GB/s),
  drawn once on entry then updated in place (§6 M6).
- **Active preview**: up to 5 downloading items, each with name, mini progress bar and pause/resume button;
  a "View all" link goes to Active.
- Quick actions: **Add URL**, **Pause all**, **Resume all**, **Stop all** (`ui-behavior.md:45`). These map to
  existing API calls only: Pause all = `job.pause` on every job in `queued`, `connecting` or `downloading`;
  Resume all = `job.resume` on every job in `paused` or `error`; Stop all = `queue.stop` on every active queue
  (its running jobs become `paused`, queues become inactive; an `assembling` job finishes,
  `engine-spec §4.3`).
- Empty state (no items ever): welcome card with Add URL and "drop links here" hint.

### 2.2 Active / Queue

- **List** (semantic table): columns Name (+ state badge), Category, Progress, Speed, ETA, Queue. Sortable by
  activating a column heading with a visible sort indicator (`ui-behavior.md:21`). Filter chips: All /
  Downloading / Queued / Paused / Error; queue filter; text filter from the top bar (`ui-behavior.md:26`).
- **Row**: current state (§3), progress bar, `downloaded of total · %`, formatted rate, ETA (`—` when
  unknown), queue name. Actions enabled/disabled follow the selection (`ui-behavior.md:27,113`).
- **Inspector** (right pane, opens on row activate / double-click, `ui-behavior.md:39`): name, URL with copy
  button, destination path and category, and state details from `job.details` (`destPath`, `category`,
  `queue`, `sizeKnown`, `maxConnections`, `speedCapBps`, `attempts`, timestamps, `segments`); error block when
  state is `error`. Editable: per-item speed cap in KB/s (blank = no cap → `speedCapBps: null`;
  0 is rejected as invalid; 1 KB/s = 1,000 B/s) and max connections (blank = default → `maxConnections: null`),
  both sent together via
  `job.set_limits` (`engine-spec §6.5.3`); a shell-preference switch "Keep speed cap after pause/resume"
  (default on — the engine keeps `speedCapBps` on the job; when off, the UI clears the cap with
  `job.set_limits` when the user pauses that item, `FRD §5 #11`). No free-text editing: URL, folder and
  category are read-only after add (no API exists for them, `FR-29`). Per-segment list — start / downloaded /
  pending ranges and a small per-segment bar from `job.details.segments` (`ui-behavior.md:55`); when the job
  is non-rangeable (single stream) the inspector shows an inline notice that the file will restart from the
  beginning (`ui-behavior.md:49`, `FR-47` AC3) — the UI reads `details.rangeSupport` (the engine's
  `Job.ranges_supported`, `engine-spec §1.4`), which is not yet in `JobDetailsView` (`engine-spec §6.2`,
  `§6.5.3`); see §10 open question 1; actions per state (§3). There is no "description" field —
  the `Job` / `DownloadRequest` model has none (`engine-spec §1.4`, `FRD §5 #8`).
- **Queues bar**: list of queues in engine order (`queue.list`: built-in **Main** id 1, then user queues by id;
  there is no sync queue in v1, `queue-and-state.md:40-43`, `engine-spec §0.5`), each showing item count,
  concurrency 1–10 via `queue.set_concurrency`, Start (`queue.start`) / Stop (`queue.stop`), Delete for user
  queues (confirm; non-terminal/error jobs move to Main, `queue.remove`), and its items in engine list order.
  There is **no drag-reorder control** in v1.0 because the API has no reorder method (`engine-spec §6.5.3`);
  the list shows engine order. "Move to queue…" (`queue.add_job`) moves a `queued` or `paused` item to the
  end of another queue; "Remove from queue" (`queue.remove_job`) moves it back to Main and keeps the item in
  the main list (`queue-and-state.md:57-60`).
- **Add URL dialog** (also opened by Ctrl+N / drop): multiline URL box — one URL per line is a batch add of
  1–200 items (`download.add` for one line, `download.batch` for several; more than 200 → `E_TOO_LARGE`
  shown inline, `engine-spec §6.5.2`); Category select (default "Auto", or a named category, plus "New
  category…" which opens the §2.4 form and selects the result); Queue select (Main + user queues, default
  Main); radio **Start now** (`start: true`) / **Add to queue** (`start: false`); Cancel / Add buttons
  (`ui-behavior.md:32-35`). Results are per line: invalid lines show `code` + `message` inline under the URL
  box and the other lines are still created (`download.batch` per-item semantics, `FR-48`). There is no free
  save-folder, description or username/password field: `DownloadRequest` carries only `url`, `filename`,
  `headers`, `cookies`, `referer`, `category`, `queue`, `start` and URL userinfo is rejected (`FR-05`,
  `engine-spec §6.5.1`); the folder comes from the chosen category and the destination path is shown read-only
  after add. An active duplicate answers `E_DUPLICATE` with `jobId` (`engine-spec §4.3`); the v1.0 duplicate
  dialog shows **three choices plus a "Remember this choice" checkbox**: **Resume existing item**
  (functional in v1.0 — selects the existing job and calls `job.resume` when it is `paused` or `error`;
  nothing is added), **Save as numbered copy** and **Overwrite existing file** (both rendered disabled with
  the pending note `Not enforced yet (engine conflict policy pending)` because no API path adds a second job
  for an active duplicate URL), and **Cancel** (adds nothing); `FR-30`, `FR-48` AC3, `nmh-protocol §6.4`.
  Nothing is sent to the API for the two disabled choices.

### 2.3 Completed

- Sortable/searchable table of terminal jobs: `complete` jobs and `cancelled` jobs (a cancelled record stays
  listed until removed, `FR-15`; badge "Cancelled"). Columns: Name, Category, Size, Completed at, Folder
  (`ui-behavior.md:23`). The extra columns come from `job.details` for the visible rows (Category =
  `details.category`, Folder = `details.destPath`, Completed at = `details.updatedAtS`); `cancelled` rows
  show "—" for size/folder where unknown.
- Per-row actions: **Open file** (`bloodShell.openPath`), **Open folder** (reveal with
  `bloodShell.openPath(path, { reveal: true })`), **Re-download**, **Properties** (same inspector layout),
  **Remove from list**. Re-download maps to a new `download.add` with the same URL (same category and queue,
  `start: true`); it never mutates the completed record (`FRD §5 #9`; `engine-spec §1.5` has no transition
  out of `complete`). If that URL is active, the duplicate dialog (§2.2) appears. Remove (`job.remove`) has
  a checkbox "Also delete the file from disk" → `deleteFile` (unchecked by default, offered only for
  `complete` rows; `ui-behavior.md:47`); for `cancelled` rows it is a plain confirmation (`deleteFile: false`).
  Unfinished items are never removed here; they are cancelled from the Active list (§3).
- Bulk **Delete all completed** (confirm with count; only `complete` rows; "Also delete files" checkbox
  unchecked by default) (`ui-behavior.md:47`).
- Completion feedback: a toast with Open / Open folder actions (behavioural equivalent of a completion
  summary, `ui-behavior.md:59`).
- Empty state: "Nothing completed yet" + Add URL.

### 2.4 Categories

- Table of categories from `category.list`: name, extensions (lowercase, no leading dot, e.g. `zip, rar`),
  folder, site allow list (optional; exact host or `*.suffix`), built-in marker. The engine seeds five
  built-ins — Archives, Documents, Audio, Programs, Video — plus the catch-all **Other** (`queue-and-state.md:20-25`,
  `engine-spec §4.4`). Built-in categories (including Other) have no Edit/Delete controls; only user
  categories can be edited or removed (at most 64 categories total).
- Add / Edit opens an inline drawer or dialog with: Name (1–64 chars, unique), Extensions (comma-separated,
  `zip, rar` → `extensions` array; leading `.` stripped by the UI before sending), Folder (required, absolute
  path; Browse uses the shell picker), Site-only switch + pattern list (`queue-and-state.md:26-37`,
  `ui-behavior.md:24`).
- Delete asks for confirmation and states that downloaded files are not deleted (`queue-and-state.md:30-33`,
  `FR-29`). There is no "remember last path" switch and no item count: `CategoryView` has only `name`,
  `folder`, `extensions`, `sites`, `builtin` (`engine-spec §6.5.1`), and the Add URL dialog has no folder
  field because the category folder is the destination (`FR-29`).

### 2.5 Scheduler

- Queue cards, one per queue (`queue.list`; Main cannot be deleted): **Start** (`queue.start`) / **Stop**
  (`queue.stop`); **Concurrency** 1–10 (`queue.set_concurrency`); schedule section bound to the queue's
  `Schedule` via one `queue.set_schedule` call: `enabledStart` switch, Start at (`startMinute`, HH:MM local),
  Stop at (`stopMinute`, HH:MM — may be earlier than Start, meaning the window crosses midnight; engine
  defaults 23:00 / 07:30, `queue-and-state.md:80-85`), weekday toggles Mon–Sun (`days` bits 0–6), optional
  one-time date (`oneTime`, YYYY-MM-DD; makes the schedule non-periodic), repeat every N minutes
  (`repeatMinutes`: blank/0 = off, else 5–1440), **retry cap** (`retryCap`: blank = `null` = unlimited;
  `0` = no retries — a failing job stays `error` after its first failure; `1`–`1000` = at most N attempts,
  engine retries a failed job only while `attempts < retryCap`, `FR-27`, `engine-spec §4.3.4`), and a
  "Next start" line computed by the UI from the returned `Schedule` (`ui-behavior.md:63`,
  `queue-and-state.md:86-92`). Invalid values are rejected by the engine with `data.field =
  "schedule.<field>"` and shown inline next to that field.
- No "Leave queue when complete" toggle: the engine always removes `complete` and `cancelled` jobs from a
  queue's item list (`engine-spec §4.3.4`, `FRD §5 #3`); a static caption states this.
- **Traffic quota** card (global; `settings.get`/`settings.set` keys `limits.quota_enabled`,
  `limits.quota_megabytes` 0–10,000,000, `limits.quota_window_hours` 1–24): enabled switch, "Stop after N MB
  per H hours" (1 MB = 1,000,000 bytes), and a UI-only "Warn when used reaches 90%" switch (shell preference
  `quotaWarn90`; shows a warning banner when `quota.status.usedBytes ≥ 90%` of `limitBytes`; the engine stops
  jobs at 100%, `ui-behavior.md:67`, `queue-and-state.md:93-97`, `FR-28`).
- **Completion actions** per queue (open a file, exit app, shut down, hang up): shown **disabled** with the
  visible note `Not enforced yet (v1.1)` beside the label and `data-enforcement="pending"` on the wrapper —
  engine/shell support is v1.1 (`FR-49` AC5, `FR-26`).
- "New queue" (`queue.create`) / "Delete queue" (confirm; `queue.remove`; non-terminal and error jobs move to
  Main, never deletes jobs or files — `queue-and-state.md:57-60`, `FR-26`).
- Enforcement is engine-side (`TICK_NS` 30 s; scheduled queues require the engine running, `FR-27`); this
  screen only edits the queue/schedule and issues Start/Stop. Schedule previews use local civil time.

### 2.6 Settings

Sectioned page (section nav on the left of the content). Each control saves immediately on change; a
"Saved" inline tick confirms, and a failed save rolls the control back with an error toast carrying the
engine message. Fields come in three kinds:

- **Engine settings** (table below, "engine key"): read with `settings.get {keys:[…]}` and saved with
  `settings.set {values:{…}}` (atomic per call; `E_INVALID_PARAM` carries `data.field = "values.<key>"`,
  `engine-spec §6.5.2`). The key catalogue is `engine-spec §4.5` (`FR-33`).
- **Shell preferences** (no engine key, shell-only and active in v1.0): stored by the shell through
  `window.bloodShell.getPrefs()` / `setPref(key, value)` in `%LOCALAPPDATA%\BloodIDM\ui-prefs.json`
  (`FR-33`, `FR-49` AC5; shell-owned, version 1 JSON object, atomic write, owner-only DACL; the engine never
  reads it and the frontend never touches the file). They survive restarts and are loaded before first
  render.
- **Pending v1.1 fields** (feature not in v1.0): rendered **disabled**, cannot be edited or saved in v1.0,
  and show the visible note **`Not enforced yet (v1.1)`** beside the label with `data-enforcement="pending"`
  on the control wrapper (`FR-49` AC5).

| Section | Controls | Kind / key |
|---|---|---|
| Downloads | Temp folder (absolute path; Browse via shell picker) | engine `general.temp_dir` |
| Downloads | Default connections (1–16, default 8) | engine `general.max_connections` (`FR-06`; `engine-spec §0.5` `MIN/MAX_CONNECTIONS`) |
| Downloads | Default speed cap KB/s — **blank = off** (sent as `null`); 0 is rejected as invalid; range 1–10⁹ KB/s, 1 KB/s = 1,000 B/s; sent as `speed_cap_bps` = KB/s × 1,000 or `null` | engine `general.speed_cap_bps` (1–10¹² B/s or `null`; the UI never sends 0) |
| Downloads | Duplicate-address default: Ask / Numbered copy / Overwrite / Resume | shell preference `duplicateDefault` (active; used by the duplicate dialog); the two non-resume choices carry the pending note `Not enforced yet (engine conflict policy pending)` (`FR-30`, `FR-49` AC5) |
| Downloads | "Start downloads automatically after Add" (default radio in the Add URL dialog) | shell preference `startAfterAdd` |
| Downloads | "Keep speed cap after pause/resume" (default on; when off the UI clears the cap on pause) | shell preference `keepSpeedCap` (`FRD §5 #11`) |
| Downloads | Default save folder | pending v1.1 field, disabled, note `Not enforced yet (v1.1)` (`FR-49` AC5) |
| Downloads | Clipboard monitoring switch | pending v1.1 field, disabled, note `Not enforced yet (v1.1)` (`FR-49` AC5) |
| Network | Per-server connection overrides: host (exact, case-insensitive) + max connections 1–16, add/remove rows (≤ 256) | engine `network.per_site_caps` (`engine-spec §4.3.6`, `§4.5`) |
| Network | Proxy mode (Direct / System / PAC URL / Manual), address, port, bypass list | pending v1.1 fields, disabled, note `Not enforced yet (v1.1)` (`FR-21`, `FR-49` AC5) |
| Browser capture | Auto-capture file types (lowercase extensions without dot, comma-separated, ≤ 256) | engine `capture.file_types` (extension-visible; consumed by the extension, `engine-spec §4.5`) |
| Browser capture | Site exclusion patterns (`host` or `*.host`, ≤ 256) | engine `capture.excluded_sites` |
| Browser capture | Capture enabled toggle | pending v1.1 field, disabled, note `Not enforced yet (v1.1)` (`FR-49` AC5) |
| Browser capture | Integration status indicator (Connected / Not connected, from the shell) | display-only |
| Appearance | Reduce motion (Follow Windows / Always on); glass intensity (Normal / Solid) | shell preferences `reduceMotion`, `glassIntensity` (enforced by the UI, §6.3, §5.1) |
| About | Version (engine `ping`), license (Apache-2.0, `AGENT.md:126`), logo wordmark on a dark glass surface (`LOGO.md:138-152`) | display-only |

No credentials list exists in v1.0: the credential API is deferred and `download.add` is the only secret
header writer (`FR-55`, `FR-17`). Settings never display or log the API token. Every engine-key range above
is the `engine-spec §4.5` domain; out-of-range input is rejected by the engine and rolled back with its error
message (`FR-49` AC2).

---

## 3. Download item states

The five canonical UI states (the FRD states) map the engine wire states of `FR-15` / `nmh-protocol §7`:
`queued`, `connecting`, `downloading`, `paused`, `assembling`, `complete`, `error`, `cancelled`
(`engine-spec §1.4-1.5`; evidence vocabulary stopped / downloading / complete / error / connecting / rebuilding
at `ui-behavior.md:43-44`).

| UI state | Engine wire state → sub-label | Badge glyph + text | Progress bar | Row actions (API call) | Notes |
|---|---|---|---|---|---|
| **queued** | `queued` → "Waiting for queue slot" (queue active) / "Stopped" (queue inactive) | clock + "Queued" | static: retained bytes or 0 | Start (`queue.start` on the item's queue), Pause (`job.pause`), Cancel (`job.cancel`, confirm), Move to queue… (`queue.add_job`), Properties | Start is a queue action: a job starts on the pump once its queue is active (`FR-26`); there is no per-job start call |
| **downloading** | `connecting` → "Connecting"; `downloading` → "Downloading"; `assembling` → "Finishing parts" | arrow + "Downloading" | animated fill + shimmer; `aria-valuetext` updated 1 Hz | Pause (`job.pause`), Cancel (`job.cancel`, confirm), Properties | Pause and Cancel are disabled and `aria-disabled` while the wire state is `assembling` (`E_STATE`, `engine-spec §1.5`); `assembling` finishes on its own |
| **paused** | `paused` → "Paused" | pause bars + "Paused" | static: retained bytes | Resume (`job.resume`), Cancel (`job.cancel`, confirm), Move to queue… (`queue.add_job`), Properties | partial data kept; Resume puts the job in `queued` (it waits if its queue is inactive, `engine-spec §4.3`) |
| **complete** | `complete` → "Complete" | check + "Complete" | 100%, no shimmer | Open file, Open folder, Re-download, Properties, Remove (`job.remove`) | listed on Completed; Re-download = new `download.add` with the same URL (§2.3) |
| **error** | `error` → the engine `error.message` | warning + "Error" | static: retained bytes | Retry (`job.resume`), Remove (`job.remove`), Properties | Retry resets `attempts` and moves the job to `queued` (`FR-15`); auto-retry stays inside `error` until the 30 s retry time or cap (`FR-26`). Inline row/field text is the first 80 characters of `error.message` + `…` when longer; the inspector and `title` show the full message verbatim (`FR-46` AC4) |
| **cancelled** (`Complete` only) | `cancelled` → "Cancelled" | cross + "Cancelled" | static: 0 | Remove (`job.remove`) | terminal record stays listed until removed (`FR-15`); shown on the Completed screen with badge "Cancelled" |

**"Stop" and "Cancel" wording.** There is no separate item "Stop" action: item-level stop is **Pause**
(`job.pause`, state `paused`, partial data kept) or **Cancel** (`job.cancel`, state `cancelled`, partial data
and `job.bloodpart` deleted, confirmed by a dialog); queue-level stop is `queue.stop` and dashboard "Stop all"
calls `queue.stop` on every active queue (`FRD §5 #10`, §2.1). No action deletes a file except a confirmed
`job.remove` with `deleteFile: true` on a `complete` job.

**Rules.** State is always shown with glyph + text, never color alone. Progress track is fixed-width and the
fill uses `transform: scaleX(var(--p))` with `transform-origin: left center`. `aria-valuenow` is an integer
0–100; unknown total (`bytesTotal: null`) shows an indeterminate bar with `aria-valuetext="size unknown"`.
ETA is computed by the UI only for display when `bytesTotal` is known and `speedBps > 0` (`remaining /
speedBps`), else "—". Actions are enabled only when the engine's source-state rules allow the call
(`nmh-protocol §6.8`, `engine-spec §4.3`); an `E_STATE` answer triggers a refetch and an error toast.

Valid transitions rendered by the UI (engine-driven; UI only displays): `queued`→`connecting`→`downloading`
↔ `assembling`→`complete`; `connecting`/`downloading`→`paused`; `paused`→`queued`; `error`→`queued` (Retry);
any running state→`cancelled` (Cancel); any state→removed (after confirm, terminal or cancelled records only).
Re-download is a new job, not a transition (`FRD §5 #9`).

---

## 4. Loading, empty, error and offline states

Every screen implements all four. Skeletons appear only if the first response takes > 150 ms, and the
container carries `aria-busy="true"`. Skeletons are static blocks (no shimmer when reduced motion).

| Screen | Loading | Empty | Error (API call failed) | Offline (polling fails) |
|---|---|---|---|---|
| Dashboard | 5 skeleton cards + skeleton graph | welcome card, Add URL | inline panel + Retry | banner, KPI values dimmed with "last updated hh:mm:ss" |
| Active | 6 skeleton rows | "No active downloads" + Add URL | inline panel + Retry | banner; controls disabled until reconnect |
| Completed | 5 skeleton rows | "Nothing completed yet" + Add URL | inline panel + Retry | banner, cached rows marked stale |
| Categories | 4 skeleton rows | not reachable — the built-in categories always exist | inline panel + Retry | banner, editing disabled |
| Scheduler | 2 skeleton queue cards | "No queues" (Main is always present, so effectively never) | inline panel + Retry | banner, Start/Stop disabled |
| Settings | skeleton fields | n/a | inline panel + Retry | banner, fields read-only |

**Offline banner** (all screens, sticky under top bar): a poll fails when the request errors, returns HTTP
401/403, or gets no response within 1 s. After **3 consecutive failed polls** (≈ 300 ms–1 s) the banner
appears: "Engine disconnected — retrying in N s", with a manual Retry button; retries back off 1→10 s. The
banner is `role="status"`; it disappears on reconnect and a toast confirms "Reconnected". Action failures
(e.g. pause rejected with `E_STATE`) show an error toast with the engine message and keep the previous row
state. Inline error text in a row or field is the first 80 characters + `…` when longer, with the full
message verbatim in the inspector and `title`; error toasts show up to 300 characters + `…` when longer
(`FR-46` AC4). Destructive actions show a busy state on the confirming button but never block the UI.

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
| M5 | Progress fill | progress sample (each `job.list` poll) | `--p` on fill → `transform: scaleX(var(--p))`; CSS `transition: transform 240ms linear` | CSS | 240 ms linear |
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
  selection: single item → the actions of its state (§3) plus "Copy URL" and "Properties"; multiple →
  Pause, Resume, Cancel, Move to queue…, Remove — only the commands whose API call is legal for every
  selected item (`ui-behavior.md:113`; legality per state in §3). The menu is `role="menu"`; arrow keys
  move, Enter activates, Esc closes and returns focus to the row. Disabled commands have `aria-disabled="true"`
  with a reason in `title`.
- Sortable column headers are `<button>` inside `<th>`; activating toggles asc/desc and sets `aria-sort`.
- Drag-and-drop: URLs dropped anywhere on the window open Add URL prefilled (`ui-behavior.md:38`). There is
  no drag-reorder of queue items in v1.0 (no API method, §2.2).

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
| Table | P | pause / resume focused (or selected) items where legal (`job.pause` / `job.resume`) |
| Table | Delete | remove focused (or selected) terminal items (`job.remove`, confirm), or cancel unfinished ones (`job.cancel`, confirm) |
| Table | Shift+F10 / Menu | open context menu |
| Dialog | Enter / Esc | submit primary action / cancel |
| Menu | ↑ ↓ Home End, Enter, Esc | navigate, activate, close |

Shortcuts do not fire while focus is in a text input or while a modal is open.

### 7.3 Focus

- `:focus-visible` outline: `2px solid var(--focus-ring)` with `2px` offset (and a `--shadow-glow` only on
  dark controls if needed). Focus outline is never removed. Contrast ≥3:1 (§5.3).
- Roving `tabindex` in tables and menus; exactly one tab stop per widget. After closing a dialog/menu, focus
  returns to the invoking element. When a row is removed, focus moves to the next row or the table container.
- Focused rows that update in place keep DOM identity (keyed by id), so focus is never lost during 10 Hz
  poll updates.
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

1. **Ingest + batching.** The poll loop (`FR-37`) calls `job.list` at up to 10 Hz (one request per tick,
   never overlapping). The response updates the `Map` in `js/store.js`; changed ids are marked dirty and one
   `requestAnimationFrame` callback per frame writes the DOM for dirty rows (progress interpolated from the
   sample, clamped to `bytesTotal`). No DOM writes outside rAF; no second poll while one is in flight; while
   the document is hidden polling drops to 1 Hz.
2. **Compositor-only progress.** Each row has a fixed-width track (`height: 6px`) and a fill using
   `transform: scaleX(var(--p)); transform-origin: left center;`. JS writes `--p` (0–1) with
   `el.style.setProperty`. No `width`, `height`, `left`, `top`, `margin` or text-size changes per tick.
   No layout reads (`offsetWidth`, `getBoundingClientRect`) in the update path.
3. **Text throttling.** Rate, ETA, downloaded bytes and percentages are re-rendered at most 1 Hz per row (and
   `aria-valuenow` at 1 Hz). Numbers use tabular numerals and fixed/min widths so values do not shift columns.
   State changes are applied on the poll that reports them (≤ 1 s after the engine change, `FR-37` AC3).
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
9. **Verification (Gate PG).** `playwright test tests/ui` covers the flows and accessibility checks. The
   performance test `tests/ui/perf-100-items.spec.ts` runs in WebView2/Chromium via Playwright with the
   fixture API (`tests/ui/fixtures/` serves 100 `downloading` jobs whose `bytesDone` advances by 1/10 of
   their remaining bytes every 100 ms → 10 Hz; the page uses the real `js/api.js` poll loop, no test-only
   code path) and measures a 10 s window after a 2 s warm-up (`FR-52` AC1):
   - **Frame timing:** an in-page rAF probe installed before warm-up records `performance.now()` on every
     `requestAnimationFrame` callback; frame = delta between consecutive callbacks; assert ≥ 95 % of frame
     deltas ≤ 16.7 ms.
   - **Long tasks:** `PerformanceObserver` for `longtask` entries (buffered); assert none > 50 ms.
   - **Dropped frames:** frames with delta > 25 ms; assert dropped / total < 5 %.
   - **DOM size:** `document.getElementsByTagName('*').length` < 4 000.
   - **Blur budget:** a computed-style scan for every viewed screen counts elements whose `backdrop-filter`
     is not `none`; assert ≤ 3 per viewed screen.
   - **Trace:** a Chromium trace (`Tracing.start`, categories `devtools.timeline`,
     `disabled-by-default-devtools.timeline.frame`) for the same window is attached to the UI test report
     (`FR-52` AC2).
   - **Real polling:** the same spec runs once against a live engine fixture with 100 active
     fake-transfer jobs polled at 10 Hz; assert `job.list` p95 ≤ 50 ms and the frame thresholds above
     (`FR-52` AC3, `FR-37` AC1).
   The same Playwright run executes axe-core on all six screens and asserts zero serious/critical violations.

---

## 9. Acceptance criteria (Gate PB → PG)

- **AC-UI-1** All six screens exist with the content, fields and actions of §2; every action that the engine
  exposes is reachable by pointer and keyboard.
- **AC-UI-2** All five item states (§3) plus terminal `cancelled` render distinct glyph + text + progress
  behavior; row actions match the legal API calls per state, and Pause/Cancel are disabled while the engine
  state is `assembling`. No "Stop" item action; Re-download creates a new `download.add`.
- **AC-UI-3** Every screen implements loading, empty, error and offline states (§4) and exposes them to
  screen readers; offline appears after 3 consecutive failed polls.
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
- **AC-UI-9** Performance test (§8.9) passes with the FR-52 AC1 method: 100 items polled at 10 Hz, in-page
  rAF probe over 10 s after a 2 s warm-up → ≥95% of frame deltas ≤ 16.7 ms; `longtask` entries none
  > 50 ms; dropped frames (delta > 25 ms) / total < 5%; `document.getElementsByTagName('*').length`
  < 4 000; computed-style scan ≤ 3 elements with `backdrop-filter` ≠ `none` per viewed screen; a Chromium
  trace for the same window attached to the report.
- **AC-UI-10** No framework or runtime dependency beyond vendored anime.js; CSP has no `unsafe-inline` /
  `unsafe-eval`; assets are the three original SVGs.
- **AC-UI-11** Logos follow `LOGO.md` clear-space and minimum-size rules; wordmark only on dark glass.
- **AC-UI-12** Engine error text is shown verbatim: inline row/field error text is the first 80 characters
  + `…` when longer, with the full `error.message` verbatim in the inspector and `title`; error toasts show
  up to 300 characters + `…` when longer. The UI never invents a state or success message.
- **AC-UI-13** The page is loaded from the engine listener at `http://127.0.0.1:<port>/ui/` (no separate UI
  port, no `/app/` path, no `file:`/virtual-host origin), so every `fetch` goes to
  `http://127.0.0.1:<port>/rpc` with `Origin: http://127.0.0.1:<port>` (no `Origin: null`, no 403); the CSP
  header is present on the HTML response, `connect-src` is `'self'`, and a network trace shows calls only to
  the same loopback authority.
- **AC-UI-14** Settings round-trip as mapped in §2.6: engine keys use `settings.get`/`settings.set`; active
  shell preferences (`reduceMotion`, `glassIntensity`, `startAfterAdd`, `keepSpeedCap`, `duplicateDefault`,
  the 90 % quota-warning switch) persist across restarts in `%LOCALAPPDATA%\BloodIDM\ui-prefs.json` via
  `window.bloodShell`; every pending field is disabled, cannot be edited or saved, and shows the note
  `Not enforced yet (v1.1)` (`data-enforcement="pending"`); the two non-resume duplicate choices show
  `Not enforced yet (engine conflict policy pending)`; no credential is persisted by the UI.

**Check C1 (run before freeze):** a one-off script verifies every foreground/background pair in §5.3 with
the WCAG relative-luminance formula (backgrounds #1C1E29, #101218, #07080C, #C1121F, #E5383B) and asserts
the stated thresholds (4.5:1 text, 3:1 focus/UI) and that #FFFFFF on #E5383B is flagged as large-text-only.

---

## 10. Traceability and non-goals

| UI area | Behaviour source |
|---|---|
| Document origin, same-origin `/rpc`, shell bridge | `FR-04`, `FR-35`, `engine-spec §6.1` |
| Item list, sorting, selection-dependent commands, search/filter | `ui-behavior.md:20-27,113`, `FR-36` (`job.list`) |
| Add URL, batch, duplicate handling, drag-drop | `ui-behavior.md:31-40`, `FR-48`, `engine-spec §6.5.1-6.5.2` |
| Item states, status detail, actions, delete, resume notice | `ui-behavior.md:43-49`, `queue-and-state.md:100-110`, `FR-15`, `FR-47`, `engine-spec §1.5`, `§4.3` |
| Per-segment progress, speed cap | `ui-behavior.md:53-57`, `engine-segmentation.md:16-111`, `FR-13`, `engine-spec §6.5.3` |
| Completion feedback, re-download, cancelled records | `ui-behavior.md:59`, `FR-15`, `FRD §5 #9` |
| Queues (Main + user queues, concurrency, Start/Stop, no reorder) | `ui-behavior.md:62-66`, `queue-and-state.md:40-75`, `FR-26`, `engine-spec §6.5.3` |
| Scheduler fields, retry cap, traffic quota | `ui-behavior.md:63,67`, `queue-and-state.md:80-97`, `FR-27`, `FR-28` |
| Categories (defaults incl. Other, extensions, folder, site list) | `queue-and-state.md:20-37`, `ui-behavior.md:24`, `FR-29`, `engine-spec §4.4` |
| Settings (engine keys, shell preferences, v1.1 labels) | `ui-behavior.md:71-81`, `queue-and-state.md:76-79,133-137`, `FR-33`, `FR-49`, `engine-spec §4.5` |
| Polling and progress sampling | `FR-37`, `engine-spec §6.5.3` |
| Visual tokens | `ui/assets/LOGO.md:40-60,118-172`, `FR-50` |
| Accessibility | `FR-51` |
| Performance and its measurement | `FR-52`, `AGENT.md:117-120` |

**Non-goals for v1 UI:** queue item reorder (no API method, `engine-spec §6.5.3`); column show/hide/reorder/
width persistence (fixed columns, sortable only); free save-folder, description and per-download credential
inputs in Add URL (not in `DownloadRequest`); a saved credentials list (`FR-55`); numbered-copy and
overwrite-for-active-duplicate (shown disabled in the duplicate dialog until v1.1, `FR-30`); Site Grabber
wizard; tip-of-the-day, update and registration dialogs; dial-up/VPN and sound settings; completion
actions, proxy enforcement, default save folder, clipboard monitoring and capture-enabled toggle (v1.1,
disabled with the note `Not enforced yet (v1.1)`); in-page video panel (extension surfaces —
`browser-integration.md:89-95,138`); tray menu and minimised-progress window (shell, not HTML); light theme.

**Open questions for the engine/spec owners (resolved at PG kickoff):**

1. `job.details` does not expose whether a job is rangeable (`Job.ranges_supported`, `engine-spec §1.4`),
   and `FR-47` AC3 requires the restart notice for a range-refused job. The UI reads a boolean
   `rangeSupport` on `job.details`; it must be added to `JobDetailsView` (`engine-spec §6.2`, `§6.5.3`)
   before PG, because `segments` cannot distinguish a non-rangeable single stream from a rangeable job
   whose first segment has not split yet. Until then the notice cannot be rendered and T-FR47-AC3 has no
   data source.
