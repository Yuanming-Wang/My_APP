/* 首页主视觉预载：只在首页路由注入。
   阅读器 / 分享页不下载 hero-album.webp（约 92KB），避免抢占书页封面的带宽。
   独立文件而非内联脚本：Express 的 CSP 只允许 'self' 脚本。 */
;(function () {
  var hash = window.location.hash
  if (hash && hash !== '#' && hash !== '#/') return
  var link = document.createElement('link')
  link.rel = 'preload'
  link.as = 'image'
  link.href = '/demo/hero-album.webp'
  link.fetchPriority = 'high'
  document.head.appendChild(link)

  var cover = document.createElement('link')
  cover.rel = 'preload'
  cover.as = 'image'
  cover.href = '/demo/sample-cover.webp'
  document.head.appendChild(cover)
})()
