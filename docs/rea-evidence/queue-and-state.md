# Queue, scheduler and persisted state

Scope: static analysis of the installed licensed copy plus read-only observation of this machine's config footprint. IDMan.exe was never executed, no download was started, the IDM install folder was not modified, and only behavior was recorded — no product config key/value names, file-name patterns, strings or internal formats are reproduced here. Target SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02` (PE, image base 0x400000). Citations are VAs in that image + Ghidra 12.2 (headless scratch project, JDK 25); `FUN_` names are Ghidra labels at those entry VAs. Wide UI text located by the raw scan is cited as file offsets.
Method: REA CLI `inspect-pe-imports` (evidence `ev_af4da939511ca1bd9d4bfde7f754599b75749c7dddf10b04606b96f6c858ee8d`) confirmed the OS registry, windowing and shell imports. REA's fresh Ghidra import hit its 330 s startup deadline (REA_GHIDRA_STARTUP_TIMEOUT_MS) and REA rejects opening an existing Ghidra project on Windows (`unsupported_host`), so deep procedure reading used Ghidra headless 12.2 on a scratch copy.
Machine-observation citations named "machine observation" below are read-only listings made on this machine (2026-12-25): registry key/value-name listing with `reg query` and PowerShell `Get-ChildItem`/`.Property`, and directory-entry listing with Python `os.walk` over the product's app-data folder. Names/values themselves are withheld.

## 1. Observed behaviors
### Categories

- Five default categories are seeded when the category settings area is empty: archive file
  formats, office documents, audio, programs/installers and video; each gets a default extension
  mask and a folder under the user's profile, except in a migration case where folder names differ.
  — `FUN_004ca4d0` @0x4ca4d0 (default-creation block; name VAs 0x319fb0, 0x319fc4, 0x319fd0,
  0x319fe4, 0x319fa2).
- Category settings are stored per category as a sub-record holding an id, extension mask, target
  folder path, a remember-last-path flag, a site-only flag and a site list; visibility is stored
  above the per-category records. — save `FUN_004c93c0` @0x4c93c0, visibility `FUN_004c8e10`
  @0x4c8e10 (settings-area VA 0x71aecc; field VAs 0x71affc, 0x71b004, 0x71b010, 0x71b024); five
  per-category records (one per default) were present (machine observation).
- Deleting a category removes its sub-record and rewrites the remaining list; when the last
  category is deleted a marker value is written at the category-settings root so default seeding
  is skipped on the next start. — `FUN_004ca2f0` @0x4ca2f0 (RegDeleteKeyW + marker write), marker
  check in `FUN_004ca4d0`.
- Categories can combine an extension mask with a site-only allow list and "remember last path";
  each download record holds a category-id field (machine observation);
  an unmatched type falls into a catch-all category. — category fields above; UI text file offsets
  0x40e81a, 0x40e9a6, 0x40f464, 0x40f508, 0x326d4c, 0x32b108.

### Queues and ordering
- Two queues are created on startup: id 1 (main download queue) and id 2 (synchronization queue);
  further queues are discovered from per-queue data records in the app-data scheduler folder
  (numeric id > 2) and kept in ascending id order. — `FUN_0051bb60` @0x51bb60, `FUN_0051b8b0`
  @0x51b8b0, `FUN_0051c170` @0x51c170; queue-name text file offsets 0x3246b0, 0x3246c8.
- Queue membership is persisted in two places: a per-queue data record inside the app-data
  scheduler area (VA 0x716930) and, for queue 1 only, an ordered list value in the queue settings
  area (VAs 0x7168b0, 0x7168a8). On load the per-queue record wins; if queue 1's record is absent
  the settings-area list is parsed as fallback. — save `FUN_0049e3b0` @0x49e3b0 (then
  `FUN_0049d8f0` @0x49d8f0 for id==1); load `FUN_0049ee60` @0x49ee60; fallback `FUN_0049e9a0`
  @0x49e9a0; two per-queue records (data and schedule) were present for queue 1 in the app-data
  area (machine observation).
- Each download's queue membership is a membership field on its per-download record under the
  product's settings area (VA 0x716948); adding/moving sets it and rewrites both queue records,
  removing clears it to 0. — `FUN_0049e610` @0x49e610, `FUN_0049e730` @0x49e730, `FUN_0049e000`
  @0x49e000.
