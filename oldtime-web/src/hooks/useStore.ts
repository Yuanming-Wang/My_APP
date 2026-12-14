import { create } from 'zustand'
import { v4 as uuid } from 'uuid'
import type { AudioRecording, Book, BookPage, DraftMedia } from '../types'
import { buildBookPayload, buildPageText } from '../lib/generator'
import { booksApi } from '../lib/api'
import { clearDraftRecord, flushDraftSave, loadDraft, scheduleDraftSave } from '../lib/draftStorage'
import { compressImage } from '../lib/image'
import { uploadDraftMedia } from '../lib/media'
import type { UploadedMedia } from '../lib/media'
import { mapBook } from '../lib/mappers'
import { MAX_PHOTOS, MAX_PHOTO_SIZE_MB, MAX_VIDEOS, MAX_VIDEO_SIZE_MB, TOAST_DURATION } from '../lib/constants'

let pendingGeneration: Promise<Book> | undefined

/**
 * 启动时先把本机缓存的书架读出来：老人打开页面（哪怕断网、弱网）就能立刻看到自己的书，
 * 不用盯着「正在打开书架…」等接口转圈；接口回来后再用线上数据覆盖。
 */
function readCachedBooks(): Book[] {
  try {
    const stored = localStorage.getItem('oldtime-books')
    const parsed: unknown = stored ? JSON.parse(stored) : null
    if (!Array.isArray(parsed)) return []
    return parsed.filter((book): book is Book => {
      if (!book || typeof book !== 'object') return false
      const candidate = book as Partial<Book>
      return typeof candidate.id === 'string' && typeof candidate.title === 'string' && Array.isArray(candidate.pages)
    })
  } catch {
    return []
  }
}

// 上传失败重试时复用已成功的页面：避免整本重传（慢网），也减少孤儿文件。
// 以媒体文件的引用做指纹，换了照片或重录了音就自动重新上传。
type CachedUpload = { file: File | null; audioFile: File | null; uploaded: UploadedMedia }
const uploadedPages = new Map<string, CachedUpload>()
// 连续提示时重置计时，避免上一条的定时器提前清掉新提示
let toastTimer: ReturnType<typeof setTimeout> | undefined

interface AppState {
  books: Book[]
  draftMedia: DraftMedia[]
  ownerName: string
  activeBookId: string | null
  toast: string
  toastDuration: number
  processingMedia: boolean
  generationProgress: number | null

  setOwnerName: (name: string) => void
  addMedia: (files: File[]) => Promise<string>
  removeMedia: (id: string) => void
  moveMedia: (id: string, direction: -1 | 1) => void
  updateStory: (id: string, story: string) => void
  setMediaAudio: (id: string, audio: AudioRecording | null) => void
  clearDraft: () => void
  generate: () => Promise<Book>
  showToast: (msg: string, duration?: number) => void
  setBooks: (books: Book[]) => void
  hydrateDraft: () => Promise<void>
}

