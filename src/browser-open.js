// 跨平台用默认浏览器打开 URL（独立窗口/标签，不挂在服务进程树上）
// 纯 Node 内置模块；detached + unref：服务被 kill 后浏览器窗口不受影响。
const { spawn } = require('child_process')
const logger = require('./logger')

function openExternal(url) {
  try {
    let child
    if (process.platform === 'win32') {
      child = spawn('cmd', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore', windowsHide: true })
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' })
    } else {
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' })
    }
    if (child) child.unref()
  } catch (err) {
    logger.error(`[BROWSER-OPEN] Failed to open ${url}: ${err.message}\n`)
  }
}

module.exports = { openExternal }