- Queue order is list order: selected downloads append in list-row order, the queue record
  preserves that order, and the pump walks the list head to tail. — `FUN_00466260` @0x466260,
  `FUN_0049e290` @0x49e290, `FUN_00466c00` @0x466c00.
- New queue = empty data/schedule records; deleting a queue confirms, removes the object and
  deletes its per-queue data and schedule records; remove-from-queue keeps the download in the main
  list. — `FUN_0051c000` @0x51c000, `FUN_0049e000` @0x49e000; UI text file offsets 0x417cfa,
  0x417e36, 0x4180be, 0x3246dc.
- A download-later action adds selected files to a chosen queue without starting them; a
  queue-selection panel can be shown for that action and for batch/Get-All dialogs. — queued-message
  handlers `FUN_004252d0` @0x4252d0 / `FUN_00424b20` @0x424b20 (refs to VAs 0x70d55c, 0x70d57c);
  UI text file offsets 0x41c8e0, 0x41ca40, 0x415894; the queue-choice dialog's vtable is at
  0x70d3ec. Root preferences for panel visibility and last-selected queue exist (machine
  observation); that they are written/read by this dialog is INFERENCE (sites not traced).

### Start/stop, pumping and limits
- Starting a queue marks it active and pumps its items: stopped/paused items start in list order,
  completed items are skipped (and unlinked when the queue's remove-completed mode is set). —
  `FUN_00470f70` @0x470f70, `FUN_00466c00` @0x466c00 (state field at `download+0x97c`: 0/2 start,
  3 complete).
- Queue concurrency (text VA 0x716950) is per queue, persisted in the queue settings area and in the per-queue schedule record; constructor default 1, UI range 1..10. — `FUN_00529a90` @0x529a90 (reads queue field +0x54), `FUN_00529fa0` @0x529fa0; wide UI text file offsets 0x4129de, 0x417be2.
- Stop Queue/Stop All stops in-flight downloads of the selected queue(s), clears active flags, and suppresses queue-finished actions. — `FUN_004863a0` @0x4863a0 calls `FUN_0047fb20(id, 1)`; `FUN_0047fb20` @0x47fb20 only runs completion actions when `param_3 == 0`.
- When a queue drains normally, completion actions run: open a configured file (ShellExecuteExW), exit IDM (with confirmation if other downloads are active), turn off the computer, hang up the modem, or sleep/hibernate. — `FUN_0047ff10` @0x47ff10 -> `FUN_0047fb20(id, 0)`; text VAs 0x71efc0, 0x720160, 0x724e00, 0x72c770, 0x727410.
- Connection caps: one global default connection count in the root settings area (constructor
  default 8), plus per-server overrides held in a dedicated per-server settings sub-area,
  enumerated at construction. — `FUN_004fffe0` @0x4fffe0, setter `FUN_004ff6c0` @0x4ff6c0 (string
  VA 0x730cbc; per-server path VAs 0x72fcf4, 0x72fd1c, 0x72fd3c); wide UI text file offsets
  0x40db40, 0x40dc0c, 0x40f016.
- Scheduler settings: enabled start/stop flags, minute-precision start and stop times, a
  day-of-week bitmask (default all days), a one-time/date mode, completion flags (exit, turn off,
  hang up, force) and the volume cap. Defaults when absent: triggers off, start 23:00, stop 07:30,
  all days. — `FUN_00529fa0` @0x529fa0 (ctor), `FUN_00529a90` @0x529a90 (save), `FUN_00529ca0`
  @0x529ca0 (load), `FUN_0052af10` / `FUN_0052a170` (per-queue schedule record); settings-area VA
  0x7165e0, field VAs 0x735688, 0x7356a0, 0x7356f4, 0x735724, record path VA 0x716918.
- The queue timer fires ~every 30 s (SetTimer id 4, 30000 ms) and per queue checks start due
  (enabled, weekday bit or one-time date, current hh:mm == start time, ~59 s duplicate guard) and
  stop due (enabled, hh:mm == stop time, queue has items); a secondary branch repeats starts at
  start-time + N minutes (loader default N=120) until stop time. — OnTimer region
  0x487d97–0x4880f0 (`FUN_0051be60` call at 0x487dd3, re-arm 0x4880f0, catch text VA 0x7149b8),
  `FUN_0051be60` @0x51be60, `FUN_0052a440` @0x52a440, `FUN_0052ade0` @0x52ade0 (messages
  0x1452/0x1453).
- Download limits: optional MB-per-N-hours cap in the scheduler settings; a runtime monitor keeps
  per-minute counters over a rolling ~1441-minute (24 h) window in a state file, created when the
  scheduler timer runs with limits enabled; on exceed all downloads stop and auto-resume at the
  scheduled start time. — `FUN_0049cb30` @0x49cb30, `FUN_004fbd40` @0x4fbd40 (hook
  0x487e3c–0x487e6a); text VAs 0x72af18, 0x72b080.

### Pause / resume / delete
- Pause All targets downloads in state 1 (downloading), prompting in some states, then sends pause
  to each; Stop All first stops queue processing for every queue, then stops downloading items;
  Resume All restarts items in states 0 or 2 that are not complete. — `FUN_00477310` @0x477310,
  `FUN_004863a0` @0x4863a0, `FUN_0045d470` @0x45d470 (state at `download+0x97c`); UI text file
  offsets 0x41ce04, 0x41cd7a, 0x41ce3e.
- Delete removes selected downloads from every queue, asks the download object to shut down its
  working state (`FUN_005c6c90`), and removes the list entry (`FUN_0043b660`, array removal
  `FUN_0043b040` @0x43b040); deleting completed files from disk as well is a separate opt-in
  shell file operation; confirmation prompts differ for complete vs incomplete items and can be
  suppressed by two root-level preference values. Record and working-data cleanup are expected in
  the object teardown (`FUN_004201f0`, see INFERENCE). — `FUN_00465ca0` @0x465ca0 (reads both
  prompt-suppression flags, SHFileOperationA/W, `FUN_0051bfa0`); UI text file offsets 0x419092,
  0x41914a, 0x41938e, 0x323a48.

### Persisted state and crash recovery
- Every download has a per-download record under the product's per-user settings area (numeric id
  allocated through a next-id counter area); observed field kinds are status and progress,
  downloaded and total size, local and log file paths, source URL/host/path, queue and category
  membership, timestamps, transfer metrics and request headers/validators. Field names and values
  are deliberately not reproduced. — machine observation (two existing per-download records
  listed); record-path format in `FUN_0049e000`/`FUN_0049e610`/`FUN_0049e730`.
