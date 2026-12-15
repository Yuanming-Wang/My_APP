import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, copyFileSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { randomUUID } from 'node:crypto'
import sharp from 'sharp'
import { buildPageText } from '../../src/lib/generator.ts'

const tempDir = mkdtempSync(join(tmpdir(), 'oldtime-api-'))
process.env.OLD_TIME_DB_PATH = join(tempDir, 'test.db')
process.env.OLD_TIME_UPLOADS_DIR = join(tempDir, 'uploads')
// 每个测试都用独立 owner，配额调小才能在测试里触达上限
process.env.OWNER_STORAGE_MAX_BYTES = '2048'
// 测试输出里不要刷请求日志
process.env.LOG_LEVEL = 'error'

const { createApp } = await import('../app.js')
const { createDatabase, default: db } = await import('../db.js')
const { cleanupOrphanAssets, deleteAssetFiles } = await import('../services/assets.js')
const { claimLegacyBooks, purgeDeletedBooks } = await import('../services/books.js')
const { rateLimit } = await import('../middleware/rate-limit.js')
const { securityHeaders } = await import('../middleware/security.js')
const { redactPath } = await import('../lib/logger.js')
const { createBackup, restoreBackup, verifyBackup } = await import('../services/backup.js')

const PNG = await sharp({
  create: { width: 2, height: 2, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 1 } },
}).png().toBuffer()

const WEBM_HEAD = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(12)])
const MP4_HEAD = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypisom'), Buffer.alloc(8)])

let server
let base

