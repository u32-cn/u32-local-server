// Windows 的 register / unregister / detect。
// 开机自启 = HKCU Run 键 + 隐藏窗口 VBS；右键菜单 = HKCU\Software\Classes 下的 shell 键。
// Linux 实现见 cmd-service-linux.js，平台分发与公共逻辑见 cmd-service.js。

const fs = require('fs')
const path = require('path')
const os = require('os')
const { execSync, execFileSync } = require('child_process')

const PROJECT_DIR = path.resolve(__dirname, '..')
// register 生成的 VBS 统一写用户目录：npm i -g 升级会整体换掉包目录，写包内 runtime/ 的脚本
// 会随升级一起消失，自启与右键菜单跟着失效；写 ~/.u32-local-server/runtime/ 不受升级影响
const RUNTIME_DIR = path.join(os.homedir(), '.u32-local-server', 'runtime')
// 历史版本把 VBS 写在包目录 runtime/ 下，unregister 时兜底清理旧位置
const LEGACY_RUNTIME_DIR = path.join(PROJECT_DIR, 'runtime')
const VBS_NAME = 'u32-local-server-hidden.vbs'
const OPEN_VBS_NAME = 'u32-local-server-open.vbs'
const COPY_URL_VBS_NAME = 'u32-local-server-copy-url.vbs'

const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
const FILE_SHELL_KEY = 'HKCU\\Software\\Classes\\*\\shell\\U32Open'
const DIR_SHELL_KEY = 'HKCU\\Software\\Classes\\Directory\\shell\\U32Open'
const DIR_BG_SHELL_KEY = 'HKCU\\Software\\Classes\\Directory\\Background\\shell\\U32Open'
const FILE_COPY_URL_KEY = 'HKCU\\Software\\Classes\\*\\shell\\U32CopyUrl'
const DIR_COPY_URL_KEY = 'HKCU\\Software\\Classes\\Directory\\shell\\U32CopyUrl'
const DIR_BG_COPY_URL_KEY = 'HKCU\\Software\\Classes\\Directory\\Background\\shell\\U32CopyUrl'

function getEntryPath() {
  return path.join(PROJECT_DIR, 'src', 'index.js')
}

// 注册时解析绝对 node 路径，避免开机环境 PATH 不含 node/npx 导致自启失败
function getNodePath() {
  return process.execPath
}

// 命令行启动前缀："node" + "src/index.js"，返回裸路径（不含引号）。
// VBS 模板里用 Chr(34) 包引号——VBS 字符串字面量两端的 " 是定界符不进内容，
// 若在这里用 '"' + p + '"' 或 JSON.stringify，引号会被吃掉（后者还会把 \ 双写），
// nodeCmd 变成无引号的 `C:\Program Files\nodejs\node.exe ...`，ws.Run 按 `C:\Program` 找文件报 0x80070002。
// 2.0.1/2.0.2 两次修复都栽在这里：改完没有端到端实跑 VBS 验证
function getLaunchPrefix() {
  return { node: getNodePath(), entry: getEntryPath() }
}

// VBS 字符串字面量里的引号：Chr(34)。供模板拼接，node/entry 这类含空格的路径必须包起来
const VBS_Q = 'Chr(34)'

