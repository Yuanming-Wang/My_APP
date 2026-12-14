/* 安全响应头。生产环境才启用 CSP（开发时 Vite 会注入内联脚本）。 */

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

export function securityHeaders({ enableCsp = false } = {}) {
  return (req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    res.setHeader('X-Frame-Options', 'SAMEORIGIN')
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()')
    if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
    if (enableCsp) res.setHeader('Content-Security-Policy', CSP)
    next()
  }
}
