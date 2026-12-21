# 安装（u32-local-server）

本文是安装的唯一权威文档。安装目标：把 `u32-local-server` 装到本机（提供 `u32-ls` 命令）。

## 安装方式（唯一：npm）

**唯一安装方式是 npm 全局安装**（Windows / macOS / Linux 一致），需 Node.js ≥ 18：

```bash
npm install -g u32-local-server
```

不要找 .exe / .dmg / .pkg / .deb / AppImage，本项目不出这些包（历史版本的 Windows 安装包已停止分发，装了旧版请按文末「从 Windows 安装包版迁移」操作）。

## 前置

```bash
node -v && npm -v    # Node.js ≥ 18
```

未装则先装 LTS（`winget install OpenJS.NodeJS.LTS` 或官网 https://nodejs.org/ ），装完重开终端。

## 安装落点检查（不能跳）

装前先跑：

```bash
npm config get prefix
```

若输出落在 `...\.workbuddy\binaries\node\versions\...`、`...\AppData\Local\Programs\Cursor\...` 这类 **AI 工具私有路径**，说明你的 npm 属于该工具自带的 node 运行时：

- 该路径不在用户持久化 PATH 里（User/Machine PATH 均无，仅工具会话内临时注入），用户自己的终端、资源管理器、`schtasks` 计划任务一律 `u32-ls: command not found`
- 目录名带版本指纹，工具升级运行时即换目录，装的包变孤儿
- 与用户侧同名包版本分叉（两份绑不同 node），只升级一份就行为不一致

此时改用**显式指向用户真实 npm 全局目录**安装（Windows）：

```bash
"C:/Program Files/nodejs/npm.cmd" i -g u32-local-server    # 落到 %APPDATA%\npm
```

路径按实际 Node.js 安装目录调整；否则常规 `npm i -g u32-local-server` 即可。

## 安装自检

1. `%APPDATA%\npm\u32-ls.cmd` 存在（用户全局 bin 里有 shim）
2. **新开一个普通终端**（非 AI 会话）跑 `u32-ls -v`，有版本输出才算装好。不要只在 AI 会话里验证就下结论。

## 误装清理

若曾误装到 AI 工具私有运行时：确认用户侧那份可用后，卸掉工具私有那份（在该工具会话里 `npm un -g u32-local-server`），不留双份。

## 升级

```bash
u32-ls stop
npm install -g u32-local-server@latest
u32-ls start
```

先停是为了避免运行中的旧进程在重启前又懒加载到磁盘上的新代码。升级后**无需重新 `register`**：自启与右键菜单脚本写在 `~/.u32-local-server/runtime/`（用户目录），npm 升级换包目录不影响它们（Windows 是 VBS，Linux 是 `u32-ls-launcher.sh`）。例外：Linux 上**更换了 node 安装**后，启动器记录的 node 路径失效——它会退回 `PATH` 里的 node，`PATH` 里也没有时报错并提示重新 `u32-ls register`；用 nvm 等按版本隔离的方式换 node 时全局包也会一起消失，需 `npm i -g u32-local-server` 重装后再 `u32-ls register`。从 Windows 安装包版迁移的步骤见下文「从 Windows 安装包版迁移」。

## 从 Windows 安装包版迁移

**顺序不能反**（反过来做的话，exe 卸载器会执行 `unregister`，把 npm 版刚写好的自启项和右键菜单删掉）：

1. 系统卸载旧版（设置 → 应用 → `u32-local-server` → 卸载）
2. 装 Node.js ≥ 18（`winget install OpenJS.NodeJS.LTS` 或 https://nodejs.org/ ）
3. `npm install -g u32-local-server`，**新开一个普通终端**跑 `u32-ls -v` 确认可用（见上文「安装落点检查」）
4. `u32-ls start`；需要开机自启/右键菜单则 `u32-ls register`

配置与允许列表在 `~/.u32-local-server/`，两版共用，无需迁移。

## 卸载

### npm 全局版

**必须先清注册状态再卸载包**——`npm uninstall` 只删包目录和 `u32-ls` shim，不杀进程、不清注册表；顺序反了 `u32-ls` 命令会先消失，只能手工停进程、删注册表。正确顺序：

```bash
u32-ls stop        # 停服务
u32-ls unregister  # 删 HKCU Run 自启项、右键菜单项与 runtime 下 vbs
npm uninstall -g u32-local-server
```

Linux 同样 `u32-ls stop` → `u32-ls unregister` → `npm uninstall -g u32-local-server`（`unregister` 删 systemd 用户级单元与右键菜单入口，**不要加 sudo**）。若在 ≤ 2.0.3 时期用 sudo 注册过 system 级单元，另需执行一次 `sudo systemctl disable --now u32-local-server && sudo rm /etc/systemd/system/u32-local-server.service`。

macOS 同样 `u32-ls stop` → `u32-ls unregister` → `npm uninstall -g u32-local-server`（删 LaunchAgent 与两个 `.workflow` 快速操作包，不要加 sudo）。

若曾误装到 AI 工具私有运行时（见上文「安装落点检查」），在那工具会话里执行 `npm uninstall -g u32-local-server`。

### 卸载验证

```powershell
Get-NetTCPConnection -LocalPort 19527 -State Listen                                   # 应为空
(Get-ItemProperty "HKCU:\Software\Microsoft\Windows\CurrentVersion\Run").U32LocalServer  # 应为空
Get-Command u32-ls                                                                    # 应报找不到
```

Linux：

```bash
systemctl --user status u32-local-server   # 应报 Unit u32-local-server.service could not be found
ss -ltn | grep 19527                       # 应为空
command -v u32-ls                          # 应无输出
```

macOS：

```bash
launchctl list cn.u32.local-server         # 应报非零退出（未加载）
ls ~/Library/LaunchAgents/cn.u32.local-server.plist ~/Library/Services/*.workflow 2>&1  # 应全部 No such file
command -v u32-ls                          # 应无输出
```

### 残留说明

- `~/.u32-local-server/`（配置、日志、`server.pid`、register 生成的 VBS / 启动器脚本）**卸载后保留**；要彻底清干净再手动删该目录
- ≤ 2.0.3 在 Linux 上用 sudo 注册的 system 级单元 `/etc/systemd/system/u32-local-server.service` 需提权才能删除，新版 `unregister` 只会提示、不会自动清，按上面的命令手动处理
- 计划任务（如 `\u32-ls`）不是正常安装产生的，属开发/托管会话的临时拉起方案（见 [getting-started.md](getting-started.md)）；若曾用过，卸载后执行 `schtasks /delete /tn "\u32-ls" /f`
