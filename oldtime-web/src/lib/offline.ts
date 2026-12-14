import type { Book } from '../types'

const PIN = 'oldtime:pin-book'
const PIN_DONE = 'oldtime:pin-done'
const SHARED_KEY = 'oldtime-shared-books'
const SHARED_KEEP = 3

/**
 * 这本书离线要留住的地址：封面、每页的照片、每页的录音。
 * 视频文件太大，不留；缩略图只有封面在用，封面的地址已经算在里面。
 */
export function collectOfflineUrls(book: Book, origin: string): string[] {
  const urls = new Set<string>()
  const add = (value?: string) => {
    if (!value) return
    try {
      const url = new URL(value, origin)
      if (url.origin === origin && (url.protocol === 'http:' || url.protocol === 'https:')) urls.add(url.href)
    } catch {
      // 非法地址直接跳过
    }
  }
  add(book.coverImageUrl)
  for (const page of book.pages) {
    if (page.mediaType !== 'video') add(page.mediaUrl)
    add(page.audioUrl)
  }
  return [...urls]
}

/**
 * 告诉 Service Worker 把这本书的照片和录音存一份在本机，断网也能翻。
 * 没有 Service Worker（本地开发）、正在断网、或者这本书本来就没有媒体时返回 false。
 */
export async function pinBookForOffline(book: Book): Promise<boolean> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !navigator.onLine) return false
  const urls = collectOfflineUrls(book, window.location.origin)
  if (urls.length === 0) return false
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    const worker = registration?.active
    if (!worker) return false
    return await new Promise<boolean>((resolve) => {
      const channel = new MessageChannel()
      const timer = window.setTimeout(() => resolve(false), 30_000)
      channel.port1.onmessage = (event: MessageEvent) => {
        if (event.data?.type !== PIN_DONE) return
        window.clearTimeout(timer)
        resolve(event.data.cached > 0)
      }
      worker.postMessage({ type: PIN, bookId: book.id, urls }, [channel.port2])
    })
  } catch {
    return false
  }
}

/** 家人打开过的分享链接留一份在本机：地铁里没信号也能再翻一遍刚看过的那本。 */
export function rememberSharedBook(slug: string, book: Book): void {
  try {
    const stored = JSON.parse(localStorage.getItem(SHARED_KEY) || '{}') as Record<string, Book>
    const next = { [slug]: book, ...stored }
    for (const key of Object.keys(next).slice(SHARED_KEEP)) delete next[key]
    localStorage.setItem(SHARED_KEY, JSON.stringify(next))
  } catch {
    // 存不下就算了，不影响正常阅读
  }
}

export function recallSharedBook(slug: string): Book | undefined {
  try {
    const stored = JSON.parse(localStorage.getItem(SHARED_KEY) || '{}') as Record<string, Book>
    return stored[slug]
  } catch {
    return undefined
  }
}
