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
; Windows 10 version 2004, what the AI needs (local_ai/platform_detector.py MIN_WINDOWS_BUILD): it includes the LTSC 2021 edition (19044) many industrial PCs run.
MinVersion=10.0.19041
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

#ifdef Bundled
; Visual Studio style: Eko-DT itself is always installed (everything is in this installer, nothing is downloaded); the AI assistant is the one optional part. Ticked,
; Setup runs the local AI setup (WSL 2, Ubuntu, Docker, the Ollama container and the model) on a progress page after the files are copied; unticked, the AI is never
; installed (chat.local_ai = "off"). Running Setup again lets the user add it later. With the offline AI pack (a folder EkoDT-AI-Pack next to Setup.exe, or
; /AIPACK=<folder>; made with `eko-backend.exe pack`) the same setup installs from the pack and downloads nothing.
[Types]
Name: "full"; Description: "Eko-DT with the Ask EKO AI assistant"
Name: "compact"; Description: "Eko-DT only, without the AI assistant"
Name: "custom"; Description: "Custom"; Flags: iscustom

[Components]
Name: "app"; Description: "Eko-DT: viewer, dashboard and backend (all included, nothing to download)"; Types: full compact custom; Flags: fixed
Name: "ai"; Description: "Ask EKO AI assistant: downloads about 6 GB during setup and sets up Windows' WSL 2 (administrator approval once; Windows may need to restart)"; Types: full
#endif

[InstallDelete]
; On an upgrade, clear the shipped content that a new export may have changed BEFORE copying, so a renamed or removed model/asset does not linger. The operator's own
; config.local.json and the runtime data under %LOCALAPPDATA%\EKO-DT are untouched.
Type: filesandordirs; Name: "{app}\backend\models"
Type: filesandordirs; Name: "{app}\backend\static"
Type: filesandordirs; Name: "{app}\backend\textures"
Type: filesandordirs; Name: "{app}\backend\mapassets"
; An export of several projects: one left out of the new version must not stay
Type: filesandordirs; Name: "{app}\backend\projects"
Type: files; Name: "{app}\backend\projects.json"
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
; Setup's own copy of the stop script, for an old folder that has lost its copy (StopBackend). First in the list: with solid compression it is then unpacked at once.
Source: "{#Stage}\stop-eko-dt.ps1"; Flags: dontcopy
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
; What the backend writes into its own folder: the settings (with their backup) and the text of FIN documents it has read. Only an uninstall removes them: an update never
; runs this section. The notifications and the AI are shared by all projects, under %LOCALAPPDATA%\EKO-DT, and stay.
Type: files; Name: "{app}\backend\config.local.json*"
Type: filesandordirs; Name: "{app}\backend\doc_cache"
Type: dirifempty; Name: "{app}\backend"
Type: dirifempty; Name: "{app}"

[Code]
// Stop this installation's backend before files are replaced (upgrade) or removed (uninstall). The launcher runs `python -m local_ai.cli run`, which serves the viewer
// on a local port; a running copy would hold its files open. stop-eko-dt.ps1 ends only the process tree started from THIS {app}\backend folder, never another install's.
procedure StopBackend(const Script, Extra: String);
var
  Rc: Integer;
begin
  if not FileExists(Script) then Exit;
  Rc := -1;
  Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
       '-NoProfile -ExecutionPolicy Bypass -File "' + Script + '" -AppDir "' + ExpandConstant('{app}') + '"' + Extra,
       '', SW_HIDE, ewWaitUntilTerminated, Rc);
  Log('stop-eko-dt.ps1: ' + IntToStr(Rc));
end;

// Before a fresh install lays files over an existing one (UsePreviousAppDir), stop the old backend. With Setup's own script: when somebody deletes the folder by hand while
// the app runs, Windows removes the folder's copy but not the running eko-backend.exe, which then cannot be replaced ("DeleteFile failed; code 5").
function PrepareToInstall(var NeedsRestart: Boolean): String;
begin
  if DirExists(ExpandConstant('{app}')) then begin
    ExtractTemporaryFile('stop-eko-dt.ps1');
    StopBackend(ExpandConstant('{tmp}\stop-eko-dt.ps1'), '');
  end;
  Result := '';
end;

// Removes the empty folders in Dir, and Dir itself when it is empty then (RemoveDir never removes a folder that holds a file).
procedure RemoveEmptyDirs(const Dir: String);
var
  Found: TFindRec;
