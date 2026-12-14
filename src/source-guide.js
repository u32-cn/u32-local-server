// /source-guide 引导页：可信来源（跨源接入）的说明、当前名单与在线试用
// 信息架构与视觉同 /access-guide：顶栏 → 简介 → 卡片（说明 + 代码 + 试用按钮 + 结果）
// 试用直接弹窗打开 /source-allow（token 服务端签发，本页不接触），授权后轮询已批准列表展示 diff

const logger = require('./logger')
const { normalizeOrigins } = require('./config')

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function renderScript() {
  // 贴到该站点浏览器控制台执行：列目录（只读）→ 注册桥
  return [
    "const BASE = 'http://127.0.0.1:19527'",
    "// 1) 浏览目录（只读）",
    "const ls = await fetch(BASE + '/picker/api/ls?path=' + encodeURIComponent('S:/vtxf/vtxf-work'))",
    "  .then(r => r.json()).catch(e => ({ error: String(e) }))",
    "console.log('ls:', ls)",
    "",
    "// 2) 注册 AI 桥实例",
    "const reg = await fetch(BASE + '/bridge/api/register', {",
    "  method: 'POST',",
    "  headers: { 'Content-Type': 'application/json' },",
    "  body: JSON.stringify({",
    "    appId: 'guide-test',",
    "    appInstanceId: crypto.randomUUID(),",
    "    help: '跨源接入指南测试实例',",
    "    url: location.href,",
    "    title: document.title,",
    "  }),",
    "}).then(r => r.json()).catch(e => ({ error: String(e) }))",
    "console.log('bridge:', reg)",
    "",
    "// 预期：未批准时返回 403（origin not in trustedOrigins）；",
    "// 在 /source-allow 点「允许」后重试返回 200。",
  ].join('\n')
}

