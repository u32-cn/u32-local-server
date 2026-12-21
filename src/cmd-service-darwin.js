// macOS 的 register / unregister / detect。
//   开机自启 = LaunchAgent（~/Library/LaunchAgents/cn.u32.local-server.plist，登录后启动）
//   右键菜单 = Finder「快速操作」二级子菜单（~/Library/Services/*.workflow，需选中文件；macOS 不允许第三方顶级右键菜单，
//              那需要 Swift + 签名的 FinderSync 扩展，与零依赖约束冲突）
// ⚠️ 本模块全部生成物与 launchctl 命令**未经 macOS 真机验证**（开发机无 Mac）。
//    逐项验证步骤见仓库 .vtxf-ai-work/plans/20261221-182557-右键菜单跨平台扩展/macOS-验证清单.md
// plist / wflow 不手写 XML：先写 JSON，再由系统自带 plutil -convert xml1 转换并 -lint 校验，
// 转义全部交给标准库（.workflow 结构以 macOS 26.6 实测过的生成脚本为蓝本，不自行发明键值）
const fs = require('fs')
const http = require('http')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const { execFileSync, spawnSync } = require('child_process')
const { writeLauncher, launcherPath, shQuote } = require('./service-launcher')

const SERVICE_LABEL = 'cn.u32.local-server'
const HOME = os.homedir()
const PLIST_PATH = path.join(HOME, 'Library', 'LaunchAgents', `${SERVICE_LABEL}.plist`)
const SERVICES_DIR = path.join(HOME, 'Library', 'Services')
// 菜单名即 .workflow 的文件名；服务子菜单按字母排序，顺序不可控
const MENU_OPEN = '通过浏览器打开'
const MENU_COPY_URL = '复制本地服务地址'
const WORKFLOW_OPEN = path.join(SERVICES_DIR, `${MENU_OPEN}.workflow`)
const WORKFLOW_COPY = path.join(SERVICES_DIR, `${MENU_COPY_URL}.workflow`)
const PID_FILE = path.join(HOME, '.u32-local-server', 'server.pid')
const LOG_DIR = path.join(HOME, '.u32-local-server', 'logs')

// launchd 拉起的进程 PATH 很干净，显式给全（含 Homebrew 常见前缀），保证 open / pbcopy 可用
const AGENT_PATH = '/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin'
// 认领标记：Info.plist 顶层布尔键；unregister 只删带标记的 workflow 包
const OWNER_KEY = 'U32LocalServerOwned'

// ---------- 生成物模板（纯函数，test/cmd-service-darwin.test.js 覆盖） ----------

// LaunchAgent：KeepAlive.SuccessfulExit=false 只在非零退出时重启（u32-ls stop 正常退出则不拉起），
// 该键隐含 RunAtLoad 语义，但显式写上 RunAtLoad 不依赖隐含行为
function plistJob(launcher) {
  return {
    Label: SERVICE_LABEL,
    ProgramArguments: [launcher],
    RunAtLoad: true,
    KeepAlive: { SuccessfulExit: false },
    EnvironmentVariables: { PATH: AGENT_PATH },
    StandardOutPath: path.join(LOG_DIR, 'launchd.out.log'),
    StandardErrorPath: path.join(LOG_DIR, 'launchd.err.log'),
  }
}

// .workflow 的 Contents/Info.plist（结构 = macOS 26.6 实测蓝本：NSServices 四键 + 认领标记）
function workflowInfoPlist(menuName) {
  return {
    [OWNER_KEY]: true,
    NSServices: [
      {
        NSMenuItem: { default: menuName },
        NSMessage: 'runWorkflowAsService',
        NSRequiredContext: { NSApplicationIdentifier: 'com.apple.finder' },
        NSSendFileTypes: ['public.item'],
      },
    ],
  }
}

// .workflow 的 Contents/document.wflow（"运行 Shell 脚本"动作）。
// inputMethod=1 = 输入作为参数（"$@"）——实测语义，写反了脚本会静默什么都不做。
// 多选只取第一个，与 Windows 的 %1 / Linux 的 Nautilus 脚本一致
function workflowScript(launcher, cmd) {
  return [
    'LAUNCHER=' + shQuote(launcher),
    '[ $# -gt 0 ] || exit 0',
    `exec "$LAUNCHER" ${cmd} "$1"`,
    '',
  ].join('\n')
}

