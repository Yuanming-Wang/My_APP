// Sites Edge Function 的本地行为测试（假数据库 + 假存储）。
// 覆盖：建书、列表分页、owner 隔离、分享、回收站、签名上传与媒体跳转、协作草稿全流程。
import test from 'node:test'
import assert from 'node:assert/strict'
import { application } from '../../sites-function/routes.mjs'
import { createFakeDb, createFakeStorage, FakeBackendError } from './fakes.mjs'

const OWNER = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const BASE = 'https://site.test/functions/v1/app'
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46])

function setup(db = createFakeDb()) {
  const storage = createFakeStorage()
  const handle = application({ db, storage, BackendError: FakeBackendError })
  const call = (path, { method = 'GET', owner = OWNER, body, token } = {}) =>
    handle({
      request: new Request(`${BASE}${path}`, {
        method,
        headers: {
          ...(owner ? { 'x-owner-id': owner } : {}),
          ...(token ? { 'x-session-token': token } : {}),
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      }),
    })
  const json = async (response) => ({ status: response.status, body: await response.json() })
  return { db, storage, call, json }
}

async function uploadImage(ctx, { thumbnail = false, owner } = {}) {
  const intent = await ctx.json(
    await ctx.call('/api/uploads/intent', {
      method: 'POST',
      owner,
      body: {
        kind: 'image',
        mimeType: 'image/jpeg',
        size: 2048,
        originalName: 'photo.jpg',
        ...(thumbnail ? { thumbnail: { mimeType: 'image/jpeg', size: 1024 } } : {}),
      },
    }),
  )
  assert.equal(intent.status, 201)
  const { id, uploadUrl, thumbnailUploadUrl, url } = intent.body.data
  const pathOf = (signed) => signed.replace('/__upload__/', '').split('?')[0]
  ctx.storage.put(pathOf(uploadUrl), JPEG, 'image/jpeg')
  if (thumbnailUploadUrl) ctx.storage.put(pathOf(thumbnailUploadUrl), JPEG, 'image/jpeg')
  const done = await ctx.json(await ctx.call(`/api/uploads/${id}/complete`, { method: 'POST', owner }))
  assert.equal(done.status, 200)
  return { id, url, thumbnailUrl: intent.body.data.thumbnailUrl }
}

const bookInput = (imageUrl, extra = {}) => ({
  title: '奶奶的旧时光',
  ownerName: '张奶奶',
  subtitle: '一九八八年的夏天',
  theme: 'years_gold',
  certificateText: '记录一段珍贵旧时光。',
  coverImageUrl: imageUrl,
  pages: [
    {
      pageIndex: 1,
      imageUrl,
      mediaType: 'image',
      thumbnailUrl: imageUrl,
      rawStory: '那年夏天，全家人一起在院子里乘凉。',
      chapterTitle: '第一章 · 这一刻',
      polishedStory: '那年夏天，全家人一起在院子里乘凉。',
    },
  ],
  ...extra,
})

test('健康检查与未知接口', async () => {
  const ctx = setup()
  const health = await ctx.json(await ctx.call('/api/health'))
  assert.equal(health.status, 200)
  assert.equal(health.body.status, 'ok')

  const missing = await ctx.json(await ctx.call('/api/nope'))
  assert.equal(missing.status, 404)
  assert.equal(missing.body.success, false)
})

test('建书 → 列表分页 → 详情', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)

  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: bookInput(media.url) }))
  assert.equal(created.status, 201)
  const book = created.body.data
  assert.equal(book.title, '奶奶的旧时光')
  assert.equal(book.pages.length, 1)
  assert.equal(book.pages[0].page_index, 1)
  assert.match(book.archive_no, /^OT-\d{4}-\d{3}$/)
  assert.equal(book.share_slug, book.share_token)
  assert.equal(book.cover_image_url, media.url)

  const attached = ctx.db.store.tables.assets.find((row) => row.url === media.url)
  assert.equal(attached.book_id, book.id)
  assert.equal(attached.status, 'ready')

  for (let i = 0; i < 2; i += 1) {
    await ctx.call('/api/books', { method: 'POST', body: bookInput(media.url, { title: `第 ${i + 2} 本` }) })
  }

  const page1 = await ctx.json(await ctx.call('/api/books?page=1&limit=2'))
  assert.equal(page1.body.data.length, 2)
  assert.equal(page1.body.pagination.total, 3)
  assert.equal(page1.body.pagination.totalPages, 2)
  assert.equal(page1.body.pagination.hasNext, true)
  assert.equal(page1.body.pagination.hasPrev, false)

  const page2 = await ctx.json(await ctx.call('/api/books?page=2&limit=2'))
  assert.equal(page2.body.data.length, 1)
  assert.equal(page2.body.pagination.hasPrev, true)

  const detail = await ctx.json(await ctx.call(`/api/books/${book.id}`))
  assert.equal(detail.status, 200)
  assert.equal(detail.body.data.pages.length, 1)
})

