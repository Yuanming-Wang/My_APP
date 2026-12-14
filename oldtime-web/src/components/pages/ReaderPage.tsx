import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, Headphones, List, Maximize2, Minimize2, Pencil, Printer, Share2, Type, Volume2, WifiOff } from 'lucide-react'
import type { Book, BookPage } from '../../types'
import { ROUTES } from '../../lib/constants'
import { useStore } from '../../hooks/useStore'
import { pinBookForOffline } from '../../lib/offline'
import { BookEditor } from '../books/BookEditor'
import { BookAudio, BookImage, BookVideo } from '../ui/BookMedia'
import { BookMock } from '../ui/BookMock'
import { Button } from '../ui/Button'

/**
 * 阅读器的规则：界面是暗的，书页是亮的。
 * 所有纸面上的文字一律用 paper-* 色，不要用 ink-*（那是给深色界面用的）。
 */

/**
 * 封面页：屏幕上是一本立着的册子加一页版权信息（首页主视觉看到的那本书，就是打开后的这一本）；
 * 打印时仍用左右两栏的平面版式，A4 上更好排。
 */
function Cover({ book, printable = false, keptOffline = false, onStart, large = false, onLarge }: { book: Book; printable?: boolean; keptOffline?: boolean; onStart?: () => void; large?: boolean; onLarge?: () => void }) {
  if (!printable) {
    return (
      /* 封面页和首页首屏是同一个场景：册子站在暖深棕的舞台上。打开一本书，就该像走进一间展厅 */
      <section className="grain grain-dark relative overflow-hidden rounded-module bg-stage px-6 py-10 text-paper sm:px-10 sm:py-14 lg:grid lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1fr)] lg:items-center lg:gap-14 lg:px-14 lg:py-16">
        <BookMock
          coverUrl={book.coverImageUrl}
          title={book.title}
          caption={book.isDemo ? '家庭纪念册 · 样书' : '家庭纪念册'}
          className="mx-auto w-full max-w-[300px]"
          delayMs={160}
        />
        <div className="mt-10 lg:mt-0">
          <p className="rise flex items-center gap-4 text-sm tracking-[0.3em] text-stage-gold">
            <span aria-hidden="true" className="draw-line h-px w-10 bg-stage-gold opacity-70" />
            {book.archiveNo || (book.isDemo ? '样书' : '家庭纪念册')}
          </p>
          <h1 className="mt-5 text-balance break-words font-serif text-[clamp(2.2rem,4.4vw,3.4rem)] font-semibold leading-tight tracking-tight text-paper">{book.title}</h1>
          {book.subtitle && <p className="rise mt-4 text-lg leading-relaxed text-paper/75" style={{ '--delay': '240ms' } as CSSProperties}>{book.subtitle}</p>}
          <dl className="rise mt-8 flex flex-wrap gap-x-10 gap-y-4 border-t border-paper/15 pt-5 text-base" style={{ '--delay': '360ms' } as CSSProperties}>
            {/* 书名就是那件事时不再重复一遍；旧书（书名是「家的温度」这类）才显示珍藏人 */}
            {book.ownerName && book.ownerName !== book.title && (
              <div>
                <dt className="text-paper/60">珍藏</dt>
                <dd className="mt-1 break-words text-paper">{book.ownerName}</dd>
              </div>
            )}
            <div>
              <dt className="text-paper/60">篇幅</dt>
              <dd className="mt-1 text-paper">{book.pages.length} 篇</dd>
            </div>
            {book.archiveNo && (
              <div>
                <dt className="text-paper/60">编号</dt>
                <dd className="mt-1 break-words text-paper">{book.archiveNo}</dd>
              </div>
            )}
          </dl>
          {onStart && book.pages.length > 0 && (
            <div className="rise mt-9" style={{ '--delay': '480ms' } as CSSProperties}>
              <Button size="lg" className="bg-paper text-ink hover:bg-paper/90" onClick={onStart}>开始翻阅</Button>
              {/* 老人第一眼落在封面上：字太小的入口就放在这里，不用去工具栏里找 */}
              {onLarge && !large && (
                <button type="button" onClick={onLarge} className="mt-4 inline-flex min-h-12 items-center gap-2 rounded-control border border-paper/30 px-4 text-base font-medium text-paper/90 transition-colors hover:border-paper/60 hover:text-paper">
                  <Type size={19} aria-hidden="true" /> 字太小？点这里换成大字
                </button>
              )}
              {large && (
                <p className="mt-4 flex items-center gap-2 text-sm text-paper/60">
                  <Check size={16} strokeWidth={2} aria-hidden="true" className="text-stage-gold" />
                  已换成大字
                </p>
              )}
              {keptOffline && (
                <p className="mt-4 flex items-center gap-2 text-sm text-paper/60">
                  <Check size={16} strokeWidth={2} aria-hidden="true" className="text-stage-gold" />
                  已保存在本机，断网也能翻阅
                </p>
              )}
            </div>
          )}
        </div>
      </section>
    )
  }

  return (
    <section className="overflow-hidden rounded-card bg-paper shadow-page lg:grid lg:grid-cols-[1.05fr_0.95fr]">
      {book.coverImageUrl ? (
        <img src={book.coverImageUrl} alt="纪念册封面照片" className="aspect-[4/3] w-full bg-paper-soft object-cover lg:aspect-auto lg:h-full" />
      ) : (
        <div className="grid min-h-56 place-items-center bg-paper-soft text-paper-accent"><BookOpen size={64} strokeWidth={1} /></div>
      )}
      <div className="flex flex-col justify-center p-7 sm:p-12">
        <p className="text-base font-medium tracking-[0.18em] text-paper-accent">{book.isDemo ? '样书' : '家庭纪念册'}</p>
        <h1 className="mt-4 break-words font-serif text-[clamp(2rem,4vw,3.2rem)] font-semibold leading-tight tracking-tight text-paper-ink">{book.title}</h1>
        {book.subtitle && <p className="mt-4 text-lg leading-relaxed text-paper-muted">{book.subtitle}</p>}
        <div className="mt-8 flex flex-wrap gap-x-5 gap-y-1 border-t border-paper-line pt-4 text-base text-paper-muted">
          {book.ownerName && book.ownerName !== book.title && <span>{book.ownerName} 珍藏</span>}
          <span>{book.pages.length} 篇回忆</span>
        </div>
      </div>
    </section>
  )
}

