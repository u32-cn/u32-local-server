# 命令行（u32-ls / u32-local-server）

npm 全局安装后提供 `u32-ls`（别名 `u32-local-server`）命令。安装步骤与 npm 落点检查见 [installation.md](installation.md)。

> **AI 注意**：禁止直接编辑配置文件 `~/.u32-local-server/config/main.json` 或调用写配置的 HTTP 接口。需要新增访问规则时只能执行 `u32-ls access`（或引导用户打开 `/access-dialog`），由用户在授权对话框点「允许」后写入。

## 命令一览

| 命令 | 说明 |
|---|---|
| `u32-ls start` | 启动后台服务器（默认端口 19527，仅监听 127.0.0.1） |
| `u32-ls stop` | 停止 |
| `u32-ls restart` | 重启 |
| `u32-ls status` | 查看运行状态与 PID |
| `u32-ls logs -n 20 [-f] [--all] [--level debug]` | 查看日志（-f 跟踪） |
| `u32-ls url <path>` | 输出本地文件/目录的访问 URL |
| `u32-ls open [path]` | 浏览器打开首页或指定文件（无参开首页） |
| `u32-ls copy-url <path>` | 复制 URL 到剪贴板 |
| `u32-ls access [path]` | **访问规则唯一写入口（薄壳）**：用浏览器打开主服务授权对话框 `/access-dialog`（`path` 预填待授权目录），用户选目录、点「允许」即写入，即时生效。AI 只能引导打开对话框，禁止直接改配置，见 [access.md](access.md) |
| `u32-ls register` | 注册开机自启 + 右键菜单（Windows / Linux / macOS；**Linux 不要加 sudo**）。详见下文「开机自启与右键菜单」 |
| `u32-ls unregister` | 取消注册：只删 `register` 写的文件，不停止正在运行的服务 |
| `u32-ls clear-artifacts` | 清空浏览器桥临时产物目录（等效 `DELETE /bridge/api/artifacts`） |
| `u32-ls gen-dir-listing <dir> [--deep] [--prune-if <文件名>]...` | 为目录预生成静态清单 `.u32-dir.json`（`--deep` 递归子目录），供 GitHub Pages 等静态托管使用，与动态端点同格式；覆写保留 `created`，见 [dir-listing.md](dir-listing.md)。`--prune-if` 边界文件机制（可重复传，任一命中即剪）：含边界文件的目录**整体跳过**——不生成其清单、不递归子目录，并顺带清掉其自身与子目录下已生成的清单 |
| `u32-ls version` / `-v` | 版本号 |
| `u32-ls help` | 帮助（中英文对照） |

## 文件位置

- 配置：`~/.u32-local-server/config/main.json`
- 日志：`~/.u32-local-server/logs/server.log`
- PID：`~/.u32-local-server/server.pid`
- register 生成的 VBS（Windows）：`~/.u32-local-server/runtime/`
- register 生成的启动器脚本（Linux）：`~/.u32-local-server/runtime/u32-ls-launcher.sh`
- 两者都写在用户目录，npm 升级换包目录不影响它们（升级后无需重新 `register`）
- 桥临时产物：`~/.u32-local-server/tmp/bridge-artifacts/`（见 [bridge.md](bridge.md)）

## 开机自启与右键菜单（register）

两个动作在三平台一致：**通过浏览器打开** = `u32-ls open`，**复制本地服务地址** = `u32-ls copy-url`；多选时只处理第一个。

### Windows