test('建书参数校验', async () => {
  const ctx = setup()
  const invalid = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: { title: '', ownerName: '' } }))
  assert.equal(invalid.status, 400)
  assert.equal(invalid.body.error, '请求验证失败')
  assert.ok(Array.isArray(invalid.body.details))

  const external = await ctx.json(
    await ctx.call('/api/books', {
      method: 'POST',
      body: bookInput('https://evil.example.com/x.jpg'),
    }),
  )
  assert.equal(external.status, 400)
})

test('owner 隔离与分享链接', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)
  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: bookInput(media.url) }))
  const book = created.body.data

  const otherList = await ctx.json(await ctx.call('/api/books', { owner: OTHER }))
  assert.equal(otherList.body.data.length, 0)

  const otherDetail = await ctx.json(await ctx.call(`/api/books/${book.id}`, { owner: OTHER }))
  assert.equal(otherDetail.status, 404)

  const shared = await ctx.json(await ctx.call(`/api/books/slug/${book.share_token}`, { owner: '' }))
  assert.equal(shared.status, 200)
  assert.equal(shared.body.data.owner_id, undefined)
  assert.equal(shared.body.data.pages.length, 1)

  const badSlug = await ctx.json(await ctx.call('/api/books/slug/short', { owner: '' }))
  assert.equal(badSlug.status, 404)
  assert.equal(badSlug.body.error, '书籍不存在或链接已失效')
})

test('回收站：软删除 → 列表消失 → 恢复', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)
  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: bookInput(media.url) }))
  const book = created.body.data

  const deleted = await ctx.json(await ctx.call(`/api/books/${book.id}`, { method: 'DELETE' }))
  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.message, '书籍已移入回收站')

  const list = await ctx.json(await ctx.call('/api/books'))
  assert.equal(list.body.data.length, 0)

  const trash = await ctx.json(await ctx.call('/api/books/trash'))
  assert.equal(trash.body.data.length, 1)
  assert.equal(trash.body.data[0].pages, undefined)

  const restored = await ctx.json(await ctx.call(`/api/books/${book.id}/restore`, { method: 'POST' }))
  assert.equal(restored.status, 200)
  assert.equal(restored.body.data.deleted_at, null)

  const after = await ctx.json(await ctx.call('/api/books'))
  assert.equal(after.body.data.length, 1)
})

test('更新书籍：封面必须来自内页，书页必须存在', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)
  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: bookInput(media.url) }))
  const book = created.body.data
  const pageId = book.pages[0].id

  const badCover = await ctx.json(
    await ctx.call(`/api/books/${book.id}`, { method: 'PATCH', body: { coverImageUrl: '/functions/v1/app/api/media/other' } }),
  )
  assert.equal(badCover.status, 400)
  assert.equal(badCover.body.error, '请使用本册内页的照片或视频封面')

  const updated = await ctx.json(
    await ctx.call(`/api/books/${book.id}`, {
      method: 'PATCH',
      body: { title: '爷爷的旧时光', pages: [{ id: pageId, story: '换一段故事。', chapterTitle: '第二章 · 那天' }] },
    }),
  )
  assert.equal(updated.status, 200)
  assert.equal(updated.body.data.title, '爷爷的旧时光')
  assert.equal(updated.body.data.pages[0].raw_story, '换一段故事。')
  assert.equal(updated.body.data.pages[0].chapter_title, '第二章 · 那天')

  const badPage = await ctx.json(
    await ctx.call(`/api/books/${book.id}`, { method: 'PATCH', body: { pages: [{ id: crypto.randomUUID(), story: 'x' }] } }),
  )
  assert.equal(badPage.status, 400)
  assert.equal(badPage.body.error, '书页不存在')

  const nothing = await ctx.json(await ctx.call(`/api/books/${book.id}`, { method: 'PATCH', body: {} }))
  assert.equal(nothing.status, 400)
  assert.equal(nothing.body.error, '没有可更新的字段')
})

