; Blood IDM installer (Inno Setup 6).
; Build: ISCC.exe installer\bloodidm.iss  -> dist\BloodIDM-Setup-0.2.0.exe
; Installs per-machine (elevated) into {autopf}\Blood IDM, ships the desktop shell
; (BloodIDM-Shell.exe), the CLI engine, native messaging host, UI and extensions, and
; registers the native messaging host for Chrome and Firefox under HKCU (64-bit view).

[Setup]
AppId={{33736BFC-484A-4C7C-9A26-8F67C83942F9}
AppName=Blood IDM
AppVersion=0.2.0
AppVerName=Blood IDM 0.2.0
AppPublisher=Blood IDM
AppPublisherURL=https://github.com/morshedmilton/blood-idm
AppSupportURL=https://github.com/morshedmilton/blood-idm/issues
DefaultDirName={autopf}\Blood IDM
DefaultGroupName=Blood IDM
DisableProgramGroupPage=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist
OutputBaseFilename=BloodIDM-Setup-0.2.0
SetupIconFile=..\ui\assets\icon.ico
UninstallDisplayIcon={app}\ui\assets\icon.ico
UninstallDisplayName=Blood IDM
Compression=lzma2
SolidCompression=yes
WizardStyle=modern

[Files]
Source: "..\build\BloodIDM.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\build\BloodIDM-Shell.exe"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\build\blood-nmh.exe"; DestDir: "{app}"; Flags: ignoreversion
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

[Icons]
Name: "{autoprograms}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\ui\assets\icon.ico"; WorkingDir: "{app}"
Name: "{autodesktop}\Blood IDM"; Filename: "{app}\BloodIDM-Shell.exe"; IconFilename: "{app}\ui\assets\icon.ico"; WorkingDir: "{app}"

[Registry]
Root: HKCU; Subkey: "Software\Google\Chrome\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.chrome.json"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Mozilla\NativeMessagingHosts\com.bloodidm.nmh"; ValueType: string; ValueData: "{app}\nmh\manifests\com.bloodidm.nmh.firefox.json"; Flags: uninsdeletekey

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
begin
  if CurUninstallStep = usUninstall then
  begin
    DataDir := ExpandConstant('{localappdata}\BloodIDM');
    if DirExists(DataDir) then
      if SuppressibleMsgBox('Also delete your Blood IDM user data (settings, download list and partial downloads) in ' + DataDir + '?', mbConfirmation, MB_YESNO or MB_DEFBUTTON2, IDNO) = IDYES then
        DelTree(DataDir, True, True, True);
  end;
end;
