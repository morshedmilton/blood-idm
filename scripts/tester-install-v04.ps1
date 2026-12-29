$ErrorActionPreference='Continue'
$root=Split-Path -Parent $PSScriptRoot
Set-Location $root
$inner=Join-Path $root 'build\BloodIDM-Setup-0.4.0-inner.exe'
$log=Join-Path $root 'tests\fixtures\tester-v04\inner-install.log'
Remove-Item $log -ErrorAction SilentlyContinue
$a=@('/VERYSILENT','/SUPPRESSMSGBOXES','/NORESTART','/SP-',('/LOG='+$log))
$p=Start-Process -FilePath $inner -ArgumentList $a -Wait -PassThru
$p.Refresh()
Write-Output ('exit=' + $p.ExitCode)
Write-Output ('logExists=' + (Test-Path $log))
if(Test-Path $log){ Get-Content $log -Tail 15 }
$exe=(Get-ItemProperty 'HKLM:\Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe' -ErrorAction SilentlyContinue).'(default)'; $instDir=if($exe){Split-Path -Parent $exe}else{Join-Path ([Environment]::GetFolderPath('ProgramFiles')) 'Blood IDM'}; $f=Join-Path $instDir 'scripts\windows-search-register.ps1'
Write-Output ('installed=' + (Get-FileHash $f -Algorithm SHA256).Hash.ToLower())
Write-Output ('want=' + (Get-FileHash (Join-Path $root 'scripts\windows-search-register.ps1') -Algorithm SHA256).Hash.ToLower())
Write-Output ('match=' + ((Get-FileHash $f -Algorithm SHA256).Hash.ToLower() -eq (Get-FileHash (Join-Path $root 'scripts\windows-search-register.ps1') -Algorithm SHA256).Hash.ToLower()))