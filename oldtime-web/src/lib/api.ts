import { API_BASE, REQUEST_TIMEOUT_MS, UPLOAD_TIMEOUT_MS, getOwnerId } from './config'

export { compressImage, createThumbnail } from './image'

const SESSION_KEY = 'oldtime-session-token'

/** 会话令牌：登录后服务端只存它的哈希；浏览器这里存一份，随每个请求用 X-Session-Token 发送。 */
export function getSessionToken(): string {
  try {
    return localStorage.getItem(SESSION_KEY) || ''
  } catch {
    return ''
  }
}

export function setSessionToken(token: string): void {
  try {
    if (token) localStorage.setItem(SESSION_KEY, token)
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    /* 隐私模式写入失败：本次靠 HttpOnly cookie 维持登录 */
  }
}

type ErrorBody = { error?: string; details?: unknown }

/** 平台/网关技术错误码 → 面向老人的中文文案；未收录的代码不直接展示 */
const ERROR_COPY: Record<string, string> = {
  internal_error: '装订时出了一点小问题，请重试一次。',
  database_unavailable: '服务暂时不可用，请稍后再试。',
  database_not_configured: '服务暂时不可用，请稍后再试。',
  database_credential_rejected: '服务暂时不可用，请稍后再试。',
  storage_unavailable: '文件服务暂时不可用，请稍后再试。',
  upload_pending: '文件还没有上传完成，请重试。',
  invalid_upload: '文件格式不支持，请换一个试试。',
  invalid_input: '内容格式好像不对，请检查后重试。',
  not_found: '没有找到相关内容，请返回再试。',
  method_not_allowed: '操作方式不对，请返回再试。',
  payload_too_large: '内容太大了，请精简后重试。',
  sites_gateway_login_required: '登录已过期，请刷新页面后重试。',
  sites_forbidden: '没有权限访问，请刷新页面后重试。',
  sites_backend_capacity_exhausted: '服务繁忙，请稍后再试。',
  sites_conflict: '操作有冲突，请刷新后重试。',
  sites_invalid_request: '请求没有成功，请重试。',
  sites_unavailable: '服务暂时不可用，请稍后再试。',
}

function messageFrom(status: number, body: ErrorBody | null, fallback: string): string {
  const raw = typeof body?.error === 'string' ? body.error.trim() : ''
  if (raw) {
    if (ERROR_COPY[raw]) return ERROR_COPY[raw]
    // 含中文等非技术字符时视为可读文案，原样展示
    if (!/^[a-zA-Z0-9_.:-]+$/.test(raw)) return raw
    return status >= 500 ? ERROR_COPY.internal_error : `${fallback}，请重试。`
  }
  return `${fallback}（${status}）`
}

function normalizeError(err: unknown): never {
  if (err instanceof Error && err.name === 'AbortError') throw new Error('请求超时，请检查网络后重试。')
  if (err instanceof TypeError) throw new Error('网络连接失败，请检查网络。')
  throw err
}

/** 带状态码的接口错误：调用方据此区分「409 冲突」和普通失败 */
export class RequestError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'RequestError'
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Id': getOwnerId(),
        ...(getSessionToken() ? { 'X-Session-Token': getSessionToken() } : {}),
        ...(options.headers as Record<string, string> | undefined),
      },
    })

    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as ErrorBody | null
      throw new RequestError(messageFrom(res.status, body, '请求失败'), res.status)
    }

    return (await res.json()) as T
  } catch (err) {
    normalizeError(err)
  } finally {
    clearTimeout(timer)
  }
}

async function uploadForm<T>(path: string, formData: FormData, fallback: string): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS)
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      body: formData,
      headers: { 'X-Owner-Id': getOwnerId(), ...(getSessionToken() ? { 'X-Session-Token': getSessionToken() } : {}) },
      signal: controller.signal,
    })

    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as ErrorBody | null
      throw new RequestError(messageFrom(res.status, body, fallback), res.status)
    }

    return (await res.json()) as T
  } catch (err) {
    normalizeError(err)
  } finally {
    clearTimeout(timer)
  }
}

// 书籍 API
export interface BookUpdate {
  title?: string
  coverImageUrl?: string
  pages?: Array<{ id: string; chapterTitle?: string; story?: string }>
}