before(async () => {
  await new Promise((resolve) => {
    server = createApp().listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${server.address().port}`
      resolve()
    })
  })
})

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve))
  db.close()
  rmSync(tempDir, { recursive: true, force: true })
})

async function request(path, { owner, token, method = 'GET', body, form } = {}) {
  const headers = {}
  if (owner) headers['x-owner-id'] = owner
  if (token) headers['x-session-token'] = token

  let payload
  if (form) {
    payload = form
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json'
    payload = JSON.stringify(body)
  }

  const res = await fetch(`${base}${path}`, { method, headers, body: payload })
  const json = await res.json().catch(() => null)
  return { res, json }
}

async function uploadImage(owner) {
  const form = new FormData()
  form.append('image', new Blob([PNG], { type: 'image/png' }), 'pixel.png')
  const result = await request('/api/upload', { method: 'POST', owner, form })
  assert.equal(result.res.status, 200)
  return result.json.data
}

async function createBook(owner, overrides = {}) {
  const result = await request('/api/books', {
    method: 'POST',
    owner,
    body: {
      title: '测试纪念册',
      ownerName: '王奶奶',
      pages: [{ pageIndex: 1, imageUrl: '/uploads/missing.jpg', rawStory: '这是一段测试故事' }],
      ...overrides,
    },
  })
  assert.equal(result.res.status, 201)
  return result.json.data
}

test('new pages keep the whole original story and support photo-only pages', () => {
  const story = '我把这段记忆写进了纪念册。'.repeat(12) + '\n这一段也要完整保留。'
  assert.equal(buildPageText(story, 0).polishedStory, story)
  assert.equal(buildPageText(' ', 1).polishedStory, '')
})

test('health and migration version', async () => {
  const result = await request('/api/health')
  assert.equal(result.res.status, 200)
  assert.equal(result.json.status, 'ok')
  assert.equal(db.pragma('user_version', { simple: true }), 5)
})

test('invalid payloads are rejected with details', async () => {
  const owner = randomUUID()

  const book = await request('/api/books', { method: 'POST', owner, body: { ownerName: '王奶奶' } })
  assert.equal(book.res.status, 400)
  assert.equal(book.json.success, false)
  assert.ok(book.json.details.some((item) => item.includes('title')))

  const draft = await request('/api/drafts', {
    method: 'POST',
    owner,
    body: { ownerName: '王奶奶', photos: [] },
  })
  assert.equal(draft.res.status, 400)
  assert.ok(draft.json.details.some((item) => item.includes('photos')))

  const story = await request('/api/drafts/not-exist/photos/not-exist', {
    method: 'PUT',
    owner,
    body: { story: 123 },
  })
  assert.equal(story.res.status, 400)

  const list = await request('/api/books?page=abc&limit=999', { owner })
  assert.equal(list.res.status, 200)
  assert.equal(list.json.pagination.page, 1)
  assert.equal(list.json.pagination.limit, 50)
})

test('books are isolated by owner and share uses a random token', async () => {
  const ownerA = randomUUID()
  const ownerB = randomUUID()
  const book = await createBook(ownerA)

  assert.match(book.share_slug, /^[A-Za-z0-9_-]{16}$/)
  assert.equal(book.share_token, book.share_slug)
  assert.notEqual(book.share_slug, book.archive_no.toLowerCase())

  const listA = await request('/api/books', { owner: ownerA })
  const listB = await request('/api/books', { owner: ownerB })
  assert.ok(listA.json.data.some((item) => item.id === book.id))
  assert.ok(!listB.json.data.some((item) => item.id === book.id))

  const getB = await request(`/api/books/${book.id}`, { owner: ownerB })
  assert.equal(getB.res.status, 404)

  const deleteB = await request(`/api/books/${book.id}`, { method: 'DELETE', owner: ownerB })
  assert.equal(deleteB.res.status, 404)

  const shared = await request(`/api/books/slug/${book.share_slug}`)
  assert.equal(shared.res.status, 200)
  assert.equal(shared.json.data.id, book.id)
  assert.equal(Object.hasOwn(shared.json.data, 'owner_id'), false)

  const deleteA = await request(`/api/books/${book.id}`, { method: 'DELETE', owner: ownerA })
  assert.equal(deleteA.res.status, 200)
})

test('published book edits preserve media, enforce ownership, and reach existing share links', async () => {
  const owner = randomUUID()
  const outsider = randomUUID()
  const book = await createBook(owner, {
    pages: [
      { imageUrl: '/uploads/old-cover.jpg', audioUrl: '/uploads/story.webm', rawStory: '旧故事' },
      { imageUrl: '/uploads/new-cover.jpg' },
    ],
  })
  const other = await createBook(owner)
  const patchUrl = `/api/books/${book.id}`
  const edit = {
    title: '团圆的日子',
    coverImageUrl: book.pages[1].image_url,
    pages: [{ id: book.pages[0].id, chapterTitle: '第一次相聚', story: '那天家人都来了。' }],
  }

  const denied = await request(patchUrl, { owner: outsider, method: 'PATCH', body: edit })
  assert.equal(denied.res.status, 404)
  const invalidTitle = await request(patchUrl, { owner, method: 'PATCH', body: { title: ' ' } })
  assert.equal(invalidTitle.res.status, 400)
  const invalidCover = await request(patchUrl, { owner, method: 'PATCH', body: { coverImageUrl: other.cover_image_url } })
  assert.equal(invalidCover.res.status, 400)
  const failed = await request(patchUrl, {
    owner,
    method: 'PATCH',
    body: { ...edit, pages: [...edit.pages, { id: other.pages[0].id, story: '不属于这本书' }] },
  })
  assert.equal(failed.res.status, 400)
  const original = await request(patchUrl, { owner })
  assert.equal(original.json.data.title, book.title)
  assert.equal(original.json.data.pages[0].raw_story, '旧故事')

  const saved = await request(patchUrl, { owner, method: 'PATCH', body: edit })
  assert.equal(saved.res.status, 200)
  const shared = await request(`/api/books/slug/${book.share_token}`)
  assert.equal(shared.json.data.title, edit.title)
  assert.equal(shared.json.data.cover_image_url, edit.coverImageUrl)
  assert.equal(shared.json.data.pages[0].id, book.pages[0].id)
  assert.equal(shared.json.data.pages[0].audio_url, '/uploads/story.webm')
  assert.equal(shared.json.data.pages[0].chapter_title, edit.pages[0].chapterTitle)
  assert.equal(shared.json.data.pages[0].polished_story, edit.pages[0].story)
})

test('trash is owner-only and restoring reopens the original share without purging its assets', async () => {
  const owner = randomUUID()
  const outsider = randomUUID()
  const asset = await uploadImage(owner)
  const book = await createBook(owner, { pages: [{ imageUrl: asset.url }] })
  const restorePath = `/api/books/${book.id}/restore`
  const sharePath = `/api/books/slug/${book.share_token}`

  const deleted = await request(`/api/books/${book.id}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)
  const trash = await request('/api/books/trash?limit=1', { owner })
  assert.equal(trash.json.pagination.total, 1)
  assert.equal(trash.json.data[0].id, book.id)
  assert.ok(trash.json.data[0].deleted_at)
  const hidden = await request('/api/books/trash', { owner: outsider })
  assert.deepEqual(hidden.json.data, [])
  const denied = await request(restorePath, { owner: outsider, method: 'POST' })
  assert.equal(denied.res.status, 404)
  const unavailable = await request(sharePath)
  assert.equal(unavailable.res.status, 404)

  db.prepare("UPDATE books SET deleted_at = datetime('now', '-31 days') WHERE id = ?").run(book.id)
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const restored = await request(restorePath, { owner, method: 'POST' })
    assert.equal(restored.res.status, 200)
    assert.equal(restored.json.data.deleted_at, null)
  }
  const shared = await request(sharePath)
  assert.equal(shared.res.status, 200)
  assert.equal(shared.json.data.id, book.id)
  assert.ok(!purgeDeletedBooks(db).books.some((item) => item.id === book.id))
  assert.equal(db.prepare('SELECT book_id FROM assets WHERE id = ?').get(asset.id).book_id, book.id)
})

