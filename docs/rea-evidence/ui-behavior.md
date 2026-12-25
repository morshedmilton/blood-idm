# UI behavior — evidence note (IDM 6.43, clean-room observation)

**Target.** `C:\Program Files (x86)\Internet Download Manager\IDMan.exe`, PE32 x86, SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02`.
Read-only session: no download was started, nothing in the IDM folder was modified.

**Sources used (all read during this session).**
- **REA**: `rea inspect-pe-resources IDMan.exe` (evidence id `ev_9f45d956c81abc8df0e930f093e75c7ddb37419a0d97907d5f31fcf1cb1c6107`, 437 resources).
- **Dialog/page resources**: read-only local decode of RT_DIALOG payloads. `RT_DIALOG #<id> @0x<offset>` = resource type, numeric resource id, payload file offset from REA.
- **Menu resources**: `RT_MENU #129 @0x41CB80`, `RT_MENU #256 @0x41D5A8`.
- **String tables and literal scan**: `RT_STRING id <n> (block <b> @0x<off>)` for string-table entries; `str @0x<off>` / `W 0x<off>` for UTF-16LE/ASCII literals located by file offset in `IDMan.exe`. Only behaviour is recorded, never the text.
- **Shipped help**: topics from `idman.chm`, `scheduler.chm`, `grabber.chm` (extracted read-only to a temp dir; cited as `help <chm>/<topic>`).
- **Live read-only Win32 probe** (saved log: `docs/rea-evidence/ui-probe-2026-12-25.txt:1-15`; run 2026-12-25T02:48:52Z on PID 5480, main window hwnd 723402 while hidden/minimised to tray). Observed counts: download list **672 rows** (log line 12), list header **12 columns** (line 13), grouping tree **22 nodes** (line 14), toolbar **11 controls** (line 15); a nested `#32770` container exists among the 16 child controls (line 11). Same counts were seen earlier in this session on PID 19540, hwnd 197418 (window visible; not saved separately). Probe APIs: `EnumWindows`, `EnumChildWindows`, `LVM_GETITEMCOUNT`, `HDM_GETITEMCOUNT`, `TVM_GETCOUNT`, `TB_BUTTONCOUNT` (log lines 2-4); no item text or URL was read.
- **Not usable**: `rea observe-native-ui` failed with `provider_unavailable` (REA rejected the installed Ghidra 12.1.4 and JDK 17 as below its accepted versions), so no accessibility tree, screenshot or interaction was captured. See §4.

**Hygiene.** This note records behaviour only. No code, literal labels, icons, assets or layout/control-arrangement are reproduced; resource ids and offsets are traceability locators only.

## 1. Observed behaviors

