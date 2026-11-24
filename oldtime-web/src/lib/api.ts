const API_BASE = '/api'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    })

    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: '网络请求失败' }))
      throw new Error(error.error || `请求失败 (${res.status})`)
    }

    return res.json()
  } catch (err) {
    if (err instanceof TypeError && err.message.includes('fetch')) {
      throw new Error('网络连接失败，请检查网络')
    }
    throw err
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

// 上传 API
export const uploadApi = {
  single: async (file: File): Promise<{ success: boolean; data: { url: string; thumbnail: string } }> => {
    const formData = new FormData()
    formData.append('image', file)

    const res = await fetch(`${API_BASE}/upload`, {
      method: 'POST',
      body: formData,
    })

    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: '上传失败' }))
      throw new Error(error.error || '上传失败')
    }

    return res.json()
  },

  batch: async (files: File[]): Promise<{ success: boolean; data: Array<{ url: string; thumbnail: string }> }> => {
    const formData = new FormData()
    files.forEach((file) => formData.append('images', file))

    const res = await fetch(`${API_BASE}/upload/batch`, {
      method: 'POST',
      body: formData,
    })

    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: '批量上传失败' }))
      throw new Error(error.error || '批量上传失败')
    }

    return res.json()
  },

  video: async (file: File): Promise<{ success: boolean; data: { url: string } }> => {
    const formData = new FormData()
    formData.append('video', file)

    const res = await fetch(`${API_BASE}/upload/video`, {
      method: 'POST',
      body: formData,
    })

    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: '视频上传失败' }))
      throw new Error(error.error || '视频上传失败')
    }

    return res.json()
  },

  audio: async (file: File): Promise<{ success: boolean; data: { url: string } }> => {
    const formData = new FormData()
    formData.append('audio', file)

    const res = await fetch(`${API_BASE}/upload/audio`, {
      method: 'POST',
      body: formData,
    })

    if (!res.ok) {
      const error = await res.json().catch(() => ({ error: '录音上传失败' }))
      throw new Error(error.error || '录音上传失败')
    }

    return res.json()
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

  updateStory: (draftId: string, photoId: string, story: string) =>
    request<{ success: boolean; data: any }>(`/drafts/${draftId}/photos/${photoId}`, {
      method: 'PUT',
      body: JSON.stringify({ story }),
    }),

  complete: (draftId: string) =>
    request<{ success: boolean; data: any }>(`/drafts/${draftId}/complete`, {
      method: 'POST',
    }),

  delete: (draftId: string) =>
    request<{ success: boolean }>(`/drafts/${draftId}`, { method: 'DELETE' }),
}

// 图片压缩工具
export function compressImage(file: File, maxDimension = 1200, quality = 0.8): Promise<File> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    const img = new Image()
    const source = URL.createObjectURL(file)

    img.onload = () => {
      URL.revokeObjectURL(source)
      const { naturalWidth: width, naturalHeight: height } = img
      const scale = Math.min(1, maxDimension / Math.max(width, height))
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      ctx?.drawImage(img, 0, 0, canvas.width, canvas.height)

      canvas.toBlob(
        (blob) => {
          if (blob) {
            const compressed = new File([blob], file.name, { type: 'image/jpeg' })
            resolve(compressed)
          } else {
            reject(new Error('图片压缩失败'))
          }
        },
        'image/jpeg',
        quality
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(source)
      reject(new Error('图片加载失败'))
    }
    img.src = source
  })
}