test('legacy claim is CLI-only: the public endpoint is gone', async () => {
  const owner = randomUUID()
  const legacyId = randomUUID()
  const shareSlug = randomUUID()

  db.prepare('INSERT INTO books (id, title, archive_no, owner_name, share_slug) VALUES (?, ?, ?, ?, ?)').run(
    legacyId,
    '旧书',
    `OT-LEGACY-${legacyId.slice(0, 8)}`,
    '旧用户',
    shareSlug
  )

  // 任何匿名访客都能认领全部无主旧书的接口已下线，只保留 npm run db:claim-legacy
  const endpoint = await request('/api/books/claim-legacy', { method: 'POST', owner })
  assert.equal(endpoint.res.status, 404)

  assert.ok(claimLegacyBooks(db, owner) >= 1)

  const list = await request('/api/books', { owner })
  assert.ok(list.json.data.some((item) => item.id === legacyId))

  const other = await request('/api/books', { owner: randomUUID() })
  assert.ok(!other.json.data.some((item) => item.id === legacyId))

  const deleted = await request(`/api/books/${legacyId}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)
})

test('audio upload registers an asset', async () => {
  const owner = randomUUID()
  const form = new FormData()
  form.append('audio', new Blob([WEBM_HEAD], { type: 'audio/webm' }), 'test.webm')

  const result = await request('/api/upload/audio', { method: 'POST', owner, form })
  assert.equal(result.res.status, 200)
  assert.ok(result.json.data.id)

  const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(result.json.data.id)
  assert.equal(asset.kind, 'audio')
  assert.equal(asset.owner_id, owner)
})

test('uploads reject dangerous extensions and content that does not match', async () => {
  const owner = randomUUID()
  const html = Buffer.from('<html><script>alert(1)</script></html>')
  const videosDir = join(process.env.OLD_TIME_UPLOADS_DIR, 'videos')

  const script = new FormData()
  script.append('video', new Blob([html], { type: 'video/mp4' }), 'evil.html')
  const scriptResult = await request('/api/upload/video', { method: 'POST', owner, form: script })
  assert.equal(scriptResult.res.status, 400)

  const audio = new FormData()
  audio.append('audio', new Blob([html], { type: 'audio/webm' }), 'evil.js')
  const audioResult = await request('/api/upload/audio', { method: 'POST', owner, form: audio })
  assert.equal(audioResult.res.status, 400)

  // 扩展名合法但内容是网页：靠文件头签名拦住
  const disguised = new FormData()
  disguised.append('video', new Blob([html], { type: 'video/mp4' }), 'clip.mp4')
  const disguisedResult = await request('/api/upload/video', { method: 'POST', owner, form: disguised })
  assert.equal(disguisedResult.res.status, 400)

  assert.ok(!readdirSync(videosDir).some((name) => name.endsWith('.html') || name.endsWith('.js')))
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE owner_id = ?').get(owner).count, 0)

  const real = new FormData()
  real.append('video', new Blob([MP4_HEAD], { type: 'video/mp4' }), 'clip.mp4')
  const realResult = await request('/api/upload/video', { method: 'POST', owner, form: real })
  assert.equal(realResult.res.status, 200)
  assert.match(realResult.json.data.url, /^\/uploads\/videos\/[0-9a-f-]+\.mp4$/)
})

test('storage quota rejects uploads that would exceed the owner allowance', async () => {
  const owner = randomUUID()
  const videosDir = join(process.env.OLD_TIME_UPLOADS_DIR, 'videos')
  const before = readdirSync(videosDir).length

  const form = new FormData()
  form.append('video', new Blob([Buffer.concat([MP4_HEAD, Buffer.alloc(4096)])], { type: 'video/mp4' }), 'big.mp4')
  const result = await request('/api/upload/video', { method: 'POST', owner, form })

  assert.equal(result.res.status, 413)
  assert.equal(readdirSync(videosDir).length, before)
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE owner_id = ?').get(owner).count, 0)
})

test("another owner's photo cannot be bound or destroyed through a borrowed book", async () => {
  const victim = randomUUID()
  const attacker = randomUUID()
  const asset = await uploadImage(victim)
  const filePath = join(process.env.OLD_TIME_UPLOADS_DIR, basename(asset.url))

  const book = await createBook(attacker, { coverImageUrl: asset.url, pages: [{ imageUrl: asset.url }] })
  assert.equal(db.prepare('SELECT book_id FROM assets WHERE id = ?').get(asset.id).book_id, null)

  const deleted = await request(`/api/books/${book.id}`, { method: 'DELETE', owner: attacker })
  assert.equal(deleted.res.status, 200)
  db.prepare("UPDATE books SET deleted_at = datetime('now', '-1 day') WHERE id = ?").run(book.id)
  const purged = purgeDeletedBooks(db, { olderThanDays: 0 })
  deleteAssetFiles(purged.assets)

  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 1)
  assert.ok(existsSync(filePath))
})

test('orphan cleanup keeps photos that a live draft still references', async () => {
  const owner = randomUUID()
  const asset = await uploadImage(owner)
  const created = await request('/api/drafts', {
    method: 'POST',
    owner,
    body: { ownerName: '王奶奶', photos: [{ imageUrl: asset.url }] },
  })
  assert.equal(created.res.status, 201)
  db.prepare("UPDATE assets SET created_at = datetime('now', '-8 days') WHERE id = ?").run(asset.id)

  const removed = cleanupOrphanAssets(db, { olderThanDays: 7 })
  assert.ok(!removed.some((item) => item.id === asset.id))
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 1)

  const deleted = await request(`/api/drafts/${created.json.data.id}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 0)
})

