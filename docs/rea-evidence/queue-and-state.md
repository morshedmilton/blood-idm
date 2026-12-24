# Queue, scheduler and persisted state

Scope: static analysis of the installed licensed copy plus read-only observation of this machine's config footprint. IDMan.exe was never executed, no download was started, the IDM install folder was not modified and no registry value data was copied. Target SHA-256 `2b73d262c841d23bf33633b84891288ad180b59e1efa75451db7fb65b39bbc02` (PE, image base 0x400000). Citations are VAs in that image + Ghidra 12.2 (headless scratch project, JDK 25); `FUN_` names are Ghidra labels at those entry VAs. Wide UI strings located by the raw scan are cited as file offsets.
Method: REA CLI `inspect-pe-imports` (evidence `ev_af4da939511ca1bd9d4bfde7f754599b75749c7dddf10b04606b96f6c858ee8d`) confirmed ADVAPI32/USER32/SHELL32 imports. REA's fresh Ghidra import hit its 330 s startup deadline (REA_GHIDRA_STARTUP_TIMEOUT_MS) and REA rejects opening an existing Ghidra project on Windows (`unsupported_host`), so deep procedure reading used Ghidra headless 12.2 on a scratch copy.

## 1. Observed behaviors
### Categories

- Five default categories are created when the FoldersTree key has no category subkeys: archive
  (`Compressed`), office documents (`Documents`), audio (`Music`), programs/installers (`Programs`)
  and video (`Video`); each gets a default extension mask and a folder under the user's profile,
  except in a migration case where folder names differ. — `FUN_004ca4d0` @0x4ca4d0 (default
  creation block; name strings 0x319fb0, 0x319fc4, 0x319fd0, 0x319fe4, 0x319fa2).
- Category configuration is stored per category under
  `HKCU\Software\DownloadManager\FoldersTree\<category>` with fields `ID`, `mask`, `pathW`,
  `rememberLastPath`, `forSiteOnly`, `sites`; visibility is stored on the root key. — save
  `FUN_004c93c0` @0x4c93c0, visibility `FUN_004c8e10` @0x4c8e10 (key VA 0x71aecc; field string VAs
  0x71affc, 0x71b004, 0x71b010, 0x71b024); observed subkeys `Compressed`, `Documents`, `Music`,
  `Programs`, `Video` with those value names.
- Deleting a category deletes its registry subkey and rewrites the remaining list; when the last
  category is deleted a root marker value (`AFD`) is set, and default seeding is skipped on the
  next start when that marker is present. — `FUN_004ca2f0` @0x4ca2f0 (RegDeleteKeyW + `AFD` write),
  marker check in `FUN_004ca4d0`.
- Categories can combine a file-type mask with a site-only allow list and "remember last path";
  downloads carry a `categoryID` value, and a `General` bucket covers types not matched by any
  category. — value names observed on `<id>` records; category fields above; UI strings file offsets
  0x40e81a, 0x40e9a6, 0x40f464, 0x40f508, 0x326d4c, 0x32b108.

### Queues and ordering
- Two queues are created on startup: id 1 (main download queue) and id 2 (synchronization queue); further queues are discovered from `q_*.dt` files under the app `Scheduler` folder (numeric id > 2) and kept in ascending id order. — `FUN_0051bb60` @0x51bb60, `FUN_0051b8b0` @0x51b8b0, `FUN_0051c170` @0x51c170; queue-name strings file offsets 0x3246b0, 0x3246c8.
- Queue membership is persisted in two places: a per-queue data file `<appdata>\Scheduler\q_<id>.dt` (VA 0x716930) and, for queue 1 only, the registry value `Queue` under `Software\DownloadManager\Queue` (VAs 0x7168b0, 0x7168a8). On load the file wins; if the queue-1 file is absent the registry list is parsed as fallback. — save `FUN_0049e3b0` @0x49e3b0 (then `FUN_0049d8f0` @0x49d8f0 for id==1); load `FUN_0049ee60` @0x49ee60; fallback `FUN_0049e9a0` @0x49e9a0; files `q_1.dt`, `s_1.dt` observed in `%APPDATA%\IDM\Scheduler`.
- Each download's queue membership is the `queueID` value on its registry record `Software\DownloadManager\<id>` (VA 0x716948); adding/moving sets it and rewrites the queues, removing clears it to 0. — `FUN_0049e610` @0x49e610, `FUN_0049e730` @0x49e730, `FUN_0049e000` @0x49e000.
- Queue order is list order: selected downloads append in list-row order, the queue file preserves that order, and the pump walks the list head to tail. — `FUN_00466260` @0x466260, `FUN_0049e290` @0x49e290, `FUN_00466c00` @0x466c00.
- New queue = empty data/schedule records; deleting a queue confirms, removes the object and deletes its `q_`/`s_` files; remove-from-queue keeps the download in the main list. — `FUN_0051c000` @0x51c000, `FUN_0049e000` @0x49e000; UI strings file offsets 0x417cfa, 0x417e36, 0x4180be, 0x3246dc.
- "Download later" adds selected files to a chosen queue without starting them; a queue-selection panel can be shown for that action and for batch/Get-All dialogs, and the last selection is remembered in root values `bQueueSelPnlOnDlLt*` / `bQueueSelPnlOnGAL*`. — observed value names; UI strings file offsets 0x41c8e0, 0x41ca40, 0x415894; `CChooseQueueDlg` vftable 0x70d3ec.