- Working data and partial parts live under the configured temporary directory in a per-user
  working area with one subfolder per download containing a log and partial data; in-progress files
  are staged under temporary names and renamed when finished. — `FUN_0046f560` @0x46f560
  (temporary-path setting + per-user working area; string VA 0x713f2c); rename/delete diagnostics
  0x73b60c -> `FUN_0055e3d0`, 0x73ba84 -> `FUN_00560300`/`FUN_00562870`, 0x73c2cc -> `FUN_005c6240`;
  per-download folders and log files were present under the app-data working area (machine
  observation). No contents read.
- On startup a damaged-settings check offers restoration, leftover unreferenced partial data in the
  temp folder is reported for cleanup, and before resume old parts are checked then rebuilt when
  the part sequence is broken (power-loss / process-kill warnings). — `FUN_004490f0` @0x4490f0
  (text VA 0x711be0), text VA 0x720470, text refs 0x73c874 -> `FUN_00564d60` and 0x73c5cc ->
  `FUN_00563a00` / `FUN_00565b8e`, message block VA 0x7282a0.
- List column layout and sort are stored separately in their own settings sub-area, not with
  download state. — `FUN_004cc3b0` @0x4cc3b0 and `FUN_004ccf40` @0x4ccf40; settings sub-area
  present (machine observation).
- Clipboard URL monitoring is opt-in via a root-level preference (VA 0x7123cc). When enabled the
  app joins the Windows clipboard-viewer chain (SetClipboardViewer) on startup and after options
  changes, and leaves it when disabled; a copied URL prompts for one link, several URLs prompt as
  a batch, and an empty result reports no address. — `FUN_00455f30` @0x455f30, startup read in
  `FUN_0044d0a0` (0x44da39/0x44da53), text VAs 0x72b970, 0x7240f4, 0x7240a4; wide UI text file
  offsets 0x40cb30, 0x4104a4.