test('deleting one draft keeps a photo that another draft still uses', async () => {
  const owner = randomUUID()
  const asset = await uploadImage(owner)
  const body = { ownerName: '王奶奶', photos: [{ imageUrl: asset.url }] }

  const first = await request('/api/drafts', { method: 'POST', owner, body })
  const second = await request('/api/drafts', { method: 'POST', owner, body })
  assert.equal(first.res.status, 201)
  assert.equal(second.res.status, 201)

  await request(`/api/drafts/${first.json.data.id}`, { method: 'DELETE', owner })
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 1)

  await request(`/api/drafts/${second.json.data.id}`, { method: 'DELETE', owner })
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 0)
})

test('a book or draft cannot exceed 12 pages', async () => {
  const owner = randomUUID()
  const pages = Array.from({ length: 13 }, (_, index) => ({
    pageIndex: index + 1,
    imageUrl: `/uploads/p${index}.jpg`,
  }))

  const book = await request('/api/books', {
    method: 'POST',
    owner,
    body: { title: '太多页', ownerName: '王奶奶', pages },
  })
  assert.equal(book.res.status, 400)
  assert.ok(book.json.details.some((item) => item.includes('12')))

  const draft = await request('/api/drafts', {
    method: 'POST',
    owner,
    body: { ownerName: '王奶奶', photos: pages.map((page) => ({ imageUrl: page.imageUrl })) },
  })
  assert.equal(draft.res.status, 400)
  assert.ok(draft.json.details.some((item) => item.includes('12')))

  const allowed = await request('/api/books', {
    method: 'POST',
    owner,
    body: { title: '刚好十二页', ownerName: '王奶奶', pages: pages.slice(0, 12) },
  })
  assert.equal(allowed.res.status, 201)
  assert.equal(allowed.json.data.pages.length, 12)
})

