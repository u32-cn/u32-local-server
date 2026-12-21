// 页面一次性 token 存储：/access-dialog 与 /source-allow 共用的「服务端签发、单次核销」令牌池。
// 规则与两页原实现逐字一致：token = 32 字节 hex；10 分钟过期；池上限 32（超出删最旧）；
// 每次签发先清过期条目；核销即删除（单次消费语义）。token 只内嵌页面 HTML，不提供领取接口。

const crypto = require('crypto')

const TOKEN_TTL_MS = 10 * 60 * 1000
// token 池上限：防御性的小内存护栏，正常使用远远用不到
const TOKEN_MAX = 32

function createTokenStore() {
  // { token: expiresAt }
  const tokens = new Map()

  function issueToken() {
    const now = Date.now()
    // 清过期
    for (const [t, exp] of tokens) {
      if (exp < now) tokens.delete(t)
    }
    while (tokens.size >= TOKEN_MAX) {
      tokens.delete(tokens.keys().next().value)
    }
    const token = crypto.randomBytes(32).toString('hex')
    tokens.set(token, now + TOKEN_TTL_MS)
    return token
  }

  function consumeToken(token) {
    if (!token || typeof token !== 'string') return false
    const exp = tokens.get(token)
    if (!exp || exp < Date.now()) return false
    tokens.delete(token)
    return true
  }

  // 只读校验：token 是否存在且未过期，不删除（/access-dialog/api/ls 用）
  function peekToken(token) {
    if (!token || typeof token !== 'string') return false
    const exp = tokens.get(token)
    return Boolean(exp && exp >= Date.now())
  }

  return { issueToken, consumeToken, peekToken }
}

module.exports = { createTokenStore }
