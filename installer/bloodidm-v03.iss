; Blood IDM installer v0.3.0 (Inno Setup 6).
; Build: scripts\install-build-v03.ps1 -> dist\BloodIDM-Setup-0.3.0.exe
; Self-contained: bundles the .NET self-contained shell, WebView2 Fixed Version runtime,
; Blood engine, native messaging host, UI and extensions. No internet needed.
; Per-machine install into {autopf}\Blood IDM, elevated.

[Setup]
AppId={{33736BFC-484A-4C7C-9A26-8F67C83942F9}
AppName=Blood IDM
AppVersion=0.3.0
AppVerName=Blood IDM 0.3.0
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
OutputBaseFilename=BloodIDM-Setup-0.3.0-inner
SetupIconFile=..\assets\logo\bloodidm.ico
UninstallDisplayIcon={app}\assets\bloodidm.ico
UninstallDisplayName=Blood IDM
Compression=lzma2
SolidCompression=yes
WizardStyle=modern
CloseApplications=yes
RestartApplications=no

[Tasks]
Name: "autostart"; Description: "Start Blood IDM when I sign in (minimized to tray)"; GroupDescription: "Startup:"; Flags: unchecked

[Files]
Source: "..\build\BloodIDM.exe"; DestDir: "{app}"; Flags: ignoreversion
; v03 shell (glass + bundled fixed-WebView2 lookup + --minimized) is staged as BloodIDM-Shell-v03.exe
; because a running shell locks build\BloodIDM-Shell.exe during parallel UI testing.
Source: "..\build\BloodIDM-Shell-v03.exe"; DestDir: "{app}"; DestName: "BloodIDM-Shell.exe"; Flags: ignoreversion
Source: "..\build\blood-nmh.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\assets\logo\bloodidm.ico"; DestDir: "{app}\assets"; Flags: ignoreversion
Source: "..\ui\index.html"; DestDir: "{app}\ui"; Flags: ignoreversion
Source: "..\ui\assets\*"; DestDir: "{app}\ui\assets"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ui\js\*"; DestDir: "{app}\ui\js"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ui\styles\*"; DestDir: "{app}\ui\styles"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ui\vendor\*"; DestDir: "{app}\ui\vendor"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ext\dist\chrome\*"; DestDir: "{app}\ext\chrome"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\ext\dist\firefox\*"; DestDir: "{app}\ext\firefox"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\nmh\manifests\*.json"; DestDir: "{app}\nmh\manifests"; Flags: ignoreversion
Source: "..\README.md"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\build\wv2-v03\*"; DestDir: "{app}\webview2"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\assets\bloodidm.ico"; WorkingDir: "{app}"
Name: "{autodesktop}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\assets\bloodidm.ico"; WorkingDir: "{app}"

[Registry]
Root: HKCU; Subkey: "Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.chrome.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.firefox.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Microsoft\Edge\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.chrome.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "BloodIDM"; ValueData: """{app}\BloodIDM-Shell.exe"" --minimized"; Tasks: autostart; Flags: uninsdeletevalue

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
  FirefoxJson := '{"name": "com.bloodidm.nmh", "description": "Blood IDM native messaging host", "path": "' + HostPath + '", "type": "stdio", "allowed_extensions": ["{bd2f9483-8522-42f4-a849-9ae97a8a22d8}"]}' + #13#10;
  SaveStringToFile(Dir + '\com.bloodidm.nmh.chrome.json', ChromeJson, False);
  SaveStringToFile(Dir + '\com.bloodidm.nmh.firefox.json', FirefoxJson, False);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
    WriteHostManifests;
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
