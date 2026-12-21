// cmd-service-darwin 的生成物模板断言（不真的调用 plutil / launchctl——那是 macOS 上的事）。
// .workflow 的结构与 inputMethod 语义以 macOS 26.6 实测过的生成脚本为蓝本（见 cmd-service-darwin.js 头注释），
// 这里守住三件事：LaunchAgent 的键、workflow 的键、workflow 里那段 shell 脚本的实收参数。
const assert = require('assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFileSync } = require('child_process')

const darwin = require('../src/cmd-service-darwin')
const { shQuote } = require('../src/service-launcher')

const launcher = '/Users/some one/u32/.u32-local-server/runtime/u32-ls-launcher.sh'

// ---------- LaunchAgent ----------
const job = darwin.plistJob(launcher)
assert.strictEqual(job.Label, 'cn.u32.local-server')
assert.deepStrictEqual(job.ProgramArguments, [launcher], 'ProgramArguments 只有启动器一个元素')
assert.strictEqual(job.RunAtLoad, true)
assert.deepStrictEqual(job.KeepAlive, { SuccessfulExit: false }, '正常退出(stop)不重启、崩溃才重启')
assert.ok(job.EnvironmentVariables && typeof job.EnvironmentVariables.PATH === 'string', 'launchd 环境 PATH')
assert.ok(job.StandardOutPath.includes('.u32-local-server') && job.StandardOutPath.includes('launchd.out.log'), 'launchd 日志落在用户目录')
assert.ok(job.StandardErrorPath.includes('launchd.err.log'))

// ---------- workflow Info.plist ----------
for (const [menu, cmd] of [['通过浏览器打开', 'open'], ['复制本地服务地址', 'copy-url']]) {
  const info = darwin.workflowInfoPlist(menu)
  assert.strictEqual(info.U32LocalServerOwned, true, '认领标记（unregister 只删带标记的）')
  assert.strictEqual(info.NSServices.length, 1)
  const svc = info.NSServices[0]
  assert.strictEqual(svc.NSMenuItem.default, menu)
  assert.strictEqual(svc.NSMessage, 'runWorkflowAsService')
  assert.strictEqual(svc.NSRequiredContext.NSApplicationIdentifier, 'com.apple.finder')
  assert.deepStrictEqual(svc.NSSendFileTypes, ['public.item'])
}

// ---------- workflow document.wflow ----------
const doc = darwin.workflowDocument(launcher, 'open')
const params = doc.actions[0].action.ActionParameters
assert.strictEqual(params.inputMethod, 1, '实测语义：1 = 输入作为参数（"$@"），写反脚本会静默什么都不做')
assert.strictEqual(params.shell, '/bin/zsh')
assert.ok(doc.actions[0].action.ActionBundlePath.endsWith('/Run Shell Script.action'))
const meta = doc.workflowMetaData
assert.strictEqual(meta.workflowTypeIdentifier, 'com.apple.Automator.servicesMenu')
assert.strictEqual(meta.serviceApplicationBundleID, 'com.apple.finder')
assert.strictEqual(meta.inputTypeIdentifier, 'com.apple.Automator.fileSystemObject')
const three = [doc.actions[0].action.InputUUID, doc.actions[0].action.OutputUUID, doc.actions[0].action.UUID]
three.forEach((u) => assert.match(u, /^[0-9A-F-]{36}$/, 'UUID 大写且形如 Automator 生成'))
assert.strictEqual(new Set(three).size, 3, '三个 UUID 互不相同')
// COMMAND_STRING 里的启动器带引号（含空格/单引号的路径不散架）
const script = darwin.workflowScript(launcher, 'open')
assert.ok(script.includes(`LAUNCHER=${shQuote(launcher)}`))
assert.ok(script.includes('exec "$LAUNCHER" open "$1"'), '只取第一个选中项')

// ---------- 非 Windows：用真实 /bin/sh 实跑 workflow 脚本，核对实收 argv ----------
if (process.platform !== 'win32') {
  const fakeLauncher = fs.mkdtempSync(path.join(os.tmpdir(), 'u32-darwin-'))
  const fake = path.join(fakeLauncher, 'fake-launcher.sh')
  // 假启动器：把收到的 argv 与 cwd 记下来
  fs.writeFileSync(fake, '#!/bin/sh\nnode -e \'console.log(JSON.stringify({argv:process.argv.slice(1),cwd:process.cwd()}))\' "$@"\n')
  fs.chmodSync(fake, 0o755)
  const probe = path.join(fakeLauncher, 'probe.js')
  fs.writeFileSync(probe, 'console.log(JSON.stringify({argv:process.argv.slice(1),cwd:process.cwd()}))')

  const cases = [
    { args: ['/tmp/a b/文 件.txt', '/tmp/second.txt'], want: ['open', '/tmp/a b/文 件.txt'] },
    { args: [], want: null }, // 无选中项：脚本应静默退出
  ]
  for (const c of cases) {
    const body = darwin.workflowScript(fake, 'open')
    // Automator 以 zsh 运行且把选中项作为参数传入；这里用 sh -c 复刻同样的调用方式
    let out = ''
    try {
      out = execFileSync('/bin/sh', ['-c', body, 'workflow', ...c.args], { encoding: 'utf8' })
    } catch (err) {
      out = String(err.stdout || '')
    }
    if (c.want === null) {
      assert.strictEqual(out.trim(), '', '无参数时应静默退出且不调启动器')
    } else {
      const got = JSON.parse(out.trim())
      assert.deepStrictEqual(got.argv, c.want, `实收 argv 应为 ${JSON.stringify(c.want)}（多选只取第一个）`)
    }
  }
  fs.rmSync(fakeLauncher, { recursive: true, force: true })
  console.log('PASS workflow 脚本实收参数（真实 /bin/sh 实跑）')
} else {
  console.log('SKIP workflow 脚本实跑：当前为 Windows（非 Windows 平台会实跑核对）')
}

console.log('PASS macOS 生成物模板 用例')
