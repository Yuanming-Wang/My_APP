// 本地测试用的假数据库：只实现 routes.mjs 用到的那部分 Supabase 查询能力。
// 它验证的是应用逻辑，不等于真实数据库连通性或策略生效。
//
// 注意（防回归）：故意**不实现** `.in` / `.not` / `.like` / `.or` / `.ilike` / `.maybeSingle`。
// 平台注入的真实 SDK 没有这些方法，线上曾因误用 `.in()` 导致 500 internal_error。
// 如果 routes.mjs 再次引入它们，这里会直接 TypeError，测试即失败。

const DEFAULTS = {
  books: { subtitle: '', theme: 'years_gold', cover_image_url: '', certificate_text: '', deleted_at: null },
  pages: { media_type: 'image', thumbnail_url: '', audio_url: '', raw_story: '', chapter_title: '', polished_story: '' },
  drafts: { status: 'pending', book_id: null },
  draft_photos: { story: '' },
  assets: { thumbnail_url: null, thumbnail_path: null, book_id: null, status: 'pending', original_name: null },
  accounts: { display_name: '', recovery_hash: '', failed_attempts: 0, locked_until: null },
  sessions: {},
}

const UNIQUE = [
  ['books', (row) => row.archive_no],
  ['books', (row) => row.share_token],
  ['assets', (row) => row.url],
  ['pages', (row) => `${row.book_id}:${row.page_index}`],
  ['draft_photos', (row) => `${row.draft_id}:${row.photo_index}`],
  ['accounts', (row) => row.account],
  ['sessions', (row) => row.token_hash],
]

const CASCADE = { books: ['pages'], drafts: ['draft_photos'] }
const CHILD_KEY = { pages: 'book_id', draft_photos: 'draft_id' }

class Query {
  constructor(store, table) {
    this.store = store
    this.table = table
    this.op = 'select'
    this.filters = []
    this.orders = []
    this.rangeValue = null
    this.limitValue = null
    this.payload = null
    this.returning = false
    this.countMode = null
  }

  select(_columns = '*', options) {
    if (options?.count) this.countMode = options.count
    if (this.op !== 'select') this.returning = true
    return this
  }

  insert(payload) {
    this.op = 'insert'
    this.payload = payload
    return this
  }

  update(payload) {
    this.op = 'update'
    this.payload = payload
    return this
  }

  delete() {
    this.op = 'delete'
    return this
  }

  eq(column, value) {
    this.filters.push((row) => row[column] === value)
    return this
  }

  is(column, value) {
    this.filters.push((row) => (row[column] ?? null) === value)
    return this
  }

  gte(column, value) {
    this.filters.push((row) => String(row[column] ?? '') >= String(value))
    return this
  }

  order(column, options) {
    this.orders.push({ column, ascending: options?.ascending !== false })
    return this
  }

  range(from, to) {
    this.rangeValue = [from, to]
    return this
  }

  limit(value) {
    this.limitValue = value
    return this
  }

  then(onFulfilled, onRejected) {
    try {
      return Promise.resolve(onFulfilled(this.run()))
    } catch (error) {
      return Promise.reject(onRejected ? onRejected(error) : error)
    }
  }

  matches(row) {
    return this.filters.every((filter) => filter(row))
  }

  run() {
    const rows = this.store.tables[this.table]
    if (!rows) return { data: null, error: { code: '42P01', status: 404 } }

    if (this.op === 'select') {
      let result = rows.filter((row) => this.matches(row))
      for (const { column, ascending } of [...this.orders].reverse()) {
        result = [...result].sort((a, b) => {
          const left = a[column] ?? ''
          const right = b[column] ?? ''
          if (left === right) return 0
          return (left > right ? 1 : -1) * (ascending ? 1 : -1)
        })
      }
      const count = result.length
      if (this.rangeValue) result = result.slice(this.rangeValue[0], this.rangeValue[1] + 1)
      if (this.limitValue !== null) result = result.slice(0, this.limitValue)
      return { data: result.map((row) => ({ ...row })), count: this.countMode ? count : undefined, error: null }
    }

    if (this.op === 'insert') {
      const incoming = Array.isArray(this.payload) ? this.payload : [this.payload]
      const now = new Date().toISOString()
      const created = []
      for (const item of incoming) {
        const row = {
          id: crypto.randomUUID(),
          created_at: now,
          updated_at: now,
          ...(DEFAULTS[this.table] ?? {}),
          ...item,
        }
        for (const [table, key] of UNIQUE) {
          if (table !== this.table) continue
          const value = key(row)
          if (rows.some((existing) => key(existing) === value)) {
            return { data: null, error: { code: '23505', status: 409 } }
          }
        }
        rows.push(row)
        created.push({ ...row })
      }
      return { data: this.returning ? created : null, error: null }
    }

    if (this.op === 'update') {
      const targets = rows.filter((row) => this.matches(row))
      for (const row of targets) Object.assign(row, this.payload)
      return { data: this.returning ? targets.map((row) => ({ ...row })) : null, error: null }
    }

    if (this.op === 'delete') {
      const targets = rows.filter((row) => this.matches(row))
      for (const row of targets) {
        const index = rows.indexOf(row)
        if (index >= 0) rows.splice(index, 1)
        for (const child of CASCADE[this.table] ?? []) {
          const childRows = this.store.tables[child]
          const key = CHILD_KEY[child]
          for (let i = childRows.length - 1; i >= 0; i -= 1) {
            if (childRows[i][key] === row.id) childRows.splice(i, 1)
          }
        }
      }
      return { data: this.returning ? targets.map((row) => ({ ...row })) : null, error: null }
    }

    return { data: null, error: { code: 'XX000', status: 500 } }
  }
}

export function createFakeDb() {
  const store = {
    tables: { books: [], pages: [], drafts: [], draft_photos: [], assets: [], accounts: [], sessions: [] },
  }
  return {
    store,
    from(table) {
      return new Query(store, table)
    },
  }
}

// 假存储：对象放在内存里，签名地址用固定前缀模拟
export function createFakeStorage() {
  const objects = new Map()
  return {
    objects,
    put(path, bytes, contentType) {
      objects.set(path, { bytes, contentType })
    },
    async createSignedUploadUrl(path) {
      return { signedUrl: `/__upload__/${path}?sig=local` }
    },
    async createSignedUrl(path, seconds) {
      return { signedUrl: `/__download__/${path}?exp=${seconds}` }
    },
    async download(path) {
      const object = objects.get(path)
      if (!object) {
        const error = new Error('not found')
        error.code = 'storage_object_not_found'
        throw error
      }
      return new Response(object.bytes, { headers: { 'content-type': object.contentType } })
    },
    async remove(paths) {
      for (const path of paths) objects.delete(path)
      return { data: paths.map((path) => ({ name: path })) }
    },
  }
}

// 测试用的 BackendError：与平台注入的同名同形
export class FakeBackendError extends Error {
  constructor(code, status) {
    super(code)
    this.name = 'BackendError'
    this.code = code
    this.status = status
  }
}
