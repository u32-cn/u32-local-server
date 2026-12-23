// 来源检测 /api/origin-check、picker CSP frame-ancestors、授权页回传测试（无需启动服务）
// 用法：node test/origin-check.test.js
const assert = require('node:assert/strict')
const { describeOrigin } = require('../src/origins')
const { frameAncestorsValue, serve: servePicker } = require('../src/picker/page')
const sourceAllow = require('../src/source-allow')

function renderAllow(origin) {
  const r = { writeHead() {}, end(body) { this.body = body } }
  sourceAllow.serve({ method: 'GET' }, r, new URL('http://127.0.0.1:19527/source-allow?origin=' + encodeURIComponent(origin)))
  return r.body
}

const cfg = {
  port: 19527,
  trustedOrigins: ['https://earth.u32.cn'],
  file: { access: { allow: [{ path: 'S:/', write: true }] } },
}

// ---------- describeOrigin ----------
const missing = describeOrigin('', '127.0.0.1:19527', cfg)
assert.equal(missing.trusted, true)
assert.equal(missing.origin, null)
assert.equal(missing.source, 'same-origin')
assert.equal(missing.dialogUrl, null)

const bad = describeOrigin('not-a-url', '127.0.0.1:19527', cfg)
assert.equal(bad.trusted, false)
assert.equal(bad.origin, null)
assert.equal(bad.source, 'invalid-origin')
assert.equal(bad.dialogUrl, null)

const local = describeOrigin('http://localhost:24200', '127.0.0.1:19527', cfg)
assert.equal(local.trusted, false)
assert.equal(local.source, 'untrusted')
assert.equal(local.dialogUrl, 'http://127.0.0.1:19527/source-allow?origin=http%3A%2F%2Flocalhost%3A24200')

const trusted = describeOrigin('https://EARTH.u32.cn/', '127.0.0.1:19527', cfg)
assert.equal(trusted.trusted, true)
assert.equal(trusted.source, 'trusted-origins')
assert.equal(trusted.origin, 'https://earth.u32.cn')

const untrusted = describeOrigin('https://evil.example', '127.0.0.1:19527', cfg)
assert.equal(untrusted.trusted, false)
assert.equal(untrusted.source, 'untrusted')
assert.equal(untrusted.dialogUrl, 'http://127.0.0.1:19527/source-allow?origin=https%3A%2F%2Fevil.example')

// ---------- frameAncestorsValue 与 picker 响应头 ----------
const fa = frameAncestorsValue(['https://earth.u32.cn'])
assert.equal(fa, "'self' https://earth.u32.cn")
assert.equal(frameAncestorsValue([]), "'self'")

const res = {
  writeHead(code, headers) { this.code = code; this.headers = headers },
  end(body) { this.body = body },
}
servePicker({ method: 'GET', url: '/picker?mode=open-file', headers: { host: '127.0.0.1:19527' } }, res, cfg)
assert.equal(res.code, 200)
assert.equal(res.headers['Content-Security-Policy'], `frame-ancestors ${fa}`)

// ---------- 授权页 postMessage 回传 ----------
const page = renderAllow('https://earth.u32.cn')
assert.ok(page.includes("source: 'u32-source-allow'"))
assert.ok(page.includes("notifyOpener('granted', data.origin)"))
assert.ok(page.includes("notifyOpener('denied')"))
assert.ok(page.includes('const REQUEST_ORIGIN = "https://earth.u32.cn"'))
const badPage = renderAllow('https://evil.example</script><script>alert(1)</script>')
assert.ok(!badPage.includes('<script>alert(1)</script>'), '非法 origin 不注入页面脚本')

console.log('PASS origin-check / picker CSP / source-allow 回传 用例')