function renderPage(config) {
  const version = require('../package.json').version
  const addr = '127.0.0.1:' + config.port
  const origins = normalizeOrigins(config && config.trustedOrigins)
  const originList = origins.length
    ? '<ul class="origin-list">' + origins.map(o => `<li><code>${escapeHtml(o)}</code></li>`).join('') + '</ul>'
    : '<p class="empty">当前为空：所有跨源访问一律拒绝。</p>'

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>可信来源 · 引导</title>
<link rel="icon" type="image/svg+xml" href="./public/favicon.svg">
<link rel="stylesheet" href="./public/css/base.css">
<style>
  .main h1 { margin: 0 0 10px; font-size: 19px; font-weight: 500; letter-spacing: -.01em; }
  .intro { margin: 0 0 18px; font-size: 13.5px; line-height: 1.7; color: var(--dim); }
  .intro a { color: var(--blue); }
  .mode-card { margin-bottom: 14px; }
  .card-head { padding: 14px 18px; }
  .card-head .no {
    width: 26px; height: 26px; flex-shrink: 0; border-radius: 8px; background: var(--blue-soft);
    display: flex; align-items: center; justify-content: center;
    font-family: var(--mono); font-size: 12px; color: var(--blue);
  }
  .card-title { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; }
  .card-title h2 { margin: 0; font-size: 15px; font-weight: 500; }
  .try { flex-shrink: 0; }
  .card-body { padding: 0 18px 16px; }
  .desc { margin: 12px 0; font-size: 12.5px; line-height: 1.6; color: var(--dim); }
  .code {
    margin: 0; padding: 14px 16px; background: #FAFAFC; border: 1px solid var(--line);
    border-radius: var(--radius-sm); overflow-x: auto;
    font-family: var(--mono); font-size: 12px; line-height: 1.7; color: #2C2C33;
    white-space: pre-wrap;
  }
  .origin-list { margin: 8px 0 0; padding-left: 18px; }
  .origin-list li { margin: 4px 0; }
  .empty { color: var(--faint); font-size: 12.5px; }
  .result { margin-top: 12px; }
  .result-h { margin-bottom: 6px; font-size: 12px; font-weight: 500; color: var(--green); }
  .result .code { border-color: var(--green-soft); white-space: pre-wrap; }
  .notice { margin: 0 0 18px; padding: 10px 14px; font-size: 12.5px; color: var(--amber); background: var(--amber-soft); border-radius: var(--radius); }
  .form-row { display: flex; gap: 8px; margin: 10px 0; }
  .form-row input { flex: 1; min-width: 0; }
  .form-row button { flex-shrink: 0; }
</style>
</head>
<body>

<header class="topbar">
  <div class="wrap topbar-in">
    <div class="brand"><span class="dot ok"></span>u32-local-server<span class="ver">v${version}</span></div>
    <span class="addr">${addr}</span>
    <nav class="nav">
      <a href="./">首页</a>
      <a href="./status">状态</a>
      <a href="./config">配置</a>
      <span class="sep"></span>
      <a href="./docs" target="_blank" rel="noopener">内网文档 ↗</a>
      <a href="https://u32-local-server.u32.cn/" target="_blank" rel="noopener">公网文档 ↗</a>
    </nav>
  </div>
</header>

<main class="main wrap" data-u32-name="source-guide">
  <h1>可信来源（跨源接入）</h1>
  <p class="intro">被批准的站点可跨源调用本地文件接口与 AI 桥；列表外一律 403。新增来源由 <a href="./source-allow">/source-allow 授权页</a> 点「允许」写入，删除在 <a href="./config">/config 页</a>直接操作。机制细节见 <a href="./docs/readme/access.md" target="_blank" rel="noopener">access 文档</a>。</p>
  <div class="notice">注意：在本机页面点按钮测到的永远是同源，验证不了跨源拒绝。跨源用例必须从外部站点（如 earth.u32.cn）发起。</div>

  <div class="card mode-card">
    <div class="card-head">
      <span class="no">1</span>
      <div class="card-title"><h2>当前已批准来源</h2></div>
      <button class="btn btn-primary try" type="button">试用授权流程</button>
    </div>
    <div class="card-body">
      <div id="origin-list">${originList}</div>
      <p class="desc">授权后该站点及其加载的第三方脚本，与本地页面同权。不需要时在 /config 页删除。</p>
      <div class="result" data-result hidden><div class="result-h">授权后的来源列表（与试用前对比）</div><pre class="code"><code></code></pre></div>
    </div>
  </div>

  <div class="card mode-card">
    <div class="card-head">
      <span class="no">2</span>
      <div class="card-title"><h2>外部站点测试脚本</h2></div>
    </div>
    <div class="card-body">
      <p class="desc">把下面脚本贴到目标站点浏览器控制台执行（脚本固定访问本机服务，与站点 Origin 无关）。</p>
      <div class="form-row">
        <button class="btn" type="button" onclick="copyScript()">复制脚本</button>
      </div>
      <pre class="code" id="script-box">${escapeHtml(renderScript())}</pre>
    </div>
  </div>

  <div class="card mode-card">
    <div class="card-head">
      <span class="no">3</span>
      <div class="card-title"><h2>常见问题</h2></div>
    </div>
    <div class="card-body">
      <p class="desc">• 浏览器首次会弹「允许访问本地网络」，需点允许；拒绝后该站点永远连不上，且报错仍是 CORS。<br>
      • 403 提示 <code>origin not in trustedOrigins</code>：到 /source-allow 批准该来源。<br>
      • 改了端口仍连不上：bridge-client 支持 <code>?bridge=&lt;base&gt;</code> 或 <code>window.__U32_BRIDGE_BASE__</code> 覆盖默认地址。</p>
    </div>
  </div>
</main>

<footer class="pagefoot">
  <div class="wrap in">
    <span>u32-local-server v${version} · MIT</span>
    <span>/source-guide</span>
  </div>
</footer>

<script>
(function () {
  function fetchOrigins() {
    return fetch('./source-allow/api/list').then(function (r) { return r.json() }).then(function (d) {
      return (d && d.origins) || []
    })
  }

  function renderList(list) {
    var box = document.getElementById('origin-list')
    if (!box) return
    if (!list.length) {
      box.innerHTML = '<p class="empty">当前为空：所有跨源访问一律拒绝。</p>'
      return
    }
    box.innerHTML = '<ul class="origin-list">' + list.map(function (o) {
      return '<li><code>' + o.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</code></li>'
    }).join('') + '</ul>'
  }

  function showResult(text) {
    var box = document.querySelector('[data-result]')
    if (!box) return
    box.hidden = false
    box.querySelector('code').textContent = text
  }

  function poll(prev) {
    var tries = 0
    var timer = setInterval(function () {
      tries++
      fetchOrigins().then(function (cur) {
        var added = cur.filter(function (o) { return prev.indexOf(o) === -1 })
        if (added.length || tries > 120) {
          clearInterval(timer)
          renderList(cur)
          if (added.length) {
            showResult('新增来源：' + added.join(', ') + '\\n当前共 ' + cur.length + ' 条；不再需要可在 /config 页删除。')
          } else {
            showResult('未检测到新增来源（可能在弹窗里点了拒绝，或未完成授权）。')
          }
        }
      }).catch(function () {})
    }, 1000)
  }

  // 居中弹窗：按屏幕计算左上角坐标（双屏下以当前窗口所在屏为基准）
  function openCentered(url, name) {
    var w = 560, h = 480
    var s = window.screen
    var x = Math.max(0, (s.width - w) / 2 + (s.availLeft || 0))
    var y = Math.max(0, (s.availHeight - h) / 2 + (s.availTop || 0))
    window.open(url, name, 'width=' + w + ',height=' + h + ',left=' + x + ',top=' + y)
  }

  var tryBtn = document.querySelector('button.try')
  if (tryBtn) {
    tryBtn.addEventListener('click', function () {
      fetchOrigins().then(function (prev) {
        poll(prev)
        openCentered('./source-allow?origin=' + encodeURIComponent('https://example.test'), 'u32-source-allow')
      })
    })
  }

  async function copyScript() {
    try {
      await navigator.clipboard.writeText(document.getElementById('script-box').textContent)
    } catch (e) {
      var ta = document.createElement('textarea')
      ta.value = document.getElementById('script-box').textContent
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      ta.remove()
    }
  }
  window.copyScript = copyScript
})()
</script>
</body>
</html>`
}

function serve(req, res, config) {
  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' })
    return res.end('Method Not Allowed')
  }
  logger.debug('[SOURCE-GUIDE] Serving source guide page\n')
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(renderPage(config))
}

module.exports = { serve, renderPage }
