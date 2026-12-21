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
| `u32-ls register` | 注册开机自启（Windows 另加右键菜单：在浏览器中打开/复制 URL） |
| `u32-ls unregister` | 取消注册 |
| `u32-ls clear-artifacts` | 清空浏览器桥临时产物目录（等效 `DELETE /bridge/api/artifacts`） |
| `u32-ls gen-dir-listing <dir> [--deep] [--prune-if <文件名>]...` | 为目录预生成静态清单 `.u32-dir.json`（`--deep` 递归子目录），供 GitHub Pages 等静态托管使用，与动态端点同格式；覆写保留 `created`，见 [dir-listing.md](dir-listing.md)。`--prune-if` 边界文件机制（可重复传，任一命中即剪）：含边界文件的目录**整体跳过**——不生成其清单、不递归子目录，并顺带清掉其自身与子目录下已生成的清单 |
| `u32-ls version` / `-v` | 版本号 |
| `u32-ls help` | 帮助（中英文对照） |

## 文件位置

- 配置：`~/.u32-local-server/config/main.json`
- 日志：`~/.u32-local-server/logs/server.log`
- PID：`~/.u32-local-server/server.pid`
- register 生成的 VBS：`~/.u32-local-server/runtime/`（写用户目录，npm 升级换包目录不影响自启脚本）
- 桥临时产物：`~/.u32-local-server/tmp/bridge-artifacts/`（见 [bridge.md](bridge.md)）
