import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, List, Maximize2, Minimize2, Pencil, Printer, Share2, Type, Volume2 } from 'lucide-react'
import type { Book, BookPage } from '../../types'
import { ROUTES } from '../../lib/constants'
import { BookEditor } from '../books/BookEditor'
import { Button } from '../ui/Button'

function Cover({ book }: { book: Book }) {
  return (
    <section className="grid overflow-hidden rounded-2xl border border-line bg-paper shadow-card md:grid-cols-[1fr_1fr]">
      {book.coverImageUrl ? <img src={book.coverImageUrl} alt="纪念册封面照片" className="aspect-[4/3] h-full w-full bg-soft object-cover" /> : <div className="grid min-h-56 place-items-center bg-moss-soft text-moss"><BookOpen size={64} strokeWidth={1} /></div>}
      <div className="flex flex-col justify-center p-6 sm:p-10">
        <p className="text-base font-medium text-moss">{book.isDemo ? '样书' : '家庭纪念册'}</p>
        <h1 className="mt-4 break-words font-serif text-[clamp(1.8rem,4vw,3.1rem)] font-semibold leading-tight tracking-tight">{book.title}</h1>
        {book.subtitle && <p className="mt-4 text-lg leading-relaxed text-ink-soft">{book.subtitle}</p>}
        <div className="mt-7 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-4 text-base text-ink-soft">
          {book.ownerName && <span>{book.ownerName} 珍藏</span>}
          <span>{book.pages.length} 篇回忆</span>
        </div>
      </div>
    </section>
  )
}

function Chapter({ page, large, printable = false }: { page: BookPage; large?: boolean; printable?: boolean }) {
  const photos = page.mediaType === 'video' ? page.thumbnailUrl : page.mediaUrl
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-paper shadow-card">
      {page.mediaType === 'video' && !printable ? (
        <video src={page.mediaUrl} poster={page.thumbnailUrl} controls playsInline preload="metadata" className="mx-auto max-h-[570px] w-full bg-moss-soft object-contain" />
      ) : photos && <img src={photos} alt={page.chapterTitle || '回忆照片'} className="mx-auto max-h-[570px] w-full bg-moss-soft object-contain" />}
      <div className="p-6 sm:p-10">
        <p className="font-medium text-moss">第 {page.pageIndex} 篇</p>
        <h1 className="mt-2 break-words font-serif text-3xl font-semibold leading-snug sm:text-4xl">{page.chapterTitle}</h1>
        {(page.polishedStory || page.rawStory) && <p className={`mt-4 whitespace-pre-wrap break-words font-serif leading-[1.9] text-ink-soft ${large ? 'text-[25px]' : 'text-xl'}`}>{page.polishedStory || page.rawStory}</p>}
        {!!page.audioUrl && (printable ? <p className="mt-4 text-base text-ink-soft">这篇回忆的录音可在电子纪念册里收听。</p> : (
          <div className="mt-6 rounded-xl border border-moss/15 bg-moss-soft p-4 sm:p-5">
            <p className="mb-3 flex items-center gap-2 font-medium text-moss"><Volume2 size={21} /> 原声讲述</p>
            <audio src={page.audioUrl} controls preload="none" aria-label="播放原声讲述" className="w-full max-w-md" />
          </div>
        ))}
      </div>
    </article>
  )
}

function Certificate({ book }: { book: Book }) {
  return (
    <section className="rounded-2xl border border-line bg-paper px-6 py-14 text-center shadow-card sm:px-12 sm:py-20">
      <p className="font-medium text-moss">旧时光</p>
      <h1 className="mt-3 font-serif text-4xl font-semibold">收藏证书</h1>
      <p className="mx-auto mt-7 max-w-lg break-words border-t border-line pt-6 font-serif text-2xl">《{book.title}》</p>
      <p className="mx-auto mt-4 max-w-lg text-lg leading-relaxed text-ink-soft">{book.certificateText || '用一本书收藏照片、故事和记忆，留给家人慢慢翻看。'}</p>
      <p className="mt-6 text-base text-moss">{[book.archiveNo, book.createdAt].filter(Boolean).join(' · ')}</p>
    </section>
  )
}