### Main window, grouping, list, command availability
- The main window presents download items and a navigable grouping tree; selecting a group filters the item list. Evidence: `RT_DIALOG #102 @0x40BE80`; probe log `docs/rea-evidence/ui-probe-2026-12-25.txt:12,14` (672 rows, 22 grouping nodes); `help idman/Main.htm`.
- The item list can be ordered by activating any column heading, with an ordering indicator in the heading. Evidence: `help idman/Main.htm`; routine-name literal at `str @0x31A634`; arrange-files entries in `RT_MENU #129 @0x41CB80`.
- The column set is user-configurable: enable/disable, reorder, reset, set width in pixels; headings can also be dragged to reorder. Evidence: `RT_DIALOG #209 @0x40EC90`; `help idman/customization.htm`.
- Item metadata available to the list: sort order, parent page, referer, last-try date, transfer rate, time left, status, date added, description, save destination, file size, name, queue membership, plus link/server/type fields. Evidence: `str @0x31A504…0x31A568`, `str @0x319204…0x31921C`; `help idman/Main.htm`, `help idman/IDM_queues.htm`.
- Group definition behaviour: name, automatic file-type assignment rules, optional site/path auto-assignment with wildcard, default save folder and optionally remembering the last-used path. Evidence: `RT_DIALOG #204 @0x40E608`; file-type presets at `str @0x31A158…@0x31A1EC`; `help idman/Options.htm`.
- Group context actions cover add/edit/delete of categories; queue entries offer start/stop/edit/move/add/create actions. Evidence: `help idman/Main.htm`, `help scheduler/IDM_queues.htm`; `str @0x324662…0x32469C`.
- Downloads can be searched/filtered from inside the main window; a separate find flow matches name, description, and URL/site/parent-page/referer text, with case and whole-string options. Evidence: `RT_DIALOG #505 @0x41C400`, `RT_DIALOG #506 @0x41C510`, `RT_DIALOG #487 @0x41BBC0`; `RT_STRING id 1854 (block 116 @0x62C540)`.
- Command availability changes with the current selection (active vs disabled). Evidence: `help idman/Main.htm`; `RT_STRING ids 32788–32795 (block 2050 @0x62B820)`, `ids 34030–34031 (block 2127 @0x62BE28)`; probe log `docs/rea-evidence/ui-probe-2026-12-25.txt:15` (11 toolbar controls).
- View options cover: show/hide grouping pane; choose ordering key; toolbar look/size and command customisation; tray-icon appearance or hiding; URL-list customisation; OS-theme-following dark toggle; font choose/reset; UI language (with restart prompt). Evidence: `RT_MENU #129 @0x41CB80`; `help idman/customization.htm`; `RT_STRING id 34042 (block 2128 @0x62C4A8)`; `str @0x32A138`, `@0x31D557`.
- Toolbar customisation lets the user add, remove and reorder toolbar commands. Evidence: `help idman/customization.htm`.

### Adding addresses: manual, batch, duplicate, clipboard, drop, command line
- Manual add: user supplies an address, may optionally supply credentials, then confirms or cancels; earlier addresses are offered as suggestions. Evidence: `RT_DIALOG #148 @0x40A8A0`; `help idman/Main.htm`.
- After address validation a file-info step lets the user pick a category (or create one), choose/browse the save destination, optionally remember that path for the category, edit a description, optionally request a preview, and choose: start now (default), queue for later, or cancel. Evidence: `RT_DIALOG #130 @0x40A4E8`; `help idman/Starting.htm`.
- Start-step behaviour is configurable: show/skip the step, queue-only without starting, begin already while the step is shown, offer queue choice when queueing for later, use details view for the save step. Evidence: `RT_DIALOG #507 @0x41C7F0`.
- Batch add expands a wildcard address pattern over a numeric or alphabetic range with fixed wildcard width, previews first/second/last resulting addresses, and accepts credentials. Evidence: `RT_DIALOG #280 @0x413E20`; `W 0x413E7A`; `RT_MENU #129 @0x41CB80`.
- Re-adding an existing address prompts the user to choose: numbered copy, overwrite existing file, or reuse/resume the existing item; the choice can be remembered and its default set in options. Evidence: `RT_DIALOG #298 @0x416388`; `W 0x416412`; `RT_DIALOG #291 @0x415568`.
- Optional clipboard monitoring opens the add/start flow for copied URLs. Evidence: `help idman/Copy_Links_to_Clipboard.htm`; `RT_DIALOG #139 @0x40C9C0`; `RT_STRING id 1061 (block 67 @0x62B598)`.
- Addresses can be dropped onto the main window or a small dedicated drop window that can be hidden and restored later. Evidence: `help idman/Drag and Drop.htm`; `RT_DIALOG #187 @0x40B8A8`; `RT_MENU #129 @0x41CB80`.
- Row double-click behaviour can be configured to open item properties. Evidence: `str @0x31DBF1`.
- Command-line add supports save path/name, silent mode, queue-only, exit-after-done and hang-up-after-done options. Evidence: `help idman/Command_Line.htm`.

