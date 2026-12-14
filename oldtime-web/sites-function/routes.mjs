/* 旧时光 · Qoder Sites Edge Function 业务路由
 *
 * 语义对齐本地 Express + SQLite 实现（server/routes、server/services）。
 * 依赖注入（db / storage / BackendError）只为了本地测试；index.ts 保留 Deno.serve。
 * 这里不消费客户端传来的对象路径、owner 之外的身份或数据库凭据。
 */

import {
  MIN_PASSWORD,
  MAX_PASSWORD,
  SESSION_TTL_SECONDS,
  checkPassword,
  clearSessionCookie,
  hashPassword,
  newRecoveryCode,
  newSessionToken,
  normalizeAccount,
  normalizeRecoveryCode,
  readSessionToken,
  sessionCookie,
  sha256Hex,
  verifyPassword,
} from './auth.mjs'

const MEDIA_BASE = '/functions/v1/app/api/media'
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const MAX_BODY_BYTES = 64 * 1024
const MAX_TITLE = 50
const MAX_OWNER_NAME = 30
const MAX_STORY = 500
const MAX_CHAPTER_TITLE = 50
const MAX_PAGES = 12
const OWNER_STORAGE_MAX_BYTES = 2 * 1024 ** 3
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000
const CHAPTERS = ['第一章', '第二章', '第三章', '第四章', '第五章', '第六章']
const ALLOWED_SORTS = ['created_at', 'title', 'owner_name']
const TRASH_EPOCH = '1970-01-01T00:00:00.000Z'
const SEARCH_SCAN_LIMIT = 200
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{8,64}$/

const MIME = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
  audio: ['audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/x-wav', 'audio/aac'],
}

const EXT = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/mpeg': 'mp3',
  'audio/ogg': 'ogg',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/aac': 'aac',
}

class ApiError extends Error {
  constructor(status, message, details) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin',
      ...extraHeaders,
    },
  })
}

const ok = (data, status = 200, extraHeaders = {}) => jsonResponse({ success: true, data }, status, extraHeaders)

// ── 分享卡片页 ───────────────────────────────────────────
// 微信、短信、邮件里的链接卡片是爬虫抓的：它不跑 JS，也拿不到 #/share/xxx 这种哈希路由。
// 所以分享链接走真实路径 /s/<token>，由这里按书名、封面和篇数出一张静态 HTML：
// 爬虫读到标题和图，真人浏览器 0 秒跳到阅读器。

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
}

function requestOrigin(request, url) {
  const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || url.host).split(',')[0].trim()
  const proto = (request.headers.get('x-forwarded-proto') || url.protocol.replace(':', '')).split(',')[0].trim()
  return `${proto}://${host}`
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
  // 不用内联脚本跳转（Express 生产环境的 CSP 禁止内联脚本），meta refresh 不需要 JS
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

function htmlResponse(html, status = 200) {
  return new Response(html, {
    status,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'public, max-age=60',
      'x-content-type-options': 'nosniff',
    },
  })
}

