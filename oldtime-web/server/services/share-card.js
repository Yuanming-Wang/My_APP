/* 分享卡片页：按分享 token 出一张带书名、封面和篇数的静态 HTML。
 *
 * 微信、短信、邮件里的链接卡片是爬虫抓的：它不跑 JS，也拿不到 #/share/xxx 这种哈希路由。
 * 所以分享链接走真实路径 /api/s/<token>，由这里出卡片页：
 * 爬虫读到标题和图，真人浏览器 0 秒跳到阅读器。
 *
 * 语义与 sites-function/routes.mjs 的 shareCard 一致（两边各有一份，改动要同步）。
 */

import { getBookByShare } from './books.js'

const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{8,64}$/

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
}

function absoluteImage(value, origin) {
  if (!value) return ''
  try {
    const parsed = new URL(value, origin)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : ''
  } catch {
    return ''
  }
}

// 微信的链接卡片对图片格式很挑：JPG / PNG 最稳，WebP 不一定显示得出来。
// 云端的缩略图是浏览器生成的 JPEG（?variant=thumb），可以直接用；本地上传的缩略图是 WebP，就退回原图。
function isCardSafeImage(value) {
  return /\.(jpe?g|png)(\?|$)/i.test(value) || /[?&]variant=thumb\b/.test(value)
}

function pickCardImage(pages, cover, origin) {
  const coverPage = pages.find((page) => page.image_url && page.image_url === cover)
  const candidates = [coverPage?.thumbnail_url, pages[0]?.thumbnail_url, cover, pages[0]?.image_url]
  const picked = candidates.find((value) => value && isCardSafeImage(value)) || candidates.find(Boolean) || ''
  return absoluteImage(picked, origin)
}

function shareCardHtml({ title, description, image, target, redirect }) {
  const safeTitle = escapeHtml(title)
  const safeDescription = escapeHtml(description)
  const safeImage = image ? escapeHtml(image) : ''
  const safeTarget = escapeHtml(target)
  const imageMeta = safeImage
    ? `<meta property="og:image" content="${safeImage}">\n<meta name="twitter:image" content="${safeImage}">\n`
    : ''
  const imageTag = safeImage ? `<img src="${safeImage}" alt="" width="600" height="600">\n` : ''
  // 不用内联脚本跳转（生产环境的 CSP 禁止内联脚本），meta refresh 不需要 JS
  const refresh = redirect ? `<meta http-equiv="refresh" content="0; url=${safeTarget}">\n` : ''
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${refresh}<title>${safeTitle} · 旧时光</title>
<meta name="description" content="${safeDescription}">
<meta property="og:type" content="article">
<meta property="og:title" content="${safeTitle}">
<meta property="og:description" content="${safeDescription}">
${imageMeta}<link rel="canonical" href="${safeTarget}">
<style>
  body { margin: 0; background: #F7F3EA; color: #2B241B; font: 17px/1.7 system-ui, "PingFang SC", "Microsoft YaHei", sans-serif; }
  main { max-width: 32rem; margin: 0 auto; padding: 3rem 1.5rem; text-align: center; }
  img { display: block; width: 100%; max-width: 20rem; margin: 0 auto; aspect-ratio: 1; object-fit: cover; border-radius: 12px; }
  h1 { margin: 1.5rem 0 .5rem; font: 600 28px/1.3 "Songti SC", "Noto Serif SC", serif; }
  p { margin: 0 0 2rem; color: #6B6154; }
  a { display: inline-block; padding: 14px 28px; border-radius: 14px; background: #2B241B; color: #F7F3EA; text-decoration: none; }
</style>
</head>
<body>
<main>
${imageTag}<h1>${safeTitle}</h1>
<p>${safeDescription}</p>
<a href="${safeTarget}">打开纪念册</a>
</main>
</body>
</html>`
}

function missing(origin) {
  return {
    status: 404,
    html: shareCardHtml({
      title: '这个链接已经打不开了',
      description: '链接可能没有复制完整，或者这本纪念册已经收回。请让家人重新发一次。',
      image: '',
      target: origin,
      redirect: false,
    }),
  }
}

export function renderShareCard(db, slug, origin) {
  if (!SHARE_TOKEN_RE.test(slug)) return missing(origin)
  const book = getBookByShare(db, slug)
  if (!book) return missing(origin)

  const pages = Array.isArray(book.pages) ? book.pages : []
  // 卡片图优先用 400×400 的缩略图（微信卡片是方图，文件小、加载快），格式不稳时退回原图
  const image = pickCardImage(pages, book.cover_image_url, origin)
  return {
    status: 200,
    html: shareCardHtml({
      title: String(book.title || '').trim() || '值得珍藏的一天',
      description: `共 ${pages.length} 篇回忆，点开就能翻阅。`,
      image,
      target: `${origin}/#/share/${encodeURIComponent(slug)}`,
      redirect: true,
    }),
  }
}