### Per-item states, actions, properties, deletion
- Item state vocabulary present in the build: stopped, downloading, complete/completed, error, connecting/waiting, rebuilding. Evidence: `str @0x326E90`, `@0x326E98`, `@0x329F08`, `@0x319680`, `@0x329EF8`, `@0x32CED4`, `@0x32CE10`.
- Status detail includes state, file size, downloaded amount, transfer rate, time left and resume capability, with unknown/zero defaults for unresolved values. Evidence: `RT_DIALOG #363 @0x41A3B8`.
- Available actions include resume/pause, stop, stop-all, pause-all, resume-all, delete, delete-all-completed, reveal in folder, re-download, properties, refresh download address, add/move to queue, start/stop queue. Evidence: `str @0x32A4DC`, `@0x32A4C8`, `@0x32A2F4`, `@0x329B94`, `@0x329BA0`, `@0x329D8C`, `@0x323714`, `@0x32467C`; handler-name literals at `str @0x3126E4`, `@0x313158`, `@0x313958`, `@0x312B68`, `@0x312138`, `@0x31290C`; `help idman/Main.htm`.
- The item context menu is built at right-click time; only two static menu resources exist in the image. Evidence: handler-name literals `str @0x312138`, `@0x31290C`; `RT_MENU #129 @0x41CB80`, `RT_MENU #256 @0x41D5A8`.
- Deleting incomplete items asks for confirmation; deleting completed items offers the extra choice of erasing the file from disk; bulk delete has its own confirmation; confirmation suppression is offered. Evidence: `RT_DIALOG #338 @0x419018`, `RT_DIALOG #339 @0x419280`; `str @0x3239F0`, `@0x323AC8`.
- Properties allows viewing file information and changing save location, URL, description, server credentials, plus opening the file. Evidence: `RT_DIALOG #135 @0x40AAB8`; `help idman/Properties.htm`.
- Resume depends on server range support; when refused, the UI states the file must restart from the beginning. Evidence: `help idman/Main.htm`, `help idman/Segmentation.htm`; `str @0x327568`, `@0x324080`.
- If an automatically captured download is cancelled twice, the user is offered adding that site/address to auto-capture exclusions; wildcards are accepted in the address list. Evidence: `RT_DIALOG #302 @0x416930`, `RT_DIALOG #303 @0x416DC0`, `RT_DIALOG #304 @0x4170C8`.

### Progress, speed cap, completion
- A progress view shows live download state, collapsible per-connection/segment detail, pause and cancel, plus optional per-file speed-cap and completion-option sections. Evidence: `RT_DIALOG #103 @0x40A278`, `RT_DIALOG #364 @0x41A6B0`, `RT_DIALOG #365 @0x41AA38`; `help idman/Main.htm`.
- Progress-view start state and visible sections are configurable; queue-processed downloads always start minimised in the tray. Evidence: `RT_DIALOG #367 @0x41ACA8`; `help idman/Options.htm`.
- Segment progress is displayed colour-coded (start markers, downloaded ranges, pending ranges) and a per-segment progress chart is drawn. Evidence: `help idman/Segmentation.htm`, `help idman/Main.htm`.
- Closing the progress view while parts are being assembled warns that data may be damaged. Evidence: `str @0x329E00`.
- Speed-cap behaviour: per-download cap in KB/s, optional persistence across stop/resume, a global per-file default, and an enable-at-startup option; UI warns that over-restriction can break servers without resume. Evidence: `RT_DIALOG #365 @0x41AA38`, `RT_DIALOG #337 @0x418CD8`; `str @0x323CEC`.
- Completion-option behaviour: toggle completion summary; hang up, exit app, shut down, force-terminate processes. Evidence: `RT_DIALOG #364 @0x41A6B0`.
- Completion summary shows result, address and saved path, retained item details, actions to open / open-with / reveal folder / close, a suppress-future option, and drag-out of the downloaded file. Evidence: `RT_DIALOG #286 @0x415120`; `help idman/CompleteDlg.htm`; `str @0x324DF8`.

