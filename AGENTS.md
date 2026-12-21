# AGENTS.md — AI agent 行为纪律

本文件只写 AI 在此仓库执行任务时必须遵守的纪律与易错坑。**所有事实性内容（架构、路由、配置、命令、发版流程等）以 [README.md](README.md) 为准**，本文件不重复。

## 硬性禁令

1. **零依赖**：运行期与构建期都禁止引入任何第三方 npm 包（含 devDependency），只用 Node.js 内置模块
2. **跨平台**：所有改动必须兼容 Windows 与 Linux；路径统一 POSIX 风格（`/` 分隔符，Windows 盘符 `C:\path` → `/C:/path`）
3. **权限不变式**：allow 命中即放行（读写须条目 `write=true`）；`allow` 为空 = 拒绝所有。拒绝列表（deny）已移除，不得重新引入。任何改动不得破坏该模型
4. **MIME 优先级**：配置 `file.mime` 覆盖内置默认值，不得反转
5. **访问规则新增只能经弹窗**：allow 的**新增**唯一写入口是主服务内授权对话框 `/access-dialog`，由用户浏览选中文件夹并点「允许」后落盘。**AI 禁止直接编辑 `~/.u32-local-server/config/main.json`，禁止调用 `/config/api` 的 `add`/`remove`/`setAllowWrite`（已移除，返回 410），禁止直接调 `/access-dialog/api/grant`（需页面内嵌 token，外部直调必 403）**。删除允许规则是收紧权限，可在 `/config` 页点「删除」或调 `removeAllow`，不需弹窗。AI 需要新增授权时只能引导用户打开 `/access-dialog`（或执行 `u32-ls access`），不得代改配置
6. **敏感信息红线**：
   - `/status` 不采集任何敏感信息是既定设计（`process.env`、磁盘卷、主机名、用户名/uid/gid、家目录、网络接口 IP/MAC 一律不读取），改代码不得引入采集
   - 不提交含本机绝对路径、密钥、token 的文件（register 生成的脚本写入 `~/.u32-local-server/runtime/`，在用户目录不在仓库内；仓库内 `runtime/` 是历史落点，已在 `.gitignore`，保持忽略）
7. **文档同步义务**：改功能时同步 `docs/readme/*.md`（唯一源，同时供 Pages 站点与 `/docs/<name>.md` 使用）、`docs/llms.txt`（`/llms.txt` 的唯一源，本地服务动态替换 `{{PORT}}`；Pages 站点原样发布，改过一次后就别再复制出别的副本）、`CHANGELOG.md`；涉及桥连接机制时同步 `docs/readme/bridge-connection-lifecycle.md`

## 易错坑（实测）

### 全局安装位置（AI 托管会话专属坑）