test('签名上传：体积与格式拦截、未上传完成不可用、媒体跳转到签名地址', async () => {
  const ctx = setup()

  const tooBig = await ctx.json(
    await ctx.call('/api/uploads/intent', {
      method: 'POST',
      body: { kind: 'image', mimeType: 'image/jpeg', size: 11 * 1024 * 1024, originalName: 'big.jpg' },
    }),
  )
  assert.equal(tooBig.status, 413)

  const badMime = await ctx.json(
    await ctx.call('/api/uploads/intent', {
      method: 'POST',
      body: { kind: 'image', mimeType: 'application/pdf', size: 1024, originalName: 'x.pdf' },
    }),
  )
  assert.equal(badMime.status, 400)

  const intent = await ctx.json(
    await ctx.call('/api/uploads/intent', {
      method: 'POST',
      body: {
        kind: 'image',
        mimeType: 'image/jpeg',
        size: 2048,
        originalName: 'photo.jpg',
        thumbnail: { mimeType: 'image/jpeg', size: 1024 },
      },
    }),
  )
  assert.equal(intent.status, 201)
  const { id, uploadUrl, thumbnailUploadUrl, url, thumbnailUrl } = intent.body.data
  assert.ok(uploadUrl.startsWith('/__upload__/'))
  assert.ok(thumbnailUploadUrl.startsWith('/__upload__/'))
  assert.equal(url, `/functions/v1/app/api/media/${id}`)
  assert.equal(thumbnailUrl, `/functions/v1/app/api/media/${id}?variant=thumb`)

  const early = await ctx.json(await ctx.call(`/api/uploads/${id}/complete`, { method: 'POST' }))
  assert.equal(early.status, 409)

  const pendingMedia = await ctx.call(`/api/media/${id}`)
  assert.equal(pendingMedia.status, 409)

  const pathOf = (signed) => signed.replace('/__upload__/', '').split('?')[0]
  ctx.storage.put(pathOf(uploadUrl), JPEG, 'image/jpeg')
  ctx.storage.put(pathOf(thumbnailUploadUrl), JPEG, 'image/jpeg')

  const done = await ctx.json(await ctx.call(`/api/uploads/${id}/complete`, { method: 'POST' }))
  assert.equal(done.status, 200)
  assert.equal(done.body.data.status, 'ready')

  const media = await ctx.call(`/api/media/${id}`)
  assert.equal(media.status, 302)
  assert.match(media.headers.get('location'), /^\/__download__\/uploads\//)

  const thumb = await ctx.call(`/api/media/${id}?variant=thumb`)
  assert.equal(thumb.status, 302)
  assert.match(thumb.headers.get('location'), /_thumb/)

  const notImage = await ctx.json(
    await ctx.call('/api/uploads/intent', {
      method: 'POST',
      body: { kind: 'image', mimeType: 'image/png', size: 1024, originalName: 'fake.png' },
    }),
  )
  const fakePath = notImage.body.data.uploadUrl.replace('/__upload__/', '').split('?')[0]
  ctx.storage.put(fakePath, new Uint8Array([1, 2, 3, 4]), 'image/png')
  const rejected = await ctx.json(await ctx.call(`/api/uploads/${notImage.body.data.id}/complete`, { method: 'POST' }))
  assert.equal(rejected.status, 422)

  const otherOwner = await ctx.json(await ctx.call(`/api/uploads/${id}/complete`, { method: 'POST', owner: OTHER }))
  assert.equal(otherOwner.status, 404)
})

test('协作草稿：创建 → 读故事 → 完成成书 → 不可重复完成', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)

  const created = await ctx.json(
    await ctx.call('/api/drafts', {
      method: 'POST',
      body: { ownerName: '李爷爷', photos: [{ imageUrl: media.url, story: '' }, { imageUrl: media.url, story: '第二张的故事' }] },
    }),
  )
  assert.equal(created.status, 201)
  const draft = created.body.data
  assert.equal(draft.status, 'pending')
  assert.equal(draft.photos.length, 2)

  const shared = await ctx.json(await ctx.call(`/api/drafts/${draft.id}`, { owner: '' }))
  assert.equal(shared.status, 200)
  assert.equal(shared.body.data.owner_id, undefined)

  const photoId = draft.photos[0].id
  const updated = await ctx.json(
    await ctx.call(`/api/drafts/${draft.id}/photos/${photoId}`, { method: 'PUT', body: { story: '第一张的故事' } }),
  )
  assert.equal(updated.status, 200)
  assert.equal(updated.body.data.story, '第一张的故事')

  const completed = await ctx.json(await ctx.call(`/api/drafts/${draft.id}/complete`, { method: 'POST', owner: '' }))
  assert.equal(completed.status, 200)
  const book = completed.body.data
  // 书名就是草稿里写下的那件事
  assert.equal(book.title, '李爷爷')
  assert.equal(book.owner_id, undefined)
  assert.equal(book.pages.length, 2)
  assert.equal(book.pages[0].raw_story, '第一张的故事')
  assert.equal(book.pages[0].chapter_title, '第一章 · 这一刻')
  assert.equal(book.owner_name, '李爷爷')

  const again = await ctx.json(await ctx.call(`/api/drafts/${draft.id}/complete`, { method: 'POST', owner: '' }))
  assert.equal(again.status, 409)
  assert.equal(again.body.error, '草稿已完成')

  const locked = await ctx.json(
    await ctx.call(`/api/drafts/${draft.id}/photos/${photoId}`, { method: 'PUT', body: { story: '再改一次' } }),
  )
  assert.equal(locked.status, 409)
})

