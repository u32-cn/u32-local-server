// 服务注册状态探测（只读）
// 用途：首页运维卡与 GET /api/service-status 显示"开机自启 / 右键菜单"是否已注册。
// 约束：
//   - 只返回布尔与平台名，不返回注册表路径以外的任何信息，不向外泄露环境变量/用户名/家目录（沿用 /status 的脱敏红线）
//   - 只做查询，绝不写入注册表或文件系统
//   - 查询走 execFileSync 参数数组，不拼 shell 字符串，无注入面
// 探测与注册写在同一个平台模块里（注册表键位、文件路径只定义一处）：
//   Windows → cmd-service-win32.js，Linux → cmd-service-linux.js，macOS → cmd-service-darwin.js。

// 探测要 fork reg.exe（约 20~40ms），短缓存避免前端轮询每次都拉起进程
const CACHE_TTL_MS = 1500
let cache = null
let cacheAt = 0

// 兜底：Node 实际只会跑在这三个平台，理论上到不了这里
function detectUnknownPlatform() {
  return { platform: process.platform, autostart: false, contextMenu: false, degraded: false }
}

function detector() {
  if (process.platform === 'win32') return require('./cmd-service-win32').detect
  if (process.platform === 'linux') return require('./cmd-service-linux').detect
  if (process.platform === 'darwin') return require('./cmd-service-darwin').detect
  return detectUnknownPlatform
}

function detect() {
  const now = Date.now()
  if (cache && now - cacheAt < CACHE_TTL_MS) return cache
  let result
  try {
    result = detector()()
  } catch {
    result = { platform: process.platform, autostart: false, contextMenu: false, degraded: true }
  }
  cache = result
  cacheAt = now
  return result
}

// 注册/取消注册后调用，让下一次查询绕过缓存
function invalidate() {
  cache = null
  cacheAt = 0
}

module.exports = { detect, invalidate }