### Start/stop, pumping and limits
- Starting a queue marks it active and pumps its items: stopped/paused items start in list order, completed items are skipped (and unlinked when the queue's remove-completed mode is set). — `FUN_00470f70` @0x470f70, `FUN_00466c00` @0x466c00 (state field `download+0x97c`: 0/2 start, 3 complete).
- Queue concurrency ("files at the same time") is a per-queue value persisted as registry `Queue` value `FilesAtTheSameTime` (VA 0x716950) and in the per-queue schedule record; constructor default 1, UI range 1..10. — `FUN_00529a90` @0x529a90 (reads queue +0x54), `FUN_00529fa0` @0x529fa0; wide UI strings file offsets 0x4129de, 0x417be2.
- Stop Queue/Stop All stops in-flight downloads of the selected queue(s), clears active flags, and suppresses queue-finished actions. — `FUN_004863a0` @0x4863a0 calls `FUN_0047fb20(queueID, 1)`; `FUN_0047fb20` @0x47fb20 only runs completion actions when `param_3 == 0`.
- When a queue drains normally, completion actions run: open a configured file (ShellExecuteExW), exit IDM (with confirmation if other downloads are active), turn off the computer, hang up the modem, or sleep/hibernate. — `FUN_0047ff10` @0x47ff10 -> `FUN_0047fb20(queueID, 0)`; strings 0x71efc0, 0x720160, 0x724e00, 0x72c770, 0x727410.
- Connection caps: global `MaxConnectionsNumber` (root key; constructor default 8) and per-server override `Software\DownloadManager\MCN\<site>` value `number`, enumerated at construction. — `FUN_004fffe0` @0x4fffe0, setter `FUN_004ff6c0` @0x4ff6c0 (string VA 0x730cbc; MCN file offsets 0x32fcf4/0x32fd1c/0x32fd3c); wide UI file offsets 0x40db40, 0x40dc0c, 0x40f016.
- Scheduler settings: enabled start/stop flags, minute-precision start and stop times, day-of-week bitmask (default all days), one-time/date mode, completion flags and the volume cap. Defaults when absent: triggers off, start 23:00, stop 07:30, all days. — `FUN_00529fa0` @0x529fa0 (ctor), `FUN_00529a90` @0x529a90 (save), `FUN_00529ca0` @0x529ca0 (load), `FUN_0052af10` / `FUN_0052a170` (`s_<id>.dt`); key VA 0x7165e0, string VAs 0x735688, 0x7356a0, 0x7356f4, 0x735724, 0x716918; observed `s_1.dt` and Scheduler value names `isLimitEnabled`, `m_MBytes`, `m_hours`, `showLimitExceededWarning`.
- The queue timer fires ~every 30 s (SetTimer id 4, 30000 ms) and per queue checks start due (enabled, weekday bit or one-time date, current hh:mm == start time, ~59 s duplicate guard) and stop due (enabled, hh:mm == stop time, queue has items); a secondary branch repeats starts at start-time + N minutes (loader default N=120) until stop time. — OnTimer region 0x487d97–0x4880f0 (`FUN_0051be60` call at 0x487dd3, re-arm 0x4880f0, catch string 0x7149b8), `FUN_0051be60` @0x51be60, `FUN_0052a440` @0x52a440, `FUN_0052ade0` @0x52ade0 (messages 0x1452/0x1453).
- Download limits: optional MB-per-N-hours cap under Scheduler; a runtime monitor keeps per-minute counters over a rolling ~1441-minute (24 h) window in a state file, created when the scheduler timer runs with limits enabled; on exceed all downloads stop and auto-resume at scheduled start time. — `FUN_0049cb30` @0x49cb30, `FUN_004fbd40` @0x4fbd40 (hook 0x487e3c–0x487e6a); strings 0x72af18, 0x72b080.

### Pause / resume / delete
- Pause All targets downloads in state 1 (downloading), prompting in some states, then sends pause to each; Stop All first stops queue processing for every queue then stops downloading items; Resume All restarts items in states 0 or 2 that are not complete. — `FUN_00477310` @0x477310, `FUN_004863a0` @0x4863a0, `FUN_0045d470` @0x45d470 (state at `download+0x97c`); UI strings file offsets 0x41ce04, 0x41cd7a, 0x41ce3e.
- Delete removes selected downloads from every queue, asks the download object to shut down its working state (`FUN_005c6c90`), removes the list entry and record; "delete completed files from disk as well" is a separate opt-in shell file operation; confirmation prompts differ for complete vs incomplete and can be suppressed by root values `bNShConfDelFrLstDlg` / `bNShConfDelUncDlg`. — `FUN_00465ca0` @0x465ca0 (SHFileOperationA/W, `FUN_0051bfa0`, `FUN_0043b660`); UI strings file offsets 0x419092, 0x41914a, 0x41938e, 0x323a48.

### Persisted state and crash recovery

- Every download has a registry record `Software\DownloadManager\<id>` (ids allocated via the
  `maxID` key) whose observed value names include `Status`, `Downloaded`, `FileSize`,
  `LocalFileName`, `LocalPath`, `LogFileName`, `Url0`, `Host`, `Path`, `FileName`, `queueID`,
  `categoryID`, `dateAdded`, `lastTryDate`, `Speed`, `LastModified`, `Referer`, `Cookie`, `UA`.
  Values are not reproduced here. — observed value names on subkeys 1 and 10 of the installed copy;
  record path format string in `FUN_0049e000`/`FUN_0049e610`/`FUN_0049e730`.
- Working data and partial parts live under the configured temp path in `<TempPath>\DwnlData\<username>\<short-name>_<id>\` with `log_<id>.log`; in-progress files are staged under temp names and renamed when finished. — `FUN_0046f560` @0x46f560 (TempPath registry value + `DwnlData` + username; string VA 0x713f2c); rename/delete temp diagnostics 0x73b60c -> `FUN_0055e3d0`, 0x73ba84 -> `FUN_00560300`/`FUN_00562870`, 0x73c2cc -> `FUN_005c6240`; observed folder and log naming under `%APPDATA%\IDM\DwnlData\morsh`. No file contents were read.
- On startup a damaged-registry check offers restoration, leftover unreferenced partial data in the
  temp folder is reported for cleanup, and before resume old parts are checked then rebuilt when
  the part sequence is broken (power loss / process kill warnings). — `FUN_004490f0` @0x4490f0
  (string 0x711be0), string 0x720470, string refs 0x73c874 -> `FUN_00564d60` and 0x73c5cc ->
  `FUN_00563a00` / `FUN_00565b8e`, message block at 0x7282a0.
- List column layout/sort is stored separately in `Software\DownloadManager\ListSettings` (value
  names observed: `FileName`, `DateAdded`, `Queue`, `Size`, `Status`, etc.). — `FUN_004cc3b0`
  @0x4cc3b0 and `FUN_004ccf40` @0x4ccf40; observed key.
- Clipboard URL monitor is opt-in via root value `MonitorUrlClipboard` (VA 0x7123cc). When enabled
  the app joins the Windows clipboard-viewer chain (SetClipboardViewer) on startup and after
  options changes, and leaves it when disabled; a copied URL prompts for one link, several URLs
  prompt as a batch, and an empty result reports no address. — `FUN_00455f30` @0x455f30 (read +
  SetClipboardViewer), startup read in `FUN_0044d0a0` (0x44da39/0x44da53), strings 0x72b970,
  0x7240f4, 0x7240a4; wide option file offsets 0x40cb30, 0x4104a4.
- Footprint observed on this machine: root key `HKCU\Software\DownloadManager` plus subkeys
  `Scheduler`, `Queue`, `FoldersTree`, `MCN`, `ListSettings`, `maxID`, `IDMBI`, `DwnlPanel`, and
  numeric per-download keys; on disk `%APPDATA%\IDM` with `Scheduler`, `DwnlData`, `Grabber`,
  `defextmap.dat`, `urlexclist.dat`. No values or internal file formats recorded.

## 2. Inferred behaviors

- INFERENCE — `FilesAtTheSameTime` is only written to registry by `FUN_00529a90`; no registry read
  of that name was found (single xref at 0x529c80). It is probably read back from the per-queue
  `s_<id>.dt` record or initialised from defaults at runtime; the exact runtime read path is not
  established.
- INFERENCE — State codes at `download+0x97c`: 1 = downloading, 3 = complete, 0 = stopped/queued,
  2 = paused/queued, 5 = another non-running category; names come only from comparison context in
  Pause/Resume/Stop/Delete handlers, not from symbols.
- INFERENCE — Messages 0x1452 / 0x1453 posted by `FUN_0051be60` mean "start this queue now" and
  "stop this queue now"; their handler bodies were not decompiled.
- INFERENCE — Category resolution applies extension mask matching plus optional site-only filter;
  precedence between site rule, mask and "remember last path" was not verified in code.
- INFERENCE — The periodic-start branch in `FUN_0052a440` (start time + multiples of loader field
  +8, default 120 min, bounded by stop time) implements a delayed/repeating schedule; UI wording
  for the two flags used (`+4`, `+0x23`) is not confirmed.
- INFERENCE — Delete of a download likely also removes its `DwnlData` subfolder; the handler calls
  `FUN_005c6c90`, which only adjusts shutdown flags / notifies child windows, so file deletion was
  not confirmed.
- INFERENCE — Queue id 2 is the synchronization queue named in `FUN_0051bb60`; mapping of the two
  name strings to id 1/id 2 rests on queue 1 being the registry-backed main queue.

## 3. Public standard mapping

- Pause/resume and part rebuilding rely on HTTP byte-range resume: RFC 9110 §14.1.2 (Range),
  §14.2 (Range Requests), §14.4 (Content-Range), §15.3.7 (206 Partial Content); restart-from-zero
  fallback when resume is refused relates to RFC 9110 §15.3.1 (200) and Accept-Ranges §14.3.
- Queue/scheduler/concurrency policy, temp-part layout and registry layout have no HTTP/FTP
  standard equivalent; they are implementation policy.
- Clipboard URL monitoring maps to the Windows clipboard-viewer chain (SetClipboardViewer /
  ChangeClipboardChain) and WM_DRAWCLIPBOARD delivery (Win32 API documentation, Microsoft Learn).
- Scheduled wake from sleep relates to Windows power-management wake timers (Win32 power
  management documentation); the app text says wake timers must be enabled in Windows settings.
- Registry footprint maps to the Windows Registry API (RegCreateKeyEx / RegQueryValueEx /
  RegSetValueEx), Win32 only; no RFC applies.

## 4. Open questions

1. Where is `FilesAtTheSameTime` read from registry, and what is the effective limit if both
   registry and `s_<id>.dt` disagree?
2. Exact state enum values and all transition edges for pause/resume/cancel/retry (status text
   "Unfinished"/"Finished" and the queue pump use numeric states; no enum symbol recovered).
3. Scheduler dialog save path: which fields map to `+4`, `+8` (default 120), `+0xc`, `+0x23`
   (`isStartDilay`), and how the one-time date mode is set vs weekday mask mode.
4. Handlers for queued messages 0x1452/0x1453 and the exact timer IDs of all CDownloaderDlg
   handlers (Ghidra left the timer-handler region 0x486570–0x488320 without function boundaries).
5. Which scheduler actions are hard-coded per queue vs global (sleep/hibernate flags were only
   seen as text, not mapped to fields), and whether IDM registers any OS task for scheduled start
   when not running.
6. Category assignment precedence (extension mask vs site rule vs General fallback) and how
   "All files to one category" interacts with per-download `categoryID`.
7. Whether the 24 h download-limit state file is reset or carried across restarts (monitor reads a
   file with a timestamp gate and minute buckets; reset/rollover behaviour not traced).
8. Full OnDel data cleanup: whether partial temp files and logs are deleted for incomplete
   downloads as well as queue memberships.