test('协作草稿：带上基准的条件写入不会盖掉家人先存的文字', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)
  const created = await ctx.json(
    await ctx.call('/api/drafts', { method: 'POST', body: { ownerName: '李爷爷', photos: [{ imageUrl: media.url, story: '原本的故事' }] } }),
  )
  assert.equal(created.status, 201)
  const draft = created.body.data
  const photoId = draft.photos[0].id
  const put = async (body) => ctx.json(await ctx.call(`/api/drafts/${draft.id}/photos/${photoId}`, { method: 'PUT', body }))

  // 基准对得上：正常写入，返回服务端存下的文字
  const mine = await put({ story: '我写的第一版', base: '原本的故事' })
  assert.equal(mine.status, 200)
  assert.equal(mine.body.data.story, '我写的第一版')

  // 家人先一步存了新的字（不带基准 = 明确覆盖）
  const family = await put({ story: '家人写的字' })
  assert.equal(family.status, 200)

  // 我拿旧基准再存：被拒，服务端文字原样保留
  const stale = await put({ story: '我的旧版', base: '我写的第一版' })
  assert.equal(stale.status, 409)
  const after = await ctx.json(await ctx.call(`/api/drafts/${draft.id}`, { owner: '' }))
  assert.equal(after.body.data.photos[0].story, '家人写的字')

  // 用户拍板要覆盖：不带基准照旧写入
  const forced = await put({ story: '我拍板的这版' })
  assert.equal(forced.status, 200)
  assert.equal(forced.body.data.story, '我拍板的这版')

  // 基准对不上、照片也不存在：404 而不是 409
  const missing = await ctx.json(
    await ctx.call(`/api/drafts/${draft.id}/photos/${crypto.randomUUID()}`, { method: 'PUT', body: { story: 'x', base: 'y' } }),
  )
  assert.equal(missing.status, 404)
})

test('草稿删除会清掉未绑定的上传对象', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)
  const created = await ctx.json(
    await ctx.call('/api/drafts', { method: 'POST', body: { ownerName: '王奶奶', photos: [{ imageUrl: media.url, story: '' }] } }),
  )
  const draftId = created.body.data.id
  assert.equal(ctx.db.store.tables.assets.length, 1)

  const deleted = await ctx.json(await ctx.call(`/api/drafts/${draftId}`, { method: 'DELETE' }))
  assert.equal(deleted.status, 200)
  assert.equal(deleted.body.message, '草稿已删除')
  assert.equal(ctx.db.store.tables.assets.length, 0)
  assert.equal(ctx.storage.objects.size, 0)

  const missing = await ctx.json(await ctx.call(`/api/drafts/${draftId}`))
  assert.equal(missing.status, 404)
})

test('缺少 owner 标识时拒绝写入', async () => {
  const ctx = setup()
  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', owner: '', body: bookInput('/x.jpg') }))
  assert.equal(created.status, 400)
  assert.equal(created.body.error, '缺少身份标识，请刷新页面后重试。')
})

