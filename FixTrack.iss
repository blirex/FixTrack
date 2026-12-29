
#define MyAppName "FixTrack"
#define MyAppVersion "1.0.0"
#define MyAppPublisher "FixTrack"
#define MyAppExeName "FixTrack.exe"

[Setup]
AppId={{D6A6A0B1-5E6F-4A4B-9B61-8D3F1C2E7A90}
AppName={#MyAppName}
AppVersion={#MyAppVersion}
AppPublisher={#MyAppPublisher}

DefaultDirName={autopf}\FixTrack
DefaultGroupName=FixTrack

OutputDir=installer
OutputBaseFilename=FixTrack-Setup

Compression=lzma2
SolidCompression=yes
WizardStyle=modern

PrivilegesRequired=admin
ArchitecturesInstallIn64BitMode=x64

UninstallDisplayIcon={app}\FixTrack.exe

[Tasks]
Name: "desktopicon"; Description: "Создать ярлык на рабочем столе"; Flags: checkedonce

[Dirs]
Name: "{commonappdata}\FixTrack"; Permissions: users-modify

[Files]
Source: "backend\dist\FixTrack\*"; DestDir: "{app}"; \
    Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{autoprograms}\FixTrack"; Filename: "{app}\FixTrack.exe"; WorkingDir: "{app}"
Name: "{autodesktop}\FixTrack"; Filename: "{app}\FixTrack.exe"; \
    WorkingDir: "{app}"; Tasks: desktopicon

[Run]
Filename: "{app}\FixTrack.exe"; \
    Description: "Запустить FixTrack"; \
    WorkingDir: "{app}"; \
    Flags: postinstall nowait skipifsilent