在 WorkBuddy / Cursor 等托管会话里直接 `npm i -g u32-local-server`，npm 解析到的是**该工具自带的 node 运行时**，prefix 形如
`C:\Users\<用户>\.workbuddy\binaries\node\versions\<版本>-<构建>\`。该路径不在用户持久化 PATH 里，后果：用户自己的终端、资源管理器、`schtasks` 计划任务一律 `u32-ls: command not found`；工具升级运行时后该目录里的全局包变孤儿。

**执行规则**：
- 显式指向用户真实 npm 全局目录：`"C:/Program Files/nodejs/npm.cmd" i -g u32-local-server`（落到 `%APPDATA%\npm`）
- 安装后两步自检：`npm config get prefix` 不得是工具私有路径；`%APPDATA%\npm\u32-ls.cmd` 必须存在
- 让用户**新开一个普通终端**跑 `u32-ls -v` 有输出才算可用
- 若 AI 会话已误装一份，确认用户那份可用后卸掉，不留双份

### WorkBuddy 会话进程回收陷阱

在 WorkBuddy 托管会话里 `npm start` / `u32-ls start` 拉起的服务进程，会在该轮命令结束后 40~70 秒静默消失（日志无 FATAL、PID 文件残留、端口消失，非崩溃，原因未定位）。

**硬性规则（2026-11-25 实测再次踩坑，用户已明确要求记住）**：
- **禁止在会话里直接启动或重启常驻服务**——不要用 `node src/index.js start/restart`、不要用后台任务起服务，哪怕只是"临时测试"
- **AI 默认自己用 Windows 一次性计划任务拉起**（`schtasks /create /sc once` + `/run`），父进程变 `svchost` 脱离会话树；用完 `/delete`
- **只有计划任务失败/受限时，才告知用户可以自行在普通终端跑**（给命令即可，不代劳）。不是一上来就把启动推给用户
- 不要反复重启排查；服务打不开先查是不是旧全局包/会话回收，不是代码问题

### 端口占用

端口 `19527` 被占用时**不要改项目配置**，报给用户处理。

### register 生成的 VBS / systemd 路径引号（2026-12-21 连发三版才修对，用户已明确要求记住）

`cmd-service-win32.js` 的 `getLaunchPrefix()` 返回**裸路径**，不含任何引号；引号由各消费方按自己的语法加：

- **VBS**：字符串字面量两端的 `"` 是**定界符不进内容**。要 nodeCmd 里真有引号，只能写 `Chr(34) & "path" & Chr(34)`（或 `""path""`）。在 JS 侧用 `'"' + p + '"'` 嵌进模板，引号会被 VBS 吃掉，`ws.Run` 拿到无引号的 `C:\Program Files\nodejs\node.exe ...`，按 `C:\Program` 找文件报 `0x80070002`；用 `JSON.stringify` 还会额外把 `\` 双写
- **systemd**：`ExecStart` 只写启动器路径，含空格要加引号（`"…/u32-ls-launcher.sh"`，转义用 `cmd-service-linux.js` 的 `systemdQuote`），不能像旧代码那样 `.replace(/"/g, '')` 剥掉
- **改完必须端到端实跑**：用真实模板函数生成 VBS，把 `index.js` 换成写 argv 的探针脚本，`cscript //nologo` 跑一遍看 node 实收 `argv`——不要只 `node --check`、不要手写复刻 VBS、不要只看 `rc=0`。SEA 时代 node 路径在用户目录无空格，这错埋了很久；npm 版 node 在 `C:\Program Files` 必炸

### Linux systemd 托管（2026-12-21 在 WSL 实测踩到，连续修了四轮）

- **服务主进程一退出，systemd 清空整个单元的 cgroup**（`KillMode` 默认 `control-group`）：服务自己拉起的"重启/注册"子进程一并被杀。所以托管实例上：首页「重启」必须走 `systemctl --user restart`，不能"自己退出、由子进程拉起新实例"；从首页发起 `register` 时也不能停掉托管实例（本进程就在它的 cgroup 里，停了后面的启用永远执行不到）
- **`StartLimitBurst` 对手动启动同样计数**：单元里设的是 120 秒 5 次，用户两分钟内第 6 次 `start` / `restart` 就被拒绝（`Start request repeated too quickly`，单元进入 `start-limit-hit` 后一直停着）。凡是用户主动发起的启动/重启前先 `systemctl --user reset-failed`（清空计数）；崩溃后的自动拉起不经过它，仍受限制
- **`active` 或端口应答都不等于"单元的实例起来了"**：`Type=simple` 的进程起来后才因端口被占退出；端口被别的进程占着时探端口同样得到 200。判定用"单元 `MainPID` == PID 文件里的 PID 且端口应答"（PID 文件只在监听成功后写入），见 `unitIsServing()`
- **注册的是用户级单元**：`~/.config/systemd/user/`、`systemctl --user`、免 sudo。`sudo u32-ls register` 会装到 root 的用户管理器下且连不上会话总线，代码检测到 `SUDO_USER` 直接拒绝
- **不在桌面会话里的进程连不上 `systemctl --user`**（SSH 登录、旧版 system 级单元拉起的实例）：网页注册前先探 `userManagerReachable()`，否则是"子进程拉起了却必败"的假受理

### Linux 桌面入口文件（未在真实桌面验证过）