test('书籍和草稿都不能超过 12 页', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)
  const page = { imageUrl: media.url, mediaType: 'image', rawStory: '故事', chapterTitle: '第一章' }
  const book = await ctx.json(
    await ctx.call('/api/books', {
      method: 'POST',
      body: bookInput(media.url, { pages: Array.from({ length: 13 }, (_, index) => ({ ...page, pageIndex: index + 1 })) }),
    }),
  )
  assert.equal(book.status, 400)
  assert.ok(book.body.details.some((detail) => detail.includes('最多 12 页')))

  const draft = await ctx.json(
    await ctx.call('/api/drafts', {
      method: 'POST',
      body: { ownerName: '李爷爷', photos: Array.from({ length: 13 }, () => ({ imageUrl: media.url, story: '' })) },
    }),
  )
  assert.equal(draft.status, 400)
  assert.ok(draft.body.details.some((detail) => detail.includes('最多 12 张')))

  // 校验失败不能留下半截数据
  assert.equal(ctx.db.store.tables.books.length, 0)
  assert.equal(ctx.db.store.tables.drafts.length, 0)
  assert.equal(ctx.db.store.tables.draft_photos.length, 0)
})

test('上传签名受主人存储上限约束，别人的占用不算', async () => {
  const ctx = setup()
  const intentBody = { kind: 'image', mimeType: 'image/jpeg', size: 4096, originalName: 'photo.jpg' }
  ctx.db.store.tables.assets.push({
    id: crypto.randomUUID(),
    owner_id: OWNER,
    kind: 'image',
    url: '/functions/v1/app/api/media/seed',
    object_path: 'uploads/seed.jpg',
    thumbnail_path: null,
    thumbnail_url: null,
    book_id: null,
    status: 'ready',
    size: 2 * 1024 ** 3 - 1024,
    original_name: 'seed.jpg',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  })

  const full = await ctx.json(await ctx.call('/api/uploads/intent', { method: 'POST', body: intentBody }))
  assert.equal(full.status, 413)
  assert.equal(full.body.error, '存储空间不足，请稍后再试。')

  const other = await ctx.json(await ctx.call('/api/uploads/intent', { method: 'POST', owner: OTHER, body: intentBody }))
  assert.equal(other.status, 201)
})

test('两个人同时点「成书」只留下一本', async () => {
  const raw = createFakeDb()
  // 抢跑模拟：成书写入前，另一个请求已经把草稿标成 completed
  const db = {
    store: raw.store,
    from(table) {
      const query = raw.from(table)
      if (table === 'drafts') {
        const update = query.update.bind(query)
        query.update = (payload) => {
          if (payload?.status === 'completed') {
            for (const row of raw.store.tables.drafts) if (row.status === 'pending') row.status = 'completed'
          }
          return update(payload)
        }
      }
      return query
    },
  }
  const ctx = setup(db)
  const media = await uploadImage(ctx)
  const created = await ctx.json(
    await ctx.call('/api/drafts', { method: 'POST', body: { ownerName: '李爷爷', photos: [{ imageUrl: media.url, story: '故事' }] } }),
  )
  const draftId = created.body.data.id

  const completed = await ctx.json(await ctx.call(`/api/drafts/${draftId}/complete`, { method: 'POST', owner: '' }))
  assert.equal(completed.status, 409)
  assert.equal(completed.body.error, '草稿已完成')
  assert.equal(ctx.db.store.tables.books.length, 0)
  assert.equal(ctx.db.store.tables.pages.length, 0)
  assert.equal(ctx.db.store.tables.assets.find((row) => row.url === media.url).book_id, null)
  assert.equal(ctx.storage.objects.size, 1)
})

