/* 旧时光 Service Worker
   - 页面导航：网络优先，断网回退到缓存的首页外壳
   - 带哈希的构建产物：缓存优先（文件名变了才会重新拉）
   - 图标 / manifest：缓存优先 + 后台更新
   - 照片 / 录音（/uploads、/functions/v1/app/api/media）：缓存优先，断网回退到缓存。
     缓存里只有「最近读过的两本书」，由页面打开书时发消息指定；其余地址照常走网络。
   - /api、/functions 下的其余接口：永远走网络，不缓存用户数据 */
const VERSION = 'oldtime-v9'
const MEDIA = 'oldtime-media-v1'
const MANIFEST = '/__offline_manifest__'
const KEEP_BOOKS = 2
const PIN = 'oldtime:pin-book'
const PIN_DONE = 'oldtime:pin-done'
const SHELL = [
  '/',
  '/index.html',
  '/manifest.json',
  '/favicon.svg',
  '/icons/icon-180.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION && key !== MEDIA).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

function isMedia(url) {
  return url.pathname.startsWith('/uploads/') || url.pathname.startsWith('/functions/v1/app/api/media/')
}

function isBypassed(url) {
  return (url.pathname.startsWith('/api/') || url.pathname.startsWith('/functions/')) && !isMedia(url)
}

async function readManifest() {
  try {
    const cache = await caches.open(MEDIA)
    const cached = await cache.match(MANIFEST)
    const data = cached ? await cached.json() : null
    if (data && Array.isArray(data.books)) return data
  } catch {
    // 清单读不出来就当作没有
  }
  return { books: [] }
}

async function writeManifest(manifest) {
  const cache = await caches.open(MEDIA)
  await cache.put(MANIFEST, new Response(JSON.stringify(manifest), { headers: { 'content-type': 'application/json' } }))
}

async function cacheMedia(cache, url) {
  if (await cache.match(url)) return true
  // 先不跟随跳转探一下：Sites 的媒体地址会 302 到签名地址，签名地址跨域时拿不到状态码，
  // 所以用手动跳转区分「有文件（302）」和「没有（404 / 409）」
  const probe = await fetch(url, { redirect: 'manual' })
  if (probe.type !== 'opaqueredirect' && !probe.ok) return false
  const response = await fetch(url, { mode: 'no-cors', cache: 'no-cache' })
  if (!response.ok && response.type !== 'opaque') return false
  await cache.put(url, response)
  return true
}

async function pinBook(bookId, urls) {
  const cache = await caches.open(MEDIA)
  const wanted = urls.filter((value) => {
    try {
      const url = new URL(value)
      return url.origin === self.location.origin && isMedia(url)
    } catch {
      return false
    }
  })
  if (wanted.length === 0) return 0

  const results = await Promise.all(wanted.map((url) => cacheMedia(cache, url).catch(() => false)))
  const cached = results.filter(Boolean).length

  // 这本书排到最前面；超过保留本数的旧书，把它们的地址从缓存里删掉
  const manifest = await readManifest()
  const books = [{ bookId, urls: wanted, at: Date.now() }, ...manifest.books.filter((book) => book.bookId !== bookId)]
  const kept = books.slice(0, KEEP_BOOKS)
  const keep = new Set(kept.flatMap((book) => book.urls))
  for (const book of books.slice(KEEP_BOOKS)) {
    for (const url of book.urls) if (!keep.has(url)) await cache.delete(url)
  }
  await writeManifest({ books: kept })
  return cached
}

self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== PIN || !Array.isArray(data.urls)) return
  const reply = (cached) => event.ports[0]?.postMessage({ type: PIN_DONE, bookId: data.bookId, cached })
  event.waitUntil(pinBook(data.bookId, data.urls).then(reply, () => reply(0)))
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // 分享卡片页（/…/s/<token>）：在线时照常走网络；断网时拿缓存的首页外壳顶上，
  // 页面会把地址换算成 #/share/<token>，从本机副本打开。卡片 HTML 不进外壳缓存。
  if (request.mode === 'navigate' && /\/s\/[A-Za-z0-9_-]{8,64}\/?$/.test(url.pathname)) {
    event.respondWith(
      fetch(request).catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/'))),
    )
    return
  }

  if (isBypassed(url)) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          // 只缓存正常的 HTML 外壳：登录跳转页、网关错误页不能污染离线缓存
          const type = response.headers.get('content-type') || ''
          if (response.ok && type.includes('text/html')) {
            const copy = response.clone()
            caches.open(VERSION).then((cache) => cache.put('/index.html', copy))
          }
          return response
        })
        .catch(() => caches.match('/index.html').then((cached) => cached || caches.match('/'))),
    )
    return
  }

  if (isMedia(url)) {
    event.respondWith(
      caches.open(MEDIA).then(async (cache) => {
        // 带 Range 的请求（录音拖动进度）先走网络，断网才回退到缓存里的整份文件
        const cached = request.headers.has('range') ? undefined : await cache.match(request)
        if (cached) return cached
        try {
          return await fetch(request)
        } catch (error) {
          const fallback = await cache.match(request)
          if (fallback) return fallback
          throw error
        }
      }),
    )
    return
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone()
              caches.open(VERSION).then((cache) => cache.put(request, copy))
            }
            return response
          }),
      ),
    )
    return
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(VERSION).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => cached)
      return cached || network
    }),
  )
})