export const useStore = create<AppState>()((set, get) => ({
  books: readCachedBooks(),
  draftMedia: [],
  ownerName: '',
  activeBookId: null,
  toast: '',
  toastDuration: TOAST_DURATION,
  processingMedia: false,
  generationProgress: null,

  setOwnerName: (name) => set({ ownerName: name }),

  addMedia: async (files) => {
    if (get().processingMedia || pendingGeneration) return ''
    const messages = new Set<string>()
    set({ processingMedia: true })
    try {
      for (const file of files) {
        const kind = file.type.split('/')[0]
        if (kind !== 'image' && kind !== 'video') {
          messages.add('请选择照片或视频文件。')
          continue
        }
        const limit = kind === 'image' ? MAX_PHOTOS : MAX_VIDEOS
        const sizeLimit = kind === 'image' ? MAX_PHOTO_SIZE_MB : MAX_VIDEO_SIZE_MB
        const label = kind === 'image' ? '照片' : '视频'
        if (get().draftMedia.filter((item) => item.type === kind).length >= limit) {
          messages.add(`${label}最多选择 ${limit} ${kind === 'image' ? '张' : '个'}。`)
          continue
        }
        if (file.size > sizeLimit * 1024 * 1024) {
          messages.add(
            kind === 'video'
              ? `单个视频不能超过 ${sizeLimit} MB，请裁剪或换一段更短的视频。`
              : `单个${label}文件不能超过 ${sizeLimit} MB。`,
          )
          continue
        }
        try {
          const media = kind === 'image' ? await processImage(file) : await processVideo(file)
          set((state) => ({ draftMedia: [...state.draftMedia, media] }))
        } catch {
          messages.add(`部分${label}无法读取，请试试其他文件。`)
        }
      }
      return [...messages].join(' ')
    } finally {
      set({ processingMedia: false })
    }
  },

  removeMedia: (id) => {
    const target = get().draftMedia.find((m) => m.id === id)
    if (target) revokeDraftMedia(target)
    uploadedPages.delete(id)
    set((s) => ({
      draftMedia: s.draftMedia.filter((m) => m.id !== id),
    }))
  },

  moveMedia: (id, direction) =>
    set((state) => {
      const current = state.draftMedia.findIndex((item) => item.id === id)
      const next = current + direction
      if (current < 0 || next < 0 || next >= state.draftMedia.length) return state
      const draftMedia = [...state.draftMedia]
      draftMedia[current] = state.draftMedia[next]
      draftMedia[next] = state.draftMedia[current]
      return { draftMedia }
    }),

  updateStory: (id, story) =>
    set((s) => ({
      draftMedia: s.draftMedia.map((m) => (m.id === id ? { ...m, story } : m)),
    })),

  setMediaAudio: (id, audio) => {
    const previousUrl = get().draftMedia.find((media) => media.id === id)?.audioUrl
    if (previousUrl && previousUrl !== audio?.url) URL.revokeObjectURL(previousUrl)
    set((s) => ({
      draftMedia: s.draftMedia.map((m) =>
        m.id === id
          ? {
              ...m,
              audioFile: audio?.file,
              audioUrl: audio?.url,
              audioDuration: audio?.duration,
            }
          : m
      ),
    }))
  },

  clearDraft: () => {
    get().draftMedia.forEach(revokeDraftMedia)
    uploadedPages.clear()
    set({ draftMedia: [], ownerName: '' })
    void clearDraftRecord()
  },

  generate: () => {
    if (pendingGeneration) return pendingGeneration
    const { draftMedia, ownerName, processingMedia } = get()
    if (draftMedia.length === 0 || !ownerName.trim() || processingMedia) {
      return Promise.reject(new Error('请先选好照片或视频，并写下这本书记的是哪件事。'))
    }
    set({ generationProgress: 0 })

    pendingGeneration = (async () => {
      // 装订上传：3 路并发 + 每页一次自动重试。
      // 弱网下每页要 3–4 个串行往返（申请签名→直传→核验），12 页就是几十个 RTT；
      // 并发把往返重叠起来，单次抖动自动补一次，已成功的页仍留在缓存里供「重新装订」复用。
      const pages: BookPage[] = new Array<BookPage>(draftMedia.length)
      const total = draftMedia.length
      let cursor = 0
      let completed = 0
      let failure: Error | undefined

      const uploadWithRetry = async (media: DraftMedia): Promise<UploadedMedia> => {
        try {
          return await uploadDraftMedia(media)
        } catch (first) {
          // 抖动补一次；确定性错误（文件失效/超限）重试也只会多耗约 1.2 秒
          await new Promise((resolve) => setTimeout(resolve, 1200))
          try {
            return await uploadDraftMedia(media)
          } catch {
            throw first
          }
        }
      }

      const worker = async () => {
        while (!failure) {
          const index = cursor++
          if (index >= total) return
          const media = draftMedia[index]
          try {
            const cached = uploadedPages.get(media.id)
            let uploaded: UploadedMedia
            if (
              cached &&
              cached.file === (media.file ?? null) &&
              cached.audioFile === (media.audioFile ?? null)
            ) {
              uploaded = cached.uploaded
            } else {
              uploaded = await uploadWithRetry(media)
              uploadedPages.set(media.id, {
                file: media.file ?? null,
                audioFile: media.audioFile ?? null,
                uploaded,
              })
            }
            const text = buildPageText(media.story, index)

            pages[index] = {
              id: media.id,
              pageIndex: index + 1,
              mediaUrl: uploaded.url,
              mediaType: media.type,
              thumbnailUrl: uploaded.thumbnail,
              audioUrl: uploaded.audioUrl,
              rawStory: media.story,
              chapterTitle: text.chapterTitle,
              polishedStory: text.polishedStory,
            }
            completed += 1
            set({ generationProgress: completed })
          } catch (err) {
            const reason = err instanceof Error ? err.message : '请重试。'
            failure ??= new Error(`第 ${index + 1} 页上传失败：${reason}`)
          }
        }
      }

      // 在途任务会自然跑完，其成功结果进入缓存，重试时不再重传
      await Promise.all(Array.from({ length: Math.min(3, total) }, () => worker()))
      if (failure) throw failure

      const coverImageUrl = pages[0]?.thumbnailUrl || pages[0]?.mediaUrl || ''
      const payload = buildBookPayload(ownerName.trim(), pages, coverImageUrl)
      const res = await booksApi.create(payload)
      const book = mapBook(res.data)

      uploadedPages.clear()
      draftMedia.forEach(revokeDraftMedia)
      void clearDraftRecord()

      set((s) => ({
        books: [book, ...s.books.filter((item) => item.id !== book.id)],
        activeBookId: book.id,
        draftMedia: [],
        ownerName: '',
      }))
      return book
    })().finally(() => {
      pendingGeneration = undefined
      set({ generationProgress: null })
    })
    return pendingGeneration
  },

  showToast: (msg, duration = TOAST_DURATION) => {
    set({ toast: msg, toastDuration: duration })
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => set({ toast: '' }), duration)
  },

  setBooks: (books) => set({ books }),

  // 启动时恢复本机草稿（照片/故事/录音）：手机被杀进程后回来还能接着做。
  // 用户已经开始新草稿时不覆盖。
  hydrateDraft: async () => {
    if (get().draftMedia.length > 0 || get().ownerName.trim()) return
    const stored = await loadDraft()
    if (!stored || (stored.media.length === 0 && !stored.ownerName.trim())) return
    if (get().draftMedia.length > 0 || get().ownerName.trim()) return
    set({ draftMedia: stored.media, ownerName: stored.ownerName })
    // 静默恢复老人会疑惑「这些照片是哪来的」——明确告诉他们是上次没做完的那份
    get().showToast('已恢复您上次没做完的草稿，可以接着做。', 5000)
  },
}))

