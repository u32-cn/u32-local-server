// 可信来源授权对话框（/source-allow）：主服务内 SSR 页面。
// 唯一新增 trustedOrigins 写入口 = 用户在本页点「允许」。
// 安全模型（与 /access-dialog 一致）：
// - token 服务端生成，只内嵌在本页 HTML（无单独领 token 接口；URL 不带 token）
// - 写请求必须带 X-Source-Token 自定义头（跨域发不出去）+ token 单次消耗 + 10 分钟过期
// - X-Frame-Options: DENY + CSP frame-ancestors 'self'：外部网页嵌不了 iframe
// - 页面只展示 origin 原文与固定文案，不渲染 query 中其他内容，防钓鱼文案
// 纯 Node 内置模块，跨平台同一份代码。

const crypto = require('crypto')
const { loadConfig, saveConfig, normalizeOrigin, normalizeOrigins } = require('./config')
const origins = require('./origins')
const logger = require('./logger')

const TOKEN_TTL_MS = 10 * 60 * 1000
const TOKEN_MAX = 32

// { token: expiresAt }
const tokens = new Map()

function issueToken() {
  const now = Date.now()
  for (const [t, exp] of tokens) {
    if (exp < now) tokens.delete(t)
  }
  while (tokens.size >= TOKEN_MAX) {
    tokens.delete(tokens.keys().next().value)
  }
  const token = crypto.randomBytes(32).toString('hex')
  tokens.set(token, now + TOKEN_TTL_MS)
  return token
}