test('responses carry security headers and direct connections do not trust forwarded IPs', async () => {
  const result = await request('/api/health')
  assert.equal(result.res.headers.get('x-content-type-options'), 'nosniff')
  assert.equal(result.res.headers.get('x-frame-options'), 'SAMEORIGIN')
  assert.equal(result.res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin')
  assert.match(result.res.headers.get('permissions-policy') || '', /microphone=\(self\)/)
  assert.equal(result.res.headers.get('strict-transport-security'), null)

  assert.equal(createApp().get('trust proxy'), false)
})

test('rate limiter blocks a burst and separates clients', () => {
  const limit = rateLimit({ max: 2 })
  const run = (ip) => {
    let status = 200
    let nexted = false
    const res = {
      setHeader() {},
      status(code) {
        status = code
        return this
      },
      json() {
        return this
      },
    }
    limit({ ip, socket: { remoteAddress: ip } }, res, () => {
      nexted = true
    })
    return { status, nexted }
  }

  assert.deepEqual(run('1.1.1.1'), { status: 200, nexted: true })
  assert.deepEqual(run('1.1.1.1'), { status: 200, nexted: true })
  assert.deepEqual(run('1.1.1.1'), { status: 429, nexted: false })
  assert.deepEqual(run('2.2.2.2'), { status: 200, nexted: true })
})

test('production security headers include CSP and HSTS on https', () => {
  const headers = {}
  const res = {
    setHeader(name, value) {
      headers[name] = value
    },
  }
  securityHeaders({ enableCsp: true })({ secure: true }, res, () => {})

  assert.match(headers['Content-Security-Policy'], /script-src 'self'/)
  assert.equal(headers['Strict-Transport-Security'], 'max-age=31536000')
})

test('deleting a book hides it until purge removes asset rows and files', async () => {
  const owner = randomUUID()
  const asset = await uploadImage(owner)
  const filePath = join(process.env.OLD_TIME_UPLOADS_DIR, basename(asset.url))
  const thumbPath = join(process.env.OLD_TIME_UPLOADS_DIR, 'thumbs', basename(asset.thumbnail))

  assert.ok(existsSync(filePath))
  assert.ok(existsSync(thumbPath))

  const book = await createBook(owner, {
    coverImageUrl: asset.url,
    pages: [{ pageIndex: 1, imageUrl: asset.url, thumbnailUrl: asset.thumbnail }],
  })

  const attached = db.prepare('SELECT * FROM assets WHERE id = ?').get(asset.id)
  assert.equal(attached.book_id, book.id)

  const deleted = await request(`/api/books/${book.id}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)

  const list = await request('/api/books', { owner })
  assert.ok(!list.json.data.some((item) => item.id === book.id))
  const detail = await request(`/api/books/${book.id}`, { owner })
  assert.equal(detail.res.status, 404)
  const shared = await request(`/api/books/slug/${book.share_slug}`)
  assert.equal(shared.res.status, 404)
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 1)
  assert.ok(existsSync(filePath))
  assert.ok(existsSync(thumbPath))

  db.prepare("UPDATE books SET deleted_at = datetime('now', '-1 day') WHERE id = ?").run(book.id)
  const purged = purgeDeletedBooks(db, { olderThanDays: 0 })
  assert.ok(purged.books.some((item) => item.id === book.id))
  assert.ok(purged.assets.some((item) => item.id === asset.id))
  deleteAssetFiles(purged.assets)

  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 0)
  assert.equal(existsSync(filePath), false)
  assert.equal(existsSync(thumbPath), false)
})

test('orphan asset cleanup removes only old unbound assets', async () => {
  const owner = randomUUID()
  const orphanId = randomUUID()
  const orphanUrl = `/uploads/orphan-${orphanId}.jpg`

  db.prepare("INSERT INTO assets (id, kind, url, created_at) VALUES (?, 'image', ?, datetime('now', '-8 days'))").run(
    orphanId,
    orphanUrl
  )

  const asset = await uploadImage(owner)
  const book = await createBook(owner, {
    coverImageUrl: asset.url,
    pages: [{ pageIndex: 1, imageUrl: asset.url }],
  })
  db.prepare("UPDATE assets SET created_at = datetime('now', '-8 days') WHERE id = ?").run(asset.id)

  const removed = cleanupOrphanAssets(db, { olderThanDays: 7 })
  assert.ok(removed.some((item) => item.id === orphanId))
  assert.ok(!removed.some((item) => item.id === asset.id))
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(orphanId).count, 0)
  assert.equal(db.prepare('SELECT COUNT(*) as count FROM assets WHERE id = ?').get(asset.id).count, 1)

  const deleted = await request(`/api/books/${book.id}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)
})

test('expired drafts cannot be viewed or edited', async () => {
  const owner = randomUUID()
  const asset = await uploadImage(owner)
  const created = await request('/api/drafts', {
    method: 'POST',
    owner,
    body: { ownerName: '王奶奶', photos: [{ imageUrl: asset.url, story: '测试' }] },
  })
  assert.equal(created.res.status, 201)

  const draft = created.json.data
  db.prepare("UPDATE drafts SET expires_at = datetime('now', '-1 day') WHERE id = ?").run(draft.id)

  const viewed = await request(`/api/drafts/${draft.id}`, { owner })
  assert.equal(viewed.res.status, 410)

  const edited = await request(`/api/drafts/${draft.id}/photos/${draft.photos[0].id}`, {
    method: 'PUT',
    owner,
    body: { story: '不应该写入' },
  })
  assert.equal(edited.res.status, 410)

  const deleted = await request(`/api/drafts/${draft.id}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)
})

test('conditional story write refuses to overwrite newer text', async () => {
  const owner = randomUUID()
  const asset = await uploadImage(owner)
  const created = await request('/api/drafts', {
    method: 'POST',
    owner,
    body: { ownerName: '王奶奶', photos: [{ imageUrl: asset.url, story: '原本的故事' }] },
  })
  assert.equal(created.res.status, 201)

  const draft = created.json.data
  const photoId = draft.photos[0].id
  const put = (body) => request(`/api/drafts/${draft.id}/photos/${photoId}`, { method: 'PUT', owner, body })

  const mine = await put({ story: '我写的第一版', base: '原本的故事' })
  assert.equal(mine.res.status, 200)

  const family = await put({ story: '家人写的字' })
  assert.equal(family.res.status, 200)

  const stale = await put({ story: '我的旧版', base: '我写的第一版' })
  assert.equal(stale.res.status, 409)

  const after = await request(`/api/drafts/${draft.id}`, { owner })
  assert.equal(after.json.data.photos[0].story, '家人写的字')

  const forced = await put({ story: '我拍板的这版' })
  assert.equal(forced.res.status, 200)
  assert.equal(forced.json.data.story, '我拍板的这版')

  const deleted = await request(`/api/drafts/${draft.id}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)
})

test('openapi contract is served', async () => {
  const result = await request('/api/openapi.json')
  assert.equal(result.res.status, 200)
  assert.equal(result.json.openapi, '3.1.0')
  assert.ok(result.json.paths['/books'])
  assert.ok(result.json.paths['/drafts/{id}/complete'])
  assert.ok(result.json.paths['/auth/login'])
})

// ── 账号（批 4.24）──────────────────────────────────────
const ACCOUNT = { account: '13800138000', password: 'oldtime2026', displayName: '王源铭' }
const OTHER_OWNER = randomUUID()

test('账号：注册 → 本机书架归到账号 → 退出 → 登录 → 换手机登录', async () => {
  const owner = randomUUID()
  await createBook(owner, { title: '奶奶的旧时光' })

  const registered = await request('/api/auth/register', { method: 'POST', owner, body: ACCOUNT })
  assert.equal(registered.res.status, 201)
  const { user, token, recoveryCode, claimed } = registered.json.data
  assert.equal(user.account, ACCOUNT.account)
  assert.equal(user.displayName, ACCOUNT.displayName)
  assert.equal(Object.hasOwn(user, 'password_hash'), false)
  assert.match(recoveryCode, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/)
  assert.equal(claimed.books, 1)
  // 响应里有两个 cookie（匿名身份 + 会话），按逗号拼在一个头里
  const setCookie = registered.res.headers.get('set-cookie')
  assert.match(setCookie, /oldtime_session=[A-Za-z0-9_-]+;/)
  assert.match(setCookie, /HttpOnly/)
  // 服务端只存令牌的哈希，不存令牌本身
  assert.notEqual(db.prepare('SELECT token_hash FROM sessions WHERE user_id = ?').get(user.id).token_hash, token)

  // 原来的匿名身份下已经空了
  const anonymous = await request('/api/books', { owner })
  assert.equal(anonymous.json.data.length, 0)

  // 带着会话令牌（哪怕换一个匿名身份）看到的是账号的书
  const mine = await request('/api/books', { owner: OTHER_OWNER, token })
  assert.equal(mine.json.data.length, 1)
  assert.equal(mine.json.data[0].title, '奶奶的旧时光')

  const me = await request('/api/auth/me', { token })
  assert.equal(me.json.data.user.id, user.id)
  const nobody = await request('/api/auth/me', { owner: OTHER_OWNER })
  assert.equal(nobody.json.data.user, null)

  // 退出：会话删掉，旧令牌失效
  const out = await request('/api/auth/logout', { method: 'POST', token })
  assert.equal(out.res.status, 200)
  assert.match(out.res.headers.get('set-cookie'), /oldtime_session=;/)
  assert.equal((await request('/api/auth/me', { token })).json.data.user, null)
  assert.equal((await request('/api/books', { owner: OTHER_OWNER, token })).json.data.length, 0)

  // 密码错了进不去
  const wrong = await request('/api/auth/login', { method: 'POST', owner, body: { account: ACCOUNT.account, password: 'wrong-password' } })
  assert.equal(wrong.res.status, 401)

  const loggedIn = await request('/api/auth/login', { method: 'POST', owner, body: ACCOUNT })
  assert.equal(loggedIn.res.status, 200)
  assert.equal(loggedIn.json.data.claimed.books, 0)

  // 换一部手机：那边匿名身份下有一本，登录后并进同一个账号
  await createBook(OTHER_OWNER, { title: '另一部手机上的书' })
  const second = await request('/api/auth/login', { method: 'POST', owner: OTHER_OWNER, body: ACCOUNT })
  assert.equal(second.res.status, 200)
  assert.equal(second.json.data.claimed.books, 1)
  const shelf = await request('/api/books', { owner: OTHER_OWNER, token: second.json.data.token })
  assert.deepEqual(shelf.json.data.map((book) => book.title).sort(), ['奶奶的旧时光', '另一部手机上的书'].sort())
})

test('账号：规则、重复注册、连续错密码锁定、找回密码、改密码', async () => {
  const invalidAccount = await request('/api/auth/register', { method: 'POST', body: { account: '12345', password: ACCOUNT.password } })
  assert.equal(invalidAccount.res.status, 400)
  const shortPassword = await request('/api/auth/register', { method: 'POST', body: { account: 'mom@example.com', password: '1234567' } })
  assert.equal(shortPassword.res.status, 400)

  const first = await request('/api/auth/register', { method: 'POST', body: { ...ACCOUNT, account: '  Mom@Example.COM ' } })
  assert.equal(first.res.status, 201)
  assert.equal(first.json.data.user.account, 'mom@example.com')
  const duplicate = await request('/api/auth/register', { method: 'POST', body: { ...ACCOUNT, account: 'mom@example.com' } })
  assert.equal(duplicate.res.status, 409)

  // 连续 5 次密码错：之后即使密码对也被锁 15 分钟
  for (let i = 0; i < 5; i += 1) {
    const failed = await request('/api/auth/login', { method: 'POST', body: { account: 'mom@example.com', password: 'wrong-password' } })
    assert.equal(failed.res.status, 401)
  }
  const locked = await request('/api/auth/login', { method: 'POST', body: { account: 'mom@example.com', password: ACCOUNT.password } })
  assert.equal(locked.res.status, 429)

  // 找回密码：错的恢复码不行；对的恢复码换一张新的，旧令牌全部失效
  db.prepare('UPDATE accounts SET locked_until = NULL WHERE account = ?').run('mom@example.com')
  const badCode = await request('/api/auth/recover', {
    method: 'POST',
    body: { account: 'mom@example.com', recoveryCode: 'AAAA-AAAA-AAAA-AAAA', newPassword: 'newpass2026' },
  })
  assert.equal(badCode.res.status, 401)

  const oldToken = first.json.data.token
  const recovered = await request('/api/auth/recover', {
    method: 'POST',
    body: { account: 'mom@example.com', recoveryCode: first.json.data.recoveryCode, newPassword: 'newpass2026' },
  })
  assert.equal(recovered.res.status, 200)
  assert.notEqual(recovered.json.data.recoveryCode, first.json.data.recoveryCode)
  assert.equal((await request('/api/auth/me', { token: oldToken })).json.data.user, null)

  // 旧恢复码不能再用；新密码能登录，旧密码不能
  const reused = await request('/api/auth/recover', {
    method: 'POST',
    body: { account: 'mom@example.com', recoveryCode: first.json.data.recoveryCode, newPassword: 'thirdpass2026' },
  })
  assert.equal(reused.res.status, 401)
  const withNew = await request('/api/auth/login', { method: 'POST', body: { account: 'mom@example.com', password: 'newpass2026' } })
  assert.equal(withNew.res.status, 200)
  const withOld = await request('/api/auth/login', { method: 'POST', body: { ...ACCOUNT, account: 'mom@example.com' } })
  assert.equal(withOld.res.status, 401)

  // 改密码：当前密码错不行；对的换新令牌，旧令牌失效
  const token = withNew.json.data.token
  const wrongCurrent = await request('/api/auth/password', { method: 'POST', token, body: { currentPassword: 'nope-nope', newPassword: 'thirdpass2026' } })
  assert.equal(wrongCurrent.res.status, 401)
  const changed = await request('/api/auth/password', { method: 'POST', token, body: { currentPassword: 'newpass2026', newPassword: 'thirdpass2026' } })
  assert.equal(changed.res.status, 200)
  assert.equal((await request('/api/auth/me', { token })).json.data.user, null)
  assert.notEqual((await request('/api/auth/me', { token: changed.json.data.token })).json.data.user, null)
  const anonymousChange = await request('/api/auth/password', { method: 'POST', body: { currentPassword: 'x', newPassword: 'thirdpass2026' } })
  assert.equal(anonymousChange.res.status, 401)
})

test('账号：读会话不占尝试额度，只有验密码的接口才限流', async () => {
  // 一家人共用一个 Wi-Fi 时每翻一页就读一次 /me；这些请求不该把 30 次的尝试额度用光（批 4.29）
  for (let i = 0; i < 31; i += 1) {
    const me = await request('/api/auth/me')
    assert.equal(me.res.status, 200)
  }
  const registered = await request('/api/auth/register', { method: 'POST', body: { ...ACCOUNT, account: 'uncle@example.com' } })
  assert.equal(registered.res.status, 201)
  const loggedIn = await request('/api/auth/login', { method: 'POST', body: { ...ACCOUNT, account: 'uncle@example.com' } })
  assert.equal(loggedIn.res.status, 200)
})

test('draft completes into a book and keeps attached assets', async () => {
  const owner = randomUUID()
  const asset = await uploadImage(owner)
  const filePath = join(process.env.OLD_TIME_UPLOADS_DIR, basename(asset.url))

  const created = await request('/api/drafts', {
    method: 'POST',
    owner,
    body: {
      ownerName: '王奶奶',
      photos: [{ imageUrl: asset.url, story: '这张照片是孩子小时候。' }],
    },
  })
  assert.equal(created.res.status, 201)

  const draft = created.json.data
  const collaborator = randomUUID()
  const sharedDraft = await request(`/api/drafts/${draft.id}`, { owner: collaborator })
  assert.equal(sharedDraft.res.status, 200)
  assert.equal(Object.hasOwn(sharedDraft.json.data, 'owner_id'), false)
  const completed = await request(`/api/drafts/${draft.id}/complete`, { method: 'POST', owner: collaborator })
  assert.equal(completed.res.status, 200)
  assert.match(completed.json.data.share_slug, /^[A-Za-z0-9_-]{16}$/)
  assert.equal(completed.json.data.pages.length, 1)
  assert.equal(Object.hasOwn(completed.json.data, 'owner_id'), false)

  const completedAgain = await request(`/api/drafts/${draft.id}/complete`, { method: 'POST', owner })
  assert.equal(completedAgain.res.status, 409)

  // 并发成书：两个请求同时到，只能成一本
  const [raceA, raceB] = await Promise.all([
    request(`/api/drafts/${draft.id}/complete`, { method: 'POST', owner }),
    request(`/api/drafts/${draft.id}/complete`, { method: 'POST', owner: collaborator }),
  ])
  assert.deepEqual([raceA.res.status, raceB.res.status].sort(), [409, 409])
  const shelf = await request('/api/books', { owner })
  assert.equal(shelf.json.data.length, 1)

  const deleted = await request(`/api/drafts/${draft.id}`, { method: 'DELETE', owner })
  assert.equal(deleted.res.status, 200)
  assert.ok(existsSync(filePath))

  const bookId = completed.json.data.id
  const deleteBook = await request(`/api/books/${bookId}`, { method: 'DELETE', owner })
  assert.equal(deleteBook.res.status, 200)
  assert.ok(existsSync(filePath))

  db.prepare("UPDATE books SET deleted_at = datetime('now', '-1 day') WHERE id = ?").run(bookId)
  const purged = purgeDeletedBooks(db, { olderThanDays: 0 })
  deleteAssetFiles(purged.assets)
  assert.equal(existsSync(filePath), false)
})

test('every response carries a request id and failed requests quote it', async () => {
  const generated = await request('/api/health')
  assert.match(generated.res.headers.get('x-request-id'), /^[0-9a-f-]{36}$/)

  const echoed = await fetch(`${base}/api/health`, { headers: { 'x-request-id': 'trace-abc-123' } })
  assert.equal(echoed.headers.get('x-request-id'), 'trace-abc-123')

  const rejected = await fetch(`${base}/api/health`, { headers: { 'x-request-id': 'short' } })
  assert.match(rejected.headers.get('x-request-id'), /^[0-9a-f-]{36}$/)

  const failed = await request(`/api/books/${randomUUID()}`, { method: 'PATCH', owner: randomUUID(), body: { title: '改个名字' } })
  assert.equal(failed.res.status, 404)
  assert.equal(failed.json.requestId, failed.res.headers.get('x-request-id'))
})

test('logged paths never carry share tokens or draft ids', () => {
  assert.equal(redactPath('/api/books/slug/2I9EP63Zxg8eu9Zr'), '/api/books/slug/:token')
  assert.equal(redactPath('/api/s/2I9EP63Zxg8eu9Zr'), '/api/s/:token')
  assert.equal(redactPath(`/api/drafts/${randomUUID()}/photos/${randomUUID()}`), '/api/drafts/:id/photos/:id')
  assert.equal(redactPath('/api/books'), '/api/books')
})

test('share card page carries the title, cover and page count for link previews', async () => {
  const owner = randomUUID()
  const photo = await uploadImage(owner)
  const book = await createBook(owner, {
    title: '1998年春节，全家吃年夜饭',
    ownerName: '1998年春节，全家吃年夜饭',
    coverImageUrl: photo.url,
    pages: [
      { pageIndex: 1, imageUrl: photo.url, thumbnailUrl: photo.thumbnail, rawStory: '第一篇' },
      { pageIndex: 2, imageUrl: photo.url, rawStory: '第二篇' },
    ],
  })

  const res = await fetch(`${base}/api/s/${book.share_token}`)
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type'), /text\/html/)
  const html = await res.text()
  assert.match(html, /<title>1998年春节，全家吃年夜饭 · 旧时光<\/title>/)
  assert.match(html, /共 2 篇回忆，点开就能翻阅。/)
  // 本地缩略图是 WebP，微信不一定认，卡片退回 JPEG 原图
  assert.ok(html.includes(`<meta property="og:image" content="${base}${photo.url}">`))
  assert.ok(html.includes(`<meta http-equiv="refresh" content="0; url=${base}/#/share/${book.share_token}">`))
  assert.ok(!html.includes('owner_id'))

  const tricky = await createBook(owner, { title: '<script>alert(1)</script>' })
  const trickyHtml = await (await fetch(`${base}/api/s/${tricky.share_token}`)).text()
  assert.ok(!trickyHtml.includes('<script>alert(1)</script>'))
  assert.ok(trickyHtml.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))

  const missing = await fetch(`${base}/api/s/short`)
  assert.equal(missing.status, 404)
  const missingHtml = await missing.text()
  assert.match(missingHtml, /这个链接已经打不开了/)
  assert.ok(!missingHtml.includes('http-equiv="refresh"'))

  // 进了回收站的书，卡片页也打不开
  await request(`/api/books/${book.id}`, { owner, method: 'DELETE' })
  assert.equal((await fetch(`${base}/api/s/${book.share_token}`)).status, 404)
})