function workflowDocument(launcher, cmd) {
  const uuid = () => crypto.randomUUID().toUpperCase()
  return {
    AMApplicationBuild: '528',
    AMApplicationVersion: '2.10',
    AMDocumentVersion: '2',
    actions: [
      {
        action: {
          ActionBundlePath: '/System/Library/Automator/Run Shell Script.action',
          ActionName: 'Run Shell Script',
          ActionParameters: {
            COMMAND_STRING: workflowScript(launcher, cmd),
            CheckedForUserDefaultShell: true,
            inputMethod: 1,
            shell: '/bin/zsh',
            source: '',
          },
          AMAccepts: { Container: 'List', Optional: true, Types: ['com.apple.cocoa.string'] },
          AMActionVersion: '2.0.3',
          AMApplication: ['Automator'],
          AMParameterProperties: {
            COMMAND_STRING: {},
            CheckedForUserDefaultShell: {},
            inputMethod: {},
            shell: {},
            source: {},
          },
          AMProvides: { Container: 'List', Types: ['com.apple.cocoa.string'] },
          BundleIdentifier: 'com.apple.RunShellScript',
          CFBundleVersion: '2.0.3',
          CanShowSelectedItemsWhenRun: false,
          CanShowWhenRun: true,
          Category: ['AMCategoryUtilities'],
          'Class Name': 'RunShellScriptAction',
          InputUUID: uuid(),
          Keywords: ['Shell', 'Script', 'Command', 'Run', 'Unix'],
          OutputUUID: uuid(),
          UUID: uuid(),
          UnlocalizedApplications: ['Automator'],
          arguments: {
            0: { 'default value': 0, name: 'inputMethod', required: '0', type: '0', uuid: '0' },
            1: { 'default value': '', name: 'source', required: '0', type: '0', uuid: '1' },
            2: { 'default value': false, name: 'CheckedForUserDefaultShell', required: '0', type: '0', uuid: '2' },
            3: { 'default value': '', name: 'COMMAND_STRING', required: '0', type: '0', uuid: '3' },
            4: { 'default value': '/bin/sh', name: 'shell', required: '0', type: '0', uuid: '4' },
          },
          isViewVisible: true,
          location: '449.000000:253.000000',
          nibPath: '/System/Library/Automator/Run Shell Script.action/Contents/Resources/Base.lproj/main.nib',
        },
      },
    ],
    connectors: {},
    workflowMetaData: {
      applicationBundleIDsByPath: {},
      applicationPaths: [],
      inputTypeIdentifier: 'com.apple.Automator.fileSystemObject',
      outputTypeIdentifier: 'com.apple.Automator.nothing',
      presentationMode: 11,
      processesInput: 0,
      serviceApplicationBundleID: 'com.apple.finder',
      serviceApplicationPath: '/System/Library/CoreServices/Finder.app',
      serviceInputTypeIdentifier: 'com.apple.Automator.fileSystemObject',
      serviceOutputTypeIdentifier: 'com.apple.Automator.nothing',
      serviceProcessesInput: 0,
      systemImageName: 'NSActionTemplate',
      useAutomaticInputType: 0,
      workflowTypeIdentifier: 'com.apple.Automator.servicesMenu',
    },
  }
}

// ---------- 写入（JSON → plutil） ----------

// 不手写 XML：JSON 交给 plutil -convert xml1，转义全部由标准库处理；-lint 当场校验
function writePlist(obj, target) {
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const tmp = `${target}.json`
  fs.writeFileSync(tmp, JSON.stringify(obj))
  try {
    execFileSync('plutil', ['-convert', 'xml1', '-o', target, tmp], { stdio: ['ignore', 'pipe', 'pipe'] })
  } finally {
    try { fs.unlinkSync(tmp) } catch {}
  }
  execFileSync('plutil', ['-lint', target], { stdio: ['ignore', 'pipe', 'pipe'] })
}

