/* 极简内存限流：按 IP 统计窗口内请求数，超限返回 429。
   单实例部署够用；多实例部署需要换成共享存储。 */

export function rateLimit({ windowMs = 60_000, max = 120, message = '请求过于频繁，请稍后再试。' } = {}) {
  const hits = new Map()

  return (req, res, next) => {
    const now = Date.now()
    const key = req.ip || req.socket?.remoteAddress || 'unknown'
    const entry = hits.get(key)

    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs })
    } else {
      entry.count += 1
      if (entry.count > max) {
        res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)))
        return res.status(429).json({ success: false, error: message })
      }
    }

    if (hits.size > 2000) {
      for (const [id, value] of hits) {
        if (value.resetAt <= now) hits.delete(id)
      }
    }

    next()
  }
}