begin
  if FindFirst(Dir + '\*', Found) then
    try
      repeat
        // 0x400: a link to another place is not followed
        if (Found.Attributes and FILE_ATTRIBUTE_DIRECTORY <> 0) and (Found.Attributes and $400 = 0) and (Found.Name <> '.') and (Found.Name <> '..') then
          RemoveEmptyDirs(Dir + '\' + Found.Name);
      until not FindNext(Found);
    finally
      FindClose(Found);
    end;
  RemoveDir(Dir);
end;

// Before uninstall removes files, stop the backend. After it, clear the empty folders Inno leaves because they were there before the install (a folder deleted by hand
// while the app ran, then installed again).
procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then begin
    RemoveEmptyDirs(ExpandConstant('{app}\backend'));
    RemoveDir(ExpandConstant('{app}'));
  end;
  if CurUninstallStep = usUninstall then
    StopBackend(ExpandConstant('{app}\stop-eko-dt.ps1'), ' -Uninstall');
end;

#ifdef Bundled
// ── the "Ask EKO AI assistant" component ──
var
  AiRestartNeeded: Boolean;

// One value from the key=value lines eko-backend.exe writes (local_ai/desktop.py write_status).
function StatusValue(const Text, Key: String): String;
var
  S: String;
  P: Integer;
begin
  Result := '';
  S := #10 + Text;
  P := Pos(#10 + Key + '=', S);
  if P = 0 then Exit;
  S := Copy(S, P + Length(Key) + 2, MaxInt);
  P := Pos(#10, S);
  if P > 0 then S := Copy(S, 1, P - 1);
  Result := Trim(S);
end;

procedure RunBackend(const Params: String);
var
  Rc: Integer;
begin
  Exec(ExpandConstant('{app}\backend\eko-backend.exe'), Params, ExpandConstant('{app}\backend'), SW_HIDE, ewWaitUntilTerminated, Rc);
  Log('eko-backend.exe ' + Params + ': ' + IntToStr(Rc));
end;

// The offline AI pack: a folder holding pack.json, given with /AIPACK=<folder> or named EkoDT-AI-Pack next to Setup.exe. '' when there is none.
function AiPackDir: String;
begin
  Result := ExpandConstant('{param:AIPACK|}');
  if Result = '' then Result := ExpandConstant('{src}\EkoDT-AI-Pack');
  if not FileExists(AddBackslash(Result) + 'pack.json') then Result := '';
end;

// With a pack the component says so: nothing is downloaded.
procedure CurPageChanged(CurPageID: Integer);
var
  I: Integer;
begin
  if (CurPageID = wpSelectComponents) and (AiPackDir <> '') then
    for I := 0 to WizardForm.ComponentsList.Items.Count - 1 do
      if Pos('Ask EKO', WizardForm.ComponentsList.ItemCaption[I]) = 1 then
        WizardForm.ComponentsList.ItemCaption[I] := 'Ask EKO AI assistant: installed from the offline AI pack next to this installer, nothing is downloaded ' +
          '(sets up Windows'' WSL 2: administrator approval once; Windows may need to restart)';
end;

// Runs `eko-backend.exe ai-setup` and shows its progress until it is done. Code 3010 = Windows must restart (the background copy finishes the setup after the restart).
procedure SetUpAi;
var
  Page: TOutputProgressWizardPage;
  StatusFile, Text, Msg, Beat, LastBeat, Pack, Params: String;
  Raw: AnsiString;
  Rc, Pct, Code, Ticks, Still: Integer;
  Done: Boolean;
begin
  StatusFile := ExpandConstant('{tmp}\eko-ai-setup.status');
  DeleteFile(StatusFile);
  Pack := AiPackDir;
  Params := 'ai-setup --status "' + StatusFile + '"';
  if Copy(Pack, Length(Pack), 1) = '\' then Pack := Pack + '.';      // (a trailing backslash would escape the closing quote)
  if Pack <> '' then Params := Params + ' --pack "' + Pack + '"';
  Log('AI setup: ' + Params);
  Page := nil;
  if not WizardSilent then begin
    if Pack <> '' then
      Page := CreateOutputProgressPage('Setting up Ask EKO', 'The AI assistant is being installed from the offline AI pack. Nothing is downloaded; this takes several minutes.')
    else
      Page := CreateOutputProgressPage('Setting up Ask EKO', 'The AI assistant is being prepared. The first time this downloads about 6 GB and can take a while.');
    Page.Show;
  end;
  Code := 1;
  Msg := 'The AI setup could not be started.';
  try
    if ShellExec('', ExpandConstant('{app}\backend\eko-backend.exe'), Params, ExpandConstant('{app}\backend'), SW_HIDE, ewNoWait, Rc) then begin
      Done := False;
      Ticks := 0;
      Still := 0;
      LastBeat := '';
      while (not Done) and (Ticks < 28800) do begin      // half-second steps: up to 4 hours
        Sleep(500);
        Ticks := Ticks + 1;
        Still := Still + 1;
        if LoadStringFromFile(StatusFile, Raw) then begin
          Text := String(Raw);
          Beat := StatusValue(Text, 'beat');
          if Beat <> LastBeat then begin
            LastBeat := Beat;
            Still := 0;
          end;
          Msg := StatusValue(Text, 'message');
          Pct := StrToIntDef(StatusValue(Text, 'percent'), 0);
          Done := StatusValue(Text, 'done') = '1';
          if Done then Code := StrToIntDef(StatusValue(Text, 'code'), 1);
          if Page <> nil then begin
            Page.SetText(Msg, '');
            Page.SetProgress(Pct, 100);
          end;
        end;
        // The setup writes a heartbeat twice a second: one that stops for a minute (or never starts) means the setup stopped without saying so.
        if (not Done) and (Still >= 120) then begin
          Code := 1;
          Msg := 'The AI setup stopped unexpectedly. Details are in the logs folder of the installation.';
          Done := True;
        end;
      end;
    end;
  finally
    if Page <> nil then Page.Hide;
  end;
  Log('AI setup finished: code ' + IntToStr(Code) + ': ' + Msg);
  if Code = 3010 then
    AiRestartNeeded := True
  else if (Code <> 0) and not WizardSilent then
    MsgBox('The Ask EKO AI assistant could not be set up:' + #13#10#13#10 + Msg + #13#10#13#10 +
           '{#AppName} is installed and works without the assistant. It tries again each time it starts.', mbInformation, MB_OK);
end;

// Windows' WSL 2 was just installed: offer the restart on the last page. After it, the background copy finishes the AI setup without asking again.
function NeedRestart(): Boolean;
begin
  Result := AiRestartNeeded;
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then begin
    if WizardIsComponentSelected('ai') then begin
      RunBackend('ai on');
      SetUpAi;
    end else
      RunBackend('ai off');
  end;
end;
#endif