function isOwnedWorkflow(dir) {
  try {
    return fs.readFileSync(path.join(dir, 'Contents', 'Info.plist'), 'utf8').includes(OWNER_KEY)
  } catch {
    return false
  }
}

function writeWorkflow(dir, launcher, cmd, menuName) {
  if (fs.existsSync(dir)) {
    if (!isOwnedWorkflow(dir)) {
      process.stdout.write(`[CMD-SERVICE] Skip (not created by u32-ls): ${dir}\n`)
      return false
    }
    fs.rmSync(dir, { recursive: true, force: true })
  }
  writePlist(workflowInfoPlist(menuName), path.join(dir, 'Contents', 'Info.plist'))
  writePlist(workflowDocument(launcher, cmd), path.join(dir, 'Contents', 'document.wflow'))
  return true
}

// ---------- launchctl ----------

function launchctl(args, opts = {}) {
  try {
    return execFileSync('launchctl', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 })
  } catch (err) {
    if (opts.ignore) return ''
    const detail = String(err.stderr || err.message).trim().split('\n')[0]
    throw new Error(`launchctl ${args.join(' ')}: ${detail}`)
  }
}

const guiDomain = () => `gui/${process.getuid()}`

// 单元已加载（launchctl list <label> 退出码 0）
function jobLoaded() {
  return spawnSync('launchctl', ['list', SERVICE_LABEL], { stdio: 'ignore', timeout: 5000 }).status === 0
}

// 已加载单元当前的主进程号；launchctl list 首列是 PID（不在运行时为 "-"）。未加载返回 0
function launchdPid() {
  try {
    const out = execFileSync('launchctl', ['list', SERVICE_LABEL], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 5000 })
    return Number(out.trim().split('\t')[0]) || 0
  } catch {
    return 0
  }
}

function isManagedPid(pid) {
  return !!pid && pid === launchdPid()
}

// 托管实例的重启必须交给 launchd（与 Linux 同理：自己 kill 再拉起会脱离托管，崩溃不再自动拉起）。
// kickstart -k 是 SIGKILL：先睡 1 秒再动手，让 HTTP 响应先发出去；子进程脱离会话树
function restartViaLaunchd() {
  const { spawn } = require('child_process')
  const child = spawn('/bin/sh', ['-c', `sleep 1; exec launchctl kickstart -k ${guiDomain()} ${SERVICE_LABEL}`],
    { detached: true, stdio: 'ignore' })
  child.on('error', () => {})
  child.unref()
}

// CLI（u32-ls start / restart）用：已安装 LaunchAgent 时经 launchd 启动/重启，
// 等它真正应答后返回新主进程号。未安装返回 0（调用方走原来的 spawn 路径）；
// launchd 失败、或起来了却不应答（如端口被占）则抛错，由调用方决定是否回退
async function runViaLaunchd(verb) {
  if (!fs.existsSync(PLIST_PATH)) return 0
  if (!jobLoaded()) launchctl(['bootstrap', guiDomain(), PLIST_PATH])
  launchctl(['kickstart', ...(verb === 'restart' ? ['-k'] : []), guiDomain(), SERVICE_LABEL])
  const { port } = require('./config').loadConfig()
  if (!(await waitUntilServing(port, 10000))) {
    throw new Error(`service is not serving on port ${port} (check: ${path.join(LOG_DIR, 'launchd.err.log')})`)
  }
  return launchdPid()
}

// "launchd 的实例起来了" = launchdPid 与 PID 文件一致（PID 文件只在监听成功后写入）且端口应答。
// 只探端口不够：端口被别的进程占着时它同样会应答
function waitUntilServing(port, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  const pidMatches = () => {
    let recorded = 0
    try { recorded = Number(fs.readFileSync(PID_FILE, 'utf-8').trim()) || 0 } catch {}
    const main = launchdPid()
    return main !== 0 && recorded === main
  }
  return new Promise((resolve) => {
    const retry = () => {
      if (Date.now() >= deadline) return resolve(false)
      setTimeout(tryOnce, 200)
    }
    const tryOnce = () => {
      if (!pidMatches()) return retry()
      const req = http.get(`http://127.0.0.1:${port}/config`, (res) => {
        res.resume()
        resolve(res.statusCode === 200)
      })
      req.on('error', retry)
      req.setTimeout(1000, () => { req.destroy(); retry() })
    }
    tryOnce()
  })
}