- Footprint observed on this machine (names withheld): one per-user settings root with several
  feature sub-areas (queue, scheduler, categories, per-server caps, list layout, panel layout,
  counters and numeric per-download records), and an app-data tree holding scheduler records,
  per-download working data, grabber projects and auxiliary lookup data. No values or internal
  formats recorded. — machine observation.

## 2. Inferred behaviors

- INFERENCE — The queue-concurrency setting (text VA 0x716950) is only written to the registry by
  `FUN_00529a90`; no registry read of that value name was found (single xref at 0x529c80). It is
  probably read back from the per-queue schedule record or initialised from defaults at runtime.
- INFERENCE — State codes at `download+0x97c`: 1 = downloading, 3 = complete, 0 = stopped/queued,
  2 = paused/queued, 5 = another non-running category; names come only from comparison context in
  Pause/Resume/Stop/Delete handlers, not from symbols.
- INFERENCE — Messages 0x1452 / 0x1453 posted by `FUN_0051be60` mean start-queue and stop-queue
  for the current minute; their handler bodies were not decompiled.
- INFERENCE — Category resolution applies extension-mask matching plus optional site-only filter;
  precedence between the site rule, mask and remember-last-path was not verified in code.
- INFERENCE — The periodic-start branch in `FUN_0052a440` (start time + multiples of a loader field
  defaulting to 120 min, bounded by stop time) implements a delayed/repeating schedule; UI wording
  for the two flags used (`+4`, `+0x23`) is not confirmed.
- INFERENCE — Delete of a download likely also removes its per-download working-data subfolder and
  per-download record during object teardown (`FUN_004201f0` -> `FUN_005c39c0`); the handler calls
  `FUN_005c6c90`, which only adjusts shutdown flags and notifies child windows, so record/file
  deletion was not confirmed.
- INFERENCE — Queue id 2 is the synchronization queue; mapping of the two queue-name texts to
  id 1/id 2 rests on queue 1 being the registry-backed main queue.

## 3. Public standard mapping

- Pause/resume and part rebuilding rely on HTTP byte-range resume: RFC 9110 §14.1.2 (Range),
  §14.2 (Range Requests), §14.4 (Content-Range), §15.3.7 (206 Partial Content); restart-from-zero
  fallback when resume is refused relates to RFC 9110 §15.3.1 (200) and Accept-Ranges §14.3.
- Queue/scheduler/concurrency policy, temp-part layout and settings layout have no HTTP/FTP
  standard equivalent; they are implementation policy.
- Clipboard URL monitoring maps to the Windows clipboard-viewer chain (SetClipboardViewer /
  ChangeClipboardChain) and WM_DRAWCLIPBOARD delivery (Win32 API documentation, Microsoft Learn).
- Scheduled wake from sleep relates to Windows power-management wake timers (Win32 power
  management documentation); the app text says wake timers must be enabled in Windows settings.
- Settings footprint maps to the Windows Registry API (RegCreateKeyEx / RegQueryValueEx /
  RegSetValueEx), Win32 only; no RFC applies.

## 4. Open questions

1. Where is the queue-concurrency setting read from the registry, and what is the effective limit
   if registry and per-queue schedule record disagree?
2. Exact state enum values and all transition edges for pause/resume/cancel/retry (status labels
   and the queue pump use numeric states; no enum symbol recovered).
3. Scheduler dialog save path: which fields map to `+4`, `+8` (default 120), `+0xc`, `+0x23` (the
   start-delay flag), and how one-time date mode is set versus weekday-mask mode.
4. Handlers for queued messages 0x1452/0x1453 and exact timer-ID mapping of the main downloader
   window's timer handlers (Ghidra left region 0x486570–0x488320 without function boundaries).
5. Which completion actions are per-queue flags vs global (sleep/hibernate were only seen as text,
   not mapped to fields), and whether any OS task is registered for scheduled start when IDM is
   not running.
6. Category assignment precedence (extension mask vs site rule vs catch-all) and how the
   all-files-to-one-category mode interacts with a per-download category id.
7. Whether the 24 h download-limit state file resets or rolls over across restarts (monitor reads a
   timestamped minute-bucket file; reset behaviour not traced).
8. Full delete cleanup: whether partial temp files and logs are removed for incomplete downloads,
   in addition to queue membership removal.
