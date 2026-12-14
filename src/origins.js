// 可信网页来源（Origin）白名单与待批准队列
// - 白名单判定只读配置 trustedOrigins；列表内站点可跨源调用桥 /api/fs /picker/api
// - 未命中的来源记入内存待批准（不落盘、不记请求体），由 /config 与 /source-allow 展示
// - 自动弹窗带节流：同一来源 10 分钟内最多弹一次，全局 60 秒内最多弹一次
//   （服务端无法判断触发请求是否来自用户正看着的页面，节流是唯一护栏）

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

function sweepPending(now) {
  for (const [origin, entry] of pending) {
    if (now - entry.lastSeen > PENDING_TTL_MS) pending.delete(origin)
  }
  while (pending.size > PENDING_MAX) {
    pending.delete(pending.keys().next().value)
  }
}

// 记录一次被拒请求，返回是否应当触发自动弹窗。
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

module.exports = { isTrusted, recordRejected, listPending, forget, trustedList }
