; DEPRECATED / LEGACY - frozen until a replacement installer for the lightweight distribution exists. It packages the OLD offline distribution
; (eko-llm/, eko-python/, the Docker Desktop based backend/local_ai_setup.py) and cannot package the lightweight ZIP that "Export with FIN Backend" now
; produces. Not adapted, not to be used for new releases.
; Eko-DT Windows installer (Inno Setup 6.5.2 or later). Built by scripts/build_installer.py from an old-style distribution ZIP (made by the removed scripts/build_distribution.py, see installer/README.md):
;   Eko-DT-Setup.exe + Eko-DT-Setup-1.bin  (a payload over 4 GB cannot live inside one .exe, so Setup reads the .bin next to it; hand both over together)
; It installs the distribution's files (Studio export, backend, eko-python/, eko-llm/) for the current user, then runs the SAME local AI setup the batch file
; runs (backend/local_ai_setup.py: Docker, WSL 2, offline image + qwen3:4b-instruct, port choice, config.local.json). Nothing about that logic is repeated here.
; Uninstall removes only the files Setup copied. Docker Desktop, WSL, the Eko-DT container/image/volume, config.local.json and Eko-DT's data are left alone.
#if Ver < 0x06050200
  #error Inno Setup 6.5.2 or later is required: earlier versions cannot hold more than 2 GB in one Setup.exe or disk slice
#endif
#ifndef Stage
  #error Pass /DStage=<folder with the extracted distribution> (scripts/build_installer.py does)
#endif
#ifdef DockerBundled
  #define PrecheckArgs " -DockerBundled"    ; the package carries a Docker Desktop installer (build_installer.py sets this from eko-llm/manifest.json)
#else
  #define PrecheckArgs ""                   ; Docker Desktop is a prerequisite
#endif
#ifndef AppVer
  #define AppVer "1.0.0"
#endif