- 开机自启：注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` 的 `U32LocalServer` 值
- 右键菜单：文件、文件夹、文件夹背景三处各有「通过浏览器打开(&W)」「复制本地服务地址(&X)」

### Linux（systemd）

`u32-ls register` 以**普通用户**执行，不要加 `sudo`：注册的是 systemd **用户级**单元，用 sudo 会装到 root 的用户管理器下、而且连不上会话总线，命令检测到 `SUDO_USER` 会直接报错退出。

| 项 | 落点（默认，跟随 `XDG_CONFIG_HOME` / `XDG_DATA_HOME`） | 说明 |
|---|---|---|
| 启动器 | `~/.u32-local-server/runtime/u32-ls-launcher.sh` | 记录 node 与入口的绝对路径，所有入口只指向它。记录的 node 已不存在（被 node 升级删掉）时退回 `PATH` 里的 node，仍找不到则报错并提示重新 `register` |
| 开机自启 | `~/.config/systemd/user/u32-local-server.service` | 登录时启动；异常退出 3 秒后自动拉起，120 秒内失败 5 次后放弃；`u32-ls stop` 属正常退出，不拉起 |
| KDE 服务菜单 | `~/.local/share/kio/servicemenus/u32-local-server.desktop` | 检测到 `dolphin` / `konqueror` / `krusader` 才写。文件、文件夹右键 → 「u32 Local Server」子菜单 |
| Nautilus 脚本 | `~/.local/share/nautilus/scripts/通过浏览器打开`、`…/复制本地服务地址` | 检测到 `nautilus` 才写。选中文件/文件夹右键 → 「脚本」子菜单；**空白处右键菜单里没有** |
| 「打开方式」 | `~/.local/share/applications/u32-local-server-open.desktop`、`…-copy-url.desktop` | 总是写。支持 Desktop Entry 的文件管理器可在**文件夹**右键 → 「打开方式」里调用（只登记 `inode/directory`；普通文件需在 KDE/Nautilus 入口里操作） |

- 查看与排错：`systemctl --user status u32-local-server`、`journalctl --user -u u32-local-server -n 20`
- **已注册后实例始终受托管**：`u32-ls start`、`u32-ls restart`、`u32-ls stop` 后再启动、`u32-ls open` 的自动拉起，以及首页的重启，都经 systemd 执行；用户主动发起的启动/重启前会清空 systemd 的启动计数，连续重启不会被「Start request repeated too quickly」拒绝。systemd 用不了时（没有会话总线等）回退为直接启动并给出警告。未注册时与以前一样直接启动，不经 systemd
- 需要 `systemctl --user` 可用（桌面的终端里默认如此）。SSH 登录、未启用 systemd 的容器里可能连不上用户总线；WSL 需先在 `/etc/wsl.conf` 加 `[boot]` 段的 `systemd=true` 再 `wsl --shutdown`
- **从 ≤ 2.0.3 升级**：旧版用 sudo 注册的是 system 级单元 `/etc/systemd/system/u32-local-server.service`，新版不会自动清理（需要提权），`register` / `unregister` 检测到会提示。手动清一次再重新注册：
  ```bash
  sudo systemctl disable --now u32-local-server && sudo rm /etc/systemd/system/u32-local-server.service
  u32-ls register
  ```
- `unregister` 只删带生成标记的自家文件；同名文件不是本工具写的会提示 `Skip (not created by u32-ls)` 并保留

### macOS（LaunchAgent + Finder 快速操作）

`u32-ls register` 以普通用户执行，不要加 `sudo`（注册的是用户级 LaunchAgent，检测到 `SUDO_USER` 会直接报错退出）。

| 项 | 落点 | 说明 |
|---|---|---|
| 启动器 | `~/.u32-local-server/runtime/u32-ls-launcher.sh` | 与 Linux 同一份生成逻辑，各入口只指向它 |
| 开机自启 | `~/Library/LaunchAgents/cn.u32.local-server.plist` | 登录时启动；异常退出由 launchd 自动拉起，`u32-ls stop` 正常退出则不拉起 |
| 快速操作 | `~/Library/Services/通过浏览器打开.workflow`、`…/复制本地服务地址.workflow` | Finder 选中文件/文件夹 → 右键 → 「快速操作」（旧版系统叫「服务」）。**二级子菜单**——macOS 不允许第三方顶级右键菜单（那需要 Swift + 签名的 FinderSync 扩展）。菜单没出现时到 系统设置 → 通用 → 登录项与扩展 → 扩展 → Finder 勾选 |

- plist / workflow 不手写 XML：由 Node 写出 JSON 后调用系统自带 `plutil -convert xml1` 转换并 `-lint` 校验
- 查看与排错：`launchctl list cn.u32.local-server`（首列 PID）、`~/Library/Logs` 之外的服务日志在 `~/.u32-local-server/logs/launchd.{out,err}.log`
- `unregister` 同样只删自家文件、不停止正在运行的服务；输出里给出立即卸载命令 `launchctl bootout gui/$(id -u)/cn.u32.local-server`
- 已注册后 `u32-ls start` / `restart` / `open` 的自动拉起与首页重启经 `launchctl kickstart` 执行，实例保持受 launchd 托管

### ⚠️ 验证范围

- **Linux**：自启、崩溃拉起、`register` / `unregister`、各入口文件按 Desktop Entry / Nautilus 规范被调用时的传参，已在 WSL（Ubuntu 26.04，systemd 259）端到端实测；**真实 Dolphin / Nautilus 桌面下的右键点击尚未验证**。snap 打包的 Nautilus 脚本目录可能不同，`register` 检测到会给出警告。
- **macOS**：整个分支**未经真机验证**（开发机无 Mac）。生成物结构与 `launchctl` 用法均以官方手册与 macOS 26.6 实测过的开源实现为蓝本，`test/cmd-service-darwin.test.js` 覆盖模板与脚本传参，但 launchd / plutil / Finder 全链路待真机确认。菜单不出现或行为异常请反馈 macOS 版本与现象。
