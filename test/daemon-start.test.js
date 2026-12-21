// daemon.startServerInBackground 的回归（全程打桩，不真的拉起服务进程）：
//   未注册 systemd / 非 Linux 平台 → 走原来的 spawn 路径，日志出现启动成功行后返回 { pid, logFile }
//   日志出现 "Server error:" → reject 并 kill 掉拉起的子进程
//   spawn 本身报错 → reject
// 做法：在 require daemon 之前替换 os.homedir 与 child_process.spawn——daemon 在模块加载时就算好了
// PID_FILE / LOG_DIR，并在加载时解构拿到 spawn，之后再替换不生效（同 browser-open.test.js）。
const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const cp = require('child_process')

const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'u32-daemon-start-'))
os.homedir = () => fakeHome

// 假子进程：按 mode 往 stderr（其实是日志文件描述符）写一行带时间戳的日志，模拟服务启动的结果
let mode = 'ok'
const spawned = []
cp.spawn = (cmd, args, opts) => {
  const logFd = opts.stdio[2]
  const write = (text) => fs.writeSync(logFd, `[${new Date().toISOString()}] [INFO] ${text}\n`)
  const child = {
    pid: 4242,
    killed: false,
    on(event, fn) {
      if (event === 'error' && mode === 'spawn-error') {
        setTimeout(() => { write('Server error: spawn failed'); fn(new Error('EACCES')) }, 20)
      }
    },
    unref() {},
    kill() { child.killed = true },
  }
  spawned.push({ cmd, args, detached: opts.detached, child })
  setTimeout(() => {
    if (mode === 'ok') write('Server started successfully')
    if (mode === 'server-error') write('Server error: EADDRINUSE')
  }, 50)
  return child
}

const daemon = require('../src/daemon')
const logFile = path.join(fakeHome, '.u32-local-server', 'logs', 'server.log')

async function run() {
  // 1. 启动成功
  mode = 'ok'
  const ok = await daemon.startServerInBackground()
  assert.deepStrictEqual(ok, { pid: 4242, logFile }, '应返回假子进程的 pid 与日志文件路径')
  assert.strictEqual(spawned.length, 1)
  assert.strictEqual(spawned[0].cmd, process.execPath, '应使用当前 node 运行时')
  assert.deepStrictEqual(spawned[0].args, [process.argv[1]], '入口应是不带命令参数的本入口')
  assert.strictEqual(spawned[0].detached, true, '子进程应脱离父进程')
  assert.ok(fs.readFileSync(logFile, 'utf-8').includes('Server started successfully'))

  // 2. 服务起来后报错（如端口被占）：reject，提示去日志里看真实原因，并 kill 子进程
  mode = 'server-error'
  await assert.rejects(() => daemon.startServerInBackground(), (err) => {
    assert.match(err.message, /Server startup failed/)
    assert.match(err.message, /查看真实原因/)
    return true
  })
  assert.strictEqual(spawned[1].child.killed, true, '启动失败后应 kill 掉子进程')

  // 3. spawn 本身报错
  mode = 'spawn-error'
  await assert.rejects(() => daemon.startServerInBackground(), /Failed to spawn child process: EACCES/)

  fs.rmSync(fakeHome, { recursive: true, force: true })
  console.log('PASS daemon.startServerInBackground 三种启动结果 用例')
  process.exit(0)
}

run().catch((err) => {
  console.error('FAIL', err && err.stack || err)
  process.exit(1)
})