### Scheduler, queues, traffic limits
- Scheduler manages named queues with create, delete, start-now, stop, apply and close actions. Evidence: `RT_DIALOG #308 @0x417CA8`, `RT_DIALOG #310 @0x4180A8`; `help scheduler/scheduler.htm`.
- Scheduling options: one-time vs periodic synchronisation; start-at date/time; repeat every hours/minutes; once or daily plus weekday selection; optional stop-at date/time; retry cap; run-file-on-done; hang-up/exit/shutdown/force-terminate; start on app startup; queue selection. Evidence: `RT_DIALOG #306 @0x4172E8`.
- Two built-in queues (download and synchronisation) plus user queues exist; completed downloads leave a download queue but remain in a sync queue; queue membership and scheduled state are indicated in the list. Evidence: `help scheduler/IDM_queues.htm`, `help scheduler/scheduler.htm`; `str @0x324548`.
- Documented queue rules: a failed item moves to the queue end and the next item starts; a lone failing item is retried every 30 s indefinitely unless a retry cap is set; completion actions are skipped if the queue is stopped manually; scheduled queues require the app running in the tray. Evidence: `help scheduler/scheduler.htm`; `W 0x414E0A`, `W 0x4182EA`.
- Queue contents behaviour: reorder (drag or move up/down), remove item, and limit how many files download simultaneously. Evidence: `RT_DIALOG #307 @0x417AF8`; `RT_STRING ids 1229–1231 (block 77 @0x62BB00)`; `help scheduler/scheduler.htm`.
- Traffic quota behaviour: stop after N MB per H hours, optional warning before stopping, announce stop and automatic resume time. Evidence: `RT_DIALOG #141 @0x40D840`, `RT_DIALOG #309 @0x417EF0`; `str @0x329F18`, `@0x329FD9`, `@0x32A080`.
- Queue processing can be started/stopped from multiple entry points (toolbar, menus, queue context menu, scheduler). Evidence: `help scheduler/IDM_queues.htm`; `RT_STRING ids 1232–1233 (blocks 77 @0x62BB00, 78 @0x62BB98)`, `ids 34030–34031 (block 2127 @0x62BE28)`.
- When a batch flow ends, the user can optionally be prompted to choose a queue and whether to start it. Evidence: `RT_DIALOG #345 @0x419D30`, `RT_DIALOG #332 @0x418208`; `RT_DIALOG #507 @0x41C7F0`.

### Configuration areas (behaviour, not layout)
- System/browser integration behaviour: launch at startup, clipboard monitoring, browser capture list, modifier-key rules, browser-context and download-panel customisation, advanced-integration status with restart. Evidence: `RT_DIALOG #139 @0x40C9C0`; `help idman/Options.htm`.
- Proxy behaviour: four proxy modes, address/port/credentials, protocol scope (HTTP/HTTPS/FTP), bypass list, fallback to browser-request proxy on download errors, FTP passive mode, advanced/SOCKS options. Evidence: `RT_DIALOG #140 @0x40D028`, `RT_DIALOG #369 @0x41B010`; `help idman/Options.htm`.
- Connection behaviour: per-server exception rules with wildcard, default connection cap, quota settings, an experimental TLS 1.3 toggle. Evidence: `RT_DIALOG #141 @0x40D840`, `RT_DIALOG #226 @0x40EFF8`; `help idman/Options.htm`.
- Save-location behaviour: category-to-folder mapping, auto-assignment by file type, remember-last-path option, temporary directory with explanation, option to adopt server creation date. Evidence: `RT_DIALOG #143 @0x40DD48`; `help idman/Options.htm`.
- Site-credential management: list of site credentials with add/edit/remove. Evidence: `RT_DIALOG #145 @0x40C018`, `RT_DIALOG #146 @0x40C1A8`.
- Download-behaviour settings: dialog visibility and start behaviour, queue-selection prompt after batch flows, ignoring server modification-time changes on resume, duplicate-address policy, manual User-Agent, virus-scan command setup; note that these do not affect queue processing. Evidence: `RT_DIALOG #291 @0x415568`, `RT_DIALOG #494 @0x41C210`; `help idman/Options.htm`.
- Automatic-capture rules by file type, site exclusions, and address exceptions (wildcard); default-restore actions. Evidence: `RT_DIALOG #294 @0x415CD0`, `RT_DIALOG #303 @0x416DC0`, `RT_DIALOG #304 @0x4170C8`; `help idman/Options.htm`.
- Dial-up/VPN behaviour: connection selection, credentials, save-password, redial attempt count and interval. Evidence: `RT_DIALOG #185 @0x40C500`, `RT_DIALOG #186 @0x40B748`.
- Sound behaviour: per-event sound file selection and audition. Evidence: `RT_DIALOG #195 @0x40E398`; `help idman/Options.htm`.
- Detected-browser selection for integration. Evidence: `RT_DIALOG #296 @0x4160B8`, `RT_DIALOG #297 @0x4162A8`.
- Other user-facing flows present: tip of the day, update/quick-update/new-version, about, registration, problem report, exit save-progress, shutdown/reboot countdown. Evidence: `RT_DIALOG #105 @0x40BCC8`, `RT_DIALOG #236 @0x410C88`, `RT_DIALOG #144 @0x40E278`, `RT_DIALOG #182 @0x40C428`, `RT_DIALOG #290 @0x4153A8`, `RT_DIALOG #100 @0x40AFB8`, `RT_DIALOG #138 @0x409F30`, `RT_DIALOG #232 @0x4108B0`, `RT_DIALOG #352 @0x41A340`, `RT_DIALOG #150 @0x40B498`, `RT_DIALOG #292 @0x415BA8`; `help idman/Update.htm`.

