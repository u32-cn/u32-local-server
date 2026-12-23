// 可信网页来源（Origin）白名单与待批准队列
// - 白名单判定只读配置 trustedOrigins；列表内站点可跨源调用桥 /api/fs /picker/api
// - 未命中的来源记入内存待批准（不落盘、不记请求体），由 /config 与 /source-allow 展示
// - 被拒来源记入内存待批准队列（供 /config 与 /source-allow 展示）；服务端不再自动弹窗，
//   由客户端调 GET /api/origin-check 检测后主动弹 /source-allow 申请

const { normalizeOrigin, normalizeOrigins } = require('./config')
const logger = require('./logger')

const PENDING_TTL_MS = 30 * 60 * 1000
const PENDING_MAX = 20
const DIALOG_COOLDOWN_MS = 10 * 60 * 1000
const GLOBAL_COOLDOWN_MS = 60 * 1000

// origin → { firstSeen, lastSeen, count, lastDialogAt }
const pending = new Map()
let lastDialogAt = 0

function trustedList(config) {
  return normalizeOrigins(config && config.trustedOrigins)
}

function isTrusted(origin, config) {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false
  return trustedList(config).includes(normalized)
}

// 客户端只读检测：回答「当前请求的来源是否可信任」。
// - 只认请求头 Origin，不信客户端传参
// - 无 Origin 头 = 同源请求（或非浏览器客户端），直接放行
// - 凡带 Origin（包括 localhost/127.0.0.1 任意端口），一律精确匹配 trustedOrigins，无隐式放行
// - 未授权时给出 /source-allow 授权页链接，供客户端弹窗请用户确认
function describeOrigin(originHeader, hostHeader, config) {
  if (!originHeader) {
    return { ok: true, origin: null, trusted: true, source: 'same-origin', dialogUrl: null }
  }
  const normalized = normalizeOrigin(originHeader)
  if (!normalized) {
    return { ok: true, origin: null, trusted: false, source: 'invalid-origin', dialogUrl: null }
  }
  if (isTrusted(normalized, config)) {
    return { ok: true, origin: normalized, trusted: true, source: 'trusted-origins', dialogUrl: null }
  }
  const port = (config && config.port) || 19527
  return {
    ok: true,
    origin: normalized,
    trusted: false,
    source: 'untrusted',
    dialogUrl: `http://127.0.0.1:${port}/source-allow?origin=${encodeURIComponent(normalized)}`,
  }
}

function sweepPending(now) {
  for (const [origin, entry] of pending) {
    if (now - entry.lastSeen > PENDING_TTL_MS) pending.delete(origin)
  }
  while (pending.size > PENDING_MAX) {
    pending.delete(pending.keys().next().value)
  }
}

// 记录一次被拒请求，返回是否应记入待批准队列（带节流标记）。
function recordRejected(origin) {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return { shouldOpen: false, origin: null }
  const now = Date.now()
  let entry = pending.get(normalized)
  if (!entry) {
    entry = { firstSeen: now, lastSeen: now, count: 0, lastDialogAt: 0 }
    pending.set(normalized, entry)
  }
  entry.lastSeen = now
  entry.count += 1
  sweepPending(now)

  const cooldownOk = now - entry.lastDialogAt >= DIALOG_COOLDOWN_MS
  const globalOk = now - lastDialogAt >= GLOBAL_COOLDOWN_MS
  const shouldOpen = cooldownOk && globalOk
  if (shouldOpen) {
    entry.lastDialogAt = now
    lastDialogAt = now
    logger.info(`[ORIGINS] Rejected origin pending approval: ${normalized} (count=${entry.count})\n`)
  }
  return { shouldOpen, origin: normalized }
}

function listPending() {
  const now = Date.now()
  sweepPending(now)
  return [...pending.entries()].map(([origin, e]) => ({
    origin,
    firstSeen: e.firstSeen,
    lastSeen: e.lastSeen,
    count: e.count,
  }))
}

function forget(origin) {
  const normalized = normalizeOrigin(origin)
  if (normalized) pending.delete(normalized)
}

module.exports = { isTrusted, describeOrigin, recordRejected, listPending, forget, trustedList }
