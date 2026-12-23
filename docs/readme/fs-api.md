# 文件写入 API（POST /api/fs）

对允许列表内（且为**读写**模式）的路径执行文件写入操作。`stat` / `reveal` 为只读操作，只需可读。

## 调用方式

```bash
curl -X POST http://127.0.0.1:{{PORT}}/api/fs \
  -H "Content-Type: application/json" \
  -d '{"action":"write","path":"/C:/tmp/hello.txt","content":"aGVsbG8=","overwrite":true}'
```

`content` 一律为 **base64** 编码。`path` 用 POSIX 风格（`/C:/...` 或 `~/...` 或 Linux 绝对路径）。

## 操作一览

| action | 参数 | 说明 |
|---|---|---|
| `write` | `path`, `content`(base64), `overwrite`?, `mkdirs`? | 写文件（overwrite=true 覆盖已有；mkdirs=true 自动建父目录） |
| `append` | `path`, `content`(base64) | 追加到文件尾 |
| `mkdir` | `path`, `recursive`?(默认 true) | 建目录 |
| `delete` | `path` | 删除（递归，直接删除无回收站，谨慎） |
| `move` | `from`, `to`, `overwrite`? | 移动（跨盘自动 copy+delete） |
| `copy` | `from`, `to`, `overwrite`? | 复制 |
| `stat` | `path` | 查询 `{ exists, type: 'file'|'directory', size, mtime }` |
| `reveal` | `path` | 用系统文件管理器打开该路径所在目录（传文件则定位到其所在目录）；只读权限即可，不改磁盘内容 |

## reveal 行为

- Windows 调 `explorer`，macOS 调 `open`，Linux 调 `xdg-open`；进程 detached 启动，接口立即返回 `{ ok: true, path }`（path 为实际打开的目录）
- 路径须在允许列表内（**只读**权限即可，不要求 `write`）；不在允许列表返回 403，不存在返回 404
- 仅在本机桌面环境有意义：纯服务器/无桌面会话下系统文件管理器可能不启动（接口仍返回 ok，仅 spawn 失败时写错误日志）
- **Windows 前台锁**：服务是后台进程，`explorer` 拉起的窗口默认只闪任务栏、不置前（用户正在操作别的窗口时必然如此）。因此开窗后会异步调用 `scripts/reveal-activate.ps1`（释放到 `~/.u32-local-server/runtime/`）——用 `Shell.Application` 按目录路径精确匹配窗口，再 `AttachThreadInput` + `SetForegroundWindow` 置前；成功/失败只记日志 `[FS-API] reveal activate exit=0 found hwnd=… fg=1`，**不影响接口返回**。整段仅 Windows 执行（macOS `open` / Linux `xdg-open` 自带置前）
- 可视化入口：`/file/<目录>/` HTML 列表页导航区的「在资源管理器中打开」按钮（见 [file-access.md](file-access.md#在资源管理器中打开)）

## 响应与错误码

信封：`{ ok: true, ... }` 或 `{ ok: false, error: "..." }`

| 码 | 含义 |
|---|---|
| 405 | 非 POST |
| 403 | 路径不在允许列表，或为只读模式 |
| 404 | 路径不存在 |
| 409 | 目标已存在且 overwrite=false |
| 400 | 参数错误 / JSON 非法 |
| 500 | IO 失败 |

## 安全

- 路径权限：允许列表，路径级 只读/读写（`/config` 页面可切换，即时生效）
- Origin 校验：仅放行同源与 `trustedOrigins` 内来源（本机回环任意端口不再隐式放行），凡带 `Origin` 且未命中即 403（客户端先调 `GET /api/origin-check`，未信任时主动弹 `/source-allow` 授权）；curl/CLI 无 Origin 头放行。仅监听 127.0.0.1