test('删草稿不会毁掉别人上传的照片，也不会毁掉另一份草稿还在用的照片', async () => {
  const ctx = setup()
  const mine = await uploadImage(ctx)
  const foreign = await uploadImage(ctx, { owner: OTHER })

  const draftA = (
    await ctx.json(
      await ctx.call('/api/drafts', {
        method: 'POST',
        body: { ownerName: '李爷爷', photos: [{ imageUrl: mine.url, story: '' }, { imageUrl: foreign.url, story: '' }] },
      }),
    )
  ).body.data
  const draftB = (
    await ctx.json(
      await ctx.call('/api/drafts', { method: 'POST', body: { ownerName: '王奶奶', photos: [{ imageUrl: mine.url, story: '' }] } }),
    )
  ).body.data
  assert.equal(ctx.db.store.tables.assets.length, 2)

  const deletedA = await ctx.json(await ctx.call(`/api/drafts/${draftA.id}`, { method: 'DELETE' }))
  assert.equal(deletedA.status, 200)
  assert.deepEqual(ctx.db.store.tables.assets.map((row) => row.url).sort(), [mine.url, foreign.url].sort())
  assert.equal(ctx.storage.objects.size, 2)
  const stillThere = await ctx.json(await ctx.call(`/api/drafts/${draftB.id}`, { owner: '' }))
  assert.equal(stillThere.body.data.photos[0].image_url, mine.url)

  const deletedB = await ctx.json(await ctx.call(`/api/drafts/${draftB.id}`, { method: 'DELETE' }))
  assert.equal(deletedB.status, 200)
  assert.deepEqual(ctx.db.store.tables.assets.map((row) => row.url), [foreign.url])
  assert.equal(ctx.storage.objects.size, 1)
})

test('认领旧书的公开接口已经下线', async () => {
  const ctx = setup()
  const res = await ctx.json(await ctx.call('/api/books/claim-legacy', { method: 'POST', body: {} }))
  assert.equal(res.status, 404)
  assert.equal(res.body.error, '接口不存在')
})

test('每个响应都带请求编号，出错时正文里也带着同一个编号', async () => {
  const ctx = setup()
  const health = await ctx.call('/api/health')
  assert.match(health.headers.get('x-request-id'), /^[0-9a-f-]{36}$/)

  const missingResponse = await ctx.call('/api/nope')
  const missing = await missingResponse.json()
  assert.equal(missingResponse.status, 404)
  assert.equal(missing.requestId, missingResponse.headers.get('x-request-id'))

  const invalidResponse = await ctx.call('/api/books', { method: 'POST', body: { title: '' } })
  const invalid = await invalidResponse.json()
  assert.equal(invalidResponse.status, 400)
  assert.equal(invalid.requestId, invalidResponse.headers.get('x-request-id'))
  assert.ok(Array.isArray(invalid.details))
})

test('分享卡片页：带书名、封面和篇数；失效链接给 404 页面', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx, { thumbnail: true })
  const input = bookInput(media.url)
  input.pages[0].thumbnailUrl = media.thumbnailUrl
  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: input }))
  const book = created.body.data

  const response = await ctx.call(`/s/${book.share_token}`, { owner: '' })
  assert.equal(response.status, 200)
  assert.match(response.headers.get('content-type'), /text\/html/)
  const html = await response.text()
  assert.match(html, /<title>奶奶的旧时光 · 旧时光<\/title>/)
  assert.match(html, /共 1 篇回忆，点开就能翻阅。/)
  // 云端缩略图是浏览器生成的 JPEG，可以直接进卡片
  assert.ok(html.includes(`<meta property="og:image" content="https://site.test${media.thumbnailUrl}">`))
  assert.ok(html.includes(`<meta http-equiv="refresh" content="0; url=https://site.test/#/share/${book.share_token}">`))
  assert.ok(!html.includes('owner_id'))

  const missing = await ctx.call('/s/short', { owner: '' })
  assert.equal(missing.status, 404)
  const missingHtml = await missing.text()
  assert.match(missingHtml, /这个链接已经打不开了/)
  assert.ok(!missingHtml.includes('http-equiv="refresh"'))

  // 进了回收站的书，卡片页也打不开
  await ctx.call(`/api/books/${book.id}`, { method: 'DELETE' })
  assert.equal((await ctx.call(`/s/${book.share_token}`, { owner: '' })).status, 404)
})

// ── 账号（批 4.24）──────────────────────────────────────
const ACCOUNT = { account: '13800138000', password: 'oldtime2026', displayName: '王源铭' }

