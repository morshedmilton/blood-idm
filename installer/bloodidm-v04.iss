; Blood IDM installer v0.4.0 (Inno Setup 6) — slim framework-dependent host.
; Build: powershell -File scripts\install-build-v04.ps1 -> dist\BloodIDM-Setup-0.4.0.exe
; Includes engine, native messaging host (with engine.start), Evergreen WebView2 host,
; UI, extensions and icons. No .NET or WebView2 runtime is bundled.

[Setup]
AppId={{33736BFC-484A-4C7C-9A26-8F67C83942F9}
AppName=Blood IDM
AppVersion=0.4.0
AppVerName=Blood IDM 0.4.0
AppPublisher=Blood IDM
AppPublisherURL=https://github.com/morshedmilton/blood-idm
AppSupportURL=https://github.com/morshedmilton/blood-idm/issues
DefaultDirName={autopf}\Blood IDM
DefaultGroupName=Blood IDM
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\build
OutputBaseFilename=BloodIDM-Setup-0.4.0-inner
SetupIconFile=..\assets\logo\bloodidm.ico
UninstallDisplayIcon={app}\assets\bloodidm.ico
UninstallDisplayName=Blood IDM
Compression=lzma2/ultra64
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "autostart"; Description: "Start Blood IDM when I sign in (minimized to tray)"; GroupDescription: "Startup:"; Flags: unchecked

[Files]
Source: "..\build\host-v04\BloodIDM-Shell.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\build\host-v04\WebView2Loader.dll"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\build\BloodIDM.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\build\blood-nmh-v04.exe"; DestDir: "{app}"; DestName: "blood-nmh.exe"; Flags: ignoreversion
Source: "..\assets\logo\bloodidm.ico"; DestDir: "{app}\assets"; Flags: ignoreversion
Source: "..\ui\index.html"; DestDir: "{app}\ui"; Flags: ignoreversion
Source: "..\ui\assets\*"; DestDir: "{app}\ui\assets"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ui\js\*"; DestDir: "{app}\ui\js"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ui\styles\*"; DestDir: "{app}\ui\styles"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ui\vendor\*"; DestDir: "{app}\ui\vendor"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ext\dist\chrome\*"; DestDir: "{app}\ext\chrome"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ext\dist\firefox\*"; DestDir: "{app}\ext\firefox"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\nmh\manifests\*.json"; DestDir: "{app}\nmh\manifests"; Flags: ignoreversion
Source: "..\scripts\windows-search-register.ps1"; DestDir: "{app}\scripts"; Flags: ignoreversion
Source: "..\scripts\ensure-dotnet10.ps1"; DestDir: "{app}\scripts"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\assets\bloodidm.ico"; WorkingDir: "{app}"; AppUserModelID: "BloodIDM.App"
Name: "{autodesktop}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\assets\bloodidm.ico"; WorkingDir: "{app}"; AppUserModelID: "BloodIDM.App"

[Registry]
Root: HKCU; Subkey: "Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.chrome.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.firefox.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.chrome.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "BloodIDM"; ValueData: """{app}\BloodIDM-Shell.exe"" --minimized"; Tasks: autostart; Flags: uninsdeletevalue
Root: HKLM; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe"; ValueType: string; ValueData: "{app}\BloodIDM-Shell.exe"; Flags: uninsdeletekey
Root: HKLM; Subkey: "Software\Microsoft\Windows\CurrentVersion\App Paths\BloodIDM.exe"; ValueType: string; ValueName: "Path"; ValueData: "{app}"; Flags: uninsdeletevalue
Root: HKLM; Subkey: "Software\Classes\AppUserModelId\BloodIDM.App"; ValueType: string; ValueName: "DisplayName"; ValueData: "Blood IDM"; Flags: uninsdeletekey
Root: HKLM; Subkey: "Software\Classes\AppUserModelId\BloodIDM.App"; ValueType: string; ValueName: "IconUri"; ValueData: "{app}\assets\bloodidm.ico"; Flags: uninsdeletevalue

[Run]
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\ensure-dotnet10.ps1"""; StatusMsg: "Checking .NET 10 Desktop Runtime..."; Flags: runhidden waituntilterminated 64bit
Filename: "{sys}\WindowsPowerShell\v1.0\powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\scripts\windows-search-register.ps1"" -ExePath ""{app}\BloodIDM-Shell.exe"" -Scope AllUsers"; StatusMsg: "Registering Blood IDM in Windows Search..."; Flags: runhidden waituntilterminated 64bit

[Code]
function JsonEsc(S: String): String;
begin
  Result := S;
  StringChangeEx(Result, '\', '\\', True);
  StringChangeEx(Result, '"', '\"', True);
end;

procedure WriteHostManifests;
var
  Dir, HostPath, ChromeJson, FirefoxJson: String;
begin
  Dir := ExpandConstant('{app}\nmh\manifests');
  HostPath := JsonEsc(ExpandConstant('{app}\blood-nmh.exe'));
  ChromeJson := '{"name": "com.bloodidm.nmh", "description": "Blood IDM native messaging host", "path": "' + HostPath + '", "type": "stdio", "allowed_origins": ["chrome-extension://caggjiglglibaojhnehgfphmopcmapab/"]}' + #13#10;
  FirefoxJson := '{"name": "com.bloodidm.nmh", "description": "Blood IDM native messaging host", "path": "' + HostPath + '", "type": "stdio", "allowed_extensions": ["{bd2f9483-8522-42f4-a849-9ae97a8a22d8"]}' + #13#10;
  SaveStringToFile(Dir + '\com.bloodidm.nmh.chrome.json', ChromeJson, False);
  SaveStringToFile(Dir + '\com.bloodidm.nmh.firefox.json', FirefoxJson, False);
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  OldWv: String;
begin
  if CurStep = ssPostInstall then
  begin
    WriteHostManifests;
    OldWv := ExpandConstant('{app}\webview2');
    if DirExists(OldWv) then
      DelTree(OldWv, True, True, True);
  end;
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
var
  DataDir: String;
  ResultCode: Integer;
begin
  if CurUninstallStep = usUninstall then
  begin
    Exec('taskkill.exe', '/IM BloodIDM-Shell.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    Exec('taskkill.exe', '/IM BloodIDM.exe /F', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    DataDir := ExpandConstant('{localappdata}\BloodIDM');
    if DirExists(DataDir) then
      if SuppressibleMsgBox('Also delete your Blood IDM user data (settings, download list and partial downloads) in ' + DataDir + '?', mbConfirmation, MB_YESNO or MB_DEFBUTTON1, IDYES) = IDYES then
        DelTree(DataDir, True, True, True);
  end;
end;
