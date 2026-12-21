// 用默认浏览器打开 URL 的平台分发测试（打桩 spawn，不真的拉起浏览器）
// 用法：node test/browser-open.test.js
// 覆盖：win32 → cmd /c start；darwin → open；其余 → xdg-open；拉起失败只记日志不外抛
// 说明：cmd-open 与 index.js 的 access 都复用这里的 openExternal，本文件即三者的分发回归
const assert = require('node:assert/strict')
const childProcess = require('child_process')
const logger = require('../src/logger')

// 打桩：记录每次 spawn 的参数，返回带 unref 计数的假子进程；failSpawn 打开时模拟拉起失败。
// 必须在 require browser-open 之前替换：它在模块加载时就解构拿到了 spawn，之后再换不生效
let calls = []
let failSpawn = false
const realSpawn = childProcess.spawn
childProcess.spawn = (cmd, args, opts) => {
  if (failSpawn) throw new Error(`spawn ${cmd} ENOENT`)
  const child = { unrefCount: 0, unref() { this.unrefCount++ } }
  calls.push({ cmd, args, opts, child })
  return child
}

// logger.error 会写进 server.log，测试期间转存到内存
const logged = []
const realError = logger.error
logger.error = (msg) => logged.push(msg)

// openExternal 在调用时才读 process.platform，改属性即可切换平台
const realPlatform = process.platform
const setPlatform = (p) => Object.defineProperty(process, 'platform', { value: p, configurable: true })

try {
  const { openExternal } = require('../src/browser-open')
  const url = 'http://localhost:19527/file/~/a%20b/'
  const detached = { detached: true, stdio: 'ignore' }

  calls = []
  setPlatform('win32'); openExternal(url)
  setPlatform('darwin'); openExternal(url)
  setPlatform('linux'); openExternal(url)
  assert.deepEqual(calls.map(c => c.cmd), ['cmd', 'open', 'xdg-open'], '三个平台应各用各的打开命令')
  assert.deepEqual(calls[0].args, ['/c', 'start', '""', url], 'Windows 空标题 + URL')
  assert.deepEqual(calls[0].opts, { detached: true, stdio: 'ignore', windowsHide: true })
  assert.deepEqual(calls[1].args, [url], 'macOS open 只传 URL')
  assert.deepEqual(calls[1].opts, detached)
  assert.deepEqual(calls[2].args, [url], 'Linux xdg-open 只传 URL')
  assert.deepEqual(calls[2].opts, detached)
  assert.deepEqual(calls.map(c => c.child.unrefCount), [1, 1, 1], '都应 unref：服务被 kill 后浏览器不受影响')

  // 拉起失败（如缺 xdg-open）：不外抛，记日志并带上 URL
  calls = []
  failSpawn = true
  setPlatform('linux')
  assert.doesNotThrow(() => openExternal(url))
  assert.equal(calls.length, 0)
  assert.equal(logged.length, 1)
  assert.match(logged[0], /spawn xdg-open ENOENT/)
  assert.ok(logged[0].includes(url), '日志应带上打不开的 URL')

  console.log('PASS browser-open 三平台分发 / 失败不外抛 用例')
} finally {
  childProcess.spawn = realSpawn
  logger.error = realError
  setPlatform(realPlatform)
}
