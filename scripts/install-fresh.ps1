# Blood IDM fresh-profile install smoke test.
# Orchestrate role: creates a temporary local admin user, runs the Actor role as that
# user through a Highest-privilege scheduled task, verifies the result, writes the
# Markdown report, then removes the user/profile/temp files. Password stays in memory.
# Actor role: runs inside the fresh profile: install -> verify -> engine HTTP/RPC -> uninstall.
[CmdletBinding()]
param(
    [Parameter(Mandatory=$true)][ValidateSet('Orchestrate','Actor')][string]$Role,
    [string]$Installer = 'dist\BloodIDM-Setup-0.2.0.exe',
    [string]$ResultPath,
    [string]$ReportPath,
    [switch]$KeepUser
)
$ErrorActionPreference = 'Stop'
$script:Checks = New-Object System.Collections.ArrayList
function Add-Check([string]$Name, [bool]$Pass, [string]$Detail) {
    [void]$script:Checks.Add([ordered]@{ name = $Name; pass = $Pass; detail = $Detail })
    $tag = if ($Pass) { 'PASS' } else { 'FAIL' }
    Write-Host "[$tag] $Name - $Detail"
}
function Get-Sha256([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path)) { return $null }
    return (Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()
}
function Invoke-HttpRaw([string]$Method, [string]$Uri, [hashtable]$Headers, [string]$ContentType, [string]$Body) {
    $splat = @{ UseBasicParsing = $true; Method = $Method; Uri = $Uri; TimeoutSec = 10 }
    if ($Headers) { $splat.Headers = $Headers }
    if ($ContentType) { $splat.ContentType = $ContentType }
    if ($Body) { $splat.Body = $Body }
    try {
        $resp = Invoke-WebRequest @splat
        return @{ status = [int]$resp.StatusCode; body = [string]$resp.Content; bytes = [int64]$resp.RawContentLength }
    } catch {
        $sr = $_.Exception.Response
        if ($null -eq $sr) { return @{ status = 0; body = [string]$_.Exception.Message; bytes = 0 } }
        $code = [int]$sr.StatusCode
        $text = ''
        try {
            $stream = $sr.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($stream)
            $text = $reader.ReadToEnd()
            $reader.Close()
        } catch { }
        return @{ status = $code; body = [string]$text; bytes = 0 }
    }
}
function Get-LnkTarget([string]$Lnk) {
    if (-not (Test-Path -LiteralPath $Lnk)) { return $null }
    $sh = New-Object -ComObject WScript.Shell
    return $sh.CreateShortcut($Lnk).TargetPath
}