export function ReaderPage({ book, shared = false, onNavigate }: { book: Book; shared?: boolean; onNavigate: (route: string, bookId?: string) => void }) {
  const [page, setPage] = useState(0)
  const [large, setLarge] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [editor, setEditor] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [showContents, setShowContents] = useState(false)
  const printRef = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()
  const last = book.pages.length + 1
  const index = Math.min(page, last)
  const personal = !shared && !book.isDemo
  const current = book.pages[index - 1]
  const canFullscreen = typeof document.documentElement.requestFullscreen === 'function' && Boolean(document.fullscreenEnabled)

  const turn = useCallback((next: number) => {
    setPage(Math.min(Math.max(next, 0), last))
    window.scrollTo({ top: 0 })
  }, [last])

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

  const print = async () => {
    flushSync(() => setPrinting(true))
    const images = [...(printRef.current?.querySelectorAll('img') ?? [])]
    await Promise.allSettled(images.map((image) => image.decode()))
    window.print()
  }

  const sections = ['封面', ...book.pages.map((item, i) => item.chapterTitle || `第 ${i + 1} 篇`), '收藏证书']

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="reader-screen">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto flex min-h-[72px] max-w-[1320px] flex-wrap items-center justify-between gap-x-4 px-4 py-2 sm:px-10">
            <button type="button" className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-moss hover:underline" onClick={() => onNavigate(ROUTES.HOME)}><ArrowLeft size={19} /> {shared || book.isDemo ? '旧时光首页' : '我的书架'}</button>
            <div className="flex flex-wrap items-center gap-1" aria-label="阅读工具">
              <Button size="sm" variant={large ? 'secondary' : 'ghost'} aria-pressed={large} onClick={() => setLarge(!large)} icon={<Type size={18} />} className="px-2.5">大字</Button>
              {canFullscreen && <button type="button" aria-label={fullscreen ? '退出全屏' : '全屏阅读'} className="grid h-11 w-11 place-items-center rounded-lg text-moss hover:bg-moss-soft" onClick={() => void (fullscreen ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>{fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}</button>}
              {personal && <Button size="sm" variant="ghost" icon={<Pencil size={17} />} onClick={() => setEditor(true)} className="px-2.5">编辑</Button>}
              <Button size="sm" variant="ghost" icon={<Printer size={18} />} loading={printing} onClick={() => void print()} className="px-2.5">打印 / PDF</Button>
              {personal && book.shareSlug && <Button size="sm" variant="secondary" icon={<Share2 size={17} />} onClick={() => onNavigate(ROUTES.SHARE, book.id)} className="px-2.5">分享</Button>}
            </div>
          </div>
        </header>

        <div className="mx-auto grid max-w-[1320px] items-start gap-5 px-4 pb-8 pt-6 sm:px-10 md:grid-cols-[190px_minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-9 lg:pt-10">
          <aside className="rounded-xl border border-line bg-surface p-2 md:p-3">
            <button type="button" onClick={() => setShowContents(!showContents)} aria-expanded={showContents} aria-controls="reader-contents" className="flex min-h-11 w-full items-center gap-2 px-2 text-moss md:hidden"><List size={21} /> 目录 <span className="ml-auto text-ink-soft">{index + 1} / {last + 1}</span></button>
            <p className="hidden px-3 pb-2 pt-1 font-medium text-moss md:block">目录</p>
            <nav aria-label="纪念册目录" id="reader-contents" className={showContents ? 'block' : 'hidden md:block'}>
              <ol className="space-y-1">
                {sections.map((title, position) => (
                  <li key={position}>
                    <button type="button" onClick={() => { turn(position); setShowContents(false) }} aria-current={index === position ? 'page' : undefined} className={`min-h-11 w-full break-words rounded-lg px-3 py-2 text-left leading-snug ${index === position ? 'bg-moss-soft font-semibold text-moss' : 'text-ink-soft hover:bg-soft'}`}>{title}</button>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          <div className="min-w-0">
            <motion.div key={index} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }} onPanEnd={(event, info) => {
              if (event.pointerType !== 'touch' || (event.target instanceof Element && event.target.closest('audio, video, button'))) return
              if (Math.abs(info.offset.x) > 70 && Math.abs(info.offset.x) > Math.abs(info.offset.y)) turn(index + (info.offset.x < 0 ? 1 : -1))
            }} className="touch-pan-y">
              {index === 0 ? <Cover book={book} /> : current ? <Chapter page={current} large={large} /> : <Certificate book={book} />}
            </motion.div>

            <nav aria-label="翻页" className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-2 sm:p-3">
              <Button size="sm" variant="ghost" onClick={() => turn(index - 1)} disabled={index === 0} icon={<ChevronLeft size={20} />}>上一页</Button>
              <p aria-live="polite" className="text-base tabular-nums text-ink-soft">{index + 1} / {last + 1}</p>
              <Button size="sm" onClick={() => turn(index + 1)} disabled={index === last}>下一页 <ChevronRight size={19} className="inline" /></Button>
            </nav>
          </div>
        </div>
        {editor && <BookEditor book={book} initialPageId={current?.id} onClose={() => setEditor(false)} />}
      </div>
      <div className="book-print" ref={printRef}>
        <Cover book={book} />
        {book.pages.map((item) => <Chapter page={item} key={item.id} large={large} printable />)}
        <Certificate book={book} />
      </div>
    </div>
  )
}