- **三套引号规则互不相通**，各写各的转义函数、不要复用：sh 单引号（`'\''`，`service-launcher.js` 的 `shQuote`）、systemd Exec（`"` + 反斜杠转义，`systemdQuote`）、Desktop Entry Exec（`"` + `\ " \` $` 反斜杠转义 + 字面 `%` 写成 `%%`，`desktopExecQuote`）
- **Dolphin 的 servicemenu 必须可执行才被信任**，Nautilus 脚本同理；`writeFileSync` 的 mode 只对新建生效，覆写后要显式 `chmodSync`
- Nautilus 经 `NAUTILUS_SCRIPT_SELECTED_FILE_PATHS`（换行分隔）传选中项、老版本只传 `$1`；sh 脚本里表示换行用 `NL='\n'` 变量（`$'\n'` 不是所有 `/bin/sh` 都支持）
- **开发机没有 Linux 桌面时的验证法**：PATH 前置假的 `dolphin` / `nautilus` 空命令，验证"会写哪些入口、权限对不对"；按 Desktop Entry 规范写一个 Exec 解析执行器，把 `index.js` 换成写 argv 的探针入口，核对各入口实收参数。这只证明"入口按规范被调用时传参正确"，**不等于真实右键点击验证过**，汇报必须写明

### macOS（全部未经真机验证）

- **plist / workflow 不手写 XML**：Node 写 JSON → `plutil -convert xml1` 转换 + `-lint` 校验，转义交给标准库（`.workflow` 结构以 macOS 26.6 实测的开源实现为蓝本，`inputMethod=1` 才是"输入作为参数"，写反脚本静默什么都不做）
- **launchd 没有 systemd 那样的 StartLimit**：崩溃循环只会被内部 throttle 慢速重试，没有"5 次后放弃"；`kickstart -k` 是 SIGKILL，网页重启前要留出响应时间（现 sleep 1）
- launchctl 是 `gui/<uid>` 域；`launchctl print` 的输出"不是 API，不要依赖"，取 PID 用 `launchctl list <label>` 首列
- 逐项真机验证步骤：`.vtxf-ai-work/plans/20261221-182557-右键菜单跨平台扩展/macOS-验证清单.md`（拿到 Mac 先照它过一遍，别直接信）

### 在 WSL 里做 systemd 端到端测试（AI 会话）

- WSL 在最后一个 `wsl.exe` 会话结束约 15 秒后自动关停发行版，用户级服务随之停止；验证"重启后自启"用 `wsl.exe --terminate <发行版>` 后再进入
- Git Bash 调 `wsl.exe` 时 `/mnt/s/...` 形式的参数会被 MSYS 路径转换吃掉：写成 `wsl.exe -d <发行版> -- bash -c "bash /mnt/s/..."` 或 heredoc（`-- bash -ls <<'EOF'`）
- 一律用改了默认端口的仓库副本测，不碰用户配置与在跑的服务；会直接拉起实例的用例（`u32-ls start` 等）放进 `systemd-run --user` 临时单元里跑，不留在会话进程树里（与上文"会话进程回收陷阱"的纪律一致）
- **测试脚本断言退出码不能接管道**：`o=$(cmd | grep …); ${PIPESTATUS[0]}` 拿到的是整段子 shell 的状态（恒为 0），"退出码"断言是空的。先原样捕获 `o=$(cmd); rc=$?`，再单独过滤文本
- 脚本失败时要看完整输出再下结论：同一轮里的多条 FAIL 往往是第一条的连锁反应；`systemctl` 被 `StartLimit` 拒绝时单元的 `Result` 仍是 `exit-code`，证据在 journal 的 `Start request repeated too quickly`

## 发版纪律

- **tag 必须显式推到 github remote**：`git push github vX.Y.Z`。origin（codeup）只是镜像，**不触发 GitHub Actions**；tag 不上 GitHub 就没有 npm publish 和 GitHub Release
- 发版全自动链路（tag 触发 `release.yml`，单 job）：校验 tag 与 `package.json` version 一致 → `npm publish --provenance`（npm 是唯一分发渠道）→ 回读官方源确认可装 → 创建 GitHub Release（仅 CHANGELOG 说明，无附件）。本地无需构建、无需手动 publish
- **`NPM_TOKEN` secret**：已于 2026-11-21 配置（`gh secret list` 可见），无需再配。publish 失败且日志报 token/认证错误时先检查此项
- tag 与 `package.json` version 不一致会 fail；npm 包进 `files` 白名单改动属 `package.json` 变更，先征得同意

## 审批要求

- 修改、提交、发布（commit / push / npm publish / 打 tag）前先向用户说明方案，经同意后执行
- 删除文件、改 `.gitignore`、改 `package.json` 的 `files` 白名单，同样先征得同意