// 路径嵌入 VBS 字符串字面量：内部 " 转义为 ""（VBS 规则）；外层由调用处用 VBS_Q 包
const vbsStr = (s) => String(s).replace(/"/g, '""')

// 拼接 VBS 表达式：Chr(34) & "path" & Chr(34) & " " & Chr(34) & "entry" & Chr(34)
function vbsLaunchPrefix() {
  const { node, entry } = getLaunchPrefix()
  return `${VBS_Q} & "${vbsStr(node)}" & ${VBS_Q} & " " & ${VBS_Q} & "${vbsStr(entry)}" & ${VBS_Q}`
}

function getVbsPath() {
  return path.join(RUNTIME_DIR, VBS_NAME)
}

function getVbsContent() {
  return `Set ws = CreateObject("Wscript.Shell")
Dim nodeCmd
nodeCmd = ${vbsLaunchPrefix()} & " start"
ws.Run nodeCmd, 0, False
`
}

function getOpenVbsPath() {
  return path.join(RUNTIME_DIR, OPEN_VBS_NAME)
}

function getOpenVbsContent() {
  return `On Error Resume Next
Set ws = CreateObject("Wscript.Shell")
If WScript.Arguments.Count = 0 Then
  ws.Popup "No arguments provided", 3, "u32-ls Error", 16
  WScript.Quit 1
End If
Dim nodeCmd
nodeCmd = ${vbsLaunchPrefix()} & " open " & Chr(34) & WScript.Arguments(0) & Chr(34)
ws.Run nodeCmd, 0, False
If Err.Number <> 0 Then
  ws.Popup "Error " & Err.Number & ": " & Err.Description & vbCrLf & "Command: " & nodeCmd, 5, "u32-ls Error", 16
End If
`
}

function getCopyUrlVbsPath() {
  return path.join(RUNTIME_DIR, COPY_URL_VBS_NAME)
}

function getCopyUrlVbsContent() {
  return `On Error Resume Next
Set ws = CreateObject("Wscript.Shell")
If WScript.Arguments.Count = 0 Then
  ws.Popup "No arguments provided", 3, "u32-ls Error", 16
  WScript.Quit 1
End If
Dim nodeCmd
nodeCmd = ${vbsLaunchPrefix()} & " copy-url " & Chr(34) & WScript.Arguments(0) & Chr(34)
ws.Run nodeCmd, 0, True
If Err.Number <> 0 Then
  ws.Popup "Error " & Err.Number & ": " & Err.Description & vbCrLf & "Command: " & nodeCmd, 5, "u32-ls Error", 16
End If
`
}

function winRegister() {
  process.stdout.write('[CMD-SERVICE] Starting Windows service registration...\n')
  fs.mkdirSync(RUNTIME_DIR, { recursive: true })
  const vbsPath = getVbsPath()
  process.stdout.write(`[CMD-SERVICE] Creating VBS script: ${vbsPath}\n`)
  // wscript 按 ANSI（GBK）读取 .vbs，UTF-8 写入的中文路径会乱码导致自启失效；
  // UTF-16LE + BOM 是 wscript 明确支持的 Unicode 形式
  fs.writeFileSync(vbsPath, '\ufeff' + getVbsContent(), 'utf16le')

  const openVbsPath = getOpenVbsPath()
  process.stdout.write(`[CMD-SERVICE] Creating open VBS script: ${openVbsPath}\n`)
  fs.writeFileSync(openVbsPath, '\ufeff' + getOpenVbsContent(), 'utf16le')

  const copyUrlVbsPath = getCopyUrlVbsPath()
  process.stdout.write(`[CMD-SERVICE] Creating copy-url VBS script: ${copyUrlVbsPath}\n`)
  fs.writeFileSync(copyUrlVbsPath, '\ufeff' + getCopyUrlVbsContent(), 'utf16le')

  process.stdout.write(`[CMD-SERVICE] Registering autostart in registry: ${RUN_KEY}\n`)
  execSync(`reg add "${RUN_KEY}" /v ${RUN_VALUE} /t REG_SZ /d "wscript \\"${vbsPath}\\"" /f`)

  process.stdout.write(`[CMD-SERVICE] Registering file context menu: ${FILE_SHELL_KEY}\n`)
  execSync(`reg add "${FILE_SHELL_KEY}" /ve /d "通过浏览器打开(&W)" /f`)
  execSync(`reg add "${FILE_SHELL_KEY}\\command" /ve /d "wscript \\"${openVbsPath}\\" %1" /f`)

  process.stdout.write(`[CMD-SERVICE] Registering directory context menu: ${DIR_SHELL_KEY}\n`)
  execSync(`reg add "${DIR_SHELL_KEY}" /ve /d "通过浏览器打开(&W)" /f`)
  execSync(`reg add "${DIR_SHELL_KEY}\\command" /ve /d "wscript \\"${openVbsPath}\\" %V" /f`)

  process.stdout.write(`[CMD-SERVICE] Registering directory background context menu: ${DIR_BG_SHELL_KEY}\n`)
  execSync(`reg add "${DIR_BG_SHELL_KEY}" /ve /d "通过浏览器打开(&W)" /f`)
  execSync(`reg add "${DIR_BG_SHELL_KEY}\\command" /ve /d "wscript \\"${openVbsPath}\\" %V" /f`)

  process.stdout.write(`[CMD-SERVICE] Registering file copy-url menu: ${FILE_COPY_URL_KEY}\n`)
  execSync(`reg add "${FILE_COPY_URL_KEY}" /ve /d "复制本地服务地址(&X)" /f`)
  execSync(`reg add "${FILE_COPY_URL_KEY}\\command" /ve /d "wscript \\"${copyUrlVbsPath}\\" %1" /f`)

  process.stdout.write(`[CMD-SERVICE] Registering directory copy-url menu: ${DIR_COPY_URL_KEY}\n`)
  execSync(`reg add "${DIR_COPY_URL_KEY}" /ve /d "复制本地服务地址(&X)" /f`)
  execSync(`reg add "${DIR_COPY_URL_KEY}\\command" /ve /d "wscript \\"${copyUrlVbsPath}\\" %V" /f`)

  process.stdout.write(`[CMD-SERVICE] Registering directory background copy-url menu: ${DIR_BG_COPY_URL_KEY}\n`)
  execSync(`reg add "${DIR_BG_COPY_URL_KEY}" /ve /d "复制本地服务地址(&X)" /f`)
  execSync(`reg add "${DIR_BG_COPY_URL_KEY}\\command" /ve /d "wscript \\"${copyUrlVbsPath}\\" %V" /f`)

  process.stdout.write('[CMD-SERVICE] Windows service registered successfully (autostart + context menu)\n')
}

function winUnregister() {
  process.stdout.write('[CMD-SERVICE] Starting Windows service unregistration...\n')
  process.stdout.write(`[CMD-SERVICE] Removing autostart from registry: ${RUN_KEY}\n`)
  try { execSync(`reg delete "${RUN_KEY}" /v ${RUN_VALUE} /f`) } catch {}
  process.stdout.write(`[CMD-SERVICE] Removing file context menu: ${FILE_SHELL_KEY}\n`)
  try { execSync(`reg delete "${FILE_SHELL_KEY}" /f`) } catch {}
  process.stdout.write(`[CMD-SERVICE] Removing directory context menu: ${DIR_SHELL_KEY}\n`)
  try { execSync(`reg delete "${DIR_SHELL_KEY}" /f`) } catch {}
  process.stdout.write(`[CMD-SERVICE] Removing directory background context menu: ${DIR_BG_SHELL_KEY}\n`)
  try { execSync(`reg delete "${DIR_BG_SHELL_KEY}" /f`) } catch {}
  process.stdout.write(`[CMD-SERVICE] Removing file copy-url menu: ${FILE_COPY_URL_KEY}\n`)
  try { execSync(`reg delete "${FILE_COPY_URL_KEY}" /f`) } catch {}
  process.stdout.write(`[CMD-SERVICE] Removing directory copy-url menu: ${DIR_COPY_URL_KEY}\n`)
  try { execSync(`reg delete "${DIR_COPY_URL_KEY}" /f`) } catch {}
  process.stdout.write(`[CMD-SERVICE] Removing directory background copy-url menu: ${DIR_BG_COPY_URL_KEY}\n`)
  try { execSync(`reg delete "${DIR_BG_COPY_URL_KEY}" /f`) } catch {}

  const vbsPath = getVbsPath()
  if (fs.existsSync(vbsPath)) {
    process.stdout.write(`[CMD-SERVICE] Removing VBS script: ${vbsPath}\n`)
    fs.unlinkSync(vbsPath)
  }

  const openVbsPath = getOpenVbsPath()
  if (fs.existsSync(openVbsPath)) {
    process.stdout.write(`[CMD-SERVICE] Removing open VBS script: ${openVbsPath}\n`)
    fs.unlinkSync(openVbsPath)
  }

  const copyUrlVbsPath = getCopyUrlVbsPath()
  if (fs.existsSync(copyUrlVbsPath)) {
    process.stdout.write(`[CMD-SERVICE] Removing copy-url VBS script: ${copyUrlVbsPath}\n`)
    fs.unlinkSync(copyUrlVbsPath)
  }

  // 兜底清理旧位置（包目录 runtime/）：旧版 register 写在那里，npm 升级可能已带走部分文件，删不到不报错
  for (const name of [VBS_NAME, OPEN_VBS_NAME, COPY_URL_VBS_NAME]) {
    const legacy = path.join(LEGACY_RUNTIME_DIR, name)
    try {
      if (fs.existsSync(legacy)) {
        process.stdout.write(`[CMD-SERVICE] Removing legacy VBS script: ${legacy}\n`)
        fs.unlinkSync(legacy)
      }
    } catch (err) {
      process.stdout.write(`[CMD-SERVICE] Skip legacy VBS ${legacy}: ${err.message}\n`)
    }
  }

  process.stdout.write('[CMD-SERVICE] Windows service unregistered successfully\n')
  process.stdout.write('[CMD-SERVICE] Note: running server (if any) is not stopped; use "u32-ls stop" to stop it.\n')
}

// ---- 注册状态探测（只读；缓存由 service-status.js 统一做）----
// Run 键下的值名：winRegister / winUnregister 写删它，detect 查它，只在这一处定义
const RUN_VALUE = 'U32LocalServer'

function regQuery(key) {
  try {
    return execFileSync('reg', ['query', key], {
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    // 键不存在与被安全策略拦截都走这里：无法区分，交由调用方按"未注册"展示
    return null
  }
}

function detect() {
  const runOut = regQuery(RUN_KEY)
  const menuOut = regQuery(FILE_SHELL_KEY)
  return {
    platform: 'win32',
    autostart: runOut ? new RegExp('\\b' + RUN_VALUE + '\\b').test(runOut) : false,
    contextMenu: !!menuOut,
    // 探测本身失败（reg.exe 不可用或被拦截）时置 true，前端可提示"状态未知"
    degraded: runOut === null && menuOut === null,
  }
}

module.exports = { register: winRegister, unregister: winUnregister, detect }