function consumeToken(token) {
  if (!token || typeof token !== 'string') return false
  const exp = tokens.get(token)
  if (!exp || exp < Date.now()) return false
  tokens.delete(token)
  return true
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderPage(origin, token, invalid) {
  const title = '可信来源授权'
  const body = invalid
    ? `<h1>${title}</h1>
       <p class="sub">来源参数非法：仅接受 http/https 形式的 scheme://host[:port]，不带路径。</p>`
    : `<h1>${title}</h1>
       <p class="sub">是否允许以下站点访问本地文件与 AI 桥？可随时在 <code>/config</code> 页撤销。</p>
       <div class="origin-box"><code>${escapeHtml(origin)}</code></div>
       <div class="warning">
         信任该站点 = 该域下任何页面、以及它加载的第三方脚本，都与本地页面同权。
         若该站点存在 XSS 或被投毒，其脚本可读写你已授权的目录。
       </div>
       <div class="actions">
         <button type="button" class="btn" onclick="closeWindow()">拒绝</button>
         <button type="button" class="btn primary" id="grant-btn" onclick="grant()">允许</button>
       </div>
       <div class="result" id="result"></div>`

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title} - u32-local-server</title>
<style>
  body { font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; margin: 0; background: #fff; color: #1C1C1E; font-size: 13px; line-height: 1.6; }
  .wrap { max-width: 560px; margin: 0 auto; padding: 26px 22px 32px; }
  h1 { font-size: 17px; font-weight: 500; margin: 0 0 4px; }
  .sub { color: #6E6E73; font-size: 12px; margin: 0 0 18px; }
  .origin-box { border: 1px solid #D1D1D6; border-radius: 9px; padding: 10px 12px; background: #F7F7F9; }
  .origin-box code { font-family: ui-monospace, Consolas, monospace; font-size: 13px; word-break: break-all; }
  .warning { margin-top: 12px; padding: 9px 12px; border-radius: 8px; background: #FAEEDA; color: #633806; font-size: 12px; }
  .actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 22px; }
  button.btn { font: inherit; font-size: 12.5px; padding: 7px 18px; border: 1px solid #D1D1D6; border-radius: 8px; background: #fff; color: #1C1C1E; cursor: pointer; }
  button.btn:hover { border-color: #185FA5; color: #185FA5; }
  button.btn.primary { background: #185FA5; border-color: #185FA5; color: #fff; }
  button.btn.primary:hover { background: #134E88; border-color: #134E88; color: #fff; }
  .result { margin-top: 16px; padding: 10px 14px; border-radius: 9px; background: #E1F5EE; color: #085041; display: none; font-size: 12.5px; word-break: break-all; }
  .result.err { background: #FBE9E9; color: #6E1414; }
</style>
</head>
<body>
<div class="wrap">
  ${body}
</div>
<script>
const TOKEN = ${JSON.stringify(token)}
function closeWindow() { window.close() }
async function grant() {
  const btn = document.getElementById('grant-btn')
  const resultBox = document.getElementById('result')
  btn.disabled = true
  try {
    const res = await fetch('/source-allow/api/grant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Source-Token': TOKEN },
      body: JSON.stringify({ origin: ${JSON.stringify(origin || '')} })
    })
    const data = await res.json()
    if (!res.ok || !data.ok) throw new Error(data.error || ('http ' + res.status))
    resultBox.style.display = 'block'
    resultBox.textContent = '已允许 ' + data.origin + '，可关闭本窗口。'
    setTimeout(function () { window.close() }, 200)
  } catch (e) {
    resultBox.style.display = 'block'
    resultBox.classList.add('err')
    resultBox.textContent = '授权失败：' + e.message
    btn.disabled = false
  }
}
</script>
</body>
</html>`
}

function readBody(req, cb) {
  let body = ''
  req.on('data', chunk => { body += chunk; if (body.length > 64 * 1024) req.destroy() })
  req.on('end', () => {
    let data
    try { data = JSON.parse(body || '{}') } catch { data = null }
    cb(data)
  })
  req.on('error', () => cb(null))
}

const FRAME_GUARD = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'self'",
  'Cache-Control': 'no-store',
}

function serve(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/source-allow') {
    const rawOrigin = url.searchParams.get('origin') || ''
    const normalized = normalizeOrigin(rawOrigin)
    const token = issueToken()
    res.writeHead(200, Object.assign({ 'Content-Type': 'text/html; charset=utf-8' }, FRAME_GUARD))
    return res.end(renderPage(normalized || rawOrigin, token, !normalized))
  }

  // 待批准列表（只读，同源）：/config 页与本页展示
  if (req.method === 'GET' && url.pathname === '/source-allow/api/pending') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...require('./utils').CORS_HEADERS })
    return res.end(JSON.stringify({ ok: true, pending: origins.listPending() }))
  }

  // 已批准来源列表（只读，同源）：/source-guide 试用后轮询反馈用
  if (req.method === 'GET' && url.pathname === '/source-allow/api/list') {
    const { loadConfig } = require('./config')
    const list = origins.trustedList(loadConfig())
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...require('./utils').CORS_HEADERS })
    return res.end(JSON.stringify({ ok: true, origins: list }))
  }

  if (req.method === 'POST' && url.pathname === '/source-allow/api/grant') {
    return readBody(req, data => {
      const token = req.headers['x-source-token'] || (data && data.t)
      if (!consumeToken(token)) {
        logger.error('[SOURCE-ALLOW] Rejected grant: invalid/expired token\n')
        res.writeHead(403, { 'Content-Type': 'application/json; charset=utf-8', ...require('./utils').CORS_HEADERS })
        return res.end(JSON.stringify({ ok: false, error: 'invalid or expired token' }))
      }
      const origin = normalizeOrigin(data && data.origin)
      if (!origin) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8', ...require('./utils').CORS_HEADERS })
        return res.end(JSON.stringify({ ok: false, error: 'invalid origin' }))
      }
      try {
        const config = loadConfig()
        const list = normalizeOrigins(config.trustedOrigins)
        if (!list.includes(origin)) list.push(origin)
        config.trustedOrigins = list
        saveConfig(config)
        origins.forget(origin)
        logger.info(`[SOURCE-ALLOW] Granted origin: ${origin}\n`)
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...require('./utils').CORS_HEADERS })
        return res.end(JSON.stringify({ ok: true, origin }))
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8', ...require('./utils').CORS_HEADERS })
        return res.end(JSON.stringify({ ok: false, error: err.message }))
      }
    })
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...FRAME_GUARD })
  res.end('404 Not Found')
}

module.exports = { serve }