### Tray, taskbar, notifications
- A tray icon controller exists, handles shell taskbar recreation, and exposes a popup menu including exit. Evidence: `str @0x31257C`, `@0x313EA8`, `@0x3162BC`; `help idman/About.htm`; `RT_MENU #129 @0x41CB80`.
- Tray/minimised behaviour: restore all download windows, minimise to tray, no-minimised state, show the drop window, stop all, scheduler, options. Evidence: `str @0x325D90`, `@0x325F9C`, `@0x325FBC`, `@0x32A468`, `@0x32A4A4`, `@0x32A4B0`.
- Scheduled queues/projects require the app to be tray-resident at the scheduled time. Evidence: `RT_DIALOG #332 @0x418208`; `W 0x414E0A`, `W 0x4182EA`; `help scheduler/scheduler.htm`.
- Minimised-download state and always-minimised progress handling during queue processing. Evidence: `RT_DIALOG #367 @0x41ACA8`; `str @0x325D90`, `@0x325F9C`.
- Queue start/finish events exist as sound-event identifiers. Evidence: `str @0x336714`, `@0x336724`.

### Video / browser download panel
- Configurable in-app panel for web-player media: full/mini view mode, included file types with minimum-size threshold, bulk check/uncheck, exceptions, optional automatic capture, and protected-content handling. Evidence: `RT_DIALOG #340 @0x419468`, `RT_DIALOG #488 @0x41BDE0`, `RT_DIALOG #370 @0x41B8C0`; `help idman/Options.htm`.
- Panel for selected links: always / never / only for listed sites, with site list add/delete, plus full/mini view mode. Evidence: `RT_DIALOG #348 @0x419E80`, `RT_DIALOG #370 @0x41B8C0`.
- The in-page panel exposes find, settings and a tri-state toggle affordance. Evidence: `RT_DIALOG #505 @0x41C400`.
- Media download affordance is hidden when media size is below a configured KB minimum; notices exist for disabled-panel interception and for web-player panel mode. Evidence: `str @0x317388`, `@0x31F358`, `@0x31F3C8`, `@0x3221E0`, `@0x321ED8`.
- Media-capture path indicators in literals: HLS prefix, video MIME, audio+video mixing flow. Evidence: `str @0x30C9AC`, `@0x30DAD8`, `@0x31D168`. Protocol detail belongs to the media analyst's note.