function warnAboutUnsavedDraft(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = true
}

useStore.subscribe((state, previous) => {
  const hasDraft = Boolean(state.draftMedia.length || state.ownerName.trim() || state.processingMedia)
  const hadDraft = Boolean(previous.draftMedia.length || previous.ownerName.trim() || previous.processingMedia)
  if (hasDraft !== hadDraft) {
    if (hasDraft) window.addEventListener('beforeunload', warnAboutUnsavedDraft)
    else window.removeEventListener('beforeunload', warnAboutUnsavedDraft)
  }

  if (state.books !== previous.books) {
    try {
      localStorage.setItem('oldtime-books', JSON.stringify(state.books.filter((book) => !book.isDemo)))
    } catch (err) {
      console.error('本地缓存失败:', err)
    }
  }

  // 草稿任何变化都落盘（800ms 合并写入）；页面被隐藏/关闭前立即补写一次
  if (state.draftMedia !== previous.draftMedia || state.ownerName !== previous.ownerName) {
    scheduleDraftSave(state.draftMedia, state.ownerName)
  }
})

if (typeof window !== 'undefined') {
  const flush = () => void flushDraftSave()
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flush()
  })
}

function revokeDraftMedia(media: DraftMedia) {
  URL.revokeObjectURL(media.previewUrl)
  if (media.thumbnailUrl) URL.revokeObjectURL(media.thumbnailUrl)
  if (media.audioUrl) URL.revokeObjectURL(media.audioUrl)
}

async function processImage(file: File): Promise<DraftMedia> {
  const compressed = await compressImage(file)
  return {
    id: uuid(),
    type: 'image',
    previewUrl: URL.createObjectURL(compressed),
    file: compressed,
    story: '',
  }
}

function processVideo(file: File): Promise<DraftMedia> {
  return new Promise((resolve, reject) => {
    const id = uuid()
    const previewUrl = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.preload = 'auto'
    video.muted = true
    video.playsInline = true

    const fail = () => {
      URL.revokeObjectURL(previewUrl)
      reject(new Error('视频加载失败'))
    }
    video.onerror = fail
    video.onloadeddata = () => {
      const { duration, videoWidth, videoHeight } = video
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, 800 / Math.max(videoWidth, videoHeight))
      canvas.width = Math.max(1, Math.round(videoWidth * scale))
      canvas.height = Math.max(1, Math.round(videoHeight * scale))
      const context = canvas.getContext('2d')
      if (!context || !videoWidth || !videoHeight) return fail()
      context.drawImage(video, 0, 0, canvas.width, canvas.height)
      video.onloadeddata = null
      video.onerror = null
      video.removeAttribute('src')
      video.load()

      canvas.toBlob((thumbnail) => {
        if (!thumbnail) return fail()
        resolve({
          id,
          type: 'video',
          previewUrl,
          thumbnailUrl: URL.createObjectURL(thumbnail),
          thumbnailFile: new File([thumbnail], `${id}-thumb.jpg`, { type: 'image/jpeg' }),
          file,
          story: '',
          duration: Number.isFinite(duration) ? duration : undefined,
        })
      }, 'image/jpeg', 0.8)
    }
    video.src = previewUrl
  })
}
