// 可信来源（Origin）规范化与白名单判定测试（纯函数，无需启动服务）
// 用法：node test/origins.test.js
// 覆盖：origin 规范化（合法/非法/大小写/尾斜杠/path/通配/端口）、去重、命中判定、弹窗节流
const assert = require('node:assert/strict')
const { normalizeOrigin, normalizeOrigins } = require('../src/config')
const { isTrusted, recordRejected, listPending, forget } = require('../src/origins')

// ---------- normalizeOrigin ----------
const valid = [
  ['https://earth.u32.cn', 'https://earth.u32.cn'],
  ['http://localhost:19527', 'http://localhost:19527'],
  ['https://EARTH.u32.cn/', 'https://earth.u32.cn'],
  ['https://earth.u32.cn:8443', 'https://earth.u32.cn:8443'],
  ['https://[::1]:19527', 'https://[::1]:19527'],
]
for (const [input, expected] of valid) {
  assert.equal(normalizeOrigin(input), expected, `normalizeOrigin(${JSON.stringify(input)})`)
}

const invalid = [
  '', null, undefined, 123, 'ftp://earth.u32.cn',
  'https://earth.u32.cn/path', 'https://earth.u32.cn?q=1', 'https://earth.u32.cn#f',
  'https://*.u32.cn', 'https:// earth.u32.cn', 'not-a-url', 'https://',
]
for (const input of invalid) {
  assert.equal(normalizeOrigin(input), null, `normalizeOrigin 应拒绝 ${JSON.stringify(input)}`)
}

// ---------- normalizeOrigins：去重、丢非法 ----------
const list = normalizeOrigins([
  'https://earth.u32.cn', 'https://earth.u32.cn/', 'https://EARTH.u32.cn',
  'https://docs.u32.cn', 'bad-origin', null, '',
])
assert.deepEqual(list, ['https://earth.u32.cn', 'https://docs.u32.cn'], '去重并丢弃非法条目')

// ---------- isTrusted ----------
const config = { trustedOrigins: ['https://earth.u32.cn'] }
assert.equal(isTrusted('https://earth.u32.cn', config), true)
assert.equal(isTrusted('https://earth.u32.cn/', config), true)
assert.equal(isTrusted('https://docs.u32.cn', config), false)
assert.equal(isTrusted(null, config), false)
assert.equal(isTrusted('bad', config), false)

// ---------- recordRejected 节流 ----------
forget('https://a.example.com')
forget('https://b.example.com')
const r1 = recordRejected('https://a.example.com')
assert.equal(r1.shouldOpen, true, '首次被拒应触发弹窗')
const r2 = recordRejected('https://a.example.com')
assert.equal(r2.shouldOpen, false, '同来源冷却期内不再弹')
const r3 = recordRejected('https://b.example.com')
assert.equal(r3.shouldOpen, false, '全局冷却期内不再弹')

const pending = listPending()
assert.ok(pending.some(p => p.origin === 'https://a.example.com' && p.count === 2), '待批准记录计数正确')
assert.ok(pending.some(p => p.origin === 'https://b.example.com' && p.count === 1))

forget('https://a.example.com')
forget('https://b.example.com')
assert.deepEqual(listPending(), [], 'forget 后待批准清空')

console.log('PASS origins 规范化/命中/节流 用例')
