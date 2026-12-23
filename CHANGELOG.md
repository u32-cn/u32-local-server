# Changelog

All notable changes to this project will be documented in this file.

## [2.2.0] - 2026-12-23

- 💥 **收紧来源授权（不再隐式信任本机回环任意端口）**：`describeOrigin()` 删除 `local` 分支，凡带 `Origin` 的请求（含 `localhost`/`127.0.0.1`/`::1` 任意端口）一律精确匹配 `trustedOrigins`，无 Origin 的同源请求与 CLI 仍放行；`adminOriginOk()` 同步去掉本机回环任意端口放行；`/picker` 的 CSP `frame-ancestors` 与回传目标判定同步收敛为 `'self'` + `trustedOrigins`。同时移除 403 时服务端 `openExternal` 自动弹授权页，改由客户端主动调 `/api/origin-check` + `window.open(dialogUrl)` 申请（`recordRejected` 仍记待批准列表）
- ✨ 新增只读 `GET /api/origin-check`：任何来源可查自身是否被信任，按请求头 `Origin` 返回 `{ ok, origin, trusted, source, dialogUrl }`，不受 403 拦截、带 CORS；只认请求头、不信传参，未授权时给出 `/source-allow` 授权链接，供客户端弹窗请用户确认（写入口仍只有授权弹窗，不提供直调 grant API）
- ✨ `/source-allow` 在用户点「允许」/「拒绝」后向 opener 精确 targetOrigin 发 `postMessage`（`{ source: 'u32-source-allow', action, origin }`），便于宿主闭环；顺手把注入脚本里的 origin 做 `<` 转义
- 🐛 修复 `/picker` 的 CSP `frame-ancestors` 与能力面口径不一致：原先只有 `'self'`（127.0.0.1:19527）+ `trustedOrigins`，导致本机其他端口（如 WorkBuddy 预览页 `http://localhost:24200`）调 picker API 返回 200、iframe 却被浏览器拦截且不弹授权页；现补上本机回环任意端口（`http://127.0.0.1:*` / `http://localhost:*` / `http://[::1]:*`）与 `adminOriginOk` 对齐
- 📝 同步 `docs/readme/access.md`、`docs/readme/picker.md`、`docs/llms.txt`

## [2.1.2] - 2026-12-22

- 🐛 修复 Linux 通用「打开方式」入口在麒麟 UKUI/peony 等 GIO 桌面上完全不显示：生成的 desktop 文件 `MimeType` 含 KDE 专用伪类型 `all/allfiles`，`desktop-file-validate` 判为非法、GIO 不认，导致注册后「打开方式」里看不到「通过浏览器打开 / 复制本地服务地址」。现改为只登记合法 MIME `inode/directory`（文件夹）；普通文件本就无法用通用伪类型覆盖，如需在文件上出现须逐类登记真实 MIME。KDE 服务菜单里的 `all/allfiles` 是 KDE 合法写法，保持不变。

## [2.1.1] - 2026-12-21

- 🐛 修复 macOS 上全新机器 `u32-ls register` 必失败：`registerAutostart` 读取 `~/.u32-local-server/server.pid` 没有 try/catch，全新机器上该文件不存在（服务从未运行过），`readFileSync` 抛异常导致自启注册总是失败（右键菜单仍会装上）。现按"文件不存在 = 未托管 = 0"处理，走正常 bootstrap。2.1.0 引入，仅影响 macOS；Windows / Linux 不受影响

## [2.1.0] - 2026-12-21

- 🐛 修复 macOS 下 `u32-ls copy-url` 不可用：`cmd-copy-url.js` 没有 darwin 分支，落入 Linux 分支去找 `xclip` / `wl-copy`（macOS 两者皆无），最终报 `no clipboard tool found`。现改用系统自带的 `pbcopy`（与 Windows 的 `clip` 一样经 stdin 写入，不带尾随换行）
- 🐛 修复 macOS 下 `u32-ls open`、`u32-ls access` 不可用：两处（`cmd-open.js`、`src/index.js` 的 `access`）在非 Windows 平台写死 `xdg-open`，macOS 没有该命令。现统一调用 `browser-open.js` 的 `openExternal()`（Windows `cmd /c start` / macOS `open` / Linux `xdg-open`），仓库内三份重复的平台分叉收敛为一份；拉起浏览器失败由静默崩溃改为记日志，`access` 先打印地址再开浏览器，失败时仍可手动访问
- 🐛 修复首页服务状态在 macOS 上把 `platform` 报成 `linux`：`service-status.js` 原先非 Windows 一律走 Linux 探测。macOS 暂不支持 `register`，现如实返回 `platform: "darwin"`、两项均为未注册
- ✅ 新增 `test/browser-open.test.js`：打桩 `spawn` 覆盖三平台分发与"拉起失败不外抛"，不弹浏览器
- ⚠️ 以上 macOS 分支的验证方式为静态核对 + 打桩验证（在 Windows 上伪装 `process.platform` 跑真实命令入口，确认选中 `open` / `pbcopy`），**未经 macOS 真机验证**（开发机无 Mac）
- ✨ **Linux 开机自启与右键菜单重做**：`cmd-service.js` 拆成平台分发 + `cmd-service-win32.js`（Windows，原逻辑逐字搬迁、行为不变）+ `cmd-service-linux.js`（Linux）
  - 💥 **Breaking（仅 Linux）**：`register` 从 system 级单元（`/etc/systemd/system/`，要 sudo）改为 **systemd 用户级单元** `~/.config/systemd/user/u32-local-server.service`——免 sudo，登录时启动，异常退出 3 秒后自动拉起（120 秒内失败 5 次后放弃），`u32-ls stop` 属正常退出不拉起。**不要再 `sudo u32-ls register`**（检测到 `SUDO_USER` 会报错退出）。≤2.0.3 用 sudo 注册过的旧单元需要提权才能删，`register` / `unregister` 检测到会提示，手动清一次即可：`sudo systemctl disable --now u32-local-server && sudo rm /etc/systemd/system/u32-local-server.service`
  - ➕ **Linux 右键菜单**（原先恒为不支持）：KDE Dolphin / Konqueror / Krusader 的服务菜单（文件、文件夹右键 → 「u32 Local Server」）、GNOME Nautilus 脚本（选中项右键 → 「脚本」），以及总是写入的通用「打开方式」入口。动作与 Windows 一致：「通过浏览器打开」「复制本地服务地址」；按已安装的文件管理器写入，全在用户目录
  - ➕ 启动器 `~/.u32-local-server/runtime/u32-ls-launcher.sh`（`service-launcher.js`，与 Windows 的 VBS 同构）：自启与各菜单入口都只指向它，不依赖 `PATH` 里的 node；记录的 node 被升级删掉时退回 `PATH`，仍找不到则报错并提示重新 `register`
  - `unregister` 只删带生成标记的自家文件（同名文件不是本工具写的会提示并保留），且**不再停止正在运行的服务**（旧版 Linux 会 `systemctl stop`；现在与 Windows 一致，在首页点取消注册页面不掉线）
  - 首页注册接口：Linux 不再返回 `requires-root`（已不需要提权）；本服务连不上 systemd 用户会话时（SSH、旧 system 级单元拉起的实例）返回 `no-user-session` 并提示到桌面终端执行；macOS 返回 `unsupported-platform`。首页改为直接展示接口给出的 `hint`
  - `GET /api/service-status`：Linux 探测改查用户级单元，`contextMenu` 反映真实入口文件；`service-status.js` 收敛为按平台委托
  - 实测中顺手修掉两处：单元的 `StartLimitBurst` 对手动启动同样计数，`register` 启动前先 `reset-failed` 清空，避免刚崩溃循环过就注册失败；"服务已起来"改为按"单元主进程 == PID 文件里的 PID 且端口应答"判定（只探端口会在端口被别的进程占着时误判成功）
  - ✅ 新增 `test/cmd-service-linux.test.js`（单元文件 / 三种入口 / 启动器的模板断言；非 Windows 平台另用真实 `/bin/sh` 实跑入口脚本核对 argv）
  - ⚠️ **验证范围**：在 WSL（Ubuntu 26.04，systemd 259）用改了默认端口的仓库副本端到端实测了 `register` / `unregister` / 状态探测 / 崩溃拉起 / WSL 重启后自启 / 各入口按 Desktop Entry 与 Nautilus 规范被调用时的传参 / 未注册时的 `start`·`restart`·`stop` / 手动实例被注册接管。**真实 Dolphin / Nautilus 桌面下的右键点击尚未验证**（开发机无 Linux 桌面）；snap 打包的 Nautilus 脚本目录可能不同，`register` 检测到会给出警告
  - 📝 订正 README / cli.md 里早已过时的 Windows 菜单名（实际注册的是「通过浏览器打开(&W)」「复制本地服务地址(&X)」，不是「在浏览器中打开 / 复制 URL」）；`AGENTS.md` 记入 systemd 与桌面入口文件的坑
