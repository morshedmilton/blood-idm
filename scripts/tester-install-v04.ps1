$ErrorActionPreference='Stop'
$inst='dist\BloodIDM-Setup-0.4.0.exe'; $dir='D:\Softwares\Blood IDM'
$ev=@{ installer=@{ path=$inst; bytes=(Get-Item $inst).Length; sha256=(Get-FileHash $inst -Algorithm SHA256).Hash.ToLower() }; startedAt=(Get-Date).ToUniversalTime().ToString('o') }
$p = Start-Process -FilePath (Resolve-Path $inst) -ArgumentList @('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-','/DIR="'+$dir+'"') -Wait -PassThru
$ev.installExit=$p.ExitCode
Start-Sleep -Seconds 2
$ev.files=@(); foreach($f in @('BloodIDM.exe','blood-nmh.exe','BloodIDM-Shell.exe','WebView2Loader.dll','unins000.exe','ui\index.html','ext\chrome\manifest.json','ext\firefox\manifest.json','scripts\windows-search-register.ps1','scripts\ensure-dotnet10.ps1','assets\bloodidm.ico')) { $fp=Join-Path $dir $f; $ev.files += @{ name=$f; exists=(Test-Path $fp); bytes=if(Test-Path $fp){(Get-Item $fp).Length}else{0}; sha256=if((Test-Path $fp) -and ($f -match '\.exe$|\.dll$')){(Get-FileHash $fp -Algorithm SHA256).Hash.ToLower()}else{$null} } }
$ev.expected=@{ engine=(Get-FileHash 'build\BloodIDM.exe' -Algorithm SHA256).Hash.ToLower(); nmh=(Get-FileHash 'build\blood-nmh-v04.exe' -Algorithm SHA256).Hash.ToLower(); shell=(Get-FileHash 'build\host-v04\BloodIDM-Shell.exe' -Algorithm SHA256).Hash.ToLower(); wv2=(Get-FileHash 'build\host-v04\WebView2Loader.dll' -Algorithm SHA256).Hash.ToLower() }
$ev.manifests=@(); foreach($m in @('com.bloodidm.nmh.chrome.json','com.bloodidm.nmh.firefox.json')) { $mp=Join-Path $dir ('nmh\manifests\'+$m); $ev.manifests += @{ name=$m; exists=(Test-Path $mp); content=if(Test-Path $mp){(Get-Content $mp -Raw).Trim()}else{$null} } }
function RegVal($k,$n){ $ErrorActionPreference='SilentlyContinue'; $o = reg query $k /v $n 2>$null; if($LASTEXITCODE -ne 0){ return $null }; $line = ($o | Select-String $n | Select-Object -First 1).Line; if($line){ return ($line -replace '.*REG_SZ\s+','').Trim() }; return $null }
$ev.registry=@{ chrome=RegVal 'HKCU\Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh' '(Default)'; edge=RegVal 'HKCU\Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh' '(Default)'; firefox=RegVal 'HKCU\Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh' '(Default)'; appPaths=RegVal 'HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe' '(Default)'; appPathsPath=RegVal 'HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe' 'Path'; aumid=RegVal 'HKLM\Software\Classes\AppUserModelId\BloodIDM.App' 'DisplayName' }
$ev.shortcuts=@(); foreach($s in @((Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\Blood IDM.lnk'), (Join-Path $env:USERPROFILE 'Desktop\Blood IDM.lnk'))) { $t=$null; if(Test-Path $s){ $sh=New-Object -ComObject WScript.Shell; $t=$sh.CreateShortcut($s).TargetPath }; $ev.shortcuts += @{ path=$s; exists=(Test-Path $s); target=$t } }
# launch via App Paths resolution (human flow: Windows launches BloodIDM.exe)
$sh2=New-Object -ComObject WScript.Shell
$launch=Start-Process -FilePath $env:ComSpec -ArgumentList @('/c','start "" "BloodIDM.exe"') -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 8
$procs=Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -like (Join-Path $dir '*') -and $_.Name -match 'BloodIDM' } | Select-Object ProcessId,Name,ExecutablePath,CommandLine
$ev.procsAfterLaunch=@($procs | ForEach-Object { @{ pid=$_.ProcessId; name=$_.Name; path=$_.ExecutablePath; cmd=$_.CommandLine } })
$ram=@(); foreach($pr in $procs){ $gp=Get-Process -Id $pr.ProcessId -ErrorAction SilentlyContinue; if($gp){ $ram += @{ pid=$pr.ProcessId; name=$pr.Name; wsMB=[math]::Round($gp.WorkingSet64/1MB,1); pmMB=[math]::Round($gp.PrivateMemorySize64/1MB,1); mainTitle=$gp.MainWindowTitle } } }
$ev.ram=$ram
$api=Join-Path $env:LOCALAPPDATA 'BloodIDM\api.json'
$ev.apiDescriptorExists=(Test-Path $api)
if(Test-Path $api){ $d=Get-Content $api -Raw | ConvertFrom-Json; $ev.api=@{ port=$d.port; pid=$d.pid }; try { $body='{"jsonrpc":"2.0","id":1,"method":"ping","params":{}}'; $r=Invoke-WebRequest -UseBasicParsing -Method Post -Uri ('http://127.0.0.1:'+$d.port+'/rpc') -Headers @{Authorization=('Bearer '+$d.token)} -ContentType 'application/json' -Body $body -TimeoutSec 5; $ev.ping=@{ status=[int]$r.StatusCode; body=[string]$r.Content } } catch { $ev.ping=@{ error=[string]$_ } } }
$ev.installedAt=(Get-Date).ToUniversalTime().ToString('o')
$ev | ConvertTo-Json -Depth 8 | Set-Content -Path 'logs\t6-install-v04.json' -Encoding UTF8
$ev.installExit; 'files:'; $ev.files | ForEach-Object { "{0} exists={1} bytes={2}" -f $_.name,$_.exists,$_.bytes }; 'registry:'; $ev.registry | ConvertTo-Json -Compress; 'ram:'; $ev.ram | ConvertTo-Json -Compress; 'api:'; $ev.apiDescriptorExists; $ev.api | ConvertTo-Json -Compress

