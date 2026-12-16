; u32-local-server Windows 安装包 (Inno Setup 6)
; 用法：iscc scripts/installer.iss
; 需先运行 node scripts/build-icon.js 和 node scripts/build-sea.js

#define AppName "u32-local-server"
#define AppVersion "1.15.0"
#define AppPublisher "vtxf"
#define AppExeName "u32-ls.exe"
#define AppDir "{userpf}\u32-local-server"

[Setup]
AppId={{U32LS-A1B2-C3D4-E5F6-0123456789AB}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppVersion}
AppPublisher={#AppPublisher}
DefaultDirName={#AppDir}
DefaultGroupName={#AppName}
OutputDir=..\dist
OutputBaseFilename=u32-local-server-setup-{#AppVersion}
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern
PrivilegesRequired=lowest
UninstallDisplayIcon={app}\resources\ls.ico
; exe 未签名时首次运行 SmartScreen 可能提示；如需正式签名，在 [Setup] 加 SignTool

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"

[Files]
Source: "..\dist\{#AppExeName}"; DestDir: "{app}"; Flags: ignoreversion
; 图标随包分发：开始菜单快捷方式用；托盘图标由 exe 从嵌入资源释放到用户目录
Source: "..\resources\ls.ico"; DestDir: "{app}\resources"; Flags: ignoreversion

[InstallDelete]
; 清理旧版的双快捷方式（改名/合并入口后 Inno 不会自动删除历史 .lnk）
Type: files; Name: "{group}\u32-local-server 控制台.lnk"
Type: files; Name: "{group}\u32-local-server 系统托盘.lnk"

[UninstallDelete]
; 卸载时清理桌面快捷方式
Type: files; Name: "{autodesktop}\u32-local-server.lnk"

[Code]
// 用户 PATH 写入/移除：
// - 安装完成（ssPostInstall）把 {app} 前置进 HKCU\Environment\Path，命令行 u32-ls 优先命中 exe 版（在 npm shim 之前）
// - 卸载完成（usPostUninstall）按条目精确移除（含历史版本遗留的末尾条目）
// - 写回一律用 REG_EXPAND_SZ：用户 PATH 通常是 REG_EXPAND_SZ，写成 REG_SZ 会让 %USERPROFILE% 之类变量失效
const
  EnvKey = 'Environment';
  PathValName = 'Path';

function NormalizePathEntry(S: String): String;
begin
  S := Trim(S);
  if (Length(S) >= 2) and (S[1] = '"') and (S[Length(S)] = '"') then
    S := Copy(S, 2, Length(S) - 2);
  while (Length(S) > 3) and (S[Length(S)] = '\') do
    S := Copy(S, 1, Length(S) - 1);
  Result := LowerCase(S);
end;

function PathListContains(PathList, Dir: String): Boolean;
var
  Rest, Entry: String;
  P: Integer;
begin
  Result := False;
  Rest := PathList;
  while Rest <> '' do
  begin
    P := Pos(';', Rest);
    if P = 0 then
    begin
      Entry := Rest;
      Rest := '';
    end
    else
    begin
      Entry := Copy(Rest, 1, P - 1);
      Rest := Copy(Rest, P + 1, Length(Rest) - P);
    end;
    if (Entry <> '') and (NormalizePathEntry(Entry) = NormalizePathEntry(Dir)) then
    begin
      Result := True;
      Exit;
    end;
  end;
end;

function PathListWithout(PathList, Dir: String): String;
var
  Rest, Entry: String;
  P: Integer;
begin
  Result := '';
  Rest := PathList;
  while Rest <> '' do
  begin
    P := Pos(';', Rest);
    if P = 0 then
    begin
      Entry := Rest;
      Rest := '';
    end
    else
    begin
      Entry := Copy(Rest, 1, P - 1);
      Rest := Copy(Rest, P + 1, Length(Rest) - P);
    end;
    if (Entry <> '') and (NormalizePathEntry(Entry) <> NormalizePathEntry(Dir)) then
    begin
      if Result <> '' then
        Result := Result + ';';
      Result := Result + Entry;
    end;
  end;
end;

procedure AddToUserPath(Dir: String);
var
  PathVal: String;
begin
  if not RegQueryStringValue(HKCU, EnvKey, PathValName, PathVal) then
    PathVal := '';
  if PathListContains(PathVal, Dir) then
    Exit;
  if PathVal <> '' then
    PathVal := Dir + ';' + PathVal
  else
    PathVal := Dir;
  RegWriteExpandStringValue(HKCU, EnvKey, PathValName, PathVal);
end;

procedure RemoveFromUserPath(Dir: String);
var
  PathVal, NewVal: String;
begin
  if not RegQueryStringValue(HKCU, EnvKey, PathValName, PathVal) then
    Exit;
  if not PathListContains(PathVal, Dir) then
    Exit;
  NewVal := PathListWithout(PathVal, Dir);
  if NewVal = '' then
    RegDeleteValue(HKCU, EnvKey, PathValName)
  else
    RegWriteExpandStringValue(HKCU, EnvKey, PathValName, NewVal);
end;

procedure CurStepChanged(CurStep: TSetupStep);
begin
  if CurStep = ssPostInstall then
    AddToUserPath(ExpandConstant('{app}'));
end;

procedure CurUninstallStepChanged(CurUninstallStep: TUninstallStep);
begin
  if CurUninstallStep = usPostUninstall then
    RemoveFromUserPath(ExpandConstant('{app}'));
end;

// 升级前停服务与托盘：exe 被占用会导致覆盖安装 EBUSY 失败（自动升级链路的必经步骤）。
// 停服务用已装 exe 的 stop 命令；托盘先通知退出（wmic 查 PID 不可靠，直接 taskkill powershell 宿主），
// 失败不阻断安装（首次安装本就无服务/托盘）。
function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  ResultCode: Integer;
  ExePath: String;
begin
  Result := '';
  ExePath := ExpandConstant('{app}\u32-ls.exe');
  if FileExists(ExePath) then begin
    Exec(ExePath, 'stop', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
    // 托盘按锁文件 PID 精确结束（taskkill /IM powershell.exe 会误伤无关窗口）
    Exec(ExePath, 'tray-stop', '', SW_HIDE, ewWaitUntilTerminated, ResultCode);
  end;
end;

[Icons]
; 单一入口：open = 启动服务（幂等）+ 打开浏览器首页；服务已在跑则直接开页面。用户 PATH 由 [Code] 写入/移除
; 桌面快捷方式：{autodesktop} 在 PrivilegesRequired=lowest 下为当前用户桌面，无 UAC
Name: "{group}\u32-local-server"; Filename: "{app}\{#AppExeName}"; Parameters: "open"; IconFilename: "{app}\resources\ls.ico"
Name: "{autodesktop}\u32-local-server"; Filename: "{app}\{#AppExeName}"; Parameters: "open"; IconFilename: "{app}\resources\ls.ico"
Name: "{group}\{cm:UninstallProgram,{#AppName}}"; Filename: "{uninstallexe}"; IconFilename: "{app}\resources\ls.ico"

[Run]
; 注册开机自启 + 右键菜单；随后 launch（启动服务 + 托盘），安装完即可用
Filename: "{app}\{#AppExeName}"; Parameters: "register"; Flags: runhidden; \
  Description: "注册开机自启与右键菜单"; StatusMsg: "Registering auto-start..."
Filename: "{app}\{#AppExeName}"; Parameters: "launch"; Flags: runhidden; \
  Description: "启动服务与托盘图标"; StatusMsg: "Starting service and tray..."

[UninstallRun]
; 先停服务、结束托盘，再清理注册表：正在运行的 exe 无法被删除，不先停掉会静默留下旧进程和文件。
; 顺序即执行顺序；stop / tray-stop 均按 PID 精确结束，未运行时无副作用。
Filename: "{app}\{#AppExeName}"; Parameters: "stop"; Flags: runhidden; RunOnceId: "U32LSStop"
Filename: "{app}\{#AppExeName}"; Parameters: "tray-stop"; Flags: runhidden; RunOnceId: "U32LSTrayStop"
Filename: "{app}\{#AppExeName}"; Parameters: "unregister"; Flags: runhidden; RunOnceId: "U32LSUnregister"
