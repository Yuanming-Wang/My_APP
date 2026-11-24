import { create } from 'zustand'
import { v4 as uuid } from 'uuid'
import type { AudioRecording, Book, BookPage, DraftMedia } from '../types'
import { buildBookPayload, buildPageText } from '../lib/generator'
import { booksApi, compressImage } from '../lib/api'
import { uploadDraftMedia } from '../lib/media'
import { mapBook } from '../lib/mappers'
import { MAX_PHOTOS, MAX_PHOTO_SIZE_MB, MAX_VIDEOS, MAX_VIDEO_SIZE_MB, TOAST_DURATION } from '../lib/constants'

let pendingGeneration: Promise<Book> | undefined

interface AppState {
  books: Book[]
  draftMedia: DraftMedia[]
  ownerName: string
  activeBookId: string | null
  toast: string
  loading: boolean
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
  showToast: (msg: string) => void
  loadBooks: () => Promise<void>
  setBooks: (books: Book[]) => void
}

export const useStore = create<AppState>()((set, get) => ({
  books: [],
  draftMedia: [],
  ownerName: '',
  activeBookId: null,
  toast: '',
  loading: false,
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
          messages.add(`单个${label}文件不能超过 ${sizeLimit} MB。`)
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
    set({ draftMedia: [], ownerName: '' })
  },

  generate: () => {
    if (pendingGeneration) return pendingGeneration
    const { draftMedia, ownerName, processingMedia } = get()
    if (draftMedia.length === 0 || !ownerName.trim() || processingMedia) {
      return Promise.reject(new Error('请先选好照片或视频，并填写纪念册主人的名字。'))
    }
    set({ generationProgress: 0 })

    pendingGeneration = (async () => {
      const pages: BookPage[] = []
      for (let i = 0; i < draftMedia.length; i++) {
        const media = draftMedia[i]
        const uploaded = await uploadDraftMedia(media)
        const text = buildPageText(media.story, i)

        pages.push({
          id: media.id,
          pageIndex: i + 1,
          mediaUrl: uploaded.url,
          mediaType: media.type,
          thumbnailUrl: uploaded.thumbnail,
          audioUrl: uploaded.audioUrl,
          rawStory: media.story,
          chapterTitle: text.chapterTitle,
          polishedStory: text.polishedStory,
        })
        set({ generationProgress: pages.length })
      }

      const coverImageUrl = pages[0]?.thumbnailUrl || pages[0]?.mediaUrl || ''
      const payload = buildBookPayload(ownerName.trim(), pages, coverImageUrl)
      const res = await booksApi.create(payload)
      const book = mapBook(res.data)

      draftMedia.forEach(revokeDraftMedia)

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

  showToast: (msg) => {
    set({ toast: msg })
    setTimeout(() => set({ toast: '' }), TOAST_DURATION)
  },

  loadBooks: async () => {
    try {
      set({ loading: true })
      const res = await booksApi.list(1, 50)
      set({ books: res.data.map(mapBook), loading: false })
    } catch (err) {
      console.error('加载云端书籍失败:', err)
      try {
        const stored = localStorage.getItem('oldtime-books')
        set({ books: stored ? JSON.parse(stored) : [], loading: false })
      } catch {
        set({ loading: false })
      }
    }
  },

  setBooks: (books) => set({ books }),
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
})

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
