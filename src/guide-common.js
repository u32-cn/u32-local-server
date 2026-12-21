// 三个引导页（/access-guide、/source-guide、/picker-guide）共享的内联 CSS 与客户端脚本片段。
// 只收逐字相同的公共部分（三页 <style> 的连续公共块），页专属样式/脚本留在各页文件里；
// 页面 HTML 输出保持逐字节不变。serveGuide 统一三页的 GET/405/no-store 响应结构。

const logger = require('./logger')

// 公共 CSS 头块：标题/简介/卡片头（三页逐字一致；picker 在其后插 .mode-tag）
const GUIDE_HEAD_CSS = `  .main h1 { margin: 0 0 10px; font-size: 19px; font-weight: 500; letter-spacing: -.01em; }
  .intro { margin: 0 0 18px; font-size: 13.5px; line-height: 1.7; color: var(--dim); }
  .intro a { color: var(--blue); }
  .mode-card { margin-bottom: 14px; }
  .card-head { padding: 14px 18px; }
  .card-head .no {
    width: 26px; height: 26px; flex-shrink: 0; border-radius: 8px; background: var(--blue-soft);
    display: flex; align-items: center; justify-content: center;
    font-family: var(--mono); font-size: 12px; color: var(--blue);
  }
  .card-title { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; }
  .card-title h2 { margin: 0; font-size: 15px; font-weight: 500; }`

// 公共 CSS 中块：试用按钮/卡体/描述（三页逐字一致）
const GUIDE_MID_CSS = `  .try { flex-shrink: 0; }
  .card-body { padding: 0 18px 16px; }
  .desc { margin: 12px 0; font-size: 12.5px; line-height: 1.6; color: var(--dim); }`

// 公共 CSS 尾块：代码块骨架与结果区标题（access/picker 逐字一致；source 的 .code 多一行
// white-space: pre-wrap，故只用 HEAD/MID，.code 与 .result 区自带）
const GUIDE_TAIL_CSS = `  .code {
    margin: 0; padding: 14px 16px; background: #FAFAFC; border: 1px solid var(--line);
    border-radius: var(--radius-sm); overflow-x: auto;
    font-family: var(--mono); font-size: 12px; line-height: 1.7; color: #2C2C33;
  }
  .result { margin-top: 12px; }
  .result-h { margin-bottom: 6px; font-size: 12px; font-weight: 500; color: var(--green); }`

// 客户端脚本片段：轮询结果框展示（/access-guide 与 /source-guide 逐字一致；picker 无此函数）
const SHOW_RESULT_JS = `  function showResult(text) {
    var box = document.querySelector('[data-result]')
    if (!box) return
    box.hidden = false
    box.querySelector('code').textContent = text
  }`

// 引导页统一响应：非 GET 405；GET 返回 no-store 的 SSR HTML。debugMsg 含方括号标签，extraHeaders 可省略
function serveGuide(req, res, debugMsg, pageHtml, extraHeaders) {
  if (req.method !== 'GET') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' })
    return res.end('Method Not Allowed')
  }
  logger.debug(debugMsg + '\n')
  res.writeHead(200, Object.assign({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  }, extraHeaders))
  res.end(pageHtml)
}

module.exports = { GUIDE_HEAD_CSS, GUIDE_MID_CSS, GUIDE_TAIL_CSS, SHOW_RESULT_JS, serveGuide }
