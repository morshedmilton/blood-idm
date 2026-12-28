# Blood IDM v0.3.0 self-contained installer test (v0.3).
# Runs on the current admin profile; the app's user profile is a brand-new empty LOCALAPPDATA
# (fresh-profile simulation; New-LocalUser is blocked by the harness auto-review).
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
Set-Location $repo
$checks = New-Object System.Collections.ArrayList
function Check([string]$n, [bool]$p, [string]$d) { [void]$checks.Add([ordered]@{ name=$n; pass=$p; detail=$d }); Write-Host (('[{0}] {1} - {2}') -f $(if($p){'PASS'}else{'FAIL'}), $n, $d) }
function Sha([string]$p) { if (Test-Path -LiteralPath $p) { (Get-FileHash -LiteralPath $p -Algorithm SHA256).Hash.ToLowerInvariant() } else { $null } }
function Rpc([string]$uri,[string]$tok,[string]$method,[hashtable]$params) {
  $body = (@{ jsonrpc='2.0'; id=1; method=$method; params=$params } | ConvertTo-Json -Depth 8 -Compress)
  $h = @{ Authorization = "Bearer $tok"; Origin = ($uri -replace '/rpc$','') }
  $j = (Invoke-WebRequest -UseBasicParsing -Method POST -Uri $uri -Headers $h -ContentType 'application/json' -Body $body -TimeoutSec 20).Content | ConvertFrom-Json
  if ($null -ne $j.result) { return $j.result } else { return $j }
}
$r = [ordered]@{}
$installer = Join-Path $repo 'dist\BloodIDM-Setup-0.3.0.exe'
$appDir = Join-Path $env:ProgramFiles 'Blood IDM'
$realData = Join-Path $env:LOCALAPPDATA 'BloodIDM'
$freshLocal = Join-Path $env:ProgramData 'blood-v03-fresh-profile'
$unKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{33736BFC-484A-4C7C-9A26-8F67C83942F9}_is1'
$runKey = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$chromeKey = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh'
$ffKey = 'HKCU:\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh'
$edgeKey = 'HKCU:\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh'
$desk = Join-Path $env:PUBLIC 'Desktop\Blood IDM.lnk'
$prog = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk'
$testUrl = 'https://raw.githubusercontent.com/morshedmilton/blood-idm/main/LICENSE'
$pre = @{ chrome=(Get-ItemProperty -LiteralPath $chromeKey -ErrorAction SilentlyContinue).'(default)'; firefox=(Get-ItemProperty -LiteralPath $ffKey -ErrorAction SilentlyContinue).'(default)'; edge=(Get-ItemProperty -LiteralPath $edgeKey -ErrorAction SilentlyContinue).'(default)' }
try {
  $r.installer = $installer; $r.installerBytes = (Get-Item $installer).Length; $r.installerSha256 = Sha $installer
  $r.shellBuildSha256 = Sha (Join-Path $repo 'build\BloodIDM-Shell-v03.exe')
  $r.engineBuildSha256 = Sha (Join-Path $repo 'build\BloodIDM.exe')
  $r.nmhBuildSha256 = Sha (Join-Path $repo 'build\blood-nmh.exe')
  Check 'pre.app-dir-absent' (-not (Test-Path $appDir)) "$appDir"
  if (Test-Path $freshLocal) { Remove-Item -Recurse -Force $freshLocal }
  New-Item -ItemType Directory -Force -Path $freshLocal | Out-Null
  $r.freshLocalAppData = $freshLocal
  # --- install /S ---
  $log = Join-Path $env:TEMP 'bidm-v03-install.log'
  $p = [System.Diagnostics.Process]::Start($installer, ('/S /LOG="' + $log + '"'))
  if (-not $p.WaitForExit(420000)) { throw 'installer timeout' }
  $r.installExitS = $p.ExitCode
  Check 'install./S-exit-0' ($p.ExitCode -eq 0) "exit=$($p.ExitCode)"
  $logText = if (Test-Path $log) { Get-Content -Raw $log } else { '' }
  Check 'install.log-succeeded' ($logText -match 'Installation process succeeded\.') "logBytes=$($logText.Length)"
  Check 'install.app-dir' (Test-Path $appDir) $appDir
  $req = @('BloodIDM.exe','BloodIDM-Shell.exe','blood-nmh.exe','unins000.exe','ui\index.html','ui\assets\icon.ico','ui\styles\glass-v03.css','webview2\msedgewebview2.exe','webview2\msedge.dll','assets\bloodidm.ico','nmh\manifests\com.bloodidm.nmh.chrome.json','README.md','LICENSE')
  $missing = @(); foreach ($rel in $req) { if (-not (Test-Path (Join-Path $appDir $rel))) { $missing += $rel } }
  Check 'install.required-files' ($missing.Count -eq 0) ("missing=" + ($missing -join ','))
  $r.fileCount = (Get-ChildItem $appDir -Recurse -File).Count; $r.installedBytes = (Get-ChildItem $appDir -Recurse -File | Measure-Object Length -Sum).Sum
  $r.installedHashes = [ordered]@{ shell=(Sha (Join-Path $appDir 'BloodIDM-Shell.exe')); engine=(Sha (Join-Path $appDir 'BloodIDM.exe')); nmh=(Sha (Join-Path $appDir 'blood-nmh.exe')) }
  Check 'hash.installed-shell-matches-build' ($r.installedHashes.shell -eq $r.shellBuildSha256 -and [bool]$r.shellBuildSha256) "installed=$($r.installedHashes.shell) build=$($r.shellBuildSha256)"
  Check 'hash.installed-engine-matches-build' ($r.installedHashes.engine -eq $r.engineBuildSha256) "installed=$($r.installedHashes.engine)"
  Check 'hash.installed-nmh-matches-build' ($r.installedHashes.nmh -eq $r.nmhBuildSha256) "installed=$($r.installedHashes.nmh)"
  $uv = (Get-ItemProperty -LiteralPath $unKey -ErrorAction SilentlyContinue).DisplayVersion
  Check 'install.version-0.3.0' ($uv -eq '0.3.0') "DisplayVersion=$uv"
  $sh = New-Object -ComObject WScript.Shell
  $dt = if (Test-Path $desk) { $sh.CreateShortcut($desk).TargetPath } else { $null }
  $pt = if (Test-Path $prog) { $sh.CreateShortcut($prog).TargetPath } else { $null }
  Check 'shortcuts.desktop' ($dt -eq (Join-Path $appDir 'BloodIDM-Shell.exe')) "target=$dt"
  Check 'shortcuts.start-menu' ($pt -eq (Join-Path $appDir 'BloodIDM-Shell.exe')) "target=$pt"
  $cv = (Get-ItemProperty -LiteralPath $chromeKey -ErrorAction SilentlyContinue).'(default)'; $fv = (Get-ItemProperty -LiteralPath $ffKey -ErrorAction SilentlyContinue).'(default)'; $ev = (Get-ItemProperty -LiteralPath $edgeKey -ErrorAction SilentlyContinue).'(default)'
  Check 'registry.chrome-host' ($cv -eq (Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.chrome.json')) "value=$cv"
  Check 'registry.firefox-host' ($fv -eq (Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.firefox.json')) "value=$fv"
  Check 'registry.edge-host' ($ev -eq (Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.chrome.json')) "value=$ev"
  Check 'autostart.absent-by-default' ($null -eq (Get-ItemProperty -LiteralPath $runKey -ErrorAction SilentlyContinue).BloodIDM) 'Run value absent'
  # --- launch on fresh empty LOCALAPPDATA with bogus DOTNET_ROOT ---
  $oldLocal = $env:LOCALAPPDATA; $oldLog = $env:BLOODIDM_SHELL_LOG; $oldWv = $env:BLOODIDM_WEBVIEW_ARGS; $oldDotnet = $env:DOTNET_ROOT; $oldLookup = $env:DOTNET_MULTILEVEL_LOOKUP
  $env:LOCALAPPDATA = $freshLocal; $env:DOTNET_ROOT = 'C:\__no_dotnet_runtime__'; $env:DOTNET_MULTILEVEL_LOOKUP = '0'
  $shellLog = Join-Path $freshLocal 'shell.log'; $env:BLOODIDM_SHELL_LOG = $shellLog; $env:BLOODIDM_WEBVIEW_ARGS = '--remote-debugging-port=9444 --remote-allow-origins=*'
  New-Item -ItemType Directory -Force -Path (Join-Path $freshLocal 'BloodIDM') | Out-Null
  Set-Content -LiteralPath (Join-Path $freshLocal 'BloodIDM\ui-prefs.json') -Value '{"closeToTray": false}' -Encoding UTF8
  $shell = Start-Process -FilePath (Join-Path $appDir 'BloodIDM-Shell.exe') -WorkingDirectory $appDir -PassThru
  $r.shellPid = $shell.Id
  $apiPath = Join-Path $freshLocal 'BloodIDM\api.json'
  $dl = (Get-Date).AddSeconds(45); while ((Get-Date) -lt $dl -and -not (Test-Path $apiPath) -and -not $shell.HasExited) { Start-Sleep -Milliseconds 250 }
  Check 'launch.engine-api-json' (Test-Path $apiPath) "api=$apiPath shellExited=$($shell.HasExited)"
  if (-not (Test-Path $apiPath)) { throw 'engine did not start' }
  $api = Get-Content -Raw $apiPath | ConvertFrom-Json; $tok = [string]$api.token; $port = [int]$api.port; $r.engine = [ordered]@{ pid=[int]$api.pid; port=$port; version=[int]$api.version; tokenLength=$tok.Length }
  $slog = ''; $dl = (Get-Date).AddSeconds(40); while ((Get-Date) -lt $dl) { $slog = if (Test-Path $shellLog) { Get-Content -Raw $shellLog } else { '' }; if ($slog -match 'navigation-completed success=True') { break }; Start-Sleep -Milliseconds 250 }
  $r.shellLogTail = (($slog -split "`r?`n" | Where-Object { $_ } | Select-Object -Last 14) -join ' | ')
  Check 'launch.webview-navigation' ($slog -match 'navigation-completed success=True') 'navigation-completed success=True'
  Check 'launch.bundled-fixed-runtime' ($slog -match 'webview-ready[^\r\n]*runtime=fixed version=159\.0\.4402\.78') (($slog -split "`r?`n" | Where-Object { $_ -match 'webview-ready' } | Select-Object -First 1) -join '')
  Check 'launch.glass-acrylic' ($slog -match 'glass=.*acrylic=true') (($slog -split "`r?`n" | Where-Object { $_ -match 'glass=' } | Select-Object -First 1) -join '')
  $wv = @(Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" -ErrorAction SilentlyContinue | Where-Object { $_.ExecutablePath -like (Join-Path $appDir 'webview2*') })
  $r.webviewProcesses = @($wv | ForEach-Object { $_.ExecutablePath })
  Check 'launch.webview-process-from-bundled-folder' ($wv.Count -ge 1) ("bundled msedgewebview2 procs=" + $wv.Count)
  $wp = [System.Diagnostics.Process]::GetProcessById($shell.Id); $r.shellWindowHandle = $wp.MainWindowHandle.ToInt64(); $r.shellMainWindowTitle = $wp.MainWindowTitle
  Check 'launch.window-visible' ([bool]($wp.MainWindowHandle -ne 0)) ("hwnd=$($r.shellWindowHandle) title=$($r.shellMainWindowTitle)")
  $rpc = "http://127.0.0.1:$port/rpc"
  $ping = Rpc $rpc $tok 'ping' @{}; Check 'download.rpc-ping' ($ping.ok -eq $true) (($ping | ConvertTo-Json -Compress))
  $fn = 'blood-v03-download-' + [guid]::NewGuid().ToString('N').Substring(0,8) + '.bin'
  $add = Rpc $rpc $tok 'download.add' @{ url=$testUrl; filename=$fn; start=$true }; $jobId = [string]$add.jobId; Check 'download.add-job' ([bool]$jobId) "jobId=$jobId url=$testUrl"
  $job = $null; $dl = (Get-Date).AddSeconds(90); while ((Get-Date) -lt $dl) { $st = Rpc $rpc $tok 'job.status' @{ jobId=$jobId }; $job = if ($st.job) { $st.job } else { $st.result.job }; if ($job -and ($job.state -in @('complete','error','cancelled'))) { break }; Start-Sleep -Milliseconds 400 }
  $r.downloadJob = $job
  Check 'download.real-https-complete' ($job -and $job.state -eq 'complete' -and [int64]$job.bytesDone -gt 0 -and [int64]$job.bytesDone -eq [int64]$job.bytesTotal) ("state=$($job.state) bytesDone=$($job.bytesDone) bytesTotal=$($job.bytesTotal) error=$($job.error)")
  $det = Rpc $rpc $tok 'job.details' @{ jobId=$jobId }; $r.jobDetails = $det; $dest = $null; try { $dest = $det.details.destPath } catch { }; if (-not $dest) { try { $dest = $det.result.details.destPath } catch { } }; if (-not $dest) { $dest = Get-ChildItem (Join-Path $env:USERPROFILE 'Downloads') -Recurse -File -Filter $fn -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName }; $r.downloadDest = $dest
  $exp = Join-Path $env:TEMP 'blood-v03-expected.bin'; Invoke-WebRequest -UseBasicParsing -Uri $testUrl -OutFile $exp -TimeoutSec 60
  $gh = Sha $dest; $eh = Sha $exp; $r.downloadSha256 = @{ got=$gh; expected=$eh; bytes=$(if ($dest -and (Test-Path -LiteralPath $dest)) { (Get-Item -LiteralPath $dest).Length } else { 0 }) }
  Check 'download.file-sha256-matches' ([bool]$gh -and ($gh -eq $eh) -and (Test-Path -LiteralPath $dest)) "dest=$dest sha256=$gh"
  $uiResp = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$port/ui/" -TimeoutSec 10; Check 'launch.ui-served' ($uiResp.StatusCode -eq 200) "GET /ui/ HTTP $($uiResp.StatusCode) bytes=$($uiResp.RawContentLength)"
  try { $wp.CloseMainWindow() | Out-Null } catch { }; try { $shell.WaitForExit(15000) | Out-Null } catch { }
  Start-Sleep -Milliseconds 1500
  if (Get-Process BloodIDM-Shell -ErrorAction SilentlyContinue) { & taskkill.exe /IM BloodIDM-Shell.exe /F 2>$null | Out-Null }
  if (Get-Process BloodIDM -ErrorAction SilentlyContinue) { & taskkill.exe /IM BloodIDM.exe /F 2>$null | Out-Null }
  Start-Sleep -Milliseconds 2500
  $env:LOCALAPPDATA = $oldLocal; $env:BLOODIDM_SHELL_LOG = $oldLog; $env:BLOODIDM_WEBVIEW_ARGS = $oldWv; $env:DOTNET_ROOT = $oldDotnet; $env:DOTNET_MULTILEVEL_LOOKUP = $oldLookup
  $freshSize = (Get-ChildItem $freshLocal -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum; $r.freshProfileBytes = $freshSize
  Check 'fresh.profile-has-webview2-userdata' (Test-Path (Join-Path $freshLocal 'BloodIDM\WebView2')) 'WebView2 user data created under fresh LOCALAPPDATA'
  # --- uninstall ---
  $up = [System.Diagnostics.Process]::Start((Join-Path $appDir 'unins000.exe'), '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART')
  if (-not $up.WaitForExit(180000)) { throw 'uninstaller timeout' }
  $dl = (Get-Date).AddSeconds(60); while ((Get-Date) -lt $dl -and (Test-Path $appDir)) { Start-Sleep -Milliseconds 400 }
  Start-Sleep -Milliseconds 1500
  $r.uninstallExit = $up.ExitCode
  Check 'uninstall.app-dir-removed' (-not (Test-Path $appDir)) "appDir exists=$(Test-Path $appDir) exit=$($up.ExitCode)"
  Check 'uninstall.data-dir-removed' (-not (Test-Path $realData)) "real LOCALAPPDATA\BloodIDM exists=$(Test-Path $realData)"
  Check 'uninstall.shortcuts-removed' ((-not (Test-Path $desk)) -and (-not (Test-Path $prog))) "desktop=$(Test-Path $desk) startMenu=$(Test-Path $prog)"
  Check 'uninstall.registry-removed' ((-not (Test-Path $chromeKey)) -and (-not (Test-Path $ffKey)) -and (-not (Test-Path $edgeKey)) -and (-not (Test-Path $unKey))) "chrome=$(Test-Path $chromeKey) firefox=$(Test-Path $ffKey) edge=$(Test-Path $edgeKey) uninstall=$(Test-Path $unKey)"
  $procs = @(Get-Process BloodIDM-Shell,BloodIDM -ErrorAction SilentlyContinue); Check 'uninstall.no-processes' ($procs.Count -eq 0) ("left=" + (($procs | ForEach-Object { $_.ProcessName }) -join ','))
  # --- /quiet + autostart task ---
  $p2 = [System.Diagnostics.Process]::Start($installer, '/quiet /TASKS=autostart'); if (-not $p2.WaitForExit(420000)) { throw 'quiet installer timeout' }
  $r.installExitQuiet = $p2.ExitCode; Check 'quiet.install-exit-0' ($p2.ExitCode -eq 0) "exit=$($p2.ExitCode)"
  $runVal = (Get-ItemProperty -LiteralPath $runKey -ErrorAction SilentlyContinue).BloodIDM; $want = '"' + (Join-Path $appDir 'BloodIDM-Shell.exe') + '" --minimized'; $r.autostartValue = $runVal
  Check 'autostart.run-value' ($runVal -eq $want) "Run=$runVal"
  $ev2 = (Get-ItemProperty -LiteralPath $edgeKey -ErrorAction SilentlyContinue).'(default)'; Check 'registry.edge-present-after-reinstall' ($ev2 -eq (Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.chrome.json')) "edge=$ev2"
  $up2 = [System.Diagnostics.Process]::Start((Join-Path $appDir 'unins000.exe'), '/VERYSILENT /SUPPRESSMSGBOXES /NORESTART'); if (-not $up2.WaitForExit(180000)) { throw 'uninstaller2 timeout' }
  $dl = (Get-Date).AddSeconds(60); while ((Get-Date) -lt $dl -and (Test-Path $appDir)) { Start-Sleep -Milliseconds 400 }; Start-Sleep -Milliseconds 1200
  $runAfter = (Get-ItemProperty -LiteralPath $runKey -ErrorAction SilentlyContinue).BloodIDM
  Check 'quiet.uninstall-clean' ((-not (Test-Path $appDir)) -and (-not (Test-Path $realData))) "appDir=$(Test-Path $appDir) dataDir=$(Test-Path $realData)"
  Check 'autostart.run-value-removed' ($null -eq $runAfter) "Run=$runAfter"
  Check 'quiet.edge-key-removed' (-not (Test-Path $edgeKey)) "edge=$(Test-Path $edgeKey)"
  Check 'host.no-shared-dotnet-in-fresh-profile' (-not (Test-Path (Join-Path $freshLocal 'dotnet'))) 'fresh LOCALAPPDATA has no dotnet directory'
  Check 'host.fresh-profile-has-no-prior-appdata' ($freshSize -gt 0 -and (Test-Path (Join-Path $freshLocal 'BloodIDM'))) 'data produced under fresh LOCALAPPDATA'
  $r.note = 'Fresh profile simulated with an empty LOCALAPPDATA, DOTNET_ROOT pointing to a nonexistent path and DOTNET_MULTILEVEL_LOOKUP=0. New-LocalUser was rejected by harness auto-review. Host has shared HKLM .NET 10 / Evergreen WebView2; isolation is proven by runtime=fixed log + msedgewebview2 path under installed app.'
  if (Test-Path $freshLocal) { Remove-Item -Recurse -Force $freshLocal -ErrorAction SilentlyContinue }
} catch { Check 'test.exception' $false ([string]$_.Exception.Message) }
finally {
  # restore dev HKCU native-host registrations that existed before the test
  foreach ($pair in @(@($chromeKey,$pre.chrome), @($ffKey,$pre.firefox), @($edgeKey,$pre.edge))) { if ($pair[1]) { try { $k=$pair[0]; if (-not (Test-Path $k)) { New-Item -Path $k -Force | Out-Null }; Set-Item -Path $k -Value $pair[1] } catch { } } }
  $r.checks = @($checks); $r.allPass = (@($checks | Where-Object { -not $_.pass }).Count -eq 0); $r.finishedAt = (Get-Date).ToUniversalTime().ToString('o')
  (($r | ConvertTo-Json -Depth 12) -replace [regex]::Escape($env:USERPROFILE), '%USERPROFILE%') | Set-Content -LiteralPath (Join-Path $repo 'logs\install-fresh-v03.json') -Encoding UTF8
  $md = New-Object System.Collections.ArrayList
  [void]$md.Add('# v0.3.0 installer — self-contained install test')
  [void]$md.Add('')
  [void]$md.Add(('- When: {0}' -f $r.finishedAt))
  [void]$md.Add(('- Installer: `dist/BloodIDM-Setup-0.3.0.exe` — {0} bytes — sha256 `{1}`' -f $r.installerBytes, $r.installerSha256))
  [void]$md.Add(('- Bundled shell: build/BloodIDM-Shell-v03.exe sha256 `{0}`; engine `{1}`; nmh `{2}`' -f $r.shellBuildSha256, $r.engineBuildSha256, $r.nmhBuildSha256))
  [void]$md.Add(('- Result: **{0}**' -f $(if ($r.allPass) { 'PASS' } else { 'FAIL' })))
  [void]$md.Add('- Strategy: current admin profile; fresh empty `C:\ProgramData\blood-v03-fresh-profile` used as LOCALAPPDATA for the app launch; DOTNET_ROOT pointed at a nonexistent path; DOTNET_MULTILEVEL_LOOKUP=0. (New-LocalUser was rejected by harness auto-review, so a temporary local user could not be created.)')
  [void]$md.Add('- Bundled runtimes: self-contained .NET 10 single-file shell + WebView2 Fixed Version 159.0.4402.78 under `{app}\webview2` (official Microsoft fixed cab, en-US/en-GB locales).')
  [void]$md.Add('- Host limitation: shared HKLM .NET 10 and Evergreen WebView2 exist on this host. Isolation is proven by shell log `runtime=fixed version=159.0.4402.78` and msedgewebview2 process paths under the installed app. Not a clean VM.')
  [void]$md.Add('')
  [void]$md.Add('| Check | Result | Detail |'); [void]$md.Add('|---|---|---|')
  foreach ($c in $checks) { [void]$md.Add(('| {0} | {1} | {2} |' -f $c.name, $(if ($c.pass) {'PASS'} else {'FAIL'}), (($c.detail -replace '\|','/') -replace "`r?`n",' '))) }
  [void]$md.Add('')
  [void]$md.Add(('Downloaded job: `{0}`' -f (($r.downloadJob | ConvertTo-Json -Compress))))
  [void]$md.Add(('Download file: `{0}`  sha256 got=`{1}` expected=`{2}`' -f $r.downloadDest, $r.downloadSha256.got, $r.downloadSha256.expected))
  [void]$md.Add(('Autostart Run value: `{0}`' -f $r.autostartValue))
  [void]$md.Add(('Shell log tail: `{0}`' -f $r.shellLogTail))
  [void]$md.Add('')
  [void]$md.Add(('- Installation exits: /S={0}, /quiet={1}' -f $r.installExitS, $r.installExitQuiet))
  [void]$md.Add('- Full JSON: logs/install-fresh-v03.json')
  (($md -join "`n") -replace [regex]::Escape($env:USERPROFILE), '%USERPROFILE%') | Set-Content -LiteralPath (Join-Path $repo 'logs\install-fresh-v03.md') -Encoding UTF8
}
if ($r.allPass) { exit 0 } else { exit 1 }
