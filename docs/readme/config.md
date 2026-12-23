# 配置管理（/config）

Web 界面查看配置、管理 MIME 与端口；配置文件位于 `~/.u32-local-server/config/main.json`。

## 访问规则只能经弹窗修改

**允许列表在 `/config` 页可删除、不可新增；拒绝列表（deny）功能已移除。**

> AI 行为约束：禁止直接编辑 `~/.u32-local-server/config/main.json`，禁止调用任何写配置的 HTTP 接口。需要新增访问规则时，必须引导用户打开 `/access-dialog` 授权对话框（或执行 `u32-ls access`），由用户点「允许」后才会写入。

`/config/api` 的 `add` / `remove` / `setAllowWrite` 已移除（返回 410 Gone + 引导）。**新增**访问规则的唯一写入口是 [/access-dialog](access.md) 授权对话框，由用户浏览选中文件夹并点「允许」后落盘，立即生效无需重启。**删除允许规则**在本页点「删除」或调用 `POST /config/api {action:'removeAllow', path}` 即删（收紧权限，无需弹窗授权）。

## 页面操作

- **允许列表**：展示路径与 只读/读写 模式，可点「访问」快捷浏览、「删除」直接移除；**新增**点列表下方「添加目录」按钮（弹窗打开 `/access-dialog` 授权对话框，关闭后自动刷新列表）
- **MIME Types**：自定义扩展名 → Content-Type 映射，覆盖内置默认
- **可信来源**：展示已批准的跨源站点 Origin（可跨源调用桥、文件读写、目录浏览），可点「删除」移除；**新增**由客户端先调 `GET /api/origin-check` 检测、未信任时 `window.open(dialogUrl)` 主动打开 `/source-allow` 授权页，用户点「允许」后落盘（同访问规则，不在本页手工填写）
- **端口**：修改监听端口（需重启生效，页面顶栏显示「需要重启」提示；重启/停走 CLI：`u32-ls restart` / `u32-ls stop`）

## 配置文件结构

```json
{
  "port": 19527,
  "trustedOrigins": [],                  // 跨源站点白名单（scheme://host[:port]），默认空；仅 /source-allow 授权页可新增
  "file": {
    "access": {
      "allow": [ { "path": "~/", "write": true } ]   // write=false 只读
    },
    "mime": { "dat": "application/octet-stream" }
  }
}
```

- 允许列表为空 → 拒绝所有文件访问（默认）
- allow 命中即放行（读写还须 `write=true`）
- 配置中 `~/` 自动解析为用户主目录
- 旧格式（allow 字符串条目、`file.write` 开关、`deny` 列表、已废弃的 `trustedHosts`）自动迁移，deny 与 trustedHosts 条目直接丢弃
- `trustedOrigins` 只比较 scheme + host + port，不带 path/query；非法条目（缺 scheme、含通配符、带路径等）在加载时丢弃

## REST API（POST /config/api）

| action | 参数 | 说明 |
|---|---|---|
| `add` / `remove` / `setAllowWrite` | — | **已移除**，返回 410 Gone + 引导（新增改用 `/access-dialog`，删除改用 `removeAllow`） |
| `removeAllow` | path | 删除允许列表条目（收紧权限，直接删、即时生效） |
| `removeSource` | origin | 删除可信来源条目（收紧跨源权限，直接删、即时生效）；新增来源只能走 `/source-allow` 授权页 |
| `resolvePath` | 路径 | **已移除**，返回 410 Gone |
| `addMime` / `removeMime` | 扩展名, type | 自定义 MIME |
| `setPort` | port | 修改端口 |
| `restart` | port | 重启服务（**页面入口已移除**，仅保留 API；日常用 `u32-ls restart`）。Linux 上服务由 systemd 托管（已 `register`）时实际执行 `systemctl --user restart`，新实例仍在单元内、崩溃照常自动拉起 |
| `stop` | — | 停止服务（**页面入口已移除**，仅保留 API；日常用 `u32-ls stop`） |

安全：Host 头固定校验本机回环地址（防 DNS rebinding，不可配置域名）；Origin 分两级——管理面（配置/授权/服务注册/更新）永不跨源，能力面（桥/文件/目录浏览）仅放行 `trustedOrigins` 内来源。重启/停止通过绝对路径 spawn 自身运行时执行 daemon 命令，不依赖 PATH。