[Setup]
AppId={{8E2D6B54-4C1A-4F7B-9D3E-5A7C0B1E2F46}
AppName=Eko Digital Twin
AppVersion={#AppVer}
AppPublisher=EKO
DefaultDirName={localappdata}\Programs\Eko-DT
UsePreviousAppDir=yes
DefaultGroupName=Eko-DT
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0.19045
DiskSpanning=yes
DiskSliceSize=max
Compression=lzma2/fast
SolidCompression=no
OutputBaseFilename=Eko-DT-Setup
UninstallDisplayName=Eko Digital Twin
WizardStyle=modern
SetupLogging=yes

[Tasks]
Name: desktopicon; Description: "Create a &desktop shortcut"

[Files]
; the model and the image are already compressed: stored as they are (compressing 5 GB again only costs hours)
Source: "{#Stage}\eko-llm\*"; DestDir: "{app}\eko-llm"; Flags: nocompression ignoreversion
Source: "{#Stage}\*"; DestDir: "{app}"; Excludes: "eko-llm\*,Verify_Files.*,Start_Here.txt,config.local.json,*.sqlite3,__pycache__"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "Setup_Local_AI.bat"; DestDir: "{app}"; Flags: ignoreversion
Source: "precheck.ps1"; Flags: dontcopy

[Icons]
Name: "{group}\Eko Digital Twin"; Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"
Name: "{group}\Set up the local AI assistant"; Filename: "{app}\Setup_Local_AI.bat"; WorkingDir: "{app}"
Name: "{autodesktop}\Eko Digital Twin"; Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\Start_Viewer_Windows.bat"; WorkingDir: "{app}"; Description: "Start Eko Digital Twin now"; Flags: postinstall nowait skipifsilent shellexec; Check: CanLaunch

[Code]
var
  AiBlocked: Boolean;        // the system check found a blocker: Eko-DT is installed without the local AI step
  RestartPending: Boolean;   // the AI step needs Windows to restart; local_ai_setup.py registered the resume (HKCU RunOnce)
  AiMessage: String;         // shown on the last page when the assistant is not ready

function CanLaunch: Boolean;
begin
  Result := not RestartPending;
end;

function NeedRestart: Boolean;
begin
  Result := RestartPending;
end;

function InitializeSetup: Boolean;
var
  Lines: TArrayOfString;
  I, P, Rc: Integer;
  Level, Rest, Fails, Warns, Report: String;
begin
  Result := True;
  Report := ExpandConstant('{tmp}\precheck.txt');
  ExtractTemporaryFile('precheck.ps1');
  if not Exec(ExpandConstant('{sys}\WindowsPowerShell\v1.0\powershell.exe'),
              '-NoProfile -ExecutionPolicy Bypass -File "' + ExpandConstant('{tmp}\precheck.ps1') + '" -Out "' + Report + '"{#PrecheckArgs}', '', SW_HIDE, ewWaitUntilTerminated, Rc)
     or not LoadStringsFromFile(Report, Lines) then
  begin
    Log('The system check could not run; continuing without it.');
    Exit;
  end;
  for I := 0 to GetArrayLength(Lines) - 1 do
  begin
    P := Pos('|', Lines[I]);
    if P = 0 then Continue;
    Level := Copy(Lines[I], 1, P - 1);
    Rest := Copy(Lines[I], P + 1, MaxInt);
    P := Pos('|', Rest);
    Log('System check ' + Level + ' ' + Rest);
    if P = 0 then Continue;
    Rest := Copy(Rest, P + 1, MaxInt);
    if Level = 'FAIL' then Fails := Fails + '  - ' + Rest + #13#10
    else if Level = 'WARN' then Warns := Warns + '  - ' + Rest + #13#10;
  end;
  if Fails <> '' then
  begin
    AiBlocked := True;
    AiMessage := 'The local AI assistant was not set up:' + #13#10 + Fails + 'Eko-DT works without it (rules-based answers). When the requirement is met ' +
                 '(for example Docker Desktop is installed and started), open "Set up the local AI assistant" in the Start menu.';
    if not WizardSilent then
      Result := MsgBox('This PC cannot run the local AI assistant:' + #13#10#13#10 + Fails + #13#10 +
        'Eko-DT itself can still be installed and works with rules-based answers.' + #13#10#13#10 + 'Install Eko-DT without the local AI assistant?',
        mbError, MB_YESNO) = IDYES;
  end
  else if (Warns <> '') and not WizardSilent then
    Result := MsgBox('Please note:' + #13#10#13#10 + Warns + #13#10 + 'Continue with the installation?', mbInformation, MB_YESNO) = IDYES;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Rc: Integer;
begin
  if (CurStep <> ssPostInstall) or AiBlocked then Exit;
  if ExpandConstant('{param:SKIPAI|0}') = '1' then
  begin
    Log('The local AI step was skipped (/SKIPAI=1).');
    Exit;
  end;
  WizardForm.StatusLabel.Caption := 'Setting up the local AI assistant. A window shows the progress. This can take a long time, and Windows may ask for administrator approval.';
  WizardForm.FilenameLabel.Caption := '';
  WizardForm.ProgressGauge.Style := npbstMarquee;
  try
    if not Exec(ExpandConstant('{app}\eko-python\python.exe'), 'local_ai_setup.py', ExpandConstant('{app}\backend'), SW_SHOW, ewWaitUntilTerminated, Rc) then
      Rc := -1;
  finally
    WizardForm.ProgressGauge.Style := npbstNormal;
  end;
  Log('local_ai_setup.py exit code ' + IntToStr(Rc));
  if Rc = 0 then Exit;
  if RegValueExists(HKCU, 'Software\Microsoft\Windows\CurrentVersion\RunOnce', 'EKO-DT-LocalAI') then
  begin
    RestartPending := True;
    AiMessage := 'Windows must restart to finish setting up the local AI assistant. After the restart, Eko-DT continues by itself at your next sign-in.';
  end
  else
    AiMessage := 'The local AI assistant is not ready yet. Eko-DT works without it (rules-based answers). To try again, open "Set up the local AI assistant" ' +
                 'in the Start menu. Details: ' + ExpandConstant('{localappdata}\EKO-DT\logs');
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if (CurPageID = wpFinished) and (AiMessage <> '') then
    WizardForm.FinishedLabel.Caption := WizardForm.FinishedLabel.Caption + #13#10#13#10 + AiMessage;
end;