### Site Grabber
- Four-step wizard; the main grabber window tracks explored site structure and files, and supports start/stop exploring, check/uncheck all, download checked, stop downloading, add checked to the main list/queue, and statistics. Evidence: `RT_DIALOG #239 @0x410F08`, `RT_DIALOG #240 @0x410FE8`, `RT_DIALOG #241 @0x4117F8`, `RT_DIALOG #271 @0x413838`; `RT_STRING ids 1353–1354 (block 85 @0x62C278)`, `ids 1398–1401 (block 88 @0x62C218)`, `ids 1432–1434 (block 90 @0x62C2D8)`, `id 34023 (block 2127 @0x62BE28)`; `help grabber/index.html`, `help grabber/action.html`.
- Project operations: new, load, save, save-settings-as-template, recent projects, close, options, grabber settings, schedule project, help. Evidence: `RT_MENU #256 @0x41D5A8`; `help grabber/starting.html`.
- Project scheduling: one-time vs periodic sync; action choice (explore only / explore and download / download checked); start/repeat/stop timing; completion power actions and run-file; tray requirement. Evidence: `RT_DIALOG #284 @0x4146C8`; `help grabber/scheduler.html`.
- Grabber settings cover concurrent explore/download limits and a cache-lookup option; a statistics view reports explored/matched/downloaded counts and is kept on top. Evidence: `RT_DIALOG #262 @0x4128C8`, `RT_DIALOG #271 @0x413838`; `help grabber/settings.html`, `help grabber/action.html`.
- Saved grabber projects appear in the grouping tree; right-click offers open/schedule/delete; closing prompts to save the project. Evidence: `help grabber/index.html`.

## 2. Inferred behaviors

- **INFERENCE** — Per-item state machine: a newly added address starts as stopped/queued, moves through connecting → downloading → complete | error | stopped, with resume re-entering connecting and assembled parts showing a rebuilding state. Reason: status literals exist (`str @0x326E90`, `@0x326E98`, `@0x329F08`, `@0x319680`, `@0x329EF8`, `@0x32CED4`) and help describes pause/stop/resume, but no transition was observed at runtime.
- **INFERENCE** — Each list row reflects its own state with a status icon and progress indicator. Reason: help describes per-segment progress colouring and sorting by status; routine-name literals for list-icon setup exist (`str @0x312C9C`, `@0x30F5B8`); not observed visually.
- **INFERENCE** — Pause and stop are distinct: pause suspends the active transfer and keeps partial data, stop ends it, while closing the progress view also stops the download. Reason: `help idman/Main.htm` states closing the dialog stops the download, and separate pause/resume vs stop commands exist; exact pause/stop difference was not runtime-verified.
- **INFERENCE** — The progress chart is a per-segment progress/speed plot rather than a separate global speed-graph window (no dialog resource for a global graph among the 106 dialogs). Reason: `help idman/Main.htm` calls it a per-segment progress chart; `RT_DIALOG #103 @0x40A278` carries only per-segment detail.
- **INFERENCE** — The 11 toolbar controls observed live (`docs/rea-evidence/ui-probe-2026-12-25.txt:15`) reflect this installation's customised layout, not necessarily a fixed default. Reason: toolbar is user-customisable (`help idman/customization.htm`); resources do not fix an order.
- **INFERENCE** — Completion may also produce tray and/or sound notifications besides the completion summary. Reason: sound events exist and short notification literals exist (`str @0x322654`, `@0x325F3C`); no balloon/notification was observed live.
- **INFERENCE** — Context-menu items are enabled/disabled by selection state (e.g., resume for stopped items, reveal-folder for completed). Reason: help states commands are enabled depending on selection; menu is built at runtime.
- **INFERENCE** — Some surfaces are gated by registration (site-credential management and bulk delete-completed are described as registered-only in help). Reason: `help idman/Options.htm`, `help idman/Registration.htm`; build is 6.43, but trial vs registered differences were not observed.
- **INFERENCE** — The dark-mode toggle follows the Windows app-mode setting. Reason: literal `str @0x31D557` points at the Windows colour setting and `RT_STRING id 34042 (block 2128 @0x62C4A8)` describes the toggle; not toggled live.
- **INFERENCE** — Scheduler/queue rules from the shipped help (retry interval, periodic-sync end condition, removal from download queue) describe intended 6.x behaviour but may lag the 6.43 binary. Reason: help topics ship alongside the binary; no scheduled run was executed (would start downloads).

## 3. Public standard mapping