- 🐛 修复 Linux 上服务由 systemd 托管时"重启后停掉不再起来 / 掉出托管"（上一条功能做端到端实测时发现，范围超出原方案；≤2.0.3 用 sudo 注册的 system 级单元同样受影响）：
  - 首页「重启」会让服务永久停止：服务原先"自己退出、由子进程拉起新实例"，而 systemd 在主进程一退出时就清空整个单元的 cgroup，拉起用的子进程一并被杀。`u32-ls restart` 虽能起来，但新实例不在单元内，崩溃不再自动拉起。现在已注册时首页「重启」走 `systemctl --user restart`，`u32-ls start` / `restart` / `open` 的自动拉起一律经 systemd，实例始终受托管；systemd 用不了时（没有会话总线等）回退为直接启动并给出警告
  - 两分钟内第 6 次手动启动会被 systemd 拒绝：单元的 `StartLimitBurst=5` 对手动 `start` 同样计数，被拒后单元一直停着（在首页连点「重启」即可复现）。现在凡用户主动发起的启动/重启前先 `systemctl --user reset-failed` 清空计数；崩溃后的自动拉起不受影响，仍是 120 秒内失败 5 次后放弃
  - 端口被别的进程占着时 `u32-ls start` 如实以非零码失败，不再误报成功
  - ✅ 新增 `test/daemon-start.test.js`（打桩 spawn：非 Linux / 未注册时仍走原 spawn 路径；成功、启动后报错、spawn 报错三种结果）
  - 验证（WSL，Ubuntu 26.04 / systemd 259，改了默认端口的仓库副本，三套端到端脚本共 151 项断言全部通过）：`register` / `unregister` / 状态探测 / 入口文件权限与传参 / 崩溃拉起 / `wsl --terminate` 重启后自启 / 首页注册·重启·停止·取消注册 / CLI restart·stop·start·open / 连续 8 次快速重启 / 未注册时的直接启动 / 网页与 CLI 注册接管手动实例 / 端口被占时 systemd 试满 5 次后放弃、端口释放后 `start` 恢复
- ✨ **macOS 开机自启与右键菜单（未经真机验证）**：`register` 在 macOS 上不再报"暂不支持"，改为注册 LaunchAgent（`~/Library/LaunchAgents/cn.u32.local-server.plist`，登录启动、异常退出由 launchd 自动拉起、`stop` 正常退出不拉起）+ 两个 Finder「快速操作」（`~/Library/Services/*.workflow`，选中文件/文件夹 → 右键 → 快速操作/服务 子菜单；macOS 不允许第三方顶级右键菜单，二级子菜单是唯一零依赖落点）
  - `cmd-service.js` 平台分发加 macOS 分支；`cmd-service-darwin.js` 为平台实现；启动器与 Linux 共用同一份 `u32-ls-launcher.sh` 生成逻辑
  - plist / workflow **不手写 XML**：Node 写 JSON → 系统自带 `plutil -convert xml1` 转换并 `-lint` 校验；`.workflow` 的结构与 `inputMethod=1`（输入作为参数）语义以 macOS 26.6 实测过的开源实现为蓝本
  - 已注册后 `u32-ls start` / `restart` / `open` 的自动拉起与首页「重启」经 `launchctl kickstart` 执行，实例保持受 launchd 托管（与 Linux 的 systemd 托管同一套逻辑）；`unregister` 只删自家文件、不停止运行中的服务
  - `GET /api/service-status` 在 macOS 返回真实探测（plist 与 `.workflow` 是否存在），不再恒为未注册；`cmd-service.js` 的"macOS 暂不支持"报错分支移除
  - ✅ 新增 `test/cmd-service-darwin.test.js`（LaunchAgent 键、workflow 四键、`inputMethod=1`、UUID；非 macOS 平台另用真实 `/bin/sh` 实跑 workflow 脚本核对 argv）
  - ⚠️ **整个 macOS 分支未经真机验证**（开发机无 Mac）：launchd / plutil / Finder 全链路待确认；模板以官方手册 + 实测开源实现为蓝本。逐项验证步骤见仓库 `.vtxf-ai-work/plans/20261221-182557-右键菜单跨平台扩展/macOS-验证清单.md`（含 7 个风险点与手工 Automator 兜底方案）。`register` 成功输出里也会提示未验证

## [2.0.3] - 2026-12-21

- 🐛 **真正修复** npm 版右键菜单/开机自启全部失效（`0x80070002` 文件未找到）。根因：VBS 字符串字面量两端的 `"` 是定界符不进内容，`getLaunchPrefix` 在 JS 侧给路径包的引号被 VBS 吃掉，`ws.Run` 实际拿到无引号的 `C:\Program Files\nodejs\node.exe ...`，按 `C:\Program` 找文件。2.0.1（补空格）与 2.0.2（去 `\\` 双写）各修掉一个伴生症状但都没碰到这一层，且两次都未端到端实跑 VBS 就发版。现改为返回裸路径、由 VBS 模板用 `Chr(34)` 包引号；`AGENTS.md` 记入教训。验证：用真实模板生成 3 个 VBS，探针入口替代 `index.js`，`cscript` 实跑，node 实收 `argv` 为 `["open","S:\\tmp\\test dir\\my pic.jpg"]`（含空格路径完整），修复前模板同样方法复现 `err=-2147024894`
- 🐛 Linux `register` 生成 systemd 单元：`ExecStart` 路径含空格时被拆成多个参数（旧代码 `.replace(/"/g, '')` 剥引号所致），现 node 与入口均加引号；`stopRunningInstance` 的 stop 命令同步

## [2.0.2] - 2026-12-21