// ---------- register / unregister ----------

async function registerAutostart(launcher) {
  process.stdout.write(`[CMD-SERVICE] Writing LaunchAgent: ${PLIST_PATH}\n`)
  fs.mkdirSync(LOG_DIR, { recursive: true })
  writePlist(plistJob(launcher), PLIST_PATH)
  // PID 文件由服务实例在监听成功后写入；全新机器上不存在，按 0 处理（未托管 → 走 bootstrap）
  let pid = 0
  try { pid = parseInt(fs.readFileSync(PID_FILE, 'utf-8').trim(), 10) || 0 } catch {}
  if (isManagedPid(pid)) {
    // 正在跑的就是 launchd 托管的实例：bootstrap 会报 already bootstrapped，保持运行即可
    // （从首页发起注册时本进程就由 launchd 拉起，不能动它）
    process.stdout.write(`[CMD-SERVICE] Instance PID ${pid} is managed by launchd; keeping it running\n`)
  } else {
    if (jobLoaded()) launchctl(['bootout', `${guiDomain()}/${SERVICE_LABEL}`], { ignore: true })
    process.stdout.write('[CMD-SERVICE] Running launchctl bootstrap\n')
    launchctl(['bootstrap', guiDomain(), PLIST_PATH])
  }
  const { port } = require('./config').loadConfig()
  if (!(await waitUntilServing(port, 10000))) {
    throw new Error(`service is not serving on port ${port}`)
  }
  process.stdout.write(`[CMD-SERVICE] Service running under launchd: ${SERVICE_LABEL} (launchctl list ${SERVICE_LABEL})\n`)
}

async function register() {
  process.stdout.write('[CMD-SERVICE] Starting macOS service registration...\n')
  // LaunchAgent 属于执行 register 的这个用户；用 sudo 会写进 root 的家目录
  if (process.getuid && process.getuid() === 0 && process.env.SUDO_USER) {
    process.stderr.write('[CMD-SERVICE] Error: do not run "u32-ls register" with sudo. The LaunchAgent is per-user; run it as your normal user.\n')
    process.stderr.write('[CMD-SERVICE] 错误：register 注册的是用户级 LaunchAgent，不需要也不要用 sudo，请用普通用户直接执行 u32-ls register。\n')
    process.exit(1)
  }

  const launcher = writeLauncher(process.execPath, path.join(__dirname, 'index.js'))
  process.stdout.write(`[CMD-SERVICE] Launcher script: ${launcher}\n`)

  // 开机自启与快速操作是两件独立的事：一件失败不拖累另一件，结果分别上报
  let autostartError = null
  try {
    await registerAutostart(launcher)
  } catch (err) {
    autostartError = err
    process.stderr.write(`[CMD-SERVICE] Autostart registration failed: ${err.message}\n`)
  }

  process.stdout.write(`[CMD-SERVICE] Installing Finder Quick Actions: ${SERVICES_DIR}\n`)
  const installed = []
  if (writeWorkflow(WORKFLOW_OPEN, launcher, 'open', MENU_OPEN)) installed.push(MENU_OPEN)
  if (writeWorkflow(WORKFLOW_COPY, launcher, 'copy-url', MENU_COPY_URL)) installed.push(MENU_COPY_URL)
  flushServicesCache()
  process.stdout.write(`[CMD-SERVICE] Quick Actions installed: ${installed.join(', ')}\n`)
  process.stdout.write('[CMD-SERVICE] Where: select a file in Finder > right-click > Quick Actions (or Services).\n')
  process.stdout.write('[CMD-SERVICE] 菜单位置：Finder 选中文件 → 右键 → 快速操作（旧版系统叫「服务」）。\n')
  process.stdout.write('[CMD-SERVICE] If the items do not appear: System Settings > General > Login Items & Extensions > Extensions > Finder.\n')
  process.stdout.write('[CMD-SERVICE] 若菜单未出现：系统设置 → 通用 → 登录项与扩展 → 扩展 → Finder 里勾选。\n')
  warnUnverified()

  if (autostartError) {
    process.stderr.write(`[CMD-SERVICE] Error: failed to register autostart. Check: launchctl list ${SERVICE_LABEL} and ${path.join(LOG_DIR, 'launchd.err.log')}\n`)
    process.stderr.write('[CMD-SERVICE] 错误：开机自启注册失败，可用 launchctl list 查看日志路径。\n')
    process.exit(1)
  }
  process.stdout.write('[CMD-SERVICE] macOS service registered successfully\n')
}

