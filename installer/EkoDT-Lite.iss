; Eko-DT Windows installer for the LIGHTWEIGHT distribution (Inno Setup 6.3 or later).
;
; This replaces the deprecated installer/EkoDT.iss, which packaged the old offline distribution (eko-llm/, eko-python/, the Docker-Desktop setup). The lightweight
; distribution needs none of that here: the launcher it ships, Start_Viewer_Windows.bat, prepares uv, Python, Docker/Ollama and the AI model on the FIRST start, exactly
; as it does when the ZIP is run by hand. So this installer only lays the files down, makes the shortcuts, and stops/cleans the backend on upgrade and uninstall. The
; automatic first-run setup is unchanged.
;
; Built by scripts/installer.ts (the Studio's "Export with FIN Backend" button, and the standalone CLI scripts/buildInstaller.mjs) from a folder holding an already
; extracted lightweight export. Every project-specific value is injected on the ISCC command line, so this file is never edited per release:
;   /DStage=<folder with the extracted export>   (required)  the files to install
;   /DAppName=<name>                              (required)  "ADNOC Eko-DT"
;   /DAppId=<guid>                                (required)  stable per project, so a newer export UPGRADES in place instead of installing beside the old one
;   /DAppVer=<x.y.z>                              optional, default 1.0.0
;   /DOutputDir=<folder>                          optional, where Setup.exe is written (default: the Stage's parent)
;   /DOutputBase=<filename without .exe>          optional, default "Eko-DT-Setup"
;   /DSignTool=<name>                             optional, an Inno [Setup] SignTool name; pass it (and define the tool with ISCC /S...) to code-sign. Unsigned without it.
;   /DBundled                                     optional, set when backend\eko-backend.exe (the compiled backend) is in the Stage: the app then runs without a terminal
;                                                 (shortcuts run `eko-backend.exe open`, a start-with-Windows option, a Restart shortcut)
;   /DIconFile=<absolute path to an .ico>         optional, the EKO logo (installer/eko.ico) for Setup.exe, the shortcuts and Add/Remove Programs

#ifndef Stage
  #error Pass /DStage=<folder with the extracted lightweight export>
#endif
#ifndef AppName
  #error Pass /DAppName=<the application name>
#endif
#ifndef AppId
  #error Pass /DAppId=<a stable per-project GUID>
#endif
#ifndef AppVer
  #define AppVer "1.0.0"
#endif
#ifndef OutputDir
  #define OutputDir "."
#endif
#ifndef OutputBase
  #define OutputBase "Eko-DT-Setup"
#endif

[Setup]
AppId={{#AppId}
AppName={#AppName}
AppVersion={#AppVer}
AppPublisher=EKO
; One folder per project (the name carries the project), so two different projects install side by side; a re-export of the same project (same AppId) upgrades its own folder.
DefaultDirName={localappdata}\Programs\{#AppName}
UsePreviousAppDir=yes
DefaultGroupName=Eko-DT
DisableProgramGroupPage=yes
; Per-user install: no administrator prompt, and the files live where the user can run them.
PrivilegesRequired=lowest
; Inno Setup 6.7+ turns on Windows' RedirectionGuard by default, and Eko-DT started from the last page ("Start ... now") inherits it. It then cannot follow the folder link
; uv keeps for its managed Python (%LOCALAPPDATA%\EKO-DT\python\cpython-3.12-...), and the first start fails with os error 448 ("untrusted mount point"). The guard protects
; installers that run as administrator; this one never does, so it is off. (The directive exists from Inno Setup 6.7.0; older versions do not enable the guard.)
#if Ver >= 0x06070000
RedirectionGuard=no
#endif
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19045
Compression=lzma2/max
SolidCompression=yes
OutputDir={#OutputDir}
OutputBaseFilename={#OutputBase}
UninstallDisplayName={#AppName}
#ifdef IconFile
SetupIconFile={#IconFile}
UninstallDisplayIcon={app}\eko.ico
#else
UninstallDisplayIcon={app}\Start_Viewer_Windows.bat
#endif
WizardStyle=modern
SetupLogging=yes
#ifdef SignTool
SignTool={#SignTool}
#endif

[Tasks]
Name: desktopicon; Description: "Create a &desktop shortcut"
#ifdef Bundled
Name: autostart; Description: "Start {#AppName} automatically when I sign in to Windows (it runs in the background)"
#endif

[InstallDelete]
; On an upgrade, clear the shipped content that a new export may have changed BEFORE copying, so a renamed or removed model/asset does not linger. The operator's own
; config.local.json and the runtime data under %LOCALAPPDATA%\EKO-DT are untouched.
Type: filesandordirs; Name: "{app}\backend\models"
Type: filesandordirs; Name: "{app}\backend\static"
Type: filesandordirs; Name: "{app}\backend\textures"
Type: filesandordirs; Name: "{app}\backend\mapassets"
; The backend's Python code from an older install (the bundled backend compiles it into backend\eko-backend.exe; an installer without the bundle copies it back anyway).
Type: files; Name: "{app}\backend\*.py"
Type: files; Name: "{app}\backend\*.pyc"
Type: files; Name: "{app}\backend\eko_chat\*.py*"
Type: files; Name: "{app}\backend\fin\*.py*"
Type: files; Name: "{app}\backend\local_ai\*.py*"
Type: files; Name: "{app}\backend\notifications\*.py*"
Type: files; Name: "{app}\backend\point_control\*.py*"
Type: files; Name: "{app}\backend\recommendations\*.py*"
Type: files; Name: "{app}\backend\workorders\*.py*"

[Files]
; The whole extracted export, minus the files an installed copy does not need: the file-checker and the manual-start guide are for the ZIP, config.local.json is the
; operator's own (never overwrite it on upgrade), and caches/databases are runtime data. The launchers for other platforms are harmless but pointless on Windows.
Source: "{#Stage}\*"; DestDir: "{app}"; \
  Excludes: "Verify_Files.*,Start_Here.txt,SHA256SUMS.txt,config.local.json,*.sqlite3,*.sqlite3-*,__pycache__,Start_Viewer_Mac.command,Start_Viewer_Linux.sh"; \
  Flags: recursesubdirs createallsubdirs ignoreversion
#ifdef IconFile
; The EKO logo, for the shortcuts (a .bat has no icon of its own) and the Add/Remove Programs entry.
Source: "{#IconFile}"; DestDir: "{app}"; DestName: "eko.ico"; Flags: ignoreversion
#endif

[Icons]
#ifdef Bundled
; The installed app runs without a terminal: the shortcut runs `eko-backend.exe open` (start the background copy if needed, then open the browser). Restart is for when
; the server needs a fresh start (there is no tray icon or Windows service yet). Start_Viewer_Windows.bat stays in the folder, without a shortcut, to see the output.
#ifdef IconFile
  #define ShortcutIcon '; IconFilename: "{app}\eko.ico"'
#else
  #define ShortcutIcon ""
#endif
Name: "{group}\{#AppName}"; Filename: "{app}\backend\eko-backend.exe"; Parameters: "open"; WorkingDir: "{app}\backend"{#ShortcutIcon}
Name: "{group}\Restart {#AppName}"; Filename: "{app}\backend\eko-backend.exe"; Parameters: "restart"; WorkingDir: "{app}\backend"{#ShortcutIcon}
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\backend\eko-backend.exe"; Parameters: "open"; WorkingDir: "{app}\backend"; Tasks: desktopicon{#ShortcutIcon}
#elif defined IconFile
Name: "{group}\{#AppName}"; Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"; IconFilename: "{app}\eko.ico"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"; IconFilename: "{app}\eko.ico"; Tasks: desktopicon
#else
Name: "{group}\{#AppName}"; Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"; Tasks: desktopicon
#endif

#ifdef Bundled
[Registry]
; Start with Windows (per user, no administrator): the background copy only - no browser opens at sign-in.
Root: HKCU; Subkey: "Software\Microsoft\Windows\CurrentVersion\Run"; ValueType: string; ValueName: "{#AppName}"; \
  ValueData: """{app}\backend\eko-backend.exe"" background"; Flags: uninsdeletevalue; Tasks: autostart
#endif

[Run]
#ifdef Bundled
Filename: "{app}\backend\eko-backend.exe"; Parameters: "open"; WorkingDir: "{app}\backend"; Description: "Open {#AppName} now"; Flags: postinstall nowait skipifsilent
#else
Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"; Description: "Start {#AppName} now"; Flags: postinstall nowait skipifsilent shellexec
#endif

[UninstallDelete]
; Inno removes only what it copied; the backend writes .pyc caches and a run log under {app} at runtime. Remove those too so the folder is left clean.
Type: filesandordirs; Name: "{app}\backend\__pycache__"
Type: filesandordirs; Name: "{app}\logs"
Type: files; Name: "{app}\eko-dt-port.txt"

[Code]
// Stop this installation's backend before files are replaced (upgrade) or removed (uninstall). The launcher runs `python -m local_ai.cli run`, which serves the viewer
// on a local port; a running copy would hold its files open. stop-eko-dt.ps1 ends only the process tree started from THIS {app}\backend folder, never another install's.
procedure StopBackend;
var
  Rc: Integer;
  Script: String;
begin
  Script := ExpandConstant('{app}\stop-eko-dt.ps1');
  if not FileExists(Script) then Exit;
  Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
       '-NoProfile -ExecutionPolicy Bypass -File "' + Script + '" -AppDir "' + ExpandConstant('{app}') + '"',
       '', SW_HIDE, ewWaitUntilTerminated, Rc);
end;

// Before a fresh install lays files over an existing one (UsePreviousAppDir), stop the old backend.
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  StopBackend;
  Result := '';
end;

// Before uninstall removes files, stop the backend.
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usUninstall then
    StopBackend;
end;