- 🐛 修复 register 生成的 VBS 路径双写反斜杠（伴生症状，未修到根因，见 2.0.3）：`getLaunchPrefix` 用 `JSON.stringify` 包引号，其输出是 JSON 转义文本，路径里的 `\` 变成字面 `\\` 两个字符。改为手工包引号 `'"' + p + '"'`（引号仍被 VBS 吃掉）；`release.yml` 回读步骤改 `continue-on-error`（v2.0.1 实测版本端点 CDN 复制可超 2.5 分钟，不应阻塞 Release 创建）

## [2.0.1] - 2026-12-21

- 🐛 修复 npm 版右键菜单/开机自启 VBS 命令行缺分隔（伴生症状，未修到根因，见 2.0.3）：`node` 与入口脚本两个引号字符串相接丢失空格。同修 release.yml 官方源回读步骤加重试（30s×5），避免 registry 复制延迟误报发版失败

## [2.0.0] - 2026-12-21

- 🐛 register 生成的 VBS 脚本改写入 `~/.u32-local-server/runtime/`（原写在包目录 `runtime/`，`npm i -g` 升级会连同包目录一起删掉，导致开机自启与右键菜单失效、需重新 register）；`unregister` 顺带兜底清理旧位置的 3 个 VBS。修复 `u32-ls access` 引用未定义变量抛 `ReferenceError`；未知命令不再落入前台启动服务，改为明确报错并以退出码 1 结束

- 💥 **Breaking**：移除 Windows 免 Node 安装包整条链，npm 成为唯一安装与升级方式。删除 SEA 打包（`scripts/build-sea.js` / `src/sea-assets.js` / 运行时全部 SEA 分支）、Inno Setup 安装器（`scripts/installer.iss`）、图标生成（`scripts/build-icon.js` / `resources/`）、一行安装脚本（`docs/install.txt`）、版本元数据（`docs/data/win/latest.yml`）；官网首页删下载按钮，导航版本徽标改读 npm 官方源；CI（`release.yml`）精简为单 job：tag 校验 → `npm publish --provenance` → 回读官方源 → 仅说明版 GitHub Release（无附件）；删除 devDependency `postject`，项目从此零依赖（含构建期）。上一批保留的 `sea-assets.assetExists` 与未接线的 `update.pruneCache` 已随文件删除
- 💥 **Breaking**：移除 Windows 系统托盘与安装包自动升级。删除 `u32-ls launch` / `tray` / `tray-stop` / `update` 四个命令、`GET/POST /api/update`、`src/update.js` / `src/cmd-update.js` / `src/cmd-tray.js` / `src/cmd-launch.js` / `scripts/tray.ps1`、`resources/` 托盘图标与首页「软件更新」运维卡；启动后每 6h 的自动升级调度一并移除。npm 版升级方式：`u32-ls stop` → `npm i -g u32-local-server@latest` → `u32-ls start`。「一键启动」用 `u32-ls open`（服务未运行则先启动）

- ♻️ 代码精简重构第四批（死导出清理，功能零变化）：删除 9 个仓库内零引用的 `module.exports` 字段（`config.CONFIG_DIR`、`fs-api.ACTIONS`、`sysinfo.PROC_STARTED_AT`、`cmd-service.getVbsPath`、`picker/api.typeLabelOf`+`API_PREFIX`、`picker/page.parseOptions`+`MODES`、`picker/assets.ASSETS`、`artifacts.limits`），函数/变量定义全部保留；`dir-listing` 文件格式契约、`sea-assets.assetExists`、`service-status.invalidate` 按方案保留；`update.pruneCache` 未接线不删，已记待办
- ♻️ 代码精简重构第三批（token 逻辑收敛，功能零变化）：新增 `src/page-token.js` 导出 `createTokenStore()`（`issueToken` 一次性签发 / `consumeToken` 单次核销 / `peekToken` 只读校验），`/access-dialog` 与 `/source-allow` 两页共用；令牌规则一字不改（32 字节 hex、10 分钟 TTL、池上限 32、签发先清过期）。`access-dialog` 的 `entryPath` 改用 `permission.js` 正本（补导出）。`readBody` 两份行为有差异，按决策保留不动。实测：页面流程授权落盘 → 同 token 复用 403 → 外部无 token 直调 grant 403
- ♻️ 代码精简重构第二批（引导页去重，功能零变化）：新增 `src/guide-common.js`，收敛 `/access-guide`、`/source-guide`、`/picker-guide` 三页逐字相同的内联 CSS（拆头/中/尾三段连续公共块）与 `showResult` 客户端脚本片段，`serve` 统一为 `serveGuide` 工厂（picker 的 CORS 头经 extraHeaders 保留）。三页渲染输出经逐字节 diff 验证与重构前完全一致；`poll` / `openCentered`（弹窗尺寸不同）/ `renderCards` 存在真实差异，按方案保留
- ♻️ 代码精简重构第一批（纯函数抽取，功能零变化）：`escapeHtml` 四份本地副本（`access-guide` / `source-guide` / `picker-guide` / `source-allow`）删除，统一 `require('./utils')` 正本；`status-page.js` 删本地 `pad2` / `fmtDuration`（改用 `fmt.js`）；picker 客户端把逐字相同的 `parentName`、`normInput` 收敛到 `ui.js` 导出（`main.js` 的防御式 `parentName` / `joinPath` 与 `getJson` 存在真实差异，按方案保留不动）
- 📝 `docs/readme/installation.md` 新增「卸载」节：Windows 安装包版走系统卸载（卸载器自动 stop → tray-stop → unregister）；npm 全局版须先 `u32-ls stop` / `tray-stop` / `unregister` 再 `npm uninstall -g`（反过来做会遗留运行中进程与 HKCU Run 自启项）；附卸载验证命令与 `~/.u32-local-server/` 保留说明；`docs/llms.txt` 索引同步
- 🐛 修复 Windows 一行安装（`docs/install.txt`）在安装成功后误报「安装后版本校验失败」：安装器返回后立刻执行 `u32-ls -v`，新写入的 exe 被杀软扫描或句柄短暂占用导致启动异常被空 `catch` 吞掉、版本号读成空值。现版本回读最多重试 15 秒（每 0.5 秒一次），失败时错误信息附带退出码/输出或启动异常

## [1.15.0] - 2026-12-16

- 🐛 修复 Windows 安装包卸载后服务仍在运行：`[UninstallRun]` 只调用 `unregister`，没先停正在运行的服务与托盘，导致 `u32-ls.exe` 被占用无法删除、19527 端口继续服务；现卸载时依次执行 `stop`、`tray-stop`、`unregister` 再删文件

- 🐛 修复 `docs/llms.txt` 中文档直链在文档站全部 404：文档站根目录即 `docs/`，原链接 `/docs/<name>.md` 只在本地服务可响应；统一改为 `/readme/<name>.md`（Pages 站点真实路径），并在本地服务 `router.js` 同步新增 `/readme/*.md` 路由（`docs/readme/<name>.md`），llms.txt 一份链接在 Pages 与本地都可用
- ✨ Windows 免 Node 安装新增 PowerShell 一行安装：`irm https://u32-local-server.u32.cn/install.txt | iex`（`docs/install.txt`，随文档站发布）。脚本内存执行不落盘、只装最新版：拒绝管理员会话 → 读 `docs/data/win/latest.yml`（与自动更新同源）解析 version/sha256/path → 已是最新且 PATH 已配置则跳过 → 停旧服务/托盘并等端口 19527 释放（超时中止）→ 从同域直链下载 setup 校验 SHA256 → `/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP-` 静默安装 → 用 `u32-ls -v` 校验版本（SEA exe 的文件版本信息是 Node 版本，不可用）并轮询端口 → 刷新当前会话 PATH 并广播环境变更；检测到 npm 全局版只警告不自动卸载
- ✨ Inno 安装器改为写入用户 PATH：安装完成把 `{app}` 前置写入 `HKCU\Environment\Path`（用 `RegWriteExpandStringValue` 保持 `REG_EXPAND_SZ` 类型，重复安装不重复写），卸载完成按条目精确移除；此前版本遗留的尾部条目也能被卸掉。文档同步 README、`docs/readme/installation.md`、`docs/llms.txt`、官网首页
- ✨ 新增跨源站点白名单 `trustedOrigins`（默认空 = 全部拒绝）：外部站点（如 `https://earth.u32.cn`）跨源调用桥、文件读写、目录浏览、选择器页面前，须经 `/source-allow` 授权页由用户点「允许」落盘。被拒后服务端在节流窗口内自动打开授权页（同 origin 10 分钟 / 全局 60 秒）；删除来源在 `/config` 页「可信来源」区块或 `removeSource` 接口完成。授权 token 模型与访问规则对话框一致：服务端生成、只内嵌 HTML、带自定义头、单次消耗 + 10 分钟过期、`frame-ancestors 'self'`；不提供任何直调的 addOrigin 接口
- 🔒 Origin 分级校验：管理面（配置/授权/服务注册/更新）永不跨源，即使在白名单内也拒绝；能力面（`/bridge/api/**`、`/api/fs`、`/picker/api/**`、`/picker`）仅放行白名单内来源。Host 头固定校验本机回环地址，废弃原 `trustedHosts` 半成品开关（读到即删）
- 🐛 修复跨源 POST 被 CSRF 同源校验拦下后，403 响应不带 `Access-Control-Allow-Origin` 头，浏览器误报 `No 'Access-Control-Allow-Origin' header is present` 的问题；OPTIONS 预检补 `Access-Control-Max-Age: 600`，并对本机/已批准来源按 Private Network Access 要求回 `Access-Control-Allow-Private-Network: true`
- 🔒 收紧 picker 回传：`postMessage` 精确 targetOrigin，优先级 `?target=` > 服务端按 Referer 推断注入（仅本机/白名单）> 同源；未授权目标不回传本地路径；CSP `frame-ancestors` 允许 self + 已批准来源。发送前自检：目标被拒（`denied`）或拿不到宿主来源（`missing`）时不发消息、弹窗说明原因，避免浏览器静默丢弃
- 🐛 `bridge-client.js` 接入地址不再写死 `127.0.0.1:19527`：解析链 `window.__U32_BRIDGE_BASE__` > URL 参数 `?bridge=<base>` > 默认地址，改端口后外部站点可接入
- ✨ 新增 `/source-guide` 引导页并挂入首页入口：展示当前已批准来源、生成可粘贴到外部站点控制台的测试脚本（列目录 + 注册桥），并说明 PNA 权限气泡与 403 排查；「试用授权流程」按钮弹窗打开 `/source-allow`，授权后轮询已批准列表并展示 diff
- 📝 文档同步 `docs/readme/{config,fs-api,bridge,bridge-connection-lifecycle,access}.md` 与 `docs/llms.txt`；新增 `test/origins.test.js`（规范化/命中/节流用例通过）

## [1.14.1] - 2026-12-04

- 🐛 修复 `/picker` `save-file` 模式的扩展名解析：`typeFilterExts` 此前只认 `*.ext` 且正则不含连字符，宿主传去点格式（如 `u32-earth-json`）时解析失败 → 不自动补扩展名 → 同名检测落在「无扩展名路径」上，实际写盘却到「带扩展名路径」，服务端按 `overwrite=false` 返回 409（表现为「不提示覆盖直接报错」）。现兼容 `*.ext` / `.ext` / 去点格式（含 `-`），列表类型过滤同时恢复；`docs/readme/picker.md` 参数说明同步，新增 `test/picker-typefilter.test.mjs`（10 条用例通过）

## [1.14.0] - 2026-12-03

- ✨ `/file/<目录>/` HTML 列表页导航区新增「在资源管理器中打开」按钮：点击调 `POST /api/fs {"action":"reveal"}` 打开当前目录，作为 `reveal` 动作的可视化入口与自测入口（只读权限即可）。成功文案为「已打开（窗口可能在后台）」
- ✨ `reveal`（Windows）新增窗口置前：开窗后异步跑 `scripts/reveal-activate.ps1`，用 `Shell.Application` 按目录路径精确匹配窗口 + `AttachThreadInput`/`SetForegroundWindow` 绕过系统前台锁，把资源管理器窗口拉到最前（此前只闪任务栏）。脚本经 `sea-assets` 释放到 `~/.u32-local-server/runtime/`，失败只记日志、不影响接口返回；`build-sea.js` 的 `ASSET_FILES` 同步加入该脚本
- 🐛 `package.json` 的 `files` 白名单补上 `scripts/tray.ps1`、`scripts/reveal-activate.ps1`：此前 npm 安装的包里缺这两个脚本，托盘与 reveal 置前在 npm 场景下静默失效（仅发布清单修正，运行期仍零依赖）
- 🐛 修复发版流水线 `latest.yml` 静默未发布的坑：原 `if (-not (git rebase origin/main))` 在 PowerShell 里判的是命令输出真假而非退出码，rebase 失败仍打印 `Rebasing (1/1)` 使条件为 false，冲突处理分支被整段跳过，随后 `git push origin HEAD:main` 推 main 给 main 报 `Everything up-to-date`，workflow 全绿但官网元数据停在旧版本（v1.13.0 实际卡在 1.12.0，自动升级失效）。改为 fetch 后 discard 构建期脏树 → 基于 origin/main 新建分支 → 写 yml → commit/push，每步查 `$LASTEXITCODE`，push 后回读远端校验版本不符即 fail
- 🐛 `package-lock.json` 与 `scripts/installer.iss` 的 `AppVersion` 同步到当前版本：此前 lock 文件停在 1.12.0、iss 硬编码 1.9.0（CI 会动态注入覆盖，但本地手动打包会出错版本号）

## [1.13.0] - 2026-12-02

- ✨ `/api/fs` 新增 `reveal` 动作：用系统文件管理器打开目录（Windows `explorer` / macOS `open` / Linux `xdg-open`，detached 启动、立即返回）。权限沿用允许列表且**只需只读**（不要求 `write`），目录不在允许列表 403、不存在 404；传文件路径时打开其所在目录。spawn 失败走 error 事件记日志，不抛未捕获异常打挂服务

## [1.12.0] - 2026-11-29

- ✨ 新增目录清单标准 `u32-dir-listing`（`.u32-dir.json`，规范见 `/docs/dir-listing.md`，遵循 json-file-format 信封规范：magic/version/meta/data 四字段）：① 动态端点 `GET /file/<目录>/.u32-dir.json`——权限检查对象是目录本身（allow 未命中 403），实体文件优先（校验 magic@version，非法返回 422 不兜底），否则纯内存现场生成不落盘；`/file/<目录>/` HTML 列表页导航区加「清单 JSON」入口；② 静态生成器 `u32-ls gen-dir-listing <dir> [--deep]`——为 GitHub Pages / OSS 等静态托管预生成同格式实体文件（覆写保留 `created`、刷新 `updated`）；③ meta 自定义字段 `u32-origin: dynamic|static` 标示生成方式；动态/静态双实现同格式，消费方只认一种结构；`data` 不含 `path`/`parent` 字段、`title` 不含目录路径——静态实体文件会发布到公网，写入本机绝对路径会泄露目录结构（无消费方依赖，目录由获取 URL 自明）

- ✨ `/picker` 交互优化四项：① 侧栏「最近访问」限高 5 条（超出滚动，存储仍保留 10 条）；② 文件列表去掉按日期分组（今天/本周/更早），改为扁平列表，表头排序不变；③ 默认隐藏 `.` 开头的隐藏项，「组织 → 显示隐藏的项目」可切换并 localStorage 记忆；④ 「允许的目录」齿轮按钮重画为实心齿轮图标（齿顶弧/齿根弧拼接的 8 齿轮廓 + evenodd 中心孔，15px 下仍清晰），并修复授权弹窗关闭后侧栏不刷新的 bug（根因：渲染用的 `cfg.roots` 是页面加载快照，现在关闭后先 `GET /picker/api/roots` 刷新再重绘；弹窗 URL 改为按页面路径前缀拼接、弹窗被拦截时给出提示）；⑤ 全站滚动条改为细圆角样式（12px 槽、6px 圆角滑块、hover/active 递进加深、去掉箭头按钮），替换原 16px 方头滚动条
- 🔁 升级下载支持断点续传：`.part` 跨尝试保留，断线后按 `Range` 从断点续传（最多重试 5 次，退避 3/6/9/12/15s）；`fetchUrl` 放行 HTTP 206；416（.part 已满）按完成处理；大小不符判失败重试；TLS 降级 PowerShell 不支持续传（全量覆盖 .part，等价重头）。实测：12MB 断点续传 5 秒完成，产物 sha256 与清单一致
- 📝 自动升级链路补详细日志：check/fetchLatest/download 每步打 `[UPDATE]` 日志（console + server.log 双写）——GET URL 与耗时、HTTP 状态与重定向、流式下载每 10% 进度、`res aborted` 中断点字节数、finish 时 got vs expected 大小比对（不符判失败）、落盘路径与最终大小；下载失败原因可直接从日志定位

## [1.11.1] - 2026-11-25

- 🔁 `/config` 顶栏恢复稳定导航：移除「停止服务」「重启服务」按钮及其页面逻辑（restart/stop API 保留未动），端口修改后按提示走 `u32-ls restart` / `u32-ls stop` 或托盘菜单

- 🔁 文档站下载按钮去 GitHub 化：初始 href 与内网 `/docs` 打开时不再出现 github.com 地址——`BASE` 固定为公网域（修复本地服务 `/docs` 路径下 fetch latest.yml 404 导致按钮恒为 GitHub 初始值的问题）；GitHub Releases 从文档与页面下载地址中移除，备源仅为 gh-proxy 镜像自动探活

## [1.11.0] - 2026-11-25

- 🔁 自动升级链路与文档站下载统一：`update.js` 弃用 GitHub API `releases/latest`，版本元数据与安装包下载全部改走 EdgeOne CDN（`/data/win/latest.yml` + `/download/win/<file>`），全用户同一条链路

## [1.10.1] - 2026-11-25

### Fixed
- 🐛 修复更新检测「网络不可达」误报（TLS 降级通道失效）：本机 HTTPS MITM 代理场景下 PowerShell 降级脚本有两处 bug——① headers 拼接产出非法 PS 语法（JSON 字面量混入哈希表），脚本解析直接报错；② PS 5.1 下 `Invoke-WebRequest -OutFile` 返回对象无 `StatusCode`，即使下载成功也输出 `STATUS=0` 被判为失败。改为 try/catch 判成败 + Content-Length 从落盘文件读取。实测同机 `check` 恢复正常（latest v1.10.0, error null）

## [1.10.0] - 2026-11-25

### Added
- ✨ 新增主服务内授权对话框 `/access-dialog`（`src/access-dialog.js`）：替代旧 `u32-ls access` 一次性临时服务。用户选目录、点「允许」即写入 allow，即时生效。安全模型：token 服务端生成只内嵌页面 HTML（无单独领 token 接口、URL 不带 token）、写请求须 `X-Access-Token` 自定义头、token 单次消耗 10 分钟过期、`X-Frame-Options: DENY` + `CSP: frame-ancestors 'self'` 禁外站 iframe、写接口纳入 router 层 Origin 校验——外部网页拿不到凭证无法写授权
- ✨ 入口三合一：`/config` 页「添加目录」按钮（弹窗打开、关闭后自动刷新列表）、`/picker` 侧栏齿轮按钮（弹窗打开、关闭后刷新侧栏）、终端 `u32-ls access [path]` 降级为薄壳（仅用浏览器打开对话框，不再起任何临时服务、无 5 分钟超时）；外部宿主可给用户链接 `http://127.0.0.1:<port>/access-dialog?path=<目录>` 确认

### Removed
- 🔥 删除 `src/cmd-access.js`（一次性服务 + 独立授权页 + 内置浏览器，约 490 行）与 `/config/api` 的 `launchAccess` action
- 🔥 **拒绝列表（deny）功能整体移除**：`/config` 页不再展示；`permission.js` 简化为「allow 命中即放行（读写须 `write=true`），allow 空 = 拒绝所有」；配置加载迁移时自动丢弃存量 `deny` 条目；`summary`/`home` 页删 `denyCount`；403 页删 deny 提示分支

### Changed
- 🔒 `/config/api` 拒绝名单扩展：`add`/`remove`/`setAllowWrite`/`resolvePath` 之外，`/access-dialog/api/grant` 无 token 直调一律 403（AI 不得程序化写授权）
- 🎨 `/access-dialog` 授权对话框重做布局：单栏紧凑——路径与「浏览」合成一个输入组（浏览贴在路径框右端）、路径可直接粘贴回车校验（不存在自动回退到上级并提示）、权限改分段控件且**默认读写**；删掉页内 AI 行为约束提示条与 token 有效期说明（机制不变，只是不占版面）；预填路径改为加载时一次校验
- 🎨 授权弹窗尺寸 800×720 → 560×480（与紧凑布局匹配，`/config` 页、`/picker` 侧栏、`/access-guide` 示例三处入口统一）；`docs/readme/file-access.md` 文案同步
- ✨ 授权成功后提示发出即自动关闭窗口；「取消」直接关窗，无需手动关
- 📝 AI 行为约束更新：新增访问规则只能引导用户打开 `/access-dialog`（或执行 `u32-ls access`），由用户点「允许」写入

### Fixed
- 🐛 修复发版流水线版本注入静默失败：CI 上 checkout 出的 `scripts/installer.iss` 为 CRLF，注入正则用 `$` 锚行尾匹配不到（`$` 落在 \r 之前），安装包仍按文件里硬编码的旧版本命名、后续校验步骤因此失败；改用 `[^\r\n]*` 吃掉整行 + 替换后断言校验

### Docs
- 📝 重写 `docs/readme/access.md`（新机制 + 安全模型表 + deny 移除说明）；`config.md`、`cli.md`、`home.md`、`fs-api.md`、`file-access.md`、`llms.txt`、`index.html` 同步

## [1.9.0] - 2026-11-25

### Added
- ✨ 新增 `u32-ls access [path]`：一次性本地服务 + 浏览器确认页，直接展示给定目录，用户点「允许」即写入（只读/读写可选），即时生效无需重启；这是新增访问规则唯一写入口，AI 只能请求弹窗、禁止直接改配置
- ✨ 授权页「浏览文件夹…」弹页面内居中 iframe 模态框（不新开窗口），可浏览任意目录（不受 allow 限制），选中经 postMessage 回传回填；授权页不显示任何允许/拒绝列表
- ✨ 授权页本身用 Edge/Chrome `--app` 在独立应用窗口打开（960×720），探测不到则降级默认浏览器
- ✨ `/config` 页允许列表下方新增「添加目录」按钮：经 `POST /config/api {action:'launchAccess'}` 拉起授权窗口（不写配置，写入仍由用户在弹窗点「允许」完成）

### Changed
- 🔒 `/config/api` 的 `add`/`remove`/`setAllowWrite`/`resolvePath` 已移除（返回 410 Gone + AI 引导）
- 🔧 允许列表删除迁回 `/config` 页（点「删除」或 `POST /config/api {action:'removeAllow'}`，收紧权限无需弹窗）；deny 删除仍禁止（410）
- 🔧 主服务每个请求按配置文件 mtime 取最新配置（`getLiveConfig`），授权保存后立即生效

### Docs
- 📝 新增 `docs/readme/access.md`；README / AGENTS.md / llms.txt / config.md / cli.md / file-access.md 同步 AI 行为约束

## [1.8.2] - 2026-11-21

### Changed
- 🔧 快捷方式行为升级：桌面/开始菜单入口参数 `launch` → `open`——双击启动服务后自动打开浏览器首页；服务已在跑则直接开页面、不重启服务
- 🎨 应用图标重制：ICO 从 2 档点阵扩到 5 档（16/32 点阵保留，48/64/256 矢量 3×3 超采样 AA 光栅化），桌面大图标/资源管理器/DPI 缩放下不再像素化；S 字形改为五段折线笔画，256px 下清晰锐利

## [1.8.1] - 2026-11-21

### Added
- ✨ 配置页顶栏新增「停止服务」按钮（红色，确认后触发；停止后页面显示重启指引——服务停了页面即失效，页面内不做「启动」按钮）；重启/停止改经 `triggerDaemonCmd`：spawn 自身运行时（node 直跑用脚本绝对路径，SEA 用 exe）+ Windows `start` 间接层防 daemon `taskkill /T` 误杀自身，彻底去掉对 PATH 中 `u32-ls` 的依赖
- ✨ Windows 安装包新增桌面快捷方式（`{autodesktop}`，当前用户桌面无 UAC，指向 `launch` 入口），卸载时自动清理

### Changed
- 🔧 发版自动化补全：`release.yml` 新增 `publish-npm` job，push tag 后安装包发布成功即自动 `npm publish --provenance`（依赖仓库 secret `NPM_TOKEN`）；README 发版流程同步——**tag 必须推到 github remote**（origin 是 codeup 镜像，不触发 Actions）

### Docs
- 📝 文档站首页导航版本号不再硬编码脱节：`apply()` 同步导航版本为 latest.yml 解析值，硬编码仅作 JS 失效兜底

## [1.8.0] - 2026-11-20

### Added
- ✨ Windows 安装包自动升级：新增 `u32-ls update [--check] [-y]`（查 GitHub Releases 最新版 → 下载 setup exe 到 `~/.u32-local-server/update/` → 拉起安装向导）与首页「软件更新」运维卡（`GET /api/update` 检测、`POST /api/update {action:'download'|'install'}` 触发，Origin 同源校验沿用写接口防线）；安装器加 `PrepareToInstall`（停服务 + `u32-ls tray-stop` 结束托盘）避免覆盖 exe 时 EBUSY；npm 版不受影响（提示走 npm 升级）
- 🔔 新增 `u32-ls tray-stop`：读 `tray.lock` 里的 PID 精确结束托盘进程，清理锁文件
- 📝 文档站首页补 Windows 下载入口：hero 区新增「下载 Windows 安装包」主按钮（GitHub Releases latest，按钮缀最新版本号徽标），快速开始区补安装包直链与 SmartScreen 提示

### Changed
- 🔧 文档站「让 AI 帮我安装」提示词瘦身：去掉「Windows 优先用免 Node 安装包，macOS/Linux 用 npm」尾巴——系统分流逻辑 llms.txt 已有，页面提示词只负责指向 URL

### Docs
- 📝 installation.md 增「自动升级（Windows 安装包版）」节；cli.md 命令表补 `update` / `tray-stop` 与升级缓存目录；home.md 补「软件更新卡」机制；llms.txt 索引同步
- 📝 llms.txt 安装节重写：Windows 下载改为「GET latest.yml 取 version → 拼自域名直链」（国内稳定，CDN 回源 Releases），细节全部指向 installation.md；installation.md 下载节同步（直链首选 + GitHub 兜底），自动升级节更新为「自动下载缓存 + 就绪后安装」交互

## [1.7.1] - 2026-11-19

### Docs
- 📝 明确安装方案按系统选择：Windows 优先免 Node 安装包，macOS/Linux 不出安装包、只用 npm 安装。同步 README、安装文档、`llms.txt`、文档站「让 AI 帮我安装」提示词及发版流程说明
- 📝 免 Node 安装包落地 GitHub Releases 下载链接（releases/latest），文档各处「下载 exe」补真实入口
- 📦 新增 `.github/workflows/release.yml`：push `v*.*.*` tag 自动在 Windows runner 构建安装包（icon → SEA → Inno Setup）并创建 GitHub Release 上传 exe；tag 与 `package.json` version 不一致时构建失败；Release notes 自动取 CHANGELOG 对应版本段。本地手动打包流程保留备用

## [1.7.0] - 2026-11-19

### Changed
- 🔧 首页「接入 AI」区精简为一句话指令（读取 llms.txt 后汇报在线桥实例、能力及操控方式），移除原 6 条场景指令与说明文案，列表改单列
- 🔔 托盘与快捷方式改为单入口：开始菜单只留一个 `u32-local-server`，点击执行新增的 `u32-ls launch`（启动服务+托盘，均幂等）；旧版双快捷方式安装时自动清理
- 🔔 托盘图标按服务状态切换：运行中=激活（红 LS），未运行=置灰（灰 LS），每 1.5s 探测端口；`resources/ls-gray.ico` 由 `build-icon.js` 生成
- 🔔 托盘「查看网页」只调默认浏览器打开首页，不再启动服务（服务没开就是打不开）；「退出托盘」更名「退出」

### Fixed
- 🐛 修复安装后托盘启动报错 `800A0401 语句未结束`：`cmd-tray.js` 生成 `ws.Run` 的 VBS 时未把命令行包裹为单个字符串，改为对内部双引号做 `""` 转义并整体包一层引号，安装即拉起托盘不再弹编译错误

### Added
- 🔔 新增 Windows 系统托盘（`u32-ls tray`）：白底红字 LS 图标（`resources/ls.svg` → `build-icon.js` 生成 16/32px ICO，零依赖），右键菜单启动/停止/查看网页/退出托盘，左键双击打开网页；用 Windows 自带 PowerShell + .NET NotifyIcon 实现，脚本/图标从 SEA 嵌入资源释放到用户目录，由 wscript 拉起以避开会话进程回收
- 📦 安装包**不再写 PATH**，改由开始菜单快捷方式进入（控制台 / 系统托盘），安装完自动拉起托盘图标
- 📦 新增 Windows 免 Node 安装包：`node scripts/build-sea.js` 用 Node SEA 把源码与 `public/`、`docs/`、`src/picker/` 静态资源打包成单文件 `dist/u32-ls.exe`；`ISCC.exe scripts/installer.iss` 用 Inno Setup + LZMA2 产出约 24MB 的 `u32-local-server-setup-<版本>.exe`，安装即写入 PATH 并注册开机自启 / 右键菜单，卸载时自动清理
- 🔧 新增 `src/sea-assets.js` 资源抽象层：SEA 模式经 `sea.getAsset()` 读嵌入资源，node 直跑模式仍走磁盘；`register` / `unregister` 生成的 VBS 与 systemd unit 在 SEA 下改为直接调用 exe，运行时脚本目录改到用户目录，兼容安装到 Program Files 的只读场景
- ✨ 新增 `/picker-guide` 文件选择器引导页：三张模式卡片（打开文件 / 选择目录 / 另存为）各附 iframe 接入脚本与「试用」按钮，点击后以内置模态 iframe 窗口打开 /picker，选中结果实时显示在卡片下方；首页六宫格「文件选择器」入口改指向该引导页（/picker 与 /picker-demo 保持不变）
- 📚 文档站纳入本地服务：新增 `/docs`（重定向）、`/docs/index.html`、`/docs/reader.html`、`/docs/assets/...`、`/docs/readme/<name>.md` 路由，离线环境下访问 `http://127.0.0.1:<port>/docs` 即可看到完整排版文档；`/docs/<name>.md` 旧直链兼容保留；各页面导航「文档 ↗」改指阅读页
- ✨ 首页重做为一屏控制台：顶栏 → 状态带（运行时长 / 允许路径 / 桥在线 / 产物占用）→ 六宫格入口 → 运维行 → 折叠区（AI 指令 / 常用命令）。全页高度由约 3300px 降到一屏，移除「关于 / 功能特性 / 快速开始 / 命令参考」四块重复文案，产品介绍统一归文档站
- ✨ 新增 `GET /api/summary`（首页状态带数据源，与 SSR 首屏同一份计算，只含计数与布尔）与 `GET /api/service-status`（只读探测开机自启 / 右键菜单是否已注册：Windows 查 Run 键与 shell 键，Linux 查 systemd unit 文件，结果缓存 1.5s）
- ✨ 首页「系统集成」卡显示真实注册状态并支持一键注册 / 取消；「临时产物」卡并入运维行，保留打开目录与清空
- ✨ 新增 `public/css/base.css`：三页共用的 token（浅灰底 #F6F6F8 / 白卡 14px 圆角 / 单一强调色 #2563EB）与顶栏、卡片、按钮、标签、提示条、表单基准
- ✨ 新增 `src/fmt.js`（状态页与首页共用格式化，避免同一数值两种写法）、`src/summary.js`、`src/service-status.js`、`public/js/home.js`、`public/favicon.svg`
- ✨ 新增 `docs/readme/home.md`

### Changed
- 🔧 `/api/service` 改为用 `process.execPath` 直接拉起本包入口执行注册，不再 `execSync('start cmd /c u32-ls register')`——后者在 `u32-ls` 不在 PATH 时会静默失败却回 `ok:true`（假成功）。返回 `accepted:true` 只代表子进程已拉起，页面轮询 `/api/service-status` 确认真实结果，未达预期显示「注册未生效」；Linux 下返回 `error: requires-root` 并提示 `sudo u32-ls register`
- 🔧 注册 / 取消注册按钮由隐式 `event.target` 改为按 `data-svc-action` 定位，点图标子元素不再把状态写到图标上
- 🔧 状态页与配置页套用同一视觉：统一顶栏（首页 / 状态 / 配置 / 文档）、卡片圆角与配色、按钮与表单样式；状态页调试级字段（argv / execArgv / 缺页 / 上下文切换等 43 项）默认折叠，点「全部字段」展开（实测 35 → 78 行）
- 🔧 状态页请求指标排除 `/api/summary` 与 `/api/service-status` 轮询，避免首页每 5s 刷新污染指标
- 🔧 `/favicon.ico` 回 204 并新增 SVG 图标，消除每页控制台的 403 与指标里的 4xx 噪音；`public/` 静态资源 MIME 表补 `.svg`
- 🔧 其余子页面统一到 `public/css/base.css`：`/bridge`、`/picker-demo`、`/proxy/`、`/file/` 目录列表与 403/500 错误页改用同一顶栏（品牌 + 版本 + 地址 + 导航）、白卡分区、按钮与页脚；配置页补地址与统一页脚、页宽对齐 1140，状态页补地址
- 🔧 `/proxy/` 与 `/picker-demo` 去掉 FontAwesome 按钮图标与 `space-grotesk.css` 引用，表单 / 按钮改用 base.css 基准

### Docs
- 📝 明确安装方案按系统选择：Windows 优先免 Node 安装包，macOS/Linux 不出安装包、只用 npm 安装。同步 README、安装文档、`llms.txt`、文档站「让 AI 帮我安装」提示词及发版流程说明
- 📝 文档体系深度整理（Diátaxis 分类：教程/指南/参考/解释，每条知识只留一个权威源）：
  - 新增 `docs/readme/installation.md`（安装唯一权威文档：前置、npm 落点检查、自检、误装清理）与 `docs/readme/getting-started.md`（启动、≥5 分钟验证标准、AI 托管会话回收陷阱与计划任务方案、首次 403 解除、30 秒上手）；原 llms.txt 内两处重复的安装/回收警示块与 PowerShell 脚本副本迁出合并
  - `docs/llms.txt` 重写为「产品简介 → 核心特色 → 安装摘要 → 启动摘要 → 功能文档索引（12 篇全，新增收录 bridge-connection-lifecycle，补 installation/getting-started）→ 全局约定」，正文细节全部改为链接到对应文档
  - `docs/readme/bridge.md` 重构：「接入须知」（at-most-once、超时、内存状态等语义）前置为第一节的表格，身份模型定为权威定义处；机制细节改为指向 lifecycle 文档
  - `docs/readme/bridge-connection-lifecycle.md` 重定位为纯机制解释文档：笔记体头部（日期/实现位置）改为标准文档导语，身份模型表与语义限制改为引用 bridge.md，不再两处维护
  - `docs/readme/cli.md`：补 `clear-artifacts` 命令（此前只在 bridge.md 提及、命令表缺失）、桥临时产物路径；安装段改指向 installation.md；删「技术特性」节（产品级卖点并入 llms.txt 核心特色）
  - `docs/readme/home.md`：删「视觉基准」节（内部 CSS 设计笔记，对功能使用者无价值）
- 📝 `docs/` 重构为 GitHub Pages 站点（`.nojekyll` + `index.html` 主页 + `assets/` + `reader.html` 站内渲染），经 EdgeOne 回源分发到 `u32-local-server.u32.cn`
- 📝 文档合并为单一源：`public/docs/*.md` 与 `docs/bridge-connection-lifecycle.md` 移入 `docs/readme/`，`src/router.js` 的 `/docs/<name>.md` 改读该目录，npm `files` 白名单增列 `docs/readme`；改一处同时作用于站点与运行时
- 📝 README 新增「两个核心用途」：本地文件服务（对比 File System Access API 的授权模型）与 AI 桥接服务，并说明两者都需 Web 端按协议改造
- 🔧 `public/css/space-grotesk.css` 的三个 `@font-face` 由 `fonts.gstatic.com` 改为本地 `public/webfonts/space-grotesk-*.woff2`，消除境外 CDN 依赖

### Changed
- 🔧 `register` 生成的 VBS 脚本（hidden/open/copy-url）从仓库根目录移至 `runtime/` 子目录，`.gitignore` 同步改为忽略整个 `runtime/`；运行时生成物不再污染项目根目录

### 注意（升级需操作）
- ⚠️ 从旧版本升级后，Windows 下需重跑 `u32-ls unregister && u32-ls register`：注册表中记录的是 VBS 的绝对路径，不重注册右键菜单与开机自启会指向已不存在的旧位置

## [1.6.0] - 2026-11-18

### Added
- ✨ 新增运行状态页 `/status` 与 JSON 接口 `/status/api`：采集 PID/父 PID/启动时间/运行时长/程序路径/监听地址/配置文件与日志/PID 文件一致性/Node 运行时与 versions/OS/进程资源（rss、heap、CPU%、峰值、缺页、磁盘读写、上下文切换）/活跃资源/桥计数/请求指标；首屏 SSR 完整渲染，前端按 2s/5s/10s/暂停 拉接口只做 `data-k` 定点替换与动态表体重建（滚动/折叠/选中不丢），运行时长前端每秒本地自增，点击任意值复制
- ✨ 状态页数据显示层统一按字段单位后缀（`Bytes/Sec/Ms/Usec/Percent/At/Count/Mhz`）格式化；CPU 使用率由 2s `setInterval().unref()` 两次 `process.cpuUsage()` 求差
- ✨ 桥状态页 `/bridge` 实例表格拆「ID短码」「实例 ID」两列：短码取 `appInstanceId` 前 2 字符（不区分大小写），多实例时按短码指定操作对象，发指令仍用完整 ID
- ✨ 首页头部新增运行状态入口（heartbeat 图标）
- ✨ 新增 `public/docs/status.md`，并在 `llms.txt` 索引登记

### Changed
- 🔧 `/bridge/api/artifact/<appInstanceId>` 上传回包由短 URL 改为本地文件路径 `{ ok, artifactId, bytes, path }`，AI 直接读 `path`，免二次 HTTP 下载；`GET /bridge/api/artifact/<artifactId>` 下载兼容保留
- 🔧 `public/docs/bridge.md` 补齐临时产物全部端点（上传/下载/统计/清空/打开目录）与生命周期说明（启动清空 + 7 天 TTL + 1GB LRU + 单文件 64MB）
- 🔧 状态页不采集任何敏感信息：不读 `process.env`、不读磁盘卷容量、不输出主机名/用户名/uid/gid/家目录/网络接口 IP 与 MAC，输出路径经 `maskPath()` 把家目录前缀替换为 `~`
- 🔧 请求指标钩子在 router 入口一处调用，`/status*` 自身请求不计数，避免观察行为污染指标

### Fixed
- 🐛 `/bridge/api/reply` 在 error 回包时也透传页面 payload：此前固定只回 `{ id, error }`，页面端附带的附加信息（如 runScript 失败时已捕获的 console 日志）被剥掉；现为 `{ id, error, payload? }`，成功路径行为不变

### Docs
- 📝 `public/llms.txt` 顶部新增警示：WorkBuddy 托管会话内由 AI 拉起的服务进程会在命令结束后 40~70 秒静默消失（非崩溃，原因未定位），常驻请用户自行 `u32-ls start` 或用 Windows 计划任务；`AGENTS.md` 开发命令节同步引用

## [1.5.0] - 2026-11-16

### Added
- ✨ 浏览器桥新增 artifact 临时产物服务：页面大产物（截图/导出）HTTP 直传 `POST /bridge/api/artifact/<appInstanceId>`，AI 拿短 URL 下载，免 base64 走 JSON 回包；存储 `~/.u32-local-server/tmp/bridge-artifacts/<YYYY>/<MM>/`，7 天 TTL + 总量 1GB LRU 驱逐 + 单个 64MB 上限，均可配 `bridge.artifact.*`
- ✨ `GET /bridge/api/artifacts` 统计、`DELETE /bridge/api/artifacts` 清空、CLI `clear-artifacts` 子命令
- ✨ 首页「临时产物」卡片新增「打开临时目录」按钮：`POST /bridge/api/artifacts/open`（仅 Windows，explorer 打开）

### Changed
- 🔧 产物统计与清空改为以磁盘实况为准（含手工放进目录、不在内存名册的文件）
- 🔧 首页清空产物后重新查询统计，有在线桥页面持续上传新产物时向用户说明

## [1.4.0]

### Added
- ✨ 文件选择器支持三种模式：`?mode=open-file`（打开文件，默认）、`open-dir`（选择文件夹）、`save-file`（另存为）；另存为只回传路径与 `overwrite` 标记，不落盘
- ✨ 选择器界面按 Windows 10 对话框高保真重做：标题栏、地址栏双态（面包屑 ↔ 可编辑）、当前目录搜索、组织/新建文件夹/视图/帮助工具条、按修改日期分组（今天/昨天/本周早些时候/上周/更早）与折叠、列头排序、详细信息/大图标视图、Win 风滚动条与 Win 风图标
- ✨ 侧栏改为「最近访问」（localStorage，最多 10 条，失效自动移除）＋「允许的目录」（齿轮按钮新标签打开 `/config`）
- ✨ 键盘操作：`Esc` 取消、`Enter` 主按钮、`↑↓` 选中、`Backspace` 向上、`Ctrl+L` 地址栏、`F5` 刷新；提示统一为自绘 Win 消息框，不再使用 `alert/confirm`
- ✨ 新增只读 API `GET /picker/api/stat`（存在性/类型/大小/时间），`ls` 返回增加 `typeLabel`/`write`
- ✨ 选择器静态资源路由：`/picker/style.css`、`/picker/icons.svg`、`/picker/client/*.js`（固定白名单）

### Changed
- 🔧 选择器代码按职责拆分到 `src/picker/{api,page,assets}.js` + `src/picker/client/{main,list,nav,ui,actions}.js`，`src/picker.js` 仅作入口委托
- 🔧 `open-file` 模式下「文件名留空＝选当前文件夹」转为显式参数 `?allowEmpty=1`，默认行为对齐 Windows（必须先选文件）
- 🔧 `/picker/` 规范化重定向到 `/picker`

### Fixed
- 🐛 修复裸盘符路径（如 `S:`）被 fs 解释为该盘「当前工作目录」，导致只列出极少条目并把坏路径写入最近访问/上次目录的问题：服务端统一规范化为 `S:/`，面包屑盘根段保留尾斜杠
- 🐛 修复大图标视图下图标被一并隐藏的问题
- 🐛 修复「新建文件夹」成功后未选中新目录、未回填文件名的问题

## [1.2.0] - 2026-08-22

### Fixed
- 🐛 修复经 Nginx 等反向代理转发后页面打不开的问题：所有页面（首页/配置页/代理页/目录列表/允许列表页/错误页）的链接、样式表引用、fetch 请求全部改为点式相对路径（`./x`、`../x`），由浏览器按当前访问地址解析，代理前缀自动保留，零配置
- 🐛 修复目录 URL 缺尾斜杠时 301 丢失末段的问题（`/file/~` 曾被重定向到 `/file/`）：尾斜杠判断改用浏览器原始路径，`/file/~%2F` 这类整段编码形式也会 301 到带真实尾斜杠的规范形式，页面相对链接不再解析错误；重定向 Location 取末段重新 `encodeURIComponent`，中文路径安全
- 🐛 允许列表页（file 首页）条目链接改为逐段编码（保留真实 `/` 分隔符），不再生成 `%2F` 整段编码链接
- 🐛 移除页面中硬编码的 `http://localhost:PORT`（导航按钮、错误页提示、改端口跳转提示等）
- 🐛 代理页生成的代理 URL 改为按浏览器当前地址（`location`）计算，经代理访问时自动生成带前缀的正确 URL
- 🐛 配置页修改端口后的跳转：直连本机时自动切换到新端口，经反向代理访问时保持代理地址不变

### Changed
- 🔧 目录访问统一 301 重定向到带尾斜杠形式（`/file/~/a` → `/file/~/a/`），保证相对链接解析基准正确（与 Nginx/Apache 等文件服务器行为一致）
- 🔧 `/proxy` 重定向到 `/proxy/`、`/config/` 重定向到 `/config`，页面 URL 形态唯一
- 🔧 目录列表条目链接由绝对路径改为 `./名字`（目录带尾斜杠），且保留用户当前的 `~` 缩写 URL 形态
- 🔧 llms.txt 中 URL 示例改为相对路径形式

## [1.1.1] - 2026-08-21

### Fixed
- 🐛 Linux: systemd unit 模板修复——ExecStart 使用绝对路径 node/入口（带引号），解决 nvm 环境下 `env: node not found`
- 🐛 Linux: 补充 `Type=forking` + `PIDFile`（start 为 fork 守护化命令，缺省 simple 会导致服务被 systemd 误判/清杀）
- 🐛 Linux: unit 补充 `HOME`/`PATH` 环境变量与 `RestartSec=3`，避免重启风暴
- 🐛 Linux: `sudo` 调用时通过 `SUDO_USER` 让服务以真实用户运行（User=/HOME 不再指向 root）
- 🐛 Linux: 注册前自动停掉手动启动的实例，避免 "Server is already running" 启动失败
- 🐛 Linux: 注册后校验 `systemctl is-active`，失败时提示 journalctl，不再假报成功
- 🐛 Windows: VBS 启动脚本由裸 `npx` 改为绝对路径 node + 入口（`process.execPath` 解析、`Chr(34)` 处理空格路径），不再依赖登录环境 PATH
- 🐛 Windows: unregister 后提示运行中的服务器不会被停止（`u32-ls stop`）

### Added
- ✨ 平台支持检测：macOS / 未启用 systemd 的 Linux（如 WSL 未配置 `[boot] systemd=true`）等场景给出中英文明确提示后退出
- ✨ 从 npx 缓存运行 register 时给出警告（缓存清理会导致自启失效）

## [0.1.0] - 2026-05-07

### Added
- 🎉 初始版本发布
- ✨ 本地文件 HTTP 服务
- ✨ CORS 代理功能
- ✨ 可视化配置页面
- ✨ 权限控制（白名单/黑名单）
- ✨ 60+ MIME 类型内置支持
- ✨ 目录浏览功能
- ✨ 命令行工具（start/stop/url/open/copy-url）
- ✨ 开机自启注册（Windows + Linux）
- ✨ Windows 右键菜单集成
- ✨ 跨平台路径处理（Windows 盘符/~/）
- ✨ 纯 Node.js 实现，零依赖

### Features
- 文件访问
  - Linux: 直接映射到文件系统
  - Windows: 支持 `/file/` 前缀访问盘符
  - 通用: 支持 `~/` 表示用户主目录
- CORS 代理
  - 删除 accept-encoding 头
  - 删除 x-frame-options 头
  - 注入 CORS 头
  - 支持所有 HTTP 方法
- 配置管理
  - Web 可视化界面
  - REST API
  - 自动创建默认配置
- 权限模型
  - deny 优先于 allow
  - 空白名单 = 允许所有
  - 路径前缀匹配

### Technical Details
- Node.js >= 18.0.0
- 无第三方依赖
- 跨平台支持（Windows/Linux）
- 配置文件: `~/.u32-local-server/config/main.json`
- 默认端口: 19527

## [0.2.0] - 2026-05-07

### Added
- ✨ Windows 文件夹背景右键菜单支持
  - 在文件夹内空白处右键可直接打开浏览器
  - 支持复制文件夹 URL 到剪贴板

## [0.3.0] - 2026-05-07

### Changed
- 🔒 权限模型从黑名单模式改为白名单模式（更安全）
- 🚫 默认 allow 列表从 `["~/"]` 改为 `[]`（拒绝所有访问）
- ⚠️ 首次使用需要在配置页面添加白名单才能访问文件

### Migration Notes
- 升级后默认拒绝所有文件访问
- 请访问 http://localhost:19527/config 添加白名单规则
- 例如添加 `~/` 可访问用户主目录

## [0.4.0] - 2026-05-07

### Added
- ✨ 命令行添加 `version` 命令显示版本号
- ✨ 帮助信息添加版本号显示
- ✨ 首页 footer 显示版本号
- 🎨 首页 UI 优化，配置检查状态更明显

## [0.5.0] - 2026-05-07

### Added
- 🌐 帮助信息全面中英文化，所有命令和选项添加中文说明
- 🏠 首页新增「系统服务」section，详细说明 register 功能
- 🪟 Windows 系统：强调右键菜单功能（在浏览器打开、复制 URL）
- 🐧 Linux 系统：说明 systemd 服务功能
- 📱 系统服务卡片采用渐变色设计（Windows 蓝色、Linux 橙色）
- 📲 帮助信息添加功能特性介绍（文件服务、CORS 代理、权限控制、配置管理、跨平台）
- ✅ 命令参考表格添加 register 的详细说明（Windows 右键菜单）
- 📱 新增响应式设计，移动端自动调整为单列布局

## [1.0.1] - 2026-05-11

### Fixed
- 🐛 修复 Windows 右键菜单打开文件夹时 URL 末尾多 `/` 的问题
  - 修复 VBS 脚本中字符串拼接错误（src/cmd-service.js:34）
  - 错误：`WScript.Arguments(0) & """"`（四个双引号）
  - 正确：`WScript.Arguments(0) & """`（三个双引号）
  - 影响：修复前生成的命令为 `node "..." open "S:\tmp""`（末尾多双引号）
  - 修复后生成的命令为 `node "..." open "S:\tmp"`（正确）

## [1.0.0] - 2026-05-08

### 🎉 正式版发布 - 生产就绪

### Added
- ✨ 完整的首页用户体验
  - 新增「关于」介绍卡片，展示项目核心价值
  - 新增文件访问和 CORS 代理快速入口
  - 优化系统服务说明（Windows 右键菜单 / Linux systemd）
  - 新增服务注册/取消注册交互按钮
- ✨ 服务管理 API
  - 新增 `/api/service` POST 接口
  - 支持异步触发 `register`/`unregister` 命令
  - 跨平台支持（Windows 使用 `start cmd`，Linux 使用后台执行）
- 🎨 首页 UI 大幅优化
  - 新增 header 按钮组（文件访问、CORS 代理、配置）
  - 系统服务卡片重新设计，更清晰的特性列表
  - 新增服务操作按钮（注册服务、取消注册）
  - 改进按钮状态反馈（加载中、成功、失败）

### Changed
- 🔧 优化路由逻辑，区分 `/proxy` 和 `/proxy/` 路径
- 🎯 首页交互体验改进，添加实时状态反馈
- 📝 命令参考表格更新（添加 restart、unregister 命令）

### Technical Details
- 零依赖纯 Node.js 实现
- 完整的跨平台支持（Windows/Linux/macOS）
- 生产就绪的稳定性
- API 稳定，可作为主要版本发布

## [1.0.2] - 2026-05-11

### Fixed
- 🐛 修复 VBS 脚本引号转义问题
  - 使用 `Chr(34)` 替代直接的双引号转义
  - 修复 VBS 模板字符串引号数量错误
  - 提升路径转义的兼容性
- 🐛 移除 VBS 调试弹窗代码
  - 清理临时调试代码
  - 改善用户体验
- 📝 将 temp 目录加入 .gitignore

## [1.1.0] - 2026-05-23

### Added
- ✨ 支持 .log 日志文件浏览器直接查看
- ✨ 新增 22 种常用文件格式浏览器预览支持
  - 前端框架：.jsx, .tsx, .vue
  - 配置文件：.ini, .toml, .properties, .env, .conf, .cfg
  - 文档：.markdown, .tex, .latex
  - 编程语言：.php, .c, .h, .cpp, .hpp, .cc, .cxx, .java, .go, .rs
- 📝 所有新增格式均可通过浏览器直接查看内容

## [Planned]

### Planned Features
- 文件上传支持
- 文件搜索功能
- Range 请求支持
- HTTPS 支持
- 访问日志记录