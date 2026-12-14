import { API_BASE } from './config'

/** 分享 token：与服务端一致（Express services/share-card.js、sites-function/routes.mjs） */
export const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{8,64}$/

/**
 * 分享链接的路径：本地 /api/s/<token>，线上 /functions/v1/app/s/<token>。
 * 这是真实路径，微信、短信、邮件的爬虫能抓到书名和封面；真人打开会跳到阅读器。
 */
export function shareCardPath(slug: string, apiBase: string = API_BASE): string {
  // 云端函数挂在 /functions/v1/app 下面，卡片页是 /functions/v1/app/s/<token>，末尾的 /api 要去掉；
  // 本地 Express 的路由就是 /api/s/:slug，/api 得留着。
  const prefix = apiBase === '/api' ? apiBase : apiBase.replace(/\/api$/, '')
  return `${prefix}/s/${encodeURIComponent(slug)}`
}

export function shareCardUrl(slug: string, origin: string, apiBase: string = API_BASE): string {
  return `${origin}${shareCardPath(slug, apiBase)}`
}

/** 阅读器里的分享页地址（哈希路由），卡片页就是跳到这里 */
export function readerShareUrl(slug: string, origin: string): string {
  return `${origin}/#/share/${encodeURIComponent(slug)}`
}

/** 微信内置浏览器：没有系统分享面板，只能走右上角「···」菜单 */
export function isWeChat(userAgent: string): boolean {
  return /MicroMessenger/i.test(userAgent)
}

export function shareMessage(title: string): string {
  return `我把这本纪念册《${title}》做好了，点开就能翻阅。`
}

/**
 * 断网时打开卡片链接：Service Worker 会拿缓存里的首页外壳顶上，
 * 这时地址栏还停在 /…/s/<token>，把它换算成哈希路由，阅读器就能从本机副本打开。
 */
export function shareHashFromPath(pathname: string, hash: string): string | null {
  const match = pathname.match(/\/s\/([A-Za-z0-9_-]{8,64})\/?$/)
  if (!match || hash) return null
  return `#/share/${match[1]}`
}