if ($Role -eq 'Actor') {
    $r = [ordered]@{}
    $r.startedAt = (Get-Date).ToUniversalTime().ToString('o')
    $appDir = Join-Path $env:ProgramFiles 'Blood IDM'
    $r.appDir = $appDir
    $r.userName = $env:USERNAME
    $r.userProfile = $env:USERPROFILE
    $r.localAppData = $env:LOCALAPPDATA
    $r.computer = $env:COMPUTERNAME
    try {
        $isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
        $r.isAdmin = $isAdmin
        Add-Check 'actor.fresh-identity' (($r.userName -like 'BloodFreshTmp*') -and ($r.userProfile -like "$env:SystemDrive\Users\BloodFreshTmp*") -and ($env:LOCALAPPDATA -like "$env:SystemDrive\Users\BloodFreshTmp*")) "user=$($r.userName) profile=$($r.userProfile) localAppData=$($r.localAppData)"
        Add-Check 'actor.elevated-admin' $isAdmin "isAdmin=$isAdmin"
        $priorData = Test-Path (Join-Path $env:LOCALAPPDATA 'BloodIDM')
        $r.appDataBefore = $priorData
        Add-Check 'actor.fresh-no-prior-appdata' (-not $priorData) "LOCALAPPDATA\BloodIDM existed=$priorData"
        $installerFull = (Resolve-Path -LiteralPath $Installer).Path
        $r.installer = $installerFull
        $r.installerSha256 = Get-Sha256 $installerFull
        $installerLog = Join-Path $env:TEMP 'blood-install.log'
        $r.installerLog = $installerLog
        $ip = Start-Process -FilePath $installerFull -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',("/LOG=$installerLog") -PassThru -Wait
        $r.installerExitCode = $ip.ExitCode
        Add-Check 'install.exit-code-0' ($ip.ExitCode -eq 0) "exit=$($ip.ExitCode)"
        $logText = ''
        if (Test-Path -LiteralPath $installerLog) { $logText = Get-Content -Raw -LiteralPath $installerLog }
        Add-Check 'install.log-succeeded' ($logText -match 'Installation process succeeded\.') "log=$installerLog bytes=$($logText.Length)"
        Add-Check 'install.app-dir-exists' (Test-Path -LiteralPath $appDir) "appDir=$appDir"
        $required = @('BloodIDM.exe','BloodIDM-Shell.exe','blood-nmh.exe','unins000.exe','ui\index.html','ui\assets\icon.ico','nmh\manifests\com.bloodidm.nmh.chrome.json','nmh\manifests\com.bloodidm.nmh.firefox.json','README.md','LICENSE')
        $files = [ordered]@{}
        $missing = @()
        foreach ($rel in $required) {
            $fp = Join-Path $appDir $rel
            $exists = Test-Path -LiteralPath $fp
            if (-not $exists) { $missing += $rel }
            $files[$rel] = [ordered]@{ exists = $exists; bytes = $(if ($exists) { (Get-Item -LiteralPath $fp).Length } else { 0 }); sha256 = $(if ($exists) { Get-Sha256 $fp } else { $null }) }
        }
        $r.files = $files
        Add-Check 'files.required-present' ($missing.Count -eq 0) ("present=" + ($required.Count - $missing.Count) + '/' + $required.Count + ' missing=' + ($missing -join ','))
        $all = @(Get-ChildItem -LiteralPath $appDir -Recurse -File -ErrorAction SilentlyContinue)
        $r.fileCount = $all.Count
        $r.totalBytes = ($all | Measure-Object -Property Length -Sum).Sum
        $r.uiShellPresent = Test-Path -LiteralPath (Join-Path $appDir 'ui\shell')
        Add-Check 'files.no-ui-shell-dev-folder' (-not $r.uiShellPresent) "ui\shell present=$($r.uiShellPresent)"
        $chromeMan = Get-Content -Raw -LiteralPath (Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.chrome.json') | ConvertFrom-Json
        $ffMan = Get-Content -Raw -LiteralPath (Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.firefox.json') | ConvertFrom-Json
        $r.manifests = [ordered]@{ chromePath = $chromeMan.path; chromeOrigin = ($chromeMan.allowed_origins -join ','); firefoxPath = $ffMan.path; firefoxExtension = ($ffMan.allowed_extensions -join ',') }
        Add-Check 'manifests.point-to-installed-nmh' (($chromeMan.path -eq (Join-Path $appDir 'blood-nmh.exe')) -and ($ffMan.path -eq (Join-Path $appDir 'blood-nmh.exe')) -and ($chromeMan.allowed_origins -contains 'chrome-extension://caggjiglglibaojhnehgfphmopcmapab/') -and ($ffMan.allowed_extensions -contains '{bd2f9483-8522-42f4-a849-9ae97a8a22d8}')) "chrome=$($chromeMan.path) firefox=$($ffMan.path)"
        $desk = Join-Path $env:PUBLIC 'Desktop\Blood IDM.lnk'
        $prog = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk'
        $dt = Get-LnkTarget $desk
        $pt = Get-LnkTarget $prog
        $r.shortcuts = [ordered]@{ desktop = [ordered]@{ path = $desk; exists = (Test-Path -LiteralPath $desk); target = $dt }; startMenu = [ordered]@{ path = $prog; exists = (Test-Path -LiteralPath $prog); target = $pt } }
        $shellExe = Join-Path $appDir 'BloodIDM-Shell.exe'
        Add-Check 'shortcuts.desktop-target' ((Test-Path -LiteralPath $desk) -and ($dt -eq $shellExe)) "$desk -> $dt"
        Add-Check 'shortcuts.start-menu-target' ((Test-Path -LiteralPath $prog) -and ($pt -eq $shellExe)) "$prog -> $pt"
        $chromeKey = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh'
        $ffKey = 'HKCU:\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh'
        $chromeVal = (Get-ItemProperty -LiteralPath $chromeKey -ErrorAction SilentlyContinue).'(default)'
        $ffVal = (Get-ItemProperty -LiteralPath $ffKey -ErrorAction SilentlyContinue).'(default)'
        $expChrome = Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.chrome.json'
        $expFf = Join-Path $appDir 'nmh\manifests\com.bloodidm.nmh.firefox.json'
        $r.hkcu = [ordered]@{ chrome = $chromeVal; firefox = $ffVal; whoami = [Security.Principal.WindowsIdentity]::GetCurrent().Name }
        Add-Check 'hkcu.chrome-native-host' ($chromeVal -eq $expChrome) "value=$chromeVal expected=$expChrome"
        Add-Check 'hkcu.firefox-native-host' ($ffVal -eq $expFf) "value=$ffVal expected=$expFf"
        $unKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{33736BFC-484A-4C7C-9A26-8F67C83942F9}_is1'
        $unProp = Get-ItemProperty -LiteralPath $unKey -ErrorAction SilentlyContinue
        $r.uninstallKeyDuringInstall = [ordered]@{ path = $unKey; exists = ($null -ne $unProp); displayVersion = $(if ($unProp) { $unProp.DisplayVersion } else { $null }); installLocation = $(if ($unProp) { $unProp.InstallLocation } else { $null }) }
        Add-Check 'uninstall-key.present-0.2.0' (($null -ne $unProp) -and ($unProp.DisplayVersion -eq '0.2.0')) "DisplayVersion=$($unProp.DisplayVersion) InstallLocation=$($unProp.InstallLocation)"
        $engineExe = Join-Path $appDir 'BloodIDM.exe'
        $outFile = Join-Path $env:TEMP 'blood-engine.out.log'
        $errFile = Join-Path $env:TEMP 'blood-engine.err.log'
        $engine = Start-Process -FilePath $engineExe -ArgumentList '--ui',('"' + (Join-Path $appDir 'ui') + '"') -RedirectStandardOutput $outFile -RedirectStandardError $errFile -PassThru -WindowStyle Hidden
        $r.enginePid = $engine.Id
        $apiPath = Join-Path $env:LOCALAPPDATA 'BloodIDM\api.json'
        $deadline = (Get-Date).AddSeconds(30)
        while (((Get-Date) -lt $deadline) -and (-not (Test-Path -LiteralPath $apiPath)) -and (-not $engine.HasExited)) { Start-Sleep -Milliseconds 200 }
        $apiExists = Test-Path -LiteralPath $apiPath
        Add-Check 'engine.api-json-written' $apiExists "path=$apiPath"
        if (-not $apiExists) { throw 'engine did not write api.json' }
        $api = Get-Content -Raw -LiteralPath $apiPath | ConvertFrom-Json
        $token = [string]$api.token
        $r.engine = [ordered]@{ pid = $engine.Id; descriptorPid = [int]$api.pid; port = [int]$api.port; version = [int]$api.version; tokenLength = $token.Length; localAppData = $env:LOCALAPPDATA }
        Add-Check 'engine.descriptor-pid-matches' ([int]$api.pid -eq $engine.Id) "descriptor pid=$($api.pid) started pid=$($engine.Id) port=$($api.port)"
        Add-Check 'engine.descriptor-version-and-token' (([int]$api.version -eq 1) -and ($token.Length -eq 64)) "version=$($api.version) tokenLength=$($token.Length)"
        $readyLine = ''
        $deadline = (Get-Date).AddSeconds(10)
        while ((Get-Date) -lt $deadline) {
            if (Test-Path -LiteralPath $outFile) { $readyLine = [string](Get-Content -Raw -LiteralPath $outFile -ErrorAction SilentlyContinue) }
            if ($readyLine -match 'Blood IDM ready at http://127\.0\.0\.1:\d+/ui/') { break }
            Start-Sleep -Milliseconds 200
        }
        $readyTrim = ($readyLine -replace '\s+$','')
        $r.engine.readyLine = $readyTrim
        $expectedReady = "Blood IDM ready at http://127.0.0.1:$([int]$api.port)/ui/"
        Add-Check 'engine.ready-line' ($readyTrim -match [regex]::Escape($expectedReady)) "stdout=$readyTrim"
        Add-Check 'engine.still-running' (-not $engine.HasExited) "HasExited=$($engine.HasExited)"
        $port = [int]$api.port
        $uiResp = Invoke-HttpRaw 'GET' "http://127.0.0.1:$port/ui/" $null $null $null
        $r.httpUi = [ordered]@{ url = "http://127.0.0.1:$port/ui/"; status = $uiResp.status; bytes = $uiResp.bytes; containsTitle = ($uiResp.body -match 'Blood IDM') }
        Add-Check 'http.ui-get-200' (($uiResp.status -eq 200) -and ($uiResp.bytes -gt 0)) "GET /ui/ -> HTTP $($uiResp.status), $($uiResp.bytes) bytes"
        $authHeaders = @{ Authorization = "Bearer $token" }
        $pingBody = '{"jsonrpc":"2.0","id":1,"method":"ping","params":{}}'
        $pingResp = Invoke-HttpRaw 'POST' "http://127.0.0.1:$port/rpc" $authHeaders 'application/json' $pingBody
        $pingText = ([string]$pingResp.body) -replace '\s+',' '
        $r.rpcPing = [ordered]@{ url = "http://127.0.0.1:$port/rpc"; request = $pingBody; auth = 'Authorization: Bearer <redacted>'; status = $pingResp.status; body = $pingText }
        Add-Check 'rpc.ping-ok-true' (($pingResp.status -eq 200) -and ($pingText -match '"ok":true')) "POST /rpc ping -> HTTP $($pingResp.status) body=$pingText"
        $badResp = Invoke-HttpRaw 'POST' "http://127.0.0.1:$port/rpc" $null 'application/json' $pingBody
        $r.rpcNoAuth = [ordered]@{ status = $badResp.status; body = ([string]$badResp.body) -replace '\s+',' ' }
        Add-Check 'rpc.without-token-401' ($badResp.status -eq 401) "POST /rpc without Authorization -> HTTP $($badResp.status)"
        $shellHash = Get-Sha256 $shellExe
        $r.shellExe = [ordered]@{ path = $shellExe; bytes = (Get-Item -LiteralPath $shellExe).Length; sha256 = $shellHash }
        Add-Check 'shell.exe-present-with-hash' ([bool]$shellHash -and ((Get-Item -LiteralPath $shellExe).Length -gt 0)) "$shellExe bytes=$($r.shellExe.bytes) sha256=$shellHash"
        Stop-Process -Id $engine.Id -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 800
        $alive = [bool](Get-Process -Id $engine.Id -ErrorAction SilentlyContinue)
        $r.engineStopped = (-not $alive)
        Add-Check 'engine.stopped-after-test' (-not $alive) "pid=$($engine.Id) stillAlive=$alive"
        $unins = Join-Path $appDir 'unins000.exe'
        $up = Start-Process -FilePath $unins -ArgumentList '/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART' -PassThru
        $r.uninstallLauncherPid = $up.Id
        $deadline = (Get-Date).AddSeconds(90)
        while (((Get-Date) -lt $deadline) -and (Test-Path -LiteralPath $appDir)) { Start-Sleep -Milliseconds 300 }
        Start-Sleep -Milliseconds 1500
        try { $up.Refresh() } catch { }
        $r.uninstallLauncherExitCode = $(if ($up.HasExited) { $up.ExitCode } else { $null })
        $r.appDirAfterUninstall = Test-Path -LiteralPath $appDir
        Add-Check 'uninstall.app-dir-removed' (-not $r.appDirAfterUninstall) "appDir exists=$($r.appDirAfterUninstall)"
        $deskAfter = Test-Path -LiteralPath $desk
        $progAfter = Test-Path -LiteralPath $prog
        Add-Check 'uninstall.desktop-shortcut-removed' (-not $deskAfter) "$desk exists=$deskAfter"
        Add-Check 'uninstall.start-menu-shortcut-removed' (-not $progAfter) "$prog exists=$progAfter"
        $chromeAfter = $null
        $ffAfter = $null
        if (Test-Path -LiteralPath $chromeKey) { $chromeAfter = (Get-ItemProperty -LiteralPath $chromeKey -ErrorAction SilentlyContinue).'(default)' }
        if (Test-Path -LiteralPath $ffKey) { $ffAfter = (Get-ItemProperty -LiteralPath $ffKey -ErrorAction SilentlyContinue).'(default)' }
        $r.hkcuAfterUninstall = [ordered]@{ chromeKeyExists = (Test-Path -LiteralPath $chromeKey); chromeValue = $chromeAfter; firefoxKeyExists = (Test-Path -LiteralPath $ffKey); firefoxValue = $ffAfter }
        Add-Check 'uninstall.hkcu-chrome-key-removed' ((-not (Test-Path -LiteralPath $chromeKey)) -and ($null -eq $chromeAfter)) "keyExists=$(Test-Path -LiteralPath $chromeKey) value=$chromeAfter"
        Add-Check 'uninstall.hkcu-firefox-key-removed' ((-not (Test-Path -LiteralPath $ffKey)) -and ($null -eq $ffAfter)) "keyExists=$(Test-Path -LiteralPath $ffKey) value=$ffAfter"
        $unAfter = Test-Path -LiteralPath $unKey
        $r.uninstallKeyAfterUninstall = $unAfter
        Add-Check 'uninstall.uninstall-key-removed' (-not $unAfter) "key=$unKey exists=$unAfter"
        $r.userDataAfterUninstall = Test-Path -LiteralPath (Join-Path $env:LOCALAPPDATA 'BloodIDM')
        $r.note = 'Uninstall prompt defaults to keeping user data under SuppressibleMsgBox (MB_DEFBUTTON2 = No); recorded, not a failure.'
    } catch {
        Add-Check 'actor.exception' $false ([string]$_.Exception.Message)
    } finally {
        $r.checks = @($script:Checks)
        $r.allPass = (@($script:Checks | Where-Object { -not $_.pass }).Count -eq 0)
        $r.finishedAt = (Get-Date).ToUniversalTime().ToString('o')
        $json = $r | ConvertTo-Json -Depth 10
        Set-Content -LiteralPath $ResultPath -Value $json -Encoding UTF8
    }
    if ($r.allPass) { exit 0 } else { exit 1 }
}

# ---------------- Orchestrate ----------------
$repo = Split-Path -Parent $PSScriptRoot
if (-not [System.IO.Path]::IsPathRooted($Installer)) { $Installer = Join-Path $repo $Installer }
$installerFull = (Resolve-Path -LiteralPath $Installer).Path
if (-not $ReportPath) { $ReportPath = Join-Path $repo 'logs\install-smoke-fresh.md' }
$appDir = Join-Path $env:ProgramFiles 'Blood IDM'
$startedAt = Get-Date
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw 'Orchestrate role must run elevated.' }
if (Test-Path -LiteralPath $appDir) { throw "Refusing to run: $appDir already exists." }
$rand = -join ((1..6) | ForEach-Object { '{0:x}' -f (Get-Random -Minimum 0 -Maximum 16) })
$user = "BloodFreshTmp$rand"
$work = Join-Path $env:ProgramData "blood-fresh-$rand"
$resultPath = "$env:SystemDrive\Users\$user\actor-result.json"
$taskName = "BloodFreshInstall-$rand"
$chromeKey = 'HKCU:\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh'
$ffKey = 'HKCU:\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh'
$preChrome = (Get-ItemProperty -LiteralPath $chromeKey -ErrorAction SilentlyContinue).'(default)'
$preFf = (Get-ItemProperty -LiteralPath $ffKey -ErrorAction SilentlyContinue).'(default)'
$userCreated = $false
$taskRegistered = $false
$o = [ordered]@{ startedAt = $startedAt.ToUniversalTime().ToString('o'); host = $env:COMPUTERNAME; operator = [Security.Principal.WindowsIdentity]::GetCurrent().Name; strategy = 'temporary local admin user + scheduled task (LogonType Password, RunLevel Highest)'; tempUser = $user; installer = $installerFull; installerBytes = (Get-Item -LiteralPath $installerFull).Length; installerSha256 = Get-Sha256 $installerFull }
$buildDir = Join-Path $repo 'build'
$buildHashes = [ordered]@{}
foreach ($n in @('BloodIDM.exe','BloodIDM-Shell.exe','blood-nmh.exe')) { $buildHashes[$n] = Get-Sha256 (Join-Path $buildDir $n) }
$o.buildHashes = $buildHashes
$o.preState = [ordered]@{ appDirExists = (Test-Path -LiteralPath $appDir); desktopShortcutExists = (Test-Path -LiteralPath (Join-Path $env:PUBLIC 'Desktop\Blood IDM.lnk')); startMenuShortcutExists = (Test-Path -LiteralPath 'C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk'); currentUserHkcuChrome = $preChrome; currentUserHkcuFirefox = $preFf }
Add-Check 'pre.app-dir-absent' (-not $o.preState.appDirExists) "$appDir exists=$($o.preState.appDirExists)"
$plain = $null
try {
    $bytes = New-Object byte[] 24
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $plain = [Convert]::ToBase64String($bytes) + 'Aa1!'
    $secure = ConvertTo-SecureString -String $plain -AsPlainText -Force
    New-LocalUser -Name $user -Password $secure -FullName 'Blood IDM fresh profile test' -Description 'Temp account for fresh-profile install test' -AccountNeverExpires -PasswordNeverExpires | Out-Null
    $userCreated = $true
    $adminGroup = Get-LocalGroup -SID 'S-1-5-32-544'
    Add-LocalGroupMember -Group $adminGroup -Member $user
    $userSid = (Get-LocalUser -Name $user).SID.Value
    $o.tempUserSid = $userSid
    Add-Check 'user.created-local-admin' $true "$user (SID $userSid) added to $($adminGroup.Name)"
    New-Item -ItemType Directory -Path $work -Force | Out-Null
    Copy-Item -LiteralPath $PSCommandPath -Destination (Join-Path $work 'install-fresh.ps1') -Force
    Copy-Item -LiteralPath $installerFull -Destination (Join-Path $work 'Setup.exe') -Force
    if ((Get-Sha256 (Join-Path $work 'Setup.exe')) -ne $o.installerSha256) { throw 'copied installer hash mismatch' }
    & (Join-Path $env:SystemRoot 'System32\icacls.exe') $work /grant '*S-1-5-32-545:(OI)(CI)RX' | Out-Null
    $taskArgs = '-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "{0}" -Role Actor -Installer "{1}" -ResultPath "{2}"' -f (Join-Path $work 'install-fresh.ps1'), (Join-Path $work 'Setup.exe'), $resultPath
    $action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument $taskArgs
    $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 20)
    Register-ScheduledTask -TaskName $taskName -Action $action -User "$env:COMPUTERNAME\$user" -Password $plain -RunLevel Highest -Settings $settings -Force | Out-Null
    $taskRegistered = $true
    Add-Check 'task.registered-highest' $true "Task=$taskName user=$env:COMPUTERNAME\$user RunLevel=Highest (password not logged)"
    $taskStart = Get-Date
    Start-ScheduledTask -TaskName $taskName
    $deadline = (Get-Date).AddMinutes(8)
    while ((Get-Date) -lt $deadline) {
        if (Test-Path -LiteralPath $resultPath) { break }
        Start-Sleep -Seconds 2
        $t = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
        if ($t -and ($t.State -ne 'Running') -and ((Get-Date) -gt $taskStart.AddSeconds(10))) { break }
    }
    Start-Sleep -Seconds 1
    $info = Get-ScheduledTaskInfo -TaskName $taskName -ErrorAction SilentlyContinue
    $o.taskLastTaskResult = $(if ($info) { $info.LastTaskResult } else { $null })
    $o.taskResultPresent = Test-Path -LiteralPath $resultPath
    if (-not $o.taskResultPresent) { throw "Actor produced no result file. LastTaskResult=$($o.taskLastTaskResult)" }
    $actor = Get-Content -Raw -LiteralPath $resultPath | ConvertFrom-Json
    $o.actor = $actor
    Add-Check 'orchestrator.actor-all-pass' ([bool]$actor.allPass -and ($o.taskLastTaskResult -eq 0 -or $null -eq $o.taskLastTaskResult)) "actor.allPass=$($actor.allPass) taskLastTaskResult=$($o.taskLastTaskResult)"
    foreach ($n in @('BloodIDM.exe','BloodIDM-Shell.exe','blood-nmh.exe')) {
        $installed = $actor.files.$n.sha256
        $expected = $buildHashes[$n]
        Add-Check "hash.installed-$n-matches-build" ([bool]$installed -and ($installed -eq $expected)) "installed=$installed build=$expected"
    }
    $o.installerMatchesActor = ($actor.installerSha256 -eq $o.installerSha256)
    Add-Check 'installer.actor-sha-matches' $o.installerMatchesActor "actor=$($actor.installerSha256) orchestrator=$($o.installerSha256)"
} catch {
    Add-Check 'orchestrator.exception' $false ([string]$_.Exception.Message)
    if (-not $KeepUser) {
        try {
            # Wait for the Actor task to fully exit before touching the account/profile; deleting the user while the logon is active leaves an orphaned loaded profile.
            if ($taskRegistered) {
                $doneDeadline = (Get-Date).AddSeconds(60)
                while ((Get-Date) -lt $doneDeadline) {
                    $t = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
                    if (-not $t) { break }
                    if ($t.State -ne 'Running') { break }
                    Start-Sleep -Milliseconds 500
                }
            }
            $profilePath = "$env:SystemDrive\Users\$user"
            $profileUnloaded = $false
            $profs = @()
            if ($profilePath -like "$env:SystemDrive\Users\BloodFreshTmp*") {
                $unloadDeadline = (Get-Date).AddSeconds(60)
                while ((Get-Date) -lt $unloadDeadline) {
                    $profs = @(Get-CimInstance Win32_UserProfile -ErrorAction SilentlyContinue | Where-Object { $_.LocalPath -eq $profilePath })
                    if ($profs.Count -eq 0) { $profileUnloaded = $true; break }
                    if (-not $profs[0].Loaded) { $profileUnloaded = $true; break }
                    Start-Sleep -Milliseconds 500
                }
            } else { $profileUnloaded = $true }
            if (-not $profileUnloaded) { Add-Check 'cleanup.profile-loaded-timeout' $false ('profile Loaded did not clear within 60s; path=' + $profilePath) }
            if ($taskRegistered) { Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue }
            if ($userCreated) { Remove-LocalUser -Name $user -ErrorAction SilentlyContinue }
            Start-Sleep -Milliseconds 500
            if ($profilePath -like "$env:SystemDrive\Users\BloodFreshTmp*" -and (Test-Path -LiteralPath $profilePath)) {
                $removedProf = $false
                $cleanupDeadline = (Get-Date).AddSeconds(45)
                while ((Get-Date) -lt $cleanupDeadline) {
                    $profs = @(Get-CimInstance Win32_UserProfile -ErrorAction SilentlyContinue | Where-Object { $_.LocalPath -eq $profilePath })
                    if ($profs.Count -eq 0) { $removedProf = $true; break }
                    foreach ($p in $profs) {
                        if (-not $p.Loaded) { try { Remove-CimInstance -InputObject $p -ErrorAction Stop } catch { } }
                    }
                    if (-not (Test-Path -LiteralPath $profilePath)) { $removedProf = $true; break }
                    Start-Sleep -Seconds 1
                }
                if (-not $removedProf -and (Test-Path -LiteralPath $profilePath)) {
                    $profs = @(Get-CimInstance Win32_UserProfile -ErrorAction SilentlyContinue | Where-Object { $_.LocalPath -eq $profilePath })
                    if ($profs.Count -eq 0) {
                        try { Remove-Item -LiteralPath $profilePath -Recurse -Force -ErrorAction Stop; $removedProf = $true } catch { Add-Check 'cleanup.profile-remove-error' $false ([string]$_.Exception.Message) }
                    } else { Add-Check 'cleanup.profile-remove-error' $false ('profile still registered Loaded=' + $profs[0].Loaded) }
                }
            }
            if ($work -like (Join-Path $env:ProgramData 'blood-fresh-*')) { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue }
        } catch { Add-Check 'cleanup.exception' $false ([string]$_.Exception.Message) }
    }
    Start-Sleep -Milliseconds 500
    $userGone = -not [bool](Get-LocalUser -Name $user -ErrorAction SilentlyContinue)
    $profileGone = -not (Test-Path -LiteralPath "$env:SystemDrive\Users\$user")
    $taskGone = -not [bool](Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue)
    $workGone = -not (Test-Path -LiteralPath $work)
    $o.other = [ordered]@{ taskRegistered = $taskRegistered; userCreated = $userCreated }
    $o.cleanup = [ordered]@{ keepUser = [bool]$KeepUser; userRemoved = $userGone; profileRemoved = $profileGone; taskRemoved = $taskGone; workDirRemoved = $workGone; workDir = $work; profilePath = "$env:SystemDrive\Users\$user" }
    if (-not $KeepUser) {
        Add-Check 'cleanup.temp-user-removed' $userGone "BloodFreshTmp user exists=$(-not $userGone)"
        Add-Check 'cleanup.profile-removed' $profileGone "$env:SystemDrive\Users\$user exists=$(-not $profileGone)"
        Add-Check 'cleanup.task-removed' $taskGone "task $taskName exists=$(-not $taskGone)"
        Add-Check 'cleanup.workdir-removed' $workGone "$work exists=$(-not $workGone)"
    }
    $appGone = -not (Test-Path -LiteralPath $appDir)
    $deskGone = -not (Test-Path -LiteralPath (Join-Path $env:PUBLIC 'Desktop\Blood IDM.lnk'))
    $startGone = -not (Test-Path -LiteralPath 'C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk')
    $curUserDeskGone = -not (Test-Path -LiteralPath (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Blood IDM.lnk'))
    $unKey = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\{33736BFC-484A-4C7C-9A26-8F67C83942F9}_is1'
    $unGone = -not (Test-Path -LiteralPath $unKey)
    $postChrome = (Get-ItemProperty -LiteralPath $chromeKey -ErrorAction SilentlyContinue).'(default)'
    $postFf = (Get-ItemProperty -LiteralPath $ffKey -ErrorAction SilentlyContinue).'(default)'
    $o.postState = [ordered]@{ appDirAbsent = $appGone; publicDesktopShortcutAbsent = $deskGone; publicStartMenuShortcutAbsent = $startGone; currentUserDesktopShortcutAbsent = $curUserDeskGone; uninstallKeyAbsent = $unGone; currentUserHkcuChrome = $postChrome; currentUserHkcuFirefox = $postFf; currentUserHkcuUnchanged = (($postChrome -eq $preChrome) -and ($postFf -eq $preFf)) }
    Add-Check 'post.app-dir-absent' $appGone "$appDir exists=$(-not $appGone)"
    Add-Check 'post.shortcuts-absent' ($deskGone -and $startGone -and $curUserDeskGone) "publicDesktop exists=$(-not $deskGone) startMenu exists=$(-not $startGone) currentUserDesktop exists=$(-not $curUserDeskGone)"
    Add-Check 'post.uninstall-key-absent' $unGone "HKLM uninstall key exists=$(-not $unGone)"
    Add-Check 'post.current-user-hkcu-unchanged' (($postChrome -eq $preChrome) -and ($postFf -eq $preFf)) "chrome=$postChrome firefox=$postFf (expected repo manifest paths)"
    $o.finishedAt = (Get-Date).ToUniversalTime().ToString('o')
    $o.allPass = (@($script:Checks | Where-Object { -not $_.pass }).Count -eq 0)
    $o.checks = @($script:Checks)
    $md = New-Object System.Collections.ArrayList
    function Add-Md([string]$Line) { [void]$md.Add($Line) }
    Add-Md '# Blood IDM - fresh Windows profile default-path install / engine / uninstall smoke'
    Add-Md ''
    Add-Md "- Started (UTC): $($o.startedAt); finished (UTC): $($o.finishedAt)"
    Add-Md "- Host: $($o.host); operator: $($o.operator)"
    Add-Md "- Installer: $($o.installer) - $($o.installerBytes) bytes, SHA-256 $($o.installerSha256)"
    Add-Md "- Isolation strategy: $($o.strategy); user $user (SID $($o.tempUserSid)); temp dir $work (deleted after run)"
    Add-Md "- Overall: **$(if ($o.allPass) { 'PASS' } else { 'FAIL' })**"
    Add-Md ''
    Add-Md '## Steps executed as the fresh user'
    Add-Md ''
    Add-Md '1. Create temporary local admin user; profile does not exist before first logon.'
    Add-Md '2. Register + start scheduled task with RunLevel Highest (LogonType Password) running powershell.exe -File install-fresh.ps1 -Role Actor; password generated in memory and never logged.'
    Add-Md '3. Silent install: Setup.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /LOG=%TEMP%\blood-install.log'
    Add-Md '4. Verify installed files/hashes, shortcuts, HKCU native-host keys, uninstall key.'
    Add-Md '5. Start engine: BloodIDM.exe --ui <install dir>\ui ; wait for ready line + %LOCALAPPDATA%\BloodIDM\api.json.'
    Add-Md '6. GET http://127.0.0.1:<port>/ui/ ; POST http://127.0.0.1:<port>/rpc with Authorization: Bearer <redacted> and body ping JSON-RPC request; also no-token request expecting 401.'
    Add-Md '7. Stop engine; silent uninstall: unins000.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART.'
    Add-Md '8. Remove temp user + profile + task + workdir; verify current user HKCU still points at repo manifests.'
    Add-Md ''
    Add-Md '## Checks'
    Add-Md ''
    Add-Md '| Check | Result | Detail |'
    Add-Md '|---|---|---|'
    foreach ($c in $o.checks) { $det = ([string]$c.detail).Replace('|','/'); Add-Md ('| ' + $c.name + ' | ' + $(if ($c.pass) { 'PASS' } else { 'FAIL' }) + ' | ' + $det + ' |') }
    if ($o.Contains('actor')) {
        $a = $o.actor
        Add-Md ''
        Add-Md '## Fresh-user evidence'
        Add-Md ''
        Add-Md "- Identity: user=$($a.userName), USERPROFILE=$($a.userProfile), LOCALAPPDATA=$($a.localAppData), elevated admin=$($a.isAdmin), prior LOCALAPPDATA\BloodIDM existed=$($a.appDataBefore)"
        Add-Md "- Installer copy hash: $($a.installerSha256); installer exit code: $($a.installerExitCode); installer log: $($a.installerLog)"
        Add-Md "- Installed files: $($a.fileCount) files, $($a.totalBytes) bytes; ui\shell present=$($a.uiShellPresent)"
        Add-Md ''
        Add-Md '### Installed files and SHA-256'
        Add-Md ''
        Add-Md '| File | Bytes | SHA-256 (installed) | Matches build |'
        Add-Md '|---|---|---|---|'
        foreach ($prop in $a.files.PSObject.Properties) {
            $rel = $prop.Name; $f = $prop.Value; $match = '';
            if ($buildHashes.Contains($rel)) { if ($buildHashes[$rel] -eq $f.sha256) { $match = 'yes' } else { $match = 'NO' } }
            Add-Md ('| ' + $rel + ' | ' + $f.bytes + ' | ' + $f.sha256 + ' | ' + $match + ' |')
        }
        Add-Md ''
        Add-Md 'Build hashes at test time:'
        Add-Md ''
        foreach ($n in $buildHashes.Keys) { Add-Md "- $($n): $($buildHashes[$n])" }
        Add-Md ''
        Add-Md '### Shortcuts'
        Add-Md ''
        Add-Md "- Desktop: $($a.shortcuts.desktop.path) exists=$($a.shortcuts.desktop.exists) target=$($a.shortcuts.desktop.target)"
        Add-Md "- Start Menu: $($a.shortcuts.startMenu.path) exists=$($a.shortcuts.startMenu.exists) target=$($a.shortcuts.startMenu.target)"
        Add-Md ''
        Add-Md '### Registry'
        Add-Md ''
        Add-Md "- During install, HKCU (actor whoami: $($a.hkcu.whoami)): Chrome value=$($a.hkcu.chrome); Firefox value=$($a.hkcu.firefox)"
        Add-Md "- HKLM uninstall key during install: exists=$($a.uninstallKeyDuringInstall.exists), DisplayVersion=$($a.uninstallKeyDuringInstall.displayVersion), InstallLocation=$($a.uninstallKeyDuringInstall.installLocation)"
        Add-Md "- Manifests: $($a.manifests.chromePath) / $($a.manifests.firefoxPath); origin=$($a.manifests.chromeOrigin); extension=$($a.manifests.firefoxExtension)"
        Add-Md ''
        Add-Md '### Engine + HTTP + JSON-RPC (token redacted, never written)'
        Add-Md ''
        Add-Md "- Engine pid=$($a.engine.pid), descriptor pid=$($a.engine.descriptorPid), port=$($a.engine.port), descriptor version=$($a.engine.version), token length=$($a.engine.tokenLength) (value redacted)"
        Add-Md "- Ready line (stdout): $($a.engine.readyLine)"
        Add-Md "- GET /ui/: HTTP $($a.httpUi.status), $($a.httpUi.bytes) bytes, contains 'Blood IDM'=$($a.httpUi.containsTitle)"
        Add-Md "- POST /rpc ping with Bearer token: HTTP $($a.rpcPing.status), body $($a.rpcPing.body)"
        Add-Md "- POST /rpc ping without token: HTTP $($a.rpcNoAuth.status), body $($a.rpcNoAuth.body)"
        Add-Md "- Shell exe: $($a.shellExe.path), $($a.shellExe.bytes) bytes, SHA-256 $($a.shellExe.sha256)"
        Add-Md "- Engine stopped after test: $($a.engineStopped); uninstall launcher pid=$($a.uninstallLauncherPid), exit=$($a.uninstallLauncherExitCode)"
        Add-Md ''
        Add-Md '### After silent uninstall (inside fresh user)'
        Add-Md ''
        Add-Md "- App dir exists: $($a.appDirAfterUninstall)"
        Add-Md "- Public Desktop shortcut absent=$($o.postState.publicDesktopShortcutAbsent); Public Start Menu shortcut absent=$($o.postState.publicStartMenuShortcutAbsent) (orchestrator check after actor finished)"
        Add-Md "- Fresh user HKCU: chrome key exists=$($a.hkcuAfterUninstall.chromeKeyExists) value=$($a.hkcuAfterUninstall.chromeValue); firefox key exists=$($a.hkcuAfterUninstall.firefoxKeyExists) value=$($a.hkcuAfterUninstall.firefoxValue)"
        Add-Md "- HKLM uninstall key exists: $($a.uninstallKeyAfterUninstall)"
        Add-Md "- %LOCALAPPDATA%\BloodIDM exists after uninstall: $($a.userDataAfterUninstall) ($($a.note))"
        Add-Md ''
        Add-Md 'Actor checks:'
        Add-Md ''
        Add-Md '| Check | Result | Detail |'
        Add-Md '|---|---|---|'
        foreach ($c in $a.checks) { $det = ([string]$c.detail).Replace('|','/'); Add-Md ('| ' + $c.name + ' | ' + $(if ($c.pass) { 'PASS' } else { 'FAIL' }) + ' | ' + $det + ' |') }
    }
    Add-Md ''
    Add-Md '## Cleanup + post-state (orchestrator)'
    Add-Md ''
    Add-Md "- Temp user $user removed=$($o.cleanup.userRemoved); profile $($o.cleanup.profilePath) removed=$($o.cleanup.profileRemoved); scheduled task removed=$($o.cleanup.taskRemoved); workdir removed=$($o.cleanup.workDirRemoved)"
    Add-Md "- App dir absent=$($o.postState.appDirAbsent); Public Desktop shortcut absent=$($o.postState.publicDesktopShortcutAbsent); Public Start Menu shortcut absent=$($o.postState.publicStartMenuShortcutAbsent); HKLM uninstall key absent=$($o.postState.uninstallKeyAbsent)"
    Add-Md "- Current user HKCU unchanged=$($o.postState.currentUserHkcuUnchanged): Chrome=$($o.postState.currentUserHkcuChrome); Firefox=$($o.postState.currentUserHkcuFirefox) (repo manifest paths)"
    Add-Md ''
    Add-Md '## Limitations'
    Add-Md ''
    Add-Md '- Not a fresh VM; temporary local admin account on the same Windows host gives a new, empty user profile (USERPROFILE / LOCALAPPDATA / HKCU) but shares machine state (Program Files, HKLM, installed runtimes).'
    Add-Md '- Actor runs through a non-interactive scheduled task; the WinForms/WebView2 shell GUI was not launched. Shell executable was verified by installed file hash against build/BloodIDM-Shell.exe and shortcut target.'
    Add-Md '- Installer is unsigned; no code-signing validation performed.'
    Add-Md ''
    $reportText = ($md -join [Environment]::NewLine) + [Environment]::NewLine
    $reportDir = Split-Path -Parent $ReportPath
    if (-not (Test-Path -LiteralPath $reportDir)) { New-Item -ItemType Directory -Path $reportDir -Force | Out-Null }
    [System.IO.File]::WriteAllText($ReportPath, $reportText, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "REPORT: $ReportPath"
    Write-Host "OVERALL: $(if ($o.allPass) { 'PASS' } else { 'FAIL' })"
}
if ($o.allPass) { exit 0 } else { exit 1 }