test('注册 → 本机书架归到账号 → 退出 → 登录 → 换手机登录', async () => {
  const ctx = setup()
  const media = await uploadImage(ctx)
  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: bookInput(media.url) }))
  assert.equal(created.status, 201)

  const registered = await ctx.call('/api/auth/register', { method: 'POST', body: ACCOUNT })
  const registeredBody = await registered.json()
  assert.equal(registered.status, 201)
  const { user, token, recoveryCode, claimed } = registeredBody.data
  assert.equal(user.account, ACCOUNT.account)
  assert.equal(user.displayName, ACCOUNT.displayName)
  assert.equal(Object.hasOwn(user, 'password_hash'), false)
  assert.match(recoveryCode, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/)
  assert.equal(claimed.books, 1)
  assert.equal(claimed.assets, 1)
  assert.match(
    registered.headers.get('set-cookie'),
    /^oldtime_session=[A-Za-z0-9_-]+; Path=\/; Max-Age=2592000; HttpOnly; SameSite=Lax; Secure$/,
  )
  // 服务端只存令牌的哈希，不存令牌本身
  assert.notEqual(ctx.db.store.tables.sessions[0].token_hash, token)

  // 原来的匿名身份下已经空了
  const anonymous = await ctx.json(await ctx.call('/api/books'))
  assert.equal(anonymous.body.data.length, 0)

  // 带着会话令牌（哪怕换一个匿名身份）看到的是账号的书
  const mine = await ctx.json(await ctx.call('/api/books', { token, owner: OTHER }))
  assert.equal(mine.body.data.length, 1)
  assert.equal(mine.body.data[0].title, '奶奶的旧时光')

  const me = await ctx.json(await ctx.call('/api/auth/me', { token }))
  assert.equal(me.body.data.user.id, user.id)
  const nobody = await ctx.json(await ctx.call('/api/auth/me', { owner: '' }))
  assert.equal(nobody.body.data.user, null)

  // 退出：会话删掉，旧令牌失效
  const out = await ctx.call('/api/auth/logout', { method: 'POST', token })
  assert.equal(out.status, 200)
  assert.match(out.headers.get('set-cookie'), /^oldtime_session=;/)
  assert.equal((await ctx.json(await ctx.call('/api/auth/me', { token }))).body.data.user, null)
  assert.equal((await ctx.json(await ctx.call('/api/books', { token, owner: OTHER }))).body.data.length, 0)

  // 密码错了进不去
  const wrong = await ctx.json(
    await ctx.call('/api/auth/login', { method: 'POST', body: { account: ACCOUNT.account, password: 'wrong-password' } }),
  )
  assert.equal(wrong.status, 401)

  const loggedIn = await ctx.json(await ctx.call('/api/auth/login', { method: 'POST', body: ACCOUNT }))
  assert.equal(loggedIn.status, 200)
  assert.equal(loggedIn.body.data.claimed.books, 0)

  // 换一部手机：那边匿名身份下有一本，登录后并进同一个账号
  const otherMedia = await uploadImage(ctx, { owner: OTHER })
  await ctx.call('/api/books', { method: 'POST', owner: OTHER, body: bookInput(otherMedia.url, { title: '另一部手机上的书' }) })
  const second = await ctx.json(await ctx.call('/api/auth/login', { method: 'POST', owner: OTHER, body: ACCOUNT }))
  assert.equal(second.status, 200)
  assert.equal(second.body.data.claimed.books, 1)
  const shelf = await ctx.json(await ctx.call('/api/books', { token: second.body.data.token, owner: OTHER }))
  assert.deepEqual(shelf.body.data.map((book) => book.title).sort(), ['奶奶的旧时光', '另一部手机上的书'].sort())
})