test('backup verifies itself, prunes by retention, and restores the whole database', async () => {
  const dir = join(tempDir, 'backups')
  const first = await createBackup(db, { dir, keep: 1, now: new Date('2026-12-14T00:00:00.000Z') })
  assert.ok(existsSync(first.file))
  assert.equal(first.counts.books, db.prepare('SELECT COUNT(*) AS total FROM books').get().total)
  assert.equal(first.counts.pages, db.prepare('SELECT COUNT(*) AS total FROM pages').get().total)
  assert.equal(first.pruned.length, 0)

  const second = await createBackup(db, { dir, keep: 1, now: new Date('2026-12-15T00:00:00.000Z') })
  assert.equal(existsSync(first.file), false)
  assert.deepEqual(second.pruned, [first.file])

  // 恢复演练：把备份覆盖到一个被改坏的库上，内容应与备份完全一致
  const target = join(tempDir, 'restore.db')
  copyFileSync(second.file, target)
  const scratch = createDatabase(target)
  scratch.prepare('DELETE FROM books').run()
  assert.equal(scratch.prepare('SELECT COUNT(*) AS total FROM books').get().total, 0)
  scratch.close()

  const restored = restoreBackup({ source: second.file, target, dir, now: new Date('2026-12-16T00:00:00.000Z') })
  assert.deepEqual(restored.counts, second.counts)
  assert.ok(existsSync(join(restored.savedAs, 'restore.db')))
  assert.deepEqual(verifyBackup(target).counts, second.counts)

  assert.throws(() => verifyBackup(join(tempDir, 'missing.db')), /备份文件不存在/)
})