// 刷新 Services 缓存（pbs 在不同系统版本路径不同，尽力而为）
function flushServicesCache() {
  for (const pbs of ['/System/Library/CoreServices/pbs', '/usr/libexec/pbs']) {
    try {
      execFileSync(pbs, ['-flush'], { stdio: 'ignore', timeout: 5000 })
      return
    } catch {}
  }
}

// ⚠️ macOS 分支未经真机验证的醒目提示（开发机无 Mac；欢迎反馈 issue）
function warnUnverified() {
  process.stdout.write('[CMD-SERVICE] Warning: the macOS integration has NOT been verified on a real Mac yet. If anything misbehaves, please report it.\n')
  process.stdout.write('[CMD-SERVICE] 注意：macOS 集成尚未在真机上验证过，如有异常请反馈。\n')
}

function unregister() {
  process.stdout.write('[CMD-SERVICE] Starting macOS service unregistration...\n')
  if (fs.existsSync(PLIST_PATH)) {
    process.stdout.write(`[CMD-SERVICE] Removing LaunchAgent: ${PLIST_PATH}\n`)
    fs.unlinkSync(PLIST_PATH)
  }
  for (const [dir, name] of [[WORKFLOW_OPEN, MENU_OPEN], [WORKFLOW_COPY, MENU_COPY_URL]]) {
    if (!fs.existsSync(dir)) continue
    if (!isOwnedWorkflow(dir)) {
      process.stdout.write(`[CMD-SERVICE] Skip (not created by u32-ls): ${dir}\n`)
      continue
    }
    process.stdout.write(`[CMD-SERVICE] Removing: ${name}.workflow\n`)
    fs.rmSync(dir, { recursive: true, force: true })
  }
  flushServicesCache()
  const launcher = launcherPath()
  if (fs.existsSync(launcher)) {
    process.stdout.write(`[CMD-SERVICE] Removing: ${launcher}\n`)
    fs.unlinkSync(launcher)
  }
  if (fs.existsSync(PLIST_PATH)) {
    process.stderr.write(`[CMD-SERVICE] Error: failed to remove ${PLIST_PATH}\n`)
    process.stderr.write(`[CMD-SERVICE] 错误：LaunchAgent ${PLIST_PATH} 删除失败。\n`)
    process.exit(1)
  }
  process.stdout.write('[CMD-SERVICE] macOS service unregistered successfully\n')
  // 与 Windows / Linux 一致：取消注册不停止正在运行的服务（首页点取消注册页面不掉线）
  process.stdout.write('[CMD-SERVICE] Note: running server (if any) is not stopped; use "u32-ls stop" to stop it.\n')
  process.stdout.write(`[CMD-SERVICE] To also unload it now: launchctl bootout gui/$(id -u)/${SERVICE_LABEL} (stops the running service)\n`)
}

// ---------- 注册状态探测（只读；缓存由 service-status.js 统一做） ----------

function detect() {
  return {
    platform: 'darwin',
    autostart: fs.existsSync(PLIST_PATH),
    contextMenu: fs.existsSync(WORKFLOW_OPEN) || fs.existsSync(WORKFLOW_COPY),
    degraded: false,
  }
}

module.exports = {
  register, unregister, detect, isManagedPid, restartViaLaunchd, runViaLaunchd,
  plistJob, workflowInfoPlist, workflowDocument, workflowScript,
}
