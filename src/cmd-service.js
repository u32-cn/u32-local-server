// register / unregister 的平台分发与公共逻辑。平台实现：
//   Windows → cmd-service-win32.js（HKCU Run 自启 + 右键菜单）
//   Linux   → cmd-service-linux.js（systemd 用户级单元 + 文件管理器右键菜单）
//   macOS   → 暂不支持
const fs = require('fs')
const path = require('path')
const { execSync } = require('child_process')

const PROJECT_DIR = path.resolve(__dirname, '..')

// 从 npx 缓存运行时安装会被缓存清理带走，给出警告
function warnIfNpxCache() {
  const p = PROJECT_DIR
  if (p.includes(`${path.sep}.npm${path.sep}_npx`) || p.includes(`${path.sep}_npx${path.sep}`)) {
    process.stdout.write('[CMD-SERVICE] Warning: running from npx cache, autostart will break after cache cleanup.\n')
    process.stdout.write('[CMD-SERVICE] Warning: consider "npm i -g u32-local-server" then re-run register.\n')
  }
}

function systemdAvailable() {
  try {
    execSync('command -v systemctl', { stdio: ['ignore', 'ignore', 'ignore'] })
  } catch {
    return false
  }
  // /run/systemd/system 仅在 systemd 为 1 号进程的用户态存在（WSL 未开启 systemd 时缺失）
  return fs.existsSync('/run/systemd/system')
}

function unsupportedMessage() {
  const platform = process.platform
  if (platform === 'darwin') {
    process.stderr.write('[CMD-SERVICE] Error: macOS is not supported yet (consider launchd for autostart).\n')
    process.stderr.write('[CMD-SERVICE] 错误：暂不支持 macOS 开机自启注册（可自行配置 launchd）。\n')
    return
  }
  if (platform === 'linux') {
    process.stderr.write('[CMD-SERVICE] Error: systemd is not available on this system (no /run/systemd/system).\n')
    process.stderr.write('[CMD-SERVICE] 错误：当前系统 systemd 不可用，无法注册开机自启。\n')
    process.stderr.write('[CMD-SERVICE] Hint (WSL): add [boot]\\nsystemd=true to /etc/wsl.conf and restart WSL (wsl --shutdown).\n')
    process.stderr.write('[CMD-SERVICE] 提示（WSL）：在 /etc/wsl.conf 添加 [boot] systemd=true 后执行 wsl --shutdown 重启。\n')
    return
  }
  process.stderr.write(`[CMD-SERVICE] Error: platform "${platform}" is not supported for register/unregister.\n`)
  process.stderr.write(`[CMD-SERVICE] 错误：平台 "${platform}" 暂不支持注册开机自启。\n`)
}

function run(argv) {
  const action = argv[0]
  if (!action || (action !== 'register' && action !== 'unregister')) {
    process.stderr.write('[CMD-SERVICE] Usage: u32-ls register   |   u32-ls unregister\n')
    process.exit(1)
  }

  const isWin = process.platform === 'win32'
  const impl = isWin ? require('./cmd-service-win32')
    : process.platform === 'linux' && systemdAvailable() ? require('./cmd-service-linux')
    : null

  if (!impl) {
    unsupportedMessage()
    process.exit(1)
  }

  process.stdout.write(`[CMD-SERVICE] Platform detected: ${isWin ? 'Windows' : 'Linux (systemd)'}\n`)
  process.stdout.write(`[CMD-SERVICE] Action: ${action}\n`)

  if (action === 'register') warnIfNpxCache()
  // Linux 的 register 内部要等服务应答，可能返回 Promise；失败由平台实现自行打印并以非零码退出，
  // 这里只兜住"实现自身抛错"的情况，避免变成 unhandled rejection
  const done = impl[action]()
  if (done && typeof done.catch === 'function') {
    done.catch((err) => {
      process.stderr.write(`[CMD-SERVICE] Error: ${err.message}\n`)
      process.exit(1)
    })
  }
}

module.exports = { run }
