import type { DraftMedia } from '../types'

/**
 * 草稿持久化（IndexedDB）：把选好的照片/视频/录音文件和已写的故事存到本机，
 * 手机锁屏被杀进程、误关页面、刷新之后重新打开还能接着做。
 * 只存「源文件 + 文本」；预览用的 blob URL 不作数，每次恢复时重新生成。
 * 任何一步失败都静默降级（隐私模式、配额不足）——草稿功能本身不能因此报错。
 */
const DB_NAME = 'oldtime'
const STORE = 'draft'
const KEY = 'current'
// 单个视频超过这个大小不落盘：Sites 版视频上限 10MB，本地开发链 200MB——
// 太大的视频不存，避免把手机存储配额吃满；恢复时会缺这一段，属可接受降级。
const MAX_VIDEO_BYTES = 30 * 1024 * 1024

interface StoredMedia {
  id: string
  type: DraftMedia['type']
  story: string
  duration?: number
  file?: File
  thumbnailFile?: File
  audioFile?: File
  audioDuration?: number
}

interface StoredDraft {
  ownerName: string
  media: StoredMedia[]
  updatedAt: number
}

let dbPromise: Promise<IDBDatabase | null> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined
let pending: StoredDraft | undefined

function openDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return Promise.resolve(null)
  dbPromise ??= new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE)
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
      request.onblocked = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  return dbPromise
}

function toStored(draftMedia: DraftMedia[], ownerName: string): StoredDraft {
  return {
    ownerName,
    updatedAt: Date.now(),
    media: draftMedia.flatMap((media) => {
      if (!media.file) return []
      if (media.type === 'video' && media.file.size > MAX_VIDEO_BYTES) return []
      return [{
        id: media.id,
        type: media.type,
        story: media.story,
        duration: media.duration,
        file: media.file,
        thumbnailFile: media.thumbnailFile,
        audioFile: media.audioFile,
        audioDuration: media.audioDuration,
      }]
    }),
  }
}

async function writeRecord(draft: StoredDraft | null): Promise<void> {
  const db = await openDb()
  if (!db) return
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      if (draft && (draft.media.length > 0 || draft.ownerName.trim())) store.put(draft, KEY)
      else store.delete(KEY)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
      tx.onabort = () => resolve()
    } catch {
      resolve()
    }
  })
}

/** 内容变化后延迟落盘（连续输入时合并写入） */
export function scheduleDraftSave(draftMedia: DraftMedia[], ownerName: string): void {
  pending = toStored(draftMedia, ownerName)
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => void flushDraftSave(), 800)
}

/** 立即落盘（页面隐藏/关闭前调用，尽量把最后一次输入留住） */
export async function flushDraftSave(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = undefined
  }
  const draft = pending
  pending = undefined
  if (draft) await writeRecord(draft)
}

/** 生成成书或手动清空后删除本机草稿 */
export async function clearDraftRecord(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer)
    saveTimer = undefined
  }
  pending = undefined
  await writeRecord(null)
}

/** 读取本机草稿并重建可用的 blob URL；没有草稿返回 null */
export async function loadDraft(): Promise<{ ownerName: string; media: DraftMedia[] } | null> {
  const db = await openDb()
  if (!db) return null
  const stored = await new Promise<StoredDraft | null>((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly')
      const request = tx.objectStore(STORE).get(KEY)
      request.onsuccess = () => resolve((request.result as StoredDraft | undefined) ?? null)
      request.onerror = () => resolve(null)
      tx.onabort = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
  if (!stored) return null
  const media = stored.media.flatMap<DraftMedia>((item) => {
    if (!item.file) return []
    return [{
      id: item.id,
      type: item.type,
      story: item.story,
      duration: item.duration,
      file: item.file,
      previewUrl: URL.createObjectURL(item.file),
      thumbnailFile: item.thumbnailFile,
      thumbnailUrl: item.thumbnailFile ? URL.createObjectURL(item.thumbnailFile) : undefined,
      audioFile: item.audioFile,
      audioUrl: item.audioFile ? URL.createObjectURL(item.audioFile) : undefined,
      audioDuration: item.audioDuration,
    }]
  })
  return { ownerName: stored.ownerName || '', media }
}