test('账号规则、重复注册、连续错密码锁定、找回密码、改密码', async () => {
  const ctx = setup()
  const invalidAccount = await ctx.json(
    await ctx.call('/api/auth/register', { method: 'POST', body: { account: '12345', password: ACCOUNT.password } }),
  )
  assert.equal(invalidAccount.status, 400)
  const shortPassword = await ctx.json(
    await ctx.call('/api/auth/register', { method: 'POST', body: { account: ACCOUNT.account, password: '1234567' } }),
  )
  assert.equal(shortPassword.status, 400)

  const first = await ctx.json(
    await ctx.call('/api/auth/register', { method: 'POST', body: { ...ACCOUNT, account: '  Mom@Example.COM ' } }),
  )
  assert.equal(first.status, 201)
  assert.equal(first.body.data.user.account, 'mom@example.com')
  const duplicate = await ctx.json(
    await ctx.call('/api/auth/register', { method: 'POST', body: { ...ACCOUNT, account: 'mom@example.com' } }),
  )
  assert.equal(duplicate.status, 409)

  // 连续 5 次密码错：之后即使密码对也被锁 15 分钟
  for (let i = 0; i < 5; i += 1) {
    const failed = await ctx.json(
      await ctx.call('/api/auth/login', { method: 'POST', body: { account: 'mom@example.com', password: 'wrong-password' } }),
    )
    assert.equal(failed.status, 401)
  }
  const locked = await ctx.json(await ctx.call('/api/auth/login', { method: 'POST', body: { account: 'mom@example.com', password: ACCOUNT.password } }))
  assert.equal(locked.status, 429)

  // 找回密码：错的恢复码不行；对的恢复码换一张新的，旧令牌全部失效
  const stored = ctx.db.store.tables.accounts[0]
  stored.locked_until = null
  const badCode = await ctx.json(
    await ctx.call('/api/auth/recover', {
      method: 'POST',
      body: { account: 'mom@example.com', recoveryCode: 'AAAA-AAAA-AAAA-AAAA', newPassword: 'newpass2026' },
    }),
  )
  assert.equal(badCode.status, 401)

  const oldToken = first.body.data.token
  const recovered = await ctx.json(
    await ctx.call('/api/auth/recover', {
      method: 'POST',
      body: { account: 'mom@example.com', recoveryCode: first.body.data.recoveryCode, newPassword: 'newpass2026' },
    }),
  )
  assert.equal(recovered.status, 200)
  assert.notEqual(recovered.body.data.recoveryCode, first.body.data.recoveryCode)
  assert.equal((await ctx.json(await ctx.call('/api/auth/me', { token: oldToken }))).body.data.user, null)

  // 旧恢复码不能再用；新密码能登录，旧密码不能
  const reused = await ctx.json(
    await ctx.call('/api/auth/recover', {
      method: 'POST',
      body: { account: 'mom@example.com', recoveryCode: first.body.data.recoveryCode, newPassword: 'thirdpass2026' },
    }),
  )
  assert.equal(reused.status, 401)
  const withNew = await ctx.json(
    await ctx.call('/api/auth/login', { method: 'POST', body: { account: 'mom@example.com', password: 'newpass2026' } }),
  )
  assert.equal(withNew.status, 200)
  const withOld = await ctx.json(await ctx.call('/api/auth/login', { method: 'POST', body: ACCOUNT }))
  assert.equal(withOld.status, 401)

  // 改密码：当前密码错不行；对的换新令牌，旧令牌失效
  const token = withNew.body.data.token
  const wrongCurrent = await ctx.json(
    await ctx.call('/api/auth/password', { method: 'POST', token, body: { currentPassword: 'nope-nope', newPassword: 'thirdpass2026' } }),
  )
  assert.equal(wrongCurrent.status, 401)
  const changed = await ctx.json(
    await ctx.call('/api/auth/password', { method: 'POST', token, body: { currentPassword: 'newpass2026', newPassword: 'thirdpass2026' } }),
  )
  assert.equal(changed.status, 200)
  assert.equal((await ctx.json(await ctx.call('/api/auth/me', { token }))).body.data.user, null)
  assert.notEqual((await ctx.json(await ctx.call('/api/auth/me', { token: changed.body.data.token }))).body.data.user, null)
  const anonymousChange = await ctx.json(
    await ctx.call('/api/auth/password', { method: 'POST', body: { currentPassword: 'x', newPassword: 'thirdpass2026' } }),
  )
  assert.equal(anonymousChange.status, 401)
})

test('账号表还没建：匿名书架照常，账号接口 503', async () => {
  const db = createFakeDb()
  delete db.store.tables.accounts
  delete db.store.tables.sessions
  const ctx = setup(db)
  const media = await uploadImage(ctx)
  const created = await ctx.json(await ctx.call('/api/books', { method: 'POST', body: bookInput(media.url) }))
  assert.equal(created.status, 201)
  const listed = await ctx.json(await ctx.call('/api/books'))
  assert.equal(listed.body.data.length, 1)
  const me = await ctx.json(await ctx.call('/api/auth/me'))
  assert.equal(me.status, 200)
  assert.equal(me.body.data.user, null)
  const registered = await ctx.json(await ctx.call('/api/auth/register', { method: 'POST', body: ACCOUNT }))
  assert.equal(registered.status, 503)
})