- Add-address recognition and address-exception patterns → RFC 3986 §3 (URI syntax); wildcard semantics are product-defined.
- Status fields (size, downloaded, rate, time left, resume capability) → RFC 9110 §8.6 (Content-Length), §14 (Range Requests; Accept-Ranges / Range), §15.3.7 (206 Partial Content); resume semantics via §13.1.5 (If-Range). Resume capability derives from server range support.
- Error/retry/back-off states → RFC 9110 §15.5.9 (408), §15.5.17 (416), §15.6.4 (503), §10.2.3 (Retry-After); credential handling → RFC 9110 §11.6 and RFC 7617 (Basic).
- Save-name suggestion and type-based grouping → RFC 6266 (Content-Disposition filename/filename*), RFC 9110 §8.3.1 (media type); category mapping is product behaviour.
- Segment/connection model → RFC 9110 §14 (multiple range requests), §9.3.1 (GET) / §9.3.2 (HEAD for size probing); segmentation policy is product-defined.
- FTP passive mode and FTP resume → RFC 959 §3.2 (PASV), §4.1.3 (REST).
- Media panel triggers on web-player media → RFC 9110 §8.3.1 media types, RFC 8216 (HLS), DASH-IF IOP (MPEG-DASH); stream URL prefixes are product-defined.
- Browser integration and native-messaging surface → Chromium Native Messaging docs (host manifest + stdio messaging); bundled extension artifacts exist in the install directory (`IDMGCExt.crx`, `IDMEdgeExt.crx`, `IDMOpExt.nex` observed in directory listing).
- Tray icon, taskbar recreation messages, tray menu and completion power actions → Windows shell notification / `Shell_NotifyIcon` and taskbar-created message platform documentation (not an RFC); scheduler completion actions map to OS shutdown/sleep APIs.

## 4. Open questions

1. **Live observation gap**: `rea observe-native-ui` failed with `provider_unavailable` because REA rejected the installed Ghidra 12.1.4 (accepted: ≥12.2) and JDK 17 (accepted: 21+). The running window was probed only via read-only Win32 messages (`EnumChildWindows`, `TVM_GETCOUNT`, `HDM_GETITEMCOUNT`, `TB_BUTTONCOUNT`; saved output `docs/rea-evidence/ui-probe-2026-12-25.txt:1-15`); no accessibility tree, screenshots or interaction. Can someone with a matching Ghidra/JDK capture an accessibility tree and screenshots?
2. **Column headings, current visibility and widths** were unreadable across processes (HDM_GETITEMW returned empty; UIA/MSAA exposed no header items). Only the count (12) is verified.
3. **Tray icon and its popup menu** were not directly observed while the app ran (icon not enumerated; the first probe saw the main window visible, the saved re-probe saw it hidden in the tray per `docs/rea-evidence/ui-probe-2026-12-25.txt:9`), nor were completion tray balloons.
4. **Per-item state labels/icons** in the live list were not captured (672 rows of user data deliberately not read; row count at `docs/rea-evidence/ui-probe-2026-12-25.txt:12`). Exact on-screen state text for queued/paused/error/complete needs confirmation.
5. **Progress/speed graph details** (refresh interval, colours, axes/units) are not established; help only describes segment colour roles. Whether a separate global speed graph exists is unconfirmed.
6. **Scheduler/queue runtime semantics** (30 s retry, periodic-sync end condition, retry-cap behaviour) come only from shipped help and dialogs; no scheduled run was executed because it would start downloads.
7. **Registered vs trial gating** of configuration surfaces was not tested against the running licensed copy; dialog resources exist for all areas.
8. **Video panel rendering** lives partly in browser-extension/panel surfaces; only main-exe configuration dialogs and literals were examined. Extension UI behaviour needs its own observation pass.
9. **Menu resource anomaly**: `RT_MENU #129 @0x41CB80` / `RT_MENU #256 @0x41D5A8` payloads did not parse as standard menu-template children; the text sequence was recovered, but exact flags/order were not verified. Main-menu structure is therefore partly from help and literals.