function randomToken() {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function isOwnMediaUrl(value) {
  return typeof value === 'string' && value.startsWith('/') && !value.startsWith('//')
}

function sniffImage(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return true
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return true
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return true
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return true
  return false
}

export function application({ db, storage, BackendError }) {
  const dbFail = (error) => {
    throw new BackendError('database_unavailable', 503)
  }

  const rows = (result) => {
    if (result.error) dbFail(result.error)
    return result.data ?? []
  }

  async function readJson(request) {
    const type = request.headers.get('content-type') || ''
    if (!type.startsWith('application/json')) throw new ApiError(400, '请求格式不正确')
    const reader = request.body?.getReader()
    if (!reader) throw new ApiError(400, '请求内容为空')
    const chunks = []
    let size = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.length
        if (size > MAX_BODY_BYTES) {
          await reader.cancel()
          throw new ApiError(413, '请求内容太大，请减少后重试。')
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) {
      bytes.set(chunk, offset)
      offset += chunk.length
    }
    try {
      return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    } catch {
      throw new ApiError(400, '请求格式不正确')
    }
  }

  function anonymousOwner(request) {
    const header = (request.headers.get('x-owner-id') || '').trim()
    if (UUID_RE.test(header)) return header
    const cookie = request.headers.get('cookie') || ''
    const match = cookie.match(/(?:^|;\s*)oldtime_owner=([^;]+)/)
    const value = (match?.[1] || '').trim()
    return UUID_RE.test(value) ? value : ''
  }

  // 登录用户的身份来自服务端会话。查不到（没登录、会话过期、账号表还没建）一律按匿名处理，
  // 这样账号功能上线前后，现有的匿名书架都不受影响。
  async function sessionUser(request) {
    const token = readSessionToken(request)
    if (!token) return null
    try {
      const sessions = await db.from('sessions').select('user_id,expires_at').eq('token_hash', await sha256Hex(token)).limit(1)
      const session = sessions.error ? null : sessions.data?.[0]
      if (!session || !(Date.parse(session.expires_at) > Date.now())) return null
      const users = await db.from('accounts').select('*').eq('id', session.user_id).limit(1)
      return users.error ? null : users.data?.[0] ?? null
    } catch {
      return null
    }
  }

  async function requireOwner(request) {
    const user = await sessionUser(request)
    if (user) return `u:${user.id}`
    const owner = anonymousOwner(request)
    if (!owner) throw new ApiError(400, '缺少身份标识，请刷新页面后重试。')
    return owner
  }

  function parsePagination(url) {
    const pageRaw = Number(url.searchParams.get('page') ?? 1)
    const limitRaw = Number(url.searchParams.get('limit') ?? 20)
    const page = Number.isFinite(pageRaw) ? Math.max(1, Math.floor(pageRaw)) : 1
    const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, Math.floor(limitRaw))) : 20
    return { page, limit }
  }

  async function pagesByBook(bookIds) {
    const map = new Map()
    if (bookIds.length === 0) return map
    // 平台注入的数据库 SDK 没有 .in()：逐册查询（每页书量受分页上限约束）
    const results = await Promise.all(
      bookIds.map((bookId) =>
        db.from('pages').select('*').eq('book_id', bookId).order('page_index', { ascending: true }),
      ),
    )
    results.forEach((result, index) => {
      map.set(bookIds[index], rows(result))
    })
    return map
  }

  async function withPages(books) {
    const map = await pagesByBook(books.map((book) => book.id))
    return books.map((book) => ({ ...book, pages: map.get(book.id) ?? [] }))
  }

  async function loadOwnedBook(id, owner) {
    if (!UUID_RE.test(id)) return null
    const own = rows(await db.from('books').select('*').eq('id', id).eq('owner_id', owner).is('deleted_at', null).limit(1))
    if (own.length) return own[0]
    const legacy = rows(await db.from('books').select('*').eq('id', id).is('owner_id', null).is('deleted_at', null).limit(1))
    return legacy[0] ?? null
  }

  async function nextArchiveSerial() {
    const yearStart = `${new Date().getUTCFullYear()}-01-01T00:00:00.000Z`
    const result = await db.from('books').select('id', { count: 'exact' }).gte('created_at', yearStart).limit(1)
    if (result.error) dbFail(result.error)
    return (Number.isSafeInteger(result.count) ? result.count : 0) + 1
  }

  async function attachAssets(bookId, owner, urls) {
    const unique = [...new Set(urls.filter(Boolean))]
    if (unique.length === 0) return
    // 同上：SDK 不支持 .in()，按地址逐条绑定
    const results = await Promise.all(
      unique.map((url) => db.from('assets').update({ book_id: bookId }).eq('owner_id', owner).eq('url', url)),
    )
    for (const result of results) if (result.error) dbFail(result.error)
  }

  function validateBookInput(input) {
    const details = []
    const title = text(input?.title, MAX_TITLE + 1)
    const ownerName = text(input?.ownerName, MAX_OWNER_NAME + 1)
    const pages = Array.isArray(input?.pages) ? input.pages : []

    if (!title || title.length > MAX_TITLE) details.push(`title: 标题不能为空，且不超过 ${MAX_TITLE} 个字`)
    if (!ownerName || ownerName.length > MAX_OWNER_NAME) details.push(`ownerName: 请写下这本纪念册的名字，且不超过 ${MAX_OWNER_NAME} 个字`)
    if (pages.length === 0) details.push('pages: 至少需要一页内容')
    if (pages.length > MAX_PAGES) details.push(`pages: 最多 ${MAX_PAGES} 页`)

    const normalized = []
    pages.forEach((page, index) => {
      const imageUrl = page?.imageUrl
      if (!isOwnMediaUrl(imageUrl)) {
        details.push(`pages.${index}.imageUrl: 缺少有效的媒体地址`)
        return
      }
      const mediaType = page?.mediaType === 'video' ? 'video' : 'image'
      normalized.push({
        page_index: Number.isFinite(Number(page?.pageIndex)) ? Number(page.pageIndex) : index + 1,
        image_url: imageUrl,
        media_type: mediaType,
        thumbnail_url: isOwnMediaUrl(page?.thumbnailUrl) ? page.thumbnailUrl : '',
        audio_url: isOwnMediaUrl(page?.audioUrl) ? page.audioUrl : '',
        raw_story: text(page?.rawStory, MAX_STORY),
        chapter_title: text(page?.chapterTitle, MAX_CHAPTER_TITLE),
        polished_story: text(page?.polishedStory, 2000),
      })
    })

    if (details.length) throw new ApiError(400, '请求验证失败', details)

    return {
      title,
      ownerName,
      subtitle: text(input?.subtitle, 100),
      theme: text(input?.theme, 40) || 'years_gold',
      certificateText: text(input?.certificateText, 500),
      coverImageUrl: isOwnMediaUrl(input?.coverImageUrl) ? input.coverImageUrl : '',
      pages: normalized,
    }
  }

  async function createBook(owner, input) {
    const data = validateBookInput(input)
    const shareToken = randomToken()
    const cover = data.coverImageUrl || data.pages[0]?.image_url || ''
    const serial = await nextArchiveSerial()

    let book = null
    for (let attempt = 0; attempt < 3 && !book; attempt += 1) {
      const archiveNo = `OT-${new Date().getUTCFullYear()}-${String(serial + attempt).padStart(3, '0')}`
      const inserted = await db
        .from('books')
        .insert({
          owner_id: owner,
          title: data.title,
          subtitle: data.subtitle,
          theme: data.theme,
          cover_image_url: cover,
          archive_no: archiveNo,
          owner_name: data.ownerName,
          certificate_text: data.certificateText,
          share_slug: shareToken,
          share_token: shareToken,
        })
        .select('*')
      if (!inserted.error) {
        book = inserted.data?.[0] ?? null
        break
      }
      if (inserted.error.code !== '23505') dbFail(inserted.error)
    }
    if (!book) throw new ApiError(409, '编号生成冲突，请重试。')

    const pageRows = data.pages.map((page) => ({ ...page, book_id: book.id }))
    const insertedPages = await db.from('pages').insert(pageRows).select('*')
    if (insertedPages.error) {
      // 书已创建但页面写入失败：先删页面再删空书，避免留下半本
      await db.from('pages').delete().eq('book_id', book.id)
      await db.from('books').delete().eq('id', book.id)
      dbFail(insertedPages.error)
    }

    await attachAssets(book.id, owner, [
      cover,
      ...data.pages.flatMap((page) => [page.image_url, page.thumbnail_url, page.audio_url]),
    ])

    const pages = [...(insertedPages.data ?? [])].sort((a, b) => a.page_index - b.page_index)
    return { ...book, pages }
  }

  async function listBooks(owner, url, deleted) {
    const { page, limit } = parsePagination(url)
    const from = (page - 1) * limit
    const sort = url.searchParams.get('sort') || ''
    const order = url.searchParams.get('order') === 'asc' ? 'asc' : 'desc'
    const ownerName = (url.searchParams.get('owner') || '').trim().slice(0, 40)

    const column = deleted ? 'deleted_at' : ALLOWED_SORTS.includes(sort) ? sort : 'created_at'
    const base = () => {
      let query = db.from('books').select('*', { count: 'exact' }).eq('owner_id', owner)
      // SDK 不支持 .not()：deleted_at 非空等价于晚于纪元时间
      query = deleted ? query.gte('deleted_at', TRASH_EPOCH) : query.is('deleted_at', null)
      return query.order(column, { ascending: order === 'asc' }).order('id', { ascending: true })
    }

    let data
    let total
    if (ownerName) {
      // SDK 不支持 .like()：在有界集合上做包含匹配，再在内存分页
      const result = await base().range(0, SEARCH_SCAN_LIMIT - 1)
      if (result.error) dbFail(result.error)
      const matched = (result.data ?? []).filter((book) => String(book.owner_name ?? '').includes(ownerName))
      total = matched.length
      data = matched.slice(from, from + limit)
    } else {
      const result = await base().range(from, from + limit - 1)
      if (result.error) dbFail(result.error)
      data = result.data ?? []
      total = Number.isSafeInteger(result.count) ? result.count : data.length
    }
    const totalPages = Math.ceil(total / limit)
    const pagination = {
      page,
      limit,
      total,
      totalPages,
      hasNext: page * limit < total,
      hasPrev: page > 1,
    }

    const books = deleted ? data : await withPages(data)
    return { books, pagination }
  }

  async function updateBook(id, owner, input) {
    const book = await loadOwnedBook(id, owner)
    if (!book) throw new ApiError(404, '书籍不存在')
    const pages = (await withPages([book]))[0].pages

    const updates = {}
    const fields = [
      ['title', 'title', MAX_TITLE],
      ['subtitle', 'subtitle', 100],
      ['theme', 'theme', 40],
      ['coverImageUrl', 'cover_image_url', 0],
      ['certificateText', 'certificate_text', 500],
    ]
    for (const [camel, column, max] of fields) {
      if (input?.[camel] === undefined) continue
      if (camel === 'coverImageUrl') {
        updates[column] = String(input[camel] ?? '')
        continue
      }
      const value = text(input[camel], max + 1)
      if (max > 0 && value.length > max) throw new ApiError(400, '请求验证失败', [`${camel}: 超过 ${max} 个字`])
      updates[column] = value
    }

    const pageUpdates = Array.isArray(input?.pages) ? input.pages : null
    if (Object.keys(updates).length === 0 && !pageUpdates) throw new ApiError(400, '没有可更新的字段')

    const cover = updates.cover_image_url
    if (
      cover !== undefined &&
      cover !== book.cover_image_url &&
      !pages.some((page) => cover && (cover === page.thumbnail_url || (page.media_type !== 'video' && cover === page.image_url)))
    ) {
      throw new ApiError(400, '请使用本册内页的照片或视频封面')
    }

    if (Object.keys(updates).length > 0) {
      updates.updated_at = new Date().toISOString()
      const result = await db.from('books').update(updates).eq('id', id)
      if (result.error) dbFail(result.error)
    }

    if (pageUpdates) {
      if (pageUpdates.length === 0) throw new ApiError(400, '请求验证失败', ['pages: 至少需要一页内容'])
      for (const page of pageUpdates) {
        if (!UUID_RE.test(String(page?.id ?? ''))) throw new ApiError(400, '书页不存在')
        const patch = {}
        if (page.chapterTitle !== undefined) patch.chapter_title = text(page.chapterTitle, MAX_CHAPTER_TITLE + 1)
        if (page.story !== undefined) {
          const story = text(page.story, MAX_STORY + 1)
          if (story.length > MAX_STORY) throw new ApiError(400, '请求验证失败', [`story: 不超过 ${MAX_STORY} 个字`])
          patch.raw_story = story
          patch.polished_story = story
        }
        if (Object.keys(patch).length === 0) continue
        const result = await db.from('pages').update(patch).eq('id', page.id).eq('book_id', id).select('id')
        if (result.error) dbFail(result.error)
        if (!result.data || result.data.length === 0) throw new ApiError(400, '书页不存在')
      }
    }

    const refreshed = rows(await db.from('books').select('*').eq('id', id).limit(1))[0]
    return (await withPages([refreshed]))[0]
  }

  async function verifyObject(objectPath, allowed) {
    let response
    try {
      response = await storage.download(objectPath)
    } catch (error) {
      if (error?.code === 'storage_object_not_found') throw new ApiError(409, '文件还没有上传完成，请重试。')
      throw error
    }

    if (!response.ok || !response.body) {
      await response.body?.cancel().catch(() => {})
      if (response.status === 404) throw new ApiError(409, '文件还没有上传完成，请重试。')
      throw new ApiError(503, '存储暂时不可用，请稍后再试。')
    }

    const reader = response.body.getReader()
    const chunks = []
    let size = 0
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      void reader.cancel().catch(() => {})
    }, 20000)
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (timedOut) throw new ApiError(503, '存储暂时不可用，请稍后再试。')
        if (done) break
        size += value.byteLength
        if (size > MAX_UPLOAD_BYTES) throw new ApiError(413, '文件不能超过 10 MB。')
        chunks.push(value)
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(503, '存储暂时不可用，请稍后再试。')
    } finally {
      clearTimeout(timer)
      await reader.cancel().catch(() => {})
      reader.releaseLock()
    }

    if (size === 0) throw new ApiError(422, '文件内容为空，请重新上传。')

    const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
    const bytes = new Uint8Array(chunks[0] ?? [])
    if (allowed === MIME.image) {
      if (!sniffImage(bytes)) throw new ApiError(422, '这不是有效的图片文件。')
      return size
    }
    if (contentType && !allowed.includes(contentType) && contentType !== 'application/octet-stream') {
      throw new ApiError(422, '文件格式与声明的不一致。')
    }
    return size
  }

  async function createUploadIntent(owner, body) {
    const kind = body?.kind
    if (!['image', 'video', 'audio'].includes(kind)) throw new ApiError(400, '不支持的文件类型。')

    const mimeType = String(body?.mimeType || '').toLowerCase()
    if (!MIME[kind].includes(mimeType)) throw new ApiError(400, '不支持的文件格式。')

    const size = Number(body?.size)
    if (!Number.isFinite(size) || size <= 0) throw new ApiError(400, '文件大小不正确。')
    if (size > MAX_UPLOAD_BYTES) throw new ApiError(413, '文件不能超过 10 MB。')

    // 匿名 owner 也能上传，必须有上限
    const used = rows(await db.from('assets').select('size').eq('owner_id', owner))
    const usedBytes = used.reduce((total, row) => total + (Number(row.size) || 0), 0)
    if (usedBytes + size > OWNER_STORAGE_MAX_BYTES) throw new ApiError(413, '存储空间不足，请稍后再试。')

    const id = crypto.randomUUID()
    const objectPath = `uploads/${id}.${EXT[mimeType] || 'bin'}`

    let thumbnailPath = null
    const thumb = body?.thumbnail
    if (kind === 'image' && thumb) {
      const thumbMime = String(thumb?.mimeType || '').toLowerCase()
      const thumbSize = Number(thumb?.size)
      if (!MIME.image.includes(thumbMime) || !Number.isFinite(thumbSize) || thumbSize <= 0 || thumbSize > MAX_UPLOAD_BYTES) {
        throw new ApiError(400, '缩略图格式或大小不正确。')
      }
      thumbnailPath = `uploads/${id}_thumb.${EXT[thumbMime] || 'jpg'}`
    }

    const url = `${MEDIA_BASE}/${id}`
    const thumbnailUrl = thumbnailPath ? `${MEDIA_BASE}/${id}?variant=thumb` : null

    const inserted = await db.from('assets').insert({
      id,
      owner_id: owner,
      kind,
      url,
      thumbnail_url: thumbnailUrl,
      object_path: objectPath,
      thumbnail_path: thumbnailPath,
      mime_type: mimeType,
      size,
      original_name: text(body?.originalName, 200) || null,
      status: 'pending',
    })
    if (inserted.error) dbFail(inserted.error)

    const signed = await storage.createSignedUploadUrl(objectPath, { upsert: false })
    let thumbnailUploadUrl = ''
    if (thumbnailPath) {
      const thumbSigned = await storage.createSignedUploadUrl(thumbnailPath, { upsert: false })
      thumbnailUploadUrl = thumbSigned?.signedUrl || ''
    }

    return ok(
      {
        id,
        url,
        thumbnailUrl: thumbnailUrl || '',
        uploadUrl: signed?.signedUrl || '',
        thumbnailUploadUrl,
      },
      201,
    )
  }

  async function completeUpload(owner, id) {
    if (!UUID_RE.test(id)) throw new ApiError(404, '上传记录不存在')
    const found = rows(await db.from('assets').select('*').eq('id', id).eq('owner_id', owner).limit(1))
    const asset = found[0]
    if (!asset) throw new ApiError(404, '上传记录不存在')

    if (asset.status !== 'ready') {
      const size = await verifyObject(asset.object_path, MIME[asset.kind] ?? MIME.image)
      if (asset.thumbnail_path) await verifyObject(asset.thumbnail_path, MIME.image)
      const updated = await db
        .from('assets')
        .update({ status: 'ready', size })
        .eq('id', id)
        .eq('owner_id', owner)
        .eq('status', 'pending')
      if (updated.error) dbFail(updated.error)
    }

    return ok({ id, url: asset.url, thumbnailUrl: asset.thumbnail_url || '', status: 'ready' })
  }

  async function mediaRedirect(id, variant) {
    if (!UUID_RE.test(id)) throw new ApiError(404, '媒体不存在')
    const found = rows(await db.from('assets').select('id,status,object_path,thumbnail_path').eq('id', id).limit(1))
    const asset = found[0]
    if (!asset) throw new ApiError(404, '媒体不存在')
    if (asset.status !== 'ready') throw new ApiError(409, '媒体还没有上传完成')

    const objectPath = variant === 'thumb' ? asset.thumbnail_path || asset.object_path : asset.object_path
    if (!objectPath) throw new ApiError(404, '媒体不存在')

    const signed = await storage.createSignedUrl(objectPath, 3600)
    return new Response(null, {
      status: 302,
      headers: {
        location: signed.signedUrl,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      },
    })
  }

  async function loadDraft(id) {
    if (!UUID_RE.test(id)) return null
    const drafts = rows(await db.from('drafts').select('*').eq('id', id).limit(1))
    return drafts[0] ?? null
  }

  async function draftPhotos(draftId) {
    return rows(await db.from('draft_photos').select('*').eq('draft_id', draftId).order('photo_index', { ascending: true }))
  }

  function isExpired(draft) {
    if (draft.status !== 'pending' || !draft.expires_at) return false
    const timestamp = Date.parse(draft.expires_at)
    return Number.isFinite(timestamp) && timestamp <= Date.now()
  }

  async function expireDraft(draft) {
    await db.from('drafts').update({ status: 'expired', updated_at: new Date().toISOString() }).eq('id', draft.id)
    return { ...draft, status: 'expired' }
  }

  async function usableDraft(id) {
    const draft = await loadDraft(id)
    if (!draft) throw new ApiError(404, '草稿不存在或已过期')
    if (draft.status === 'expired') throw new ApiError(410, '草稿已过期')
    if (isExpired(draft)) {
      await expireDraft(draft)
      throw new ApiError(410, '草稿已过期')
    }
    if (draft.status !== 'pending') throw new ApiError(409, '草稿已完成')
    return draft
  }

  async function createDraft(owner, body) {
    const ownerName = text(body?.ownerName, MAX_OWNER_NAME + 1)
    const photos = Array.isArray(body?.photos) ? body.photos : []
    const details = []
    if (!ownerName || ownerName.length > MAX_OWNER_NAME) details.push(`ownerName: 请写下这本纪念册的名字，且不超过 ${MAX_OWNER_NAME} 个字`)
    if (photos.length === 0) details.push('photos: 至少需要一张照片')
    if (photos.length > MAX_PAGES) details.push(`photos: 最多 ${MAX_PAGES} 张`)
    const normalized = []
    photos.forEach((photo, index) => {
      if (!isOwnMediaUrl(photo?.imageUrl)) {
        details.push(`photos.${index}.imageUrl: 缺少有效的媒体地址`)
        return
      }
      const story = text(photo?.story, MAX_STORY + 1)
      if (story.length > MAX_STORY) details.push(`photos.${index}.story: 不超过 ${MAX_STORY} 个字`)
      normalized.push({ photo_index: index, image_url: photo.imageUrl, story })
    })
    if (details.length) throw new ApiError(400, '请求验证失败', details)

    const draftId = crypto.randomUUID()
    const expiresAt = new Date(Date.now() + DRAFT_TTL_MS).toISOString()
    const inserted = await db
      .from('drafts')
      .insert({ id: draftId, owner_id: owner, owner_name: ownerName, status: 'pending', expires_at: expiresAt })
      .select('*')
    if (inserted.error) dbFail(inserted.error)
    const draft = inserted.data?.[0]
    if (!draft) throw new ApiError(503, '草稿创建失败，请重试。')

    const photoRows = normalized.map((photo) => ({ ...photo, draft_id: draftId }))
    const insertedPhotos = await db.from('draft_photos').insert(photoRows).select('*')
    if (insertedPhotos.error) {
      await db.from('draft_photos').delete().eq('draft_id', draftId)
      await db.from('drafts').delete().eq('id', draftId)
      dbFail(insertedPhotos.error)
    }

    return { ...draft, photos: [...(insertedPhotos.data ?? [])].sort((a, b) => a.photo_index - b.photo_index) }
  }

  async function getDraft(id) {
    const draft = await loadDraft(id)
    if (!draft) return null
    if (isExpired(draft)) {
      await expireDraft(draft)
      throw new ApiError(410, '草稿已过期')
    }
    return { ...draft, photos: await draftPhotos(draft.id) }
  }

  // base：动笔那一刻服务端上的文字。带上它就是「条件写入」——
  // 家人先一步存过（服务端文字已经不是 base）就拒绝，绝不悄悄盖掉别人刚写好的字；
  // 不带 base（用户明确拍板要覆盖）时照旧直接写入。
  async function updateDraftPhoto(draftId, photoId, storyInput, baseInput) {
    const draft = await usableDraft(draftId)
    if (!UUID_RE.test(photoId)) throw new ApiError(404, '照片不存在')

    const story = text(storyInput, MAX_STORY + 1)
    if (story.length > MAX_STORY) throw new ApiError(400, '请求验证失败', [`story: 不超过 ${MAX_STORY} 个字`])
    // 写入时一律 trim 过，所以基准也按 trim 后的样子比对
    const hasBase = typeof baseInput === 'string'
    const base = hasBase ? text(baseInput, MAX_STORY + 1) : ''

    const update = db
      .from('draft_photos')
      .update({ story, updated_at: new Date().toISOString() })
      .eq('id', photoId)
      .eq('draft_id', draft.id)
    const updated = await (hasBase ? update.eq('story', base) : update).select('*')
    if (updated.error) dbFail(updated.error)
    const photo = updated.data?.[0]
    if (!photo) {
      // 条件没命中：要么照片不存在，要么基准已经过期（家人先存过）
      if (hasBase) {
        const current = rows(await db.from('draft_photos').select('*').eq('id', photoId).eq('draft_id', draft.id).limit(1))[0]
        if (current) throw new ApiError(409, '这张照片的文字已被家人改过')
      }
      throw new ApiError(404, '照片不存在')
    }

    await db.from('drafts').update({ updated_at: new Date().toISOString() }).eq('id', draft.id)
    return photo
  }

  async function completeDraft(draftId) {
    const draft = await usableDraft(draftId)
    if (draft.status === 'completed') throw new ApiError(409, '草稿已完成')
    if (draft.status !== 'pending') throw new ApiError(409, '草稿状态不允许完成')

    const photos = await draftPhotos(draft.id)
    if (photos.length === 0) throw new ApiError(400, '草稿中没有照片')

    const pages = photos.map((photo, index) => {
      const story = photo.story || `这张照片留下了第 ${index + 1} 段旧时光。`
      return {
        pageIndex: index + 1,
        imageUrl: photo.image_url,
        mediaType: 'image',
        rawStory: story,
        chapterTitle: `${CHAPTERS[index] || `第${index + 1}章`} · 这一刻`,
        polishedStory: `${story} 这一天的笑声和心情，都被好好珍藏了下来。`,
      }
    })

    const book = await createBook(draft.owner_id, {
      // 书名就是这件事（「1998年春节，全家吃年夜饭」）
      title: String(draft.owner_name || '').trim().slice(0, MAX_TITLE) || '值得珍藏的一天',
      subtitle: '把那些值得想起的日子，珍藏成一本书',
      theme: 'years_gold',
      coverImageUrl: photos[0].image_url,
      ownerName: draft.owner_name,
      certificateText: '这本纪念册记录了一段珍贵旧时光。愿每一次翻阅，都能想起那天的温暖。',
      pages,
    })

    const updated = await db
      .from('drafts')
      .update({ status: 'completed', book_id: book.id, updated_at: new Date().toISOString() })
      .eq('id', draft.id)
      .eq('status', 'pending')
      .select('id')
    if (updated.error) dbFail(updated.error)
    if ((updated.data ?? []).length !== 1) {
      // 另一个请求抢先成书了：撤掉刚建的这本，不能留下重复
      await db.from('assets').update({ book_id: null }).eq('book_id', book.id)
      await db.from('pages').delete().eq('book_id', book.id)
      await db.from('books').delete().eq('id', book.id)
      throw new ApiError(409, '草稿已完成')
    }

    return book
  }

  async function deleteDraft(draftId) {
    const draft = await loadDraft(draftId)
    if (!draft) throw new ApiError(404, '草稿不存在')

    const photos = await draftPhotos(draft.id)
    const urls = [...new Set(photos.map((photo) => photo.image_url).filter(Boolean))]

    // 表间没有 ON DELETE CASCADE，先删照片再删草稿
    const removedPhotos = await db.from('draft_photos').delete().eq('draft_id', draft.id)
    if (removedPhotos.error) dbFail(removedPhotos.error)
    const deleted = await db.from('drafts').delete().eq('id', draft.id)
    if (deleted.error) dbFail(deleted.error)

    if (urls.length === 0 || !draft.owner_id) return

    // 只删草稿主人自己上传、且没有被别的草稿或书页引用的对象：
    // 同一张照片被两份草稿引用时，删一份不能毁掉另一份
    const stillUsed = async (url) => {
      const [otherDraft, page] = await Promise.all([
        db.from('draft_photos').select('id').eq('image_url', url).limit(1),
        db.from('pages').select('id').eq('image_url', url).limit(1),
      ])
      if (otherDraft.error) dbFail(otherDraft.error)
      if (page.error) dbFail(page.error)
      return (otherDraft.data ?? []).length > 0 || (page.data ?? []).length > 0
    }

    const assets = []
    for (const url of urls) {
      if (await stillUsed(url)) continue
      const found = rows(
        await db.from('assets').select('*').eq('url', url).is('book_id', null).eq('owner_id', draft.owner_id),
      )
      if (found.length === 0) continue
      const removed = await db
        .from('assets')
        .delete()
        .eq('url', url)
        .is('book_id', null)
        .eq('owner_id', draft.owner_id)
      if (removed.error) dbFail(removed.error)
      assets.push(...found)
    }
    if (assets.length === 0) return

    const paths = []
    for (const asset of assets) {
      if (asset.object_path) paths.push(asset.object_path)
      if (asset.thumbnail_path) paths.push(asset.thumbnail_path)
    }
    if (paths.length > 0) {
      try {
        await storage.remove(paths)
      } catch {
        // 存储清理失败不影响草稿删除，残留对象由后续维护清理
      }
    }
  }

  async function shareCard(slug, origin) {
    const missing = () =>
      htmlResponse(
        shareCardHtml({
          title: '这个链接已经打不开了',
          description: '链接可能没有复制完整，或者这本纪念册已经收回。请让家人重新发一次。',
          image: '',
          target: origin,
          redirect: false,
        }),
        404,
      )
    if (!SHARE_TOKEN_RE.test(slug)) return missing()

    const columns = 'id,title,cover_image_url'
    const byToken = rows(await db.from('books').select(columns).eq('share_token', slug).is('deleted_at', null).limit(1))
    const found = byToken.length
      ? byToken
      : rows(await db.from('books').select(columns).eq('share_slug', slug).is('deleted_at', null).limit(1))
    const book = found[0]
    if (!book) return missing()

    const pages = rows(
      await db.from('pages').select('image_url,thumbnail_url').eq('book_id', book.id).order('page_index', { ascending: true }),
    )
    // 卡片图优先用 400×400 的缩略图（微信卡片是方图，文件小、加载快），格式不稳时退回原图
    const image = pickCardImage(pages, book.cover_image_url, origin)
    return htmlResponse(
      shareCardHtml({
        title: String(book.title || '').trim() || '值得珍藏的一天',
        description: `共 ${pages.length} 篇回忆，点开就能翻阅。`,
        image,
        target: `${origin}/#/share/${encodeURIComponent(slug)}`,
        redirect: true,
      }),
    )
  }

  // ── 账号 ───────────────────────────────────────────────
  // 只新增 accounts / sessions 两张表。表还没建时这里一律 503，其余接口照旧按匿名身份工作。
  const AUTH_UNAVAILABLE = '账号服务暂时不可用，请稍后再试。'
  const MAX_FAILED_ATTEMPTS = 5
  const LOCK_MS = 15 * 60 * 1000
  let dummyHash = null

  function isSecure(request) {
    const proto = (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim()
    return proto === 'https' || new URL(request.url).protocol === 'https:'
  }

  function publicUser(user) {
    return {
      id: user.id,
      account: user.account,
      displayName: user.display_name || '',
      createdAt: user.created_at,
    }
  }

  async function findAccount(account) {
    const result = await db.from('accounts').select('*').eq('account', account).limit(1)
    if (result.error) throw new ApiError(503, AUTH_UNAVAILABLE)
    return result.data?.[0] ?? null
  }

  async function createSession(userId) {
    const token = newSessionToken()
    const inserted = await db.from('sessions').insert({
      id: crypto.randomUUID(),
      user_id: userId,
      token_hash: await sha256Hex(token),
      expires_at: new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString(),
    })
    if (inserted.error) throw new ApiError(503, AUTH_UNAVAILABLE)
    return token
  }

  // 改密码、找回密码之后：其它设备上的登录全部作废
  async function dropSessions(userId) {
    await db.from('sessions').delete().eq('user_id', userId)
  }

  // 登录失败要计数；连续错够次数就锁 15 分钟（云端没有按 IP 的限流，只能按账号锁）
  async function recordFailure(user) {
    const attempts = (Number(user.failed_attempts) || 0) + 1
    const patch = { failed_attempts: attempts, updated_at: new Date().toISOString() }
    if (attempts >= MAX_FAILED_ATTEMPTS) {
      patch.failed_attempts = 0
      patch.locked_until = new Date(Date.now() + LOCK_MS).toISOString()
    }
    await db.from('accounts').update(patch).eq('id', user.id)
  }

  function assertNotLocked(user) {
    if (user.locked_until && Date.parse(user.locked_until) > Date.now()) {
      throw new ApiError(429, '密码试错次数太多，请 15 分钟后再试。')
    }
  }

  // 本机匿名身份下的书、草稿、照片录音，在注册或登录的那一刻归到这个账号
  async function claimAnonymous(anonymous, userId) {
    const claimed = { books: 0, drafts: 0, assets: 0 }
    if (!anonymous) return claimed
    const target = `u:${userId}`
    for (const [table, key] of [['books', 'books'], ['drafts', 'drafts'], ['assets', 'assets']]) {
      const found = await db.from(table).select('id').eq('owner_id', anonymous)
      if (found.error) throw new ApiError(503, AUTH_UNAVAILABLE)
      const count = (found.data ?? []).length
      claimed[key] = count
      if (count === 0) continue
      const updated = await db.from(table).update({ owner_id: target }).eq('owner_id', anonymous)
      if (updated.error) throw new ApiError(503, AUTH_UNAVAILABLE)
    }
    return claimed
  }

  async function register(request, body) {
    const account = normalizeAccount(body?.account)
    const password = checkPassword(body?.password)
    if (!account) throw new ApiError(400, '请填写手机号或邮箱。')
    if (!password) throw new ApiError(400, `密码需要 ${MIN_PASSWORD} 到 ${MAX_PASSWORD} 位。`)
    if (await findAccount(account)) throw new ApiError(409, '这个账号已经注册过了，请直接登录。')

    const recoveryCode = newRecoveryCode()
    const inserted = await db
      .from('accounts')
      .insert({
        id: crypto.randomUUID(),
        account,
        display_name: text(body?.displayName, 20),
        password_hash: await hashPassword(password),
        recovery_hash: await sha256Hex(normalizeRecoveryCode(recoveryCode)),
        failed_attempts: 0,
      })
      .select('*')
    if (inserted.error) {
      if (inserted.error.code === '23505') throw new ApiError(409, '这个账号已经注册过了，请直接登录。')
      throw new ApiError(503, AUTH_UNAVAILABLE)
    }
    const user = inserted.data?.[0]
    if (!user) throw new ApiError(503, AUTH_UNAVAILABLE)

    const claimed = await claimAnonymous(anonymousOwner(request), user.id)
    const token = await createSession(user.id)
    return ok({ user: publicUser(user), token, recoveryCode, claimed }, 201, {
      'set-cookie': sessionCookie(token, isSecure(request)),
    })
  }

  async function login(request, body) {
    const account = normalizeAccount(body?.account)
    const password = typeof body?.password === 'string' ? body.password : ''
    if (!account || !password) throw new ApiError(400, '请填写账号和密码。')

    const user = await findAccount(account)
    if (!user) {
      // 账号不存在也走一遍哈希：不能用响应时间探测某个账号是否注册过
      dummyHash ??= hashPassword('这个密码不对应任何账号')
      await verifyPassword(password, await dummyHash)
      throw new ApiError(401, '账号或密码不正确。')
    }
    assertNotLocked(user)
    if (!(await verifyPassword(password, user.password_hash))) {
      await recordFailure(user)
      throw new ApiError(401, '账号或密码不正确。')
    }

    const token = await createSession(user.id)
    const claimed = await claimAnonymous(anonymousOwner(request), user.id)
    return ok({ user: publicUser(user), token, claimed }, 200, {
      'set-cookie': sessionCookie(token, isSecure(request)),
    })
  }

  async function logout(request) {
    const token = readSessionToken(request)
    if (token) await db.from('sessions').delete().eq('token_hash', await sha256Hex(token))
    return ok({ ok: true }, 200, { 'set-cookie': clearSessionCookie(isSecure(request)) })
  }

  async function me(request) {
    const user = await sessionUser(request)
    return ok({ user: user ? publicUser(user) : null })
  }

  async function changePassword(request, body) {
    const user = await sessionUser(request)
    if (!user) throw new ApiError(401, '请先登录。')
    const current = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
    const next = checkPassword(body?.newPassword)
    if (!next) throw new ApiError(400, `新密码需要 ${MIN_PASSWORD} 到 ${MAX_PASSWORD} 位。`)
    assertNotLocked(user)
    if (!(await verifyPassword(current, user.password_hash))) {
      await recordFailure(user)
      throw new ApiError(401, '当前密码不正确。')
    }

    const updated = await db
      .from('accounts')
      .update({
        password_hash: await hashPassword(next),
        failed_attempts: 0,
        locked_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)
    if (updated.error) throw new ApiError(503, AUTH_UNAVAILABLE)
    await dropSessions(user.id)
    const token = await createSession(user.id)
    return ok({ token }, 200, { 'set-cookie': sessionCookie(token, isSecure(request)) })
  }

  async function recover(request, body) {
    const account = normalizeAccount(body?.account)
    const code = normalizeRecoveryCode(body?.recoveryCode)
    const next = checkPassword(body?.newPassword)
    if (!account || code.length !== 16) throw new ApiError(400, '请填写账号和 16 位恢复码。')
    if (!next) throw new ApiError(400, `新密码需要 ${MIN_PASSWORD} 到 ${MAX_PASSWORD} 位。`)

    const user = await findAccount(account)
    if (!user) throw new ApiError(401, '账号或恢复码不正确。')
    assertNotLocked(user)
    if (!user.recovery_hash || (await sha256Hex(code)) !== user.recovery_hash) {
      await recordFailure(user)
      throw new ApiError(401, '账号或恢复码不正确。')
    }

    // 恢复码一次性：用过就换一张新的，旧的立刻失效
    const recoveryCode = newRecoveryCode()
    const updated = await db
      .from('accounts')
      .update({
        password_hash: await hashPassword(next),
        recovery_hash: await sha256Hex(normalizeRecoveryCode(recoveryCode)),
        failed_attempts: 0,
        locked_until: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)
    if (updated.error) throw new ApiError(503, AUTH_UNAVAILABLE)
    await dropSessions(user.id)
    const token = await createSession(user.id)
    return ok({ user: publicUser(user), token, recoveryCode }, 200, {
      'set-cookie': sessionCookie(token, isSecure(request)),
    })
  }

  async function route(request) {
    const url = new URL(request.url)
    const match = url.pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/)
    if (!match) throw new ApiError(404, '接口不存在')

    const path = match[1] || '/'
    const method = request.method.toUpperCase()
    const segments = path.split('/').filter(Boolean)

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { allow: 'GET, POST, PUT, PATCH, DELETE, OPTIONS' } })
    }

    if (path === '/api/health' && method === 'GET') {
      return jsonResponse({ status: 'ok', timestamp: new Date().toISOString() })
    }

    if (path === '/api' && method === 'GET') {
      return jsonResponse({ name: 'OldTime API', version: '4.0.0', runtime: 'qoder-sites-edge' })
    }

    // ── 账号 ───────────────────────────────────────────────
    if (segments[0] === 'api' && segments[1] === 'auth') {
      const rest = segments.slice(2)
      if (rest.length === 1 && rest[0] === 'me' && method === 'GET') return await me(request)
      if (rest.length === 1 && method === 'POST') {
        if (rest[0] === 'logout') return await logout(request)
        const body = await readJson(request)
        if (rest[0] === 'register') return await register(request, body)
        if (rest[0] === 'login') return await login(request, body)
        if (rest[0] === 'password') return await changePassword(request, body)
        if (rest[0] === 'recover') return await recover(request, body)
      }
    }

    // 分享卡片页：真实路径，爬虫能读到书名和封面
    if (segments[0] === 's' && segments.length === 2 && method === 'GET') {
      let slug = ''
      try {
        slug = decodeURIComponent(segments[1])
      } catch {
        slug = ''
      }
      return await shareCard(slug, requestOrigin(request, url))
    }

    // ── 书籍 ───────────────────────────────────────────────
    if (segments[0] === 'api' && segments[1] === 'books') {
      const rest = segments.slice(2)

      if (rest.length === 0 && method === 'GET') {
        const owner = await requireOwner(request)
        const { books, pagination } = await listBooks(owner, url, false)
        return jsonResponse(
          { success: true, data: books, pagination },
          200,
          {
            'x-total-count': String(pagination.total),
            'x-page-count': String(pagination.totalPages),
          },
        )
      }

      if (rest.length === 0 && method === 'POST') {
        const owner = await requireOwner(request)
        const book = await createBook(owner, await readJson(request))
        return ok(book, 201)
      }

      if (rest[0] === 'trash' && rest.length === 1 && method === 'GET') {
        const owner = await requireOwner(request)
        const { books, pagination } = await listBooks(owner, url, true)
        return jsonResponse({ success: true, data: books, pagination })
      }

      if (rest[0] === 'slug' && rest.length === 2 && method === 'GET') {
        const slug = decodeURIComponent(rest[1])
        if (!SHARE_TOKEN_RE.test(slug)) throw new ApiError(404, '书籍不存在或链接已失效')
        const byToken = rows(await db.from('books').select('*').eq('share_token', slug).is('deleted_at', null).limit(1))
        const found = byToken.length
          ? byToken
          : rows(await db.from('books').select('*').eq('share_slug', slug).is('deleted_at', null).limit(1))
        if (!found.length) throw new ApiError(404, '书籍不存在或链接已失效')
        const [book] = await withPages(found)
        const { owner_id, ...shared } = book
        return ok(shared)
      }

      if (rest.length === 1 && method === 'GET') {
        const owner = await requireOwner(request)
        const book = await loadOwnedBook(rest[0], owner)
        if (!book) throw new ApiError(404, '书籍不存在')
        return ok((await withPages([book]))[0])
      }

      if (rest.length === 1 && method === 'PATCH') {
        const owner = await requireOwner(request)
        return ok(await updateBook(rest[0], owner, await readJson(request)))
      }

      if (rest.length === 1 && method === 'DELETE') {
        const owner = await requireOwner(request)
        const book = await loadOwnedBook(rest[0], owner)
        if (!book) throw new ApiError(404, '书籍不存在')
        const result = await db
          .from('books')
          .update({ deleted_at: new Date().toISOString(), owner_id: owner, updated_at: new Date().toISOString() })
          .eq('id', rest[0])
          .is('deleted_at', null)
        if (result.error) dbFail(result.error)
        return jsonResponse({ success: true, message: '书籍已移入回收站' })
      }

      if (rest.length === 2 && rest[1] === 'restore' && method === 'POST') {
        const owner = await requireOwner(request)
        if (!UUID_RE.test(rest[0])) throw new ApiError(404, '书籍不存在或不在回收站')
        // SDK 不支持 .not()：先确认在回收站（deleted_at 非空），再恢复
        const trashed = rows(
          await db.from('books').select('id').eq('id', rest[0]).eq('owner_id', owner).gte('deleted_at', TRASH_EPOCH).limit(1),
        )
        if (!trashed.length) throw new ApiError(404, '书籍不存在或不在回收站')
        const updated = await db
          .from('books')
          .update({ deleted_at: null, updated_at: new Date().toISOString() })
          .eq('id', rest[0])
          .eq('owner_id', owner)
          .select('*')
        if (updated.error) dbFail(updated.error)
        const book = updated.data?.[0]
        if (!book) throw new ApiError(404, '书籍不存在或不在回收站')
        return ok((await withPages([book]))[0])
      }
    }

    // ── 上传（签名直传 Storage）──────────────────────────────
    if (segments[0] === 'api' && segments[1] === 'uploads') {
      const rest = segments.slice(2)
      if (rest[0] === 'intent' && rest.length === 1 && method === 'POST') {
        const owner = await requireOwner(request)
        return await createUploadIntent(owner, await readJson(request))
      }
      if (rest.length === 2 && rest[1] === 'complete' && method === 'POST') {
        const owner = await requireOwner(request)
        return await completeUpload(owner, rest[0])
      }
    }

    if (segments[0] === 'api' && segments[1] === 'media' && segments.length === 3 && method === 'GET') {
      return await mediaRedirect(segments[2], url.searchParams.get('variant'))
    }

    // ── 协作草稿 ───────────────────────────────────────────
    if (segments[0] === 'api' && segments[1] === 'drafts') {
      const rest = segments.slice(2)

      if (rest.length === 0 && method === 'POST') {
        const owner = await requireOwner(request)
        return ok(await createDraft(owner, await readJson(request)), 201)
      }

      if (rest.length === 1 && method === 'GET') {
        const draft = await getDraft(rest[0])
        if (!draft) throw new ApiError(404, '草稿不存在或已过期')
        const { owner_id, ...shared } = draft
        return ok(shared)
      }

      if (rest.length === 3 && rest[1] === 'photos' && method === 'PUT') {
        const body = await readJson(request)
        return ok(await updateDraftPhoto(rest[0], rest[2], body?.story, body?.base))
      }

      if (rest.length === 2 && rest[1] === 'complete' && method === 'POST') {
        const book = await completeDraft(rest[0])
        const { owner_id, ...shared } = book
        return ok(shared)
      }

      if (rest.length === 1 && method === 'DELETE') {
        await deleteDraft(rest[0])
        return jsonResponse({ success: true, message: '草稿已删除' })
      }
    }

    throw new ApiError(404, '接口不存在')
  }

  return async (ctx) => {
    const requestId = crypto.randomUUID()
    try {
      const response = await route(ctx.request)
      response.headers.set('x-request-id', requestId)
      return response
    } catch (error) {
      if (error instanceof ApiError) {
        return jsonResponse(
          { success: false, error: error.message, requestId, ...(error.details ? { details: error.details } : {}) },
          error.status,
          { 'x-request-id': requestId },
        )
      }
      throw error
    }
  }
}