function Chapter({ page, large, printable = false }: { page: BookPage; large?: boolean; printable?: boolean }) {
  const photos = page.mediaType === 'video' ? page.thumbnailUrl : page.mediaUrl
  // 屏幕上：照片四周留纸边、压一道细线，像贴在书页上的一张照片；打印时保持满幅更好排
  const frame = printable ? '' : 'px-3 pt-3 sm:px-6 sm:pt-6'
  return (
    <article className="relative overflow-hidden rounded-card bg-paper shadow-page">
      {/* 书脊一侧的压暗：单张纸页也要看得出它是从一本书里翻出来的 */}
      {!printable && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 z-10 w-10 bg-gradient-to-r from-ink/[0.07] to-transparent" />}
      {page.mediaType === 'video' && !printable ? (
        <div className={frame}>
          <BookVideo src={page.mediaUrl} poster={page.thumbnailUrl} className="mx-auto max-h-[560px] w-full rounded-[4px] bg-paper-soft object-contain" fallbackClassName="mx-auto min-h-56 w-full" />
        </div>
      ) : photos && (printable ? (
        // 打印区不做失败占位：宁可留白，也不能把「没有加载出来」印进书里
        <img src={photos} alt={page.chapterTitle || '回忆照片'} loading="lazy" decoding="async" className="mx-auto max-h-[560px] w-full bg-paper-soft object-contain" />
      ) : (
        <div className={frame}>
          <BookImage
            src={photos}
            alt={page.chapterTitle || '回忆照片'}
            className="mx-auto max-h-[560px] w-full rounded-[4px] bg-paper-soft object-contain"
            loading="eager"
            decoding="async"
            fallbackClassName="mx-auto min-h-56 w-full"
          />
        </div>
      ))}
      <div className="px-6 py-8 sm:px-12 sm:py-12">
        <div className="flex items-center gap-3">
          <p className="numeral text-sm">第 {page.pageIndex} 篇</p>
          <span aria-hidden="true" className="h-px flex-1 bg-paper-line" />
        </div>
        <h1 className={`mt-3 break-words font-serif font-semibold leading-snug text-paper-ink ${large ? 'text-[2.25rem] sm:text-[2.75rem]' : 'text-3xl sm:text-4xl'}`}>{page.chapterTitle}</h1>
        {(page.polishedStory || page.rawStory) && (
          <p className={`mt-5 whitespace-pre-wrap break-words font-serif leading-[1.9] text-paper-ink/85 ${large ? 'text-[1.375rem] sm:text-[1.625rem]' : 'text-xl'}`}>
            {page.polishedStory || page.rawStory}
          </p>
        )}
        {!!page.audioUrl && (printable ? (
          <p className="mt-4 text-base text-paper-muted">这篇回忆的录音可在电子纪念册里收听。</p>
        ) : (
          <div className="mt-6 rounded-control border border-paper-line bg-paper-soft p-4 sm:p-5">
            <p className="mb-3 flex items-center gap-2 font-medium text-paper-accent"><Volume2 size={21} /> 原声讲述</p>
            <BookAudio src={page.audioUrl} label="播放原声讲述" className="w-full max-w-md" />
          </div>
        ))}
        <p className="mt-8 text-center text-sm tabular-nums tracking-[0.2em] text-paper-muted">— {page.pageIndex} —</p>
      </div>
    </article>
  )
}

function Certificate({ book }: { book: Book }) {
  const meta = [book.archiveNo, book.createdAt].filter(Boolean)
  return (
    <section className="rounded-card bg-paper px-4 py-10 shadow-page sm:px-10 sm:py-14">
      {/* 双线压边：外粗内细，像证书的压印边框 */}
      <div className="mx-auto max-w-2xl border border-paper-accent/40 p-2 sm:p-3">
        <div className="flex min-h-[420px] flex-col items-center justify-center border border-paper-line px-6 py-12 text-center sm:px-12 sm:py-16">
          <span
            aria-hidden="true"
            className="stamp relative grid size-12 place-items-center rounded-[10px] bg-signal text-paper print:hidden"
            style={{ '--delay': '420ms' } as CSSProperties}
          >
            <span className="pointer-events-none absolute inset-[3px] rounded-[7px] border border-paper/30" />
            <BookOpen size={22} strokeWidth={1.7} />
          </span>
          <p className="mt-5 text-sm font-medium tracking-[0.32em] text-paper-accent">旧时光</p>
          <h1 className="mt-2 font-serif text-4xl font-semibold tracking-[0.08em] text-paper-ink sm:text-[2.625rem]">收藏证书</h1>
          <span aria-hidden="true" className="draw-line draw-line-center mt-6 h-px w-16 bg-paper-accent/50" style={{ '--delay': '620ms' } as CSSProperties} />
          <p className="mx-auto mt-7 max-w-lg text-balance break-words font-serif text-2xl text-paper-ink sm:text-[1.75rem]">《{book.title}》</p>
          <p className="mx-auto mt-4 max-w-lg text-lg leading-relaxed text-paper-muted">{book.certificateText || '用一本书收藏照片、故事和记忆，留给家人慢慢翻看。'}</p>
          {book.ownerName && book.ownerName !== book.title && <p className="mt-7 text-base text-paper-ink">{book.ownerName} 珍藏</p>}
          {meta.length > 0 && <p className="mt-2 text-sm tabular-nums tracking-[0.12em] text-paper-accent">{meta.join(' · ')}</p>}
        </div>
      </div>
    </section>
  )
}

export function ReaderPage({ book, shared = false, offline = false, onRetry, onNavigate }: { book: Book; shared?: boolean; offline?: boolean; onRetry?: () => void; onNavigate: (route: string, bookId?: string) => void }) {
  const [page, setPage] = useState(0)
  // 翻页方向：下一页从右边翻进来，上一页从左边翻回来；刚打开书时整页轻轻升起，不假装是「翻」出来的
  const [direction, setDirection] = useState<'open' | 'next' | 'prev'>('open')
  const shownPage = useRef(0)
  // 有录音的篇目：「听整本」按这个顺序连续播放，并自动翻到对应那一页
  const audioPages = useMemo(() => book.pages.map((item, i) => ({ page: item, index: i + 1 })).filter((item) => Boolean(item.page.audioUrl)), [book.pages])
  const [listenAt, setListenAt] = useState<number | null>(null)
  const audioRef = useRef<HTMLAudioElement>(null)
  // 大字偏好持久化：老人打开一次后，下次进来仍然是大字
  const [large, setLarge] = useState(() => {
    try {
      return localStorage.getItem('oldtime-large-text') === '1'
    } catch {
      return false
    }
  })
  const [fullscreen, setFullscreen] = useState(false)
  const [editor, setEditor] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [showContents, setShowContents] = useState(false)
  // 照片和录音存一份在本机：断网也能翻。ReaderPage 以 book.id 为 key，换一本书会重新挂载，状态自然归零
  const [keptOffline, setKeptOffline] = useState(false)
  useEffect(() => {
    let active = true
    void pinBookForOffline(book).then((ok) => { if (active) setKeptOffline(ok) })
    return () => { active = false }
  }, [book])
  const printRef = useRef<HTMLDivElement>(null)
  const swipeStart = useRef<{ x: number; y: number } | null>(null)
  const last = book.pages.length + 1
  const index = Math.min(page, last)
  const personal = !shared && !book.isDemo
  const current = book.pages[index - 1]
  const canFullscreen = typeof document.documentElement.requestFullscreen === 'function' && Boolean(document.fullscreenEnabled)

  // 手动翻页：连续播放把控制权还给用户（页面和声音对不上比停下来更糟）
  const turn = useCallback((next: number) => {    audioRef.current?.pause()
    setListenAt(null)
    setDirection(next >= shownPage.current ? 'next' : 'prev')
    setPage(Math.min(Math.max(next, 0), last))
    window.scrollTo({ top: 0 })
  }, [last])

  // 连续播放时跟着声音翻页，不打断播放
  const follow = useCallback((next: number) => {
    setDirection(next >= shownPage.current ? 'next' : 'prev')
    setPage(Math.min(Math.max(next, 0), last))
    window.scrollTo({ top: 0 })
  }, [last])

  const stopListening = useCallback(() => {
    audioRef.current?.pause()
    setListenAt(null)
  }, [])

  // 翻页方向要跟「当前这一页」比，而事件处理函数里的闭包可能还是上一次渲染的；用 ref 记下最新页码
  useEffect(() => {
    shownPage.current = index
  }, [index])

  const startListening = () => {
    if (audioPages.length === 0) return
    setListenAt(0)
    follow(audioPages[0].index)
  }

  // 记住读到第几篇：关掉再打开（或换设备之外的同一台设备）时接着读
  const progressKey = `oldtime-read-at:${book.id}`
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(progressKey))
      setPage(Number.isInteger(saved) && saved > 0 ? Math.min(saved, book.pages.length + 1) : 0)
    } catch {
      setPage(0)
    }
  }, [progressKey, book.pages.length])

  useEffect(() => {
    try {
      localStorage.setItem(progressKey, String(index))
    } catch {
      /* 隐私模式写入失败时仅本次生效 */
    }
  }, [progressKey, index])

  useEffect(() => {
    if (listenAt === null) return
    const element = audioRef.current
    const target = audioPages[listenAt]
    if (!element || !target?.page.audioUrl) return
    element.src = target.page.audioUrl
    const playing = element.play()
    if (playing) playing.catch(() => setListenAt(null))
  }, [listenAt, audioPages])

  const onAudioEnded = () => {
    const next = (listenAt ?? -1) + 1
    if (next >= audioPages.length) {
      setListenAt(null)
      return
    }
    setListenAt(next)
    follow(audioPages[next].index)
  }

  const showToast = useStore((state) => state.showToast)
  const setLargeText = useCallback((next: boolean) => {
    setLarge(next)
    try {
      localStorage.setItem('oldtime-large-text', next ? '1' : '0')
    } catch {
      /* 隐私模式写入失败时仅本次生效 */
    }
    showToast(next ? '已换成大字' : '已换回标准字号')
  }, [showToast])

  // 大字模式：整页文字一起放大。标题、目录、页码、封面、证书和间距都是 rem 尺寸，
  // 根字号从 16px 提到 20px，它们就一起长；离开阅读器或关掉大字时还原。
  useEffect(() => {
    if (!large) return
    const root = document.documentElement
    root.classList.add('reader-large')
    return () => root.classList.remove('reader-large')
  }, [large])

  // 触屏左右滑动翻页（原生指针事件；纵向滚动与媒体控件不拦截）
  const onSwipeStart = (event: ReactPointerEvent) => {
    if (event.pointerType !== 'touch') return
    if (event.target instanceof Element && event.target.closest('audio, video, button')) return
    swipeStart.current = { x: event.clientX, y: event.clientY }
  }

  const onSwipeEnd = (event: ReactPointerEvent) => {
    const start = swipeStart.current
    swipeStart.current = null
    if (!start || event.pointerType !== 'touch') return
    const dx = event.clientX - start.x
    const dy = event.clientY - start.y
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy)) turn(index + (dx < 0 ? 1 : -1))
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (editor || event.altKey || event.ctrlKey || event.metaKey || (event.target instanceof Element && event.target.closest('input, textarea, select, audio, video, [contenteditable], dialog'))) return
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
      event.preventDefault()
      turn(index + (event.key === 'ArrowRight' ? 1 : -1))
    }
    const onFullscreen = () => setFullscreen(Boolean(document.fullscreenElement))
    const onPrinted = () => setPrinting(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('afterprint', onPrinted)
    document.addEventListener('fullscreenchange', onFullscreen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('afterprint', onPrinted)
      document.removeEventListener('fullscreenchange', onFullscreen)
    }
  }, [editor, index, turn])

  // 预取下一页的图片（视频取缩略图），翻页时少一次白屏等待
  useEffect(() => {
    const nextPage = book.pages[index]
    if (!nextPage) return
    const url = nextPage.mediaType === 'video' ? nextPage.thumbnailUrl : nextPage.mediaUrl
    if (!url) return
    const image = new Image()
    image.decoding = 'async'
    image.src = url
  }, [book, index])

  const print = async () => {
    flushSync(() => setPrinting(true))
    const images = [...(printRef.current?.querySelectorAll('img') ?? [])]
    // 打印区平时是懒加载：打印前改为立即加载并重新触发取图（浏览器不会自动加载已被跳过的 lazy 图）。
    // 不用 decode()——未开始取图的 img 上它会一直挂起；load/error 事件 + 4 秒兜底更快也更稳。
    await Promise.allSettled(images.map((image) => new Promise<void>((resolve) => {
      const done = () => resolve()
      image.loading = 'eager'
      if (image.complete) return done()
      image.addEventListener('load', done, { once: true })
      image.addEventListener('error', done, { once: true })
      const source = image.getAttribute('src')
      if (source) image.src = source
      setTimeout(done, 4000)
    })))
    window.print()
  }

  const sections = ['封面', ...book.pages.map((item, i) => item.chapterTitle || `第 ${i + 1} 篇`), '收藏证书']

  // 页签标题带书名：老人收藏了多本纪念册时，标签栏/收藏夹里能直接认出是哪一本
  useEffect(() => {
    const previous = document.title
    document.title = `《${book.title}》 · 旧时光`
    return () => {
      document.title = previous
    }
  }, [book.title])

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="reader-screen">
        <header className="sticky top-0 z-40 border-b border-line bg-canvas/90 backdrop-blur-md">
          {/* 阅读进度线：翻到第几页，线就走到第几成（和首页顶部的进度线同一族） */}
          <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] origin-left bg-gold transition-transform duration-500 ease-out" style={{ transform: `scaleX(${(index + 1) / (last + 1)})` }} />
          {/* 窄屏（≤412px）工具按钮换行而不是被挤出屏幕：老人手机上也都能点到 */}
          <div className="mx-auto flex min-h-16 max-w-[1180px] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2.5 sm:px-8">
            <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-2 text-base font-medium text-moss transition-colors hover:text-ink" onClick={() => onNavigate(ROUTES.HOME)}>
              <ArrowLeft size={19} /> {shared || book.isDemo ? '旧时光首页' : '我的书架'}
            </button>
            <div className="ml-auto flex flex-wrap items-center justify-end gap-1" aria-label="阅读工具">
              {/* 字号做成两格开关而不是一个孤零零的按钮：现在用的是哪一档，一眼看得出来 */}
              <div role="group" aria-label="字号" className="inline-flex shrink-0 overflow-hidden rounded-control border border-line-strong bg-surface">
                <button type="button" aria-pressed={!large} onClick={() => setLargeText(false)} className={`min-h-11 px-3 text-[15px] font-medium transition-colors ${large ? 'text-ink-soft hover:text-ink' : 'bg-ink text-canvas'}`}>标准</button>
                <button type="button" aria-pressed={large} onClick={() => setLargeText(true)} className={`inline-flex min-h-11 items-center gap-1.5 px-3 text-[15px] font-medium transition-colors ${large ? 'bg-ink text-canvas' : 'text-ink-soft hover:text-ink'}`}>
                  <Type size={17} aria-hidden="true" />大字
                </button>
              </div>
              {audioPages.length > 0 && (
                <Button size="sm" variant={listenAt !== null ? 'secondary' : 'ghost'} onClick={() => (listenAt !== null ? stopListening() : startListening())} icon={<Headphones size={18} />} className="px-2.5">
                  {listenAt !== null ? '停止' : '听整本'}
                </Button>
              )}
              {canFullscreen && (
                <button type="button" aria-label={fullscreen ? '退出全屏' : '全屏阅读'} className="grid h-11 w-11 place-items-center rounded-control text-moss transition-colors hover:bg-moss-soft" onClick={() => void (fullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>
                  {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                </button>
              )}
              {personal && <Button size="sm" variant="ghost" icon={<Pencil size={17} />} onClick={() => setEditor(true)} className="px-2.5">编辑</Button>}
              <Button size="sm" variant="ghost" icon={<Printer size={18} />} loading={printing} onClick={() => void print()} className="px-2.5">打印 / PDF</Button>
              {personal && book.shareSlug && <Button size="sm" variant="secondary" icon={<Share2 size={17} />} onClick={() => onNavigate(ROUTES.SHARE, book.id)} className="px-2.5">分享</Button>}
            </div>
          </div>
        </header>

        {listenAt !== null && audioPages[listenAt] && (
          <div className="border-b border-line bg-moss-soft/70" role="status">
            <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm text-ink-soft sm:px-8">
              <Headphones size={17} className="shrink-0 text-moss" aria-hidden="true" />
              <span>
                正在听第 {audioPages[listenAt].page.pageIndex} 篇《{audioPages[listenAt].page.chapterTitle || '回忆'}》 · 第 {listenAt + 1} / {audioPages.length} 段录音
              </span>
              <button type="button" onClick={stopListening} className="ml-auto min-h-11 shrink-0 px-2 font-medium text-moss underline underline-offset-4">停止</button>
            </div>
          </div>
        )}

        {offline && (
          <div className="border-b border-gold/25 bg-gold-soft/70" role="status">
            <div className="mx-auto flex max-w-[1180px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 text-sm text-ink-soft sm:px-8">
              <WifiOff size={17} className="shrink-0 text-gold" aria-hidden="true" />
              <span>暂时连不上网络，正在显示保存在本机的版本；恢复联网后会自动更新。</span>
              {onRetry && <button type="button" onClick={onRetry} className="ml-auto min-h-11 shrink-0 px-2 font-medium text-moss underline underline-offset-4">再试一次</button>}
            </div>
          </div>
        )}

        <div className="mx-auto grid max-w-[1180px] items-start gap-6 px-4 pb-12 pt-6 sm:px-8 lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-8 lg:pt-10">
          <aside className="rounded-card border border-line bg-surface p-2 lg:sticky lg:top-24 lg:p-3">
            <button type="button" onClick={() => setShowContents(!showContents)} aria-expanded={showContents} aria-controls="reader-contents" className="flex min-h-11 w-full items-center gap-2 px-2 text-moss lg:hidden">
              <List size={21} /> 目录 <span className="ml-auto tabular-nums text-ink-soft">{index + 1} / {last + 1}</span>
            </button>
            <p className="hidden px-3 pb-2 pt-1 font-medium text-moss lg:block">目录</p>
            <nav aria-label="纪念册目录" id="reader-contents" className={showContents ? 'block' : 'hidden lg:block'}>
              <ol className="space-y-1">
                {sections.map((title, position) => (
                  <li key={position}>
                    <button type="button" onClick={() => { turn(position); setShowContents(false) }} aria-current={index === position ? 'page' : undefined} className={`min-h-11 w-full break-words rounded-control px-3 py-2 text-left leading-snug transition-colors ${index === position ? 'bg-moss-soft font-semibold text-moss' : 'text-ink-soft hover:bg-soft hover:text-ink'}`}>{title}</button>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <div className="min-w-0 [perspective:1600px]">
            <div key={index} onPointerDown={onSwipeStart} onPointerUp={onSwipeEnd} className={`touch-pan-y ${direction === 'open' ? 'rise' : direction === 'next' ? 'page-turn-next' : 'page-turn-prev'}`}>
              {index === 0 ? <Cover book={book} keptOffline={keptOffline} onStart={() => turn(1)} large={large} onLarge={() => setLargeText(true)} /> : current ? <Chapter page={current} large={large} /> : <Certificate book={book} />}
            </div>

            <nav aria-label="翻页" className="mt-5 flex items-center justify-between gap-2 rounded-card border border-line bg-surface p-2">
              <Button size="sm" variant="ghost" onClick={() => turn(index - 1)} disabled={index === 0} icon={<ChevronLeft size={20} />}>上一页</Button>
              <p aria-live="polite" className="text-base tabular-nums text-ink-soft">{index + 1} / {last + 1}</p>
              <Button size="sm" onClick={() => turn(index + 1)} disabled={index === last}>下一页 <ChevronRight size={19} className="inline" /></Button>
            </nav>
          </div>
        </div>
        {editor && <BookEditor book={book} initialPageId={current?.id} onClose={() => setEditor(false)} />}
        <audio ref={audioRef} onEnded={onAudioEnded} onError={stopListening} preload="auto" className="hidden" aria-hidden="true" />
      </div>
      <div className="book-print" ref={printRef}>
        <Cover book={book} printable />
        {book.pages.map((item) => <Chapter page={item} key={item.id} large={large} printable />)}
        <Certificate book={book} />
      </div>
    </div>
  )
}
