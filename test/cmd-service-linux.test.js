// Linux register 生成物模板的测试：纯函数部分任何平台都能跑，不写用户目录。
// 用法：node test/cmd-service-linux.test.js
// 覆盖：启动器（sh 引号、node 缺失时降级、ASCII/LF）、systemd 单元（引号、前台运行、StartLimit）、
//       KDE 服务菜单（必须的键、Exec 转义、%F）、Nautilus 脚本（多选取第一个、换行变量）、「打开方式」desktop 文件。
//       非 Windows 平台另用真实 /bin/sh 实跑启动器与 Nautilus 脚本，核对入口实收的 argv。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { launcherContent, shQuote } = require('../src/service-launcher')
const linux = require('../src/cmd-service-linux')

// 含空格与单引号的启动器路径：两种引号规则都要过
const LAUNCHER = "/home/al'ice/.u32-local-server/runtime/u32-ls-launcher.sh"
const LAUNCHER_SH = "'/home/al'\\''ice/.u32-local-server/runtime/u32-ls-launcher.sh'"
const LAUNCHER_DESKTOP = '"/home/al\'ice/.u32-local-server/runtime/u32-ls-launcher.sh"'
const assertLfOnlyAscii = (name, text) => {
  assert.ok(!text.includes('\r'), `${name}：只能用 LF`)
  assert.ok(/^[\x00-\x7f]*$/.test(text), `${name}：必须纯 ASCII（会在任意 locale 下执行）`)
}

// ---------- 启动器 ----------
{
  const text = launcherContent('/opt/my node/bin/node', '/opt/my pkg/src/index.js')
  assertLfOnlyAscii('launcher', text)
  assert.ok(text.startsWith('#!/bin/sh\n'), 'shebang')
  assert.ok(text.includes("NODE='/opt/my node/bin/node'\n"), '路径用单引号包住')
  assert.ok(text.includes("ENTRY='/opt/my pkg/src/index.js'\n"))
  assert.ok(text.includes('[ ! -x "$NODE" ]') && text.includes('command -v node'), '记录的 node 不存在时降级到 PATH 查找')
  assert.ok(text.trimEnd().endsWith('exec "$NODE" "$ENTRY" "$@"'), '参数原样透传')
  assert.equal(shQuote("a'b"), "'a'\\''b'", "sh 单引号里的 ' 要换成 '\\'")
}

// ---------- systemd 单元 ----------
{
  const unit = linux.unitContent(LAUNCHER)
  assert.ok(unit.includes('Type=simple\n'), '无参数前台运行，不再 forking')
  assert.ok(!unit.includes('User='), '用户级单元不需要也不应该指定 User')
  assert.ok(unit.includes(`ExecStart="${LAUNCHER}"\n`), '路径含空格/单引号，systemd 规则用双引号包住')
  assert.ok(unit.includes('Restart=on-failure\n'), 'stop 以 0 退出时不拉起')
  assert.ok(unit.includes('WantedBy=default.target\n'), '登录后启动')
  assert.ok(unit.includes('StartLimitIntervalSec=') && unit.includes('StartLimitBurst='), '启动即失败时不无限重试')
  assert.equal(linux.systemdQuote('/a"b\\c'), '"/a\\"b\\\\c"')
}

// ---------- KDE 服务菜单 ----------
{
  const menu = linux.kdeMenuContent(LAUNCHER)
  const entry = menu.split('[Desktop Action')[0]
  assert.ok(entry.includes('Type=Service\n'), 'KDE 服务菜单要求 Type=Service')
  assert.ok(entry.includes('MimeType=all/allfiles;inode/directory;\n'), '匹配所有文件与文件夹')
  assert.ok(entry.includes('Actions=u32OpenInBrowser;u32CopyUrl;\n'))
  assert.ok(entry.includes('X-u32-LocalServer=true\n'), '认领标记：unregister 只删带标记的文件')
  assert.ok(menu.includes(`Exec=${LAUNCHER_DESKTOP} open %F\n`))
  assert.ok(menu.includes(`Exec=${LAUNCHER_DESKTOP} copy-url %F\n`))
  // Desktop Entry 规范：双引号内 \ " ` $ 反斜杠转义，字面 % 写成 %%
  assert.equal(linux.desktopExecQuote('/a"b$c`d\\e%f'), '"/a\\"b\\$c\\`d\\\\e%%f"')
}

// ---------- Nautilus 脚本 ----------
{
  const script = linux.nautilusScriptContent(LAUNCHER, 'open')
  assertLfOnlyAscii('nautilus script', script)
  assert.ok(script.startsWith('#!/bin/sh\n'))
  assert.ok(script.includes('NAUTILUS_SCRIPT_SELECTED_FILE_PATHS'), '优先取 Nautilus 给的绝对路径')
  assert.ok(script.includes("NL='\n'\n"), '换行用变量表示，不能用 $\'\\n\' 或反引号')
  assert.ok(script.trimEnd().endsWith(`exec ${LAUNCHER_SH} open "$p"`))
}

// ---------- 「打开方式」desktop 文件 ----------
{
  const entry = linux.openWithContent(LAUNCHER, { cmd: 'copy-url', label: '复制本地服务地址', labelEn: 'Copy Local URL' })
  assert.ok(entry.includes('Type=Application\n'))
  assert.ok(entry.includes('MimeType=inode/directory;\n'), '只登记文件夹：all/allfiles 是 KDE 伪类型，GIO 不认会让整个入口失效')
  assert.ok(!entry.includes('all/allfiles'), '不得包含 KDE 伪类型 all/allfiles')
  assert.ok(entry.includes(`Exec=${LAUNCHER_DESKTOP} copy-url %F\n`))
  assert.ok(entry.includes('X-u32-LocalServer=true\n'))
}

// ---------- 真实 /bin/sh 实跑（非 Windows）----------
if (process.platform === 'win32') {
  console.log('SKIP sh 实跑：当前为 Windows（启动器与 Nautilus 脚本的实跑见 Linux 上的同一测试）')
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'u32-ls-test-'))
  try {
    // 探针入口：把实收的 argv 打成 JSON
    const probe = path.join(dir, 'probe.js')
    fs.writeFileSync(probe, "process.stdout.write(JSON.stringify(process.argv.slice(2)))\n")
    const launcher = path.join(dir, 'launcher.sh')
    fs.writeFileSync(launcher, launcherContent(process.execPath, probe), { mode: 0o755 })
    const weird = ['/tmp/a b/我的 文件.txt', "it's", '$HOME', 'a"b', '']
    const run = (file, args, env) => spawnSync('sh', [file, ...args], { encoding: 'utf8', env: Object.assign({}, process.env, env || {}) })
    const parse = (r) => { assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) }

    // 启动器：参数原样到达入口
    assert.deepEqual(parse(run(launcher, ['open', ...weird])), ['open', ...weird], 'launcher 透传 argv')

    // Nautilus 脚本：多选只取第一个；没有环境变量时退回 $1
    const nautilus = path.join(dir, 'nautilus-open.sh')
    fs.writeFileSync(nautilus, linux.nautilusScriptContent(launcher, 'open'), { mode: 0o755 })
    const selected = ['/home/u/a b/文件.txt', '/home/u/second.txt']
    assert.deepEqual(parse(run(nautilus, [], { NAUTILUS_SCRIPT_SELECTED_FILE_PATHS: selected.join('\n') })), ['open', selected[0]])
    assert.deepEqual(parse(run(nautilus, ['relative 文件.txt'])), ['open', 'relative 文件.txt'])
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}

console.log('PASS Linux 生成物模板 用例')