export const booksApi = {
  list: (page = 1, limit = 20) =>
    request<{ success: boolean; data: any[]; pagination: any }>(`/books?page=${page}&limit=${limit}`),

  get: (id: string) =>
    request<{ success: boolean; data: any }>(`/books/${id}`),

  getBySlug: (slug: string) =>
    request<{ success: boolean; data: any }>(`/books/slug/${encodeURIComponent(slug)}`),

  create: (book: any) =>
    request<{ success: boolean; data: any }>('/books', {
      method: 'POST',
      body: JSON.stringify(book),
    }),

  update: (id: string, book: BookUpdate) =>
    request<{ success: boolean; data: any }>(`/books/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(book),
    }),

  delete: (id: string) =>
    request<{ success: boolean }>(`/books/${id}`, { method: 'DELETE' }),

  trash: (page: number) =>
    request<{
      data: Array<{ id: string; title: string; deleted_at: string }>
      pagination: { hasNext: boolean; hasPrev: boolean }
    }>(`/books/trash?page=${page}`),

  restore: (id: string) =>
    request<{ success: boolean; data: any }>(`/books/${id}/restore`, { method: 'POST' }),
}

// 上传 API（本地 Express：multipart 直传）
export const uploadApi = {
  single: (file: File) => {
    const formData = new FormData()
    formData.append('image', file)
    return uploadForm<{ success: boolean; data: { url: string; thumbnail: string } }>('/upload', formData, '照片上传失败')
  },

  batch: (files: File[]) => {
    const formData = new FormData()
    files.forEach((file) => formData.append('images', file))
    return uploadForm<{ success: boolean; data: Array<{ url: string; thumbnail: string }> }>('/upload/batch', formData, '批量上传失败')
  },

  video: (file: File) => {
    const formData = new FormData()
    formData.append('video', file)
    return uploadForm<{ success: boolean; data: { url: string } }>('/upload/video', formData, '视频上传失败')
  },

  audio: (file: File) => {
    const formData = new FormData()
    formData.append('audio', file)
    return uploadForm<{ success: boolean; data: { url: string } }>('/upload/audio', formData, '录音上传失败')
  },
}

// 上传 API（Qoder Sites：先申请签名地址，浏览器直传 Storage，再由服务端核验对象）
export interface SignedUploadResult {
  id: string
  url: string
  thumbnail: string
}

interface UploadIntent {
  id: string
  url: string
  thumbnailUrl: string
  uploadUrl: string
  thumbnailUploadUrl: string
}

async function putSigned(url: string, file: File): Promise<void> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': file.type || 'application/octet-stream', 'x-upsert': 'false' },
      body: file,
      signal: controller.signal,
    })
    if (!res.ok) throw new Error(`文件上传失败（${res.status}），请重试。`)
  } catch (err) {
    normalizeError(err)
  } finally {
    clearTimeout(timer)
  }
}

async function createIntent(
  kind: 'image' | 'video' | 'audio',
  file: File,
  thumbnail?: File,
): Promise<UploadIntent> {
  const res = await request<{ success: boolean; data: UploadIntent }>('/uploads/intent', {
    method: 'POST',
    body: JSON.stringify({
      kind,
      mimeType: file.type,
      size: file.size,
      originalName: file.name,
      thumbnail: thumbnail ? { mimeType: thumbnail.type, size: thumbnail.size } : undefined,
    }),
  })
  return res.data
}

export const sitesUpload = {
  async image(file: File, thumbnail?: File): Promise<SignedUploadResult> {
    const intent = await createIntent('image', file, thumbnail)
    await putSigned(intent.uploadUrl, file)
    if (thumbnail && intent.thumbnailUploadUrl) await putSigned(intent.thumbnailUploadUrl, thumbnail)
    await request(`/uploads/${intent.id}/complete`, { method: 'POST' })
    return { id: intent.id, url: intent.url, thumbnail: intent.thumbnailUrl }
  },

  async video(file: File): Promise<SignedUploadResult> {
    const intent = await createIntent('video', file)
    await putSigned(intent.uploadUrl, file)
    await request(`/uploads/${intent.id}/complete`, { method: 'POST' })
    return { id: intent.id, url: intent.url, thumbnail: '' }
  },

  async audio(file: File): Promise<SignedUploadResult> {
    const intent = await createIntent('audio', file)
    await putSigned(intent.uploadUrl, file)
    await request(`/uploads/${intent.id}/complete`, { method: 'POST' })
    return { id: intent.id, url: intent.url, thumbnail: '' }
  },
}

// 协作草稿 API
export const draftsApi = {
  create: (ownerName: string, photos: Array<{ imageUrl: string; story: string }>) =>
    request<{ success: boolean; data: any }>('/drafts', {
      method: 'POST',
      body: JSON.stringify({ ownerName, photos }),
    }),

  get: (id: string) =>
    request<{ success: boolean; data: any }>(`/drafts/${id}`),

  // keepalive：离开页面时的最后冲刷——页面卸载后浏览器仍会把这次请求送出去
  // base：动笔时服务端上的文字；带上它就是条件写入，家人先存过会返回 409 而不是被悄悄覆盖
  updateStory: (
    draftId: string,
    photoId: string,
    story: string,
    options: { keepalive?: boolean; base?: string } = {},
  ) =>
    request<{ success: boolean; data: { story?: string } }>(`/drafts/${draftId}/photos/${photoId}`, {
      method: 'PUT',
      body: JSON.stringify(options.base === undefined ? { story } : { story, base: options.base }),
      ...(options.keepalive ? { keepalive: true } : {}),
    }),

  complete: (draftId: string) =>
    request<{ success: boolean; data: any }>(`/drafts/${draftId}/complete`, {
      method: 'POST',
    }),

  delete: (draftId: string) =>
    request<{ success: boolean }>(`/drafts/${draftId}`, { method: 'DELETE' }),
}

// 账号 API（本地 Express 与 Qoder Sites 同一套接口、同一套响应形状）
export interface AuthUser {
  id: string
  account: string
  displayName: string
  createdAt: string
}

export interface AuthResult {
  user: AuthUser
  token: string
  recoveryCode?: string
  claimed?: { books: number; drafts: number; assets: number }
}

export const authApi = {
  me: () =>
    request<{ success: boolean; data: { user: AuthUser | null } }>('/auth/me').then((res) => res.data.user),

  register: (input: { account: string; password: string; displayName?: string }) =>
    request<{ success: boolean; data: AuthResult }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((res) => res.data),

  login: (input: { account: string; password: string }) =>
    request<{ success: boolean; data: AuthResult }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((res) => res.data),

  logout: () => request<{ success: boolean; data: { ok: boolean } }>('/auth/logout', { method: 'POST' }),

  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    request<{ success: boolean; data: { token: string } }>('/auth/password', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((res) => res.data),

  recover: (input: { account: string; recoveryCode: string; newPassword: string }) =>
    request<{ success: boolean; data: AuthResult }>('/auth/recover', {
      method: 'POST',
      body: JSON.stringify(input),
    }).then((res) => res.data),
}
