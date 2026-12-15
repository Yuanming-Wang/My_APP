import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Plus, Search, Trash2 } from 'lucide-react'
import { useStore } from '../../hooks/useStore'
import { useAuthUser } from '../../hooks/useAuth'
import { booksApi } from '../../lib/api'
import { ROUTES } from '../../lib/constants'
import { isLargeText, saveLargeText } from '../../lib/largeText'
import { DEMO_BOOK } from '../../lib/demo'
import type { Book } from '../../types'
import { BookTrash } from '../books/BookTrash'
import { HeroCollage } from '../home/HeroCollage'
import { SampleSpread } from '../home/SampleSpread'
import { SiteFooter } from '../home/SiteFooter'
import { StepsSection } from '../home/StepsSection'
import { ArrowLink } from '../ui/ArrowLink'
import { BookImage } from '../ui/BookMedia'
import { BookMock } from '../ui/BookMock'
import { BrandMark } from '../ui/BrandMark'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Reveal } from '../ui/Reveal'

const NAV_ITEMS = [
  { label: '怎么做', target: 'how' },
  { label: '样书', target: 'sample' },
  { label: '我的书架', target: 'shelf' },
] as const

const HIGHLIGHTS = ['不用注册，打开就能做', '每本最多十二张照片', '可分享，也可打印成册']

// 首屏大字的第二行：逐字显影，「一本书」用金色点题
const HERO_TITLE = ['做', '成', '一', '本', '书', '。']
const HERO_TITLE_GOLD = new Set([2, 3, 4])

function ShelfSkeleton() {
  return (
    <ul className="mt-8 grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4" aria-hidden="true">
      {[0, 1, 2, 3].map((item) => (
        <li key={item} className="overflow-hidden rounded-card border border-line bg-surface">
          <div className="skeleton aspect-[4/3] rounded-none" />
          <div className="space-y-2.5 px-4 pb-5 pt-4">
            <div className="skeleton h-5 w-2/3" />
            <div className="skeleton h-4 w-1/3" />
          </div>
        </li>
      ))}
    </ul>
  )
}

export function HomePage({ onNavigate, shelfPending, retryShelf }: { onNavigate: (route: string, bookId?: string) => void; shelfPending: boolean; retryShelf?: () => void }) {
  const books = useStore((state) => state.books)
  const hasDraft = useStore((state) => Boolean(state.draftMedia.length || state.ownerName.trim()))
  const showToast = useStore((state) => state.showToast)
  const { data: user } = useAuthUser()
  const [large, setLarge] = useState(isLargeText)
  const toggleLarge = () => {
    const next = !large
    setLarge(next)
    saveLargeText(next)
    showToast(next ? '已换成大字' : '已换回标准字号')
  }
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [trashOpen, setTrashOpen] = useState(false)
  const [deleting, setDeleting] = useState<Book | null>(null)
  // 顶栏盖在深色首屏上时是透明的；滑出首屏后变成实底浅色
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 48)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // 阅读进度线：贴在视口顶的一条 2px 金线。滚动时不走 React state（那会整页重渲染），直接写 transform
  const progress = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const line = progress.current
    if (!line) return
    let queued = false
    const update = () => {
      queued = false
      const max = document.documentElement.scrollHeight - window.innerHeight
      const ratio = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0
      line.style.transform = `scaleX(${ratio})`
    }
    const onScroll = () => {
      if (!queued) {
        queued = true
        requestAnimationFrame(update)
      }
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
    }
  }, [])
  const personalBooks = books.filter((book) => !book.isDemo)
  const keyword = query.trim().toLocaleLowerCase()
  const results = personalBooks.filter((book) => `${book.title} ${book.ownerName}`.toLocaleLowerCase().includes(keyword))

  const remove = useMutation({
    mutationFn: (book: Book) => booksApi.delete(book.id),
    onSuccess: async (_, book) => {
      await queryClient.cancelQueries({ queryKey: ['books'], exact: true })
      useStore.setState((state) => ({ books: state.books.filter((item) => item.id !== book.id) }))
      queryClient.setQueryData<Book[]>(['books'], (items) => items?.filter((item) => item.id !== book.id))
      queryClient.removeQueries({ queryKey: ['owned-book', book.id] })
      queryClient.removeQueries({ queryKey: ['shared-book', book.shareSlug] })
      void queryClient.invalidateQueries({ queryKey: ['books'], exact: true })
      void queryClient.invalidateQueries({ queryKey: ['books-trash'] })
      setDeleting(null)
      showToast('已移到回收站')
    },
  })

  const create = () => onNavigate(ROUTES.CREATE)
  const openDemo = () => onNavigate(ROUTES.READER, DEMO_BOOK.id)
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="bg-canvas text-ink">
      <span ref={progress} aria-hidden="true" className={`pointer-events-none fixed inset-x-0 top-0 z-50 h-[2px] origin-left scale-x-0 ${scrolled ? 'bg-gold' : 'bg-stage-gold'}`} />
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-500 ${
          scrolled ? 'border-b border-line bg-canvas/90 backdrop-blur-md' : 'bg-transparent'
        }`}
      >
        <div className="mx-auto flex h-[76px] max-w-[1280px] items-center justify-between gap-4 px-5 sm:px-10">
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} aria-label="旧时光，回到顶部" className="min-h-11">
            <BrandMark inverse={!scrolled} />
          </button>

          <nav className="hidden items-center gap-9 md:flex" aria-label="主导航">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.target}
                type="button"
                onClick={() => scrollTo(item.target)}
                className={`min-h-11 min-w-11 text-[17px] font-medium transition-colors ${
                  scrolled ? 'text-ink-soft hover:text-ink' : 'text-paper/80 hover:text-paper'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNavigate(ROUTES.ACCOUNT)}
              className={`min-h-11 min-w-11 text-[17px] font-medium transition-colors ${
                scrolled ? 'text-ink-soft hover:text-ink' : 'text-paper/80 hover:text-paper'
              }`}
            >
              {user ? user.displayName || '我的账号' : '登录'}
            </button>
          </nav>

          <div className="flex items-center gap-1 sm:gap-3">
            <button
              type="button"
              onClick={() => onNavigate(ROUTES.ACCOUNT)}
              className={`min-h-11 min-w-11 whitespace-nowrap px-1 text-[16px] font-medium transition-colors md:hidden ${
                scrolled ? 'text-ink-soft hover:text-ink' : 'text-paper/80 hover:text-paper'
              }`}
            >
              {user ? '账号' : '登录'}
            </button>
            <Button size="md" className={scrolled ? undefined : 'bg-paper text-ink hover:bg-paper/90'} onClick={create}>{hasDraft ? '继续制作' : '制作纪念册'}</Button>
          </div>
        </div>
      </header>

      <main>
        {/* 主视觉：深色沉浸式首屏。整页的"贵气"由这一屏定调——暖深底、胶片颗粒、杂志封面式的大字。
            大字横跨版心、字重拉满，册子和照片退到右侧当配角：先让人记住那句话，再看见那本书。 */}
        <section className="grain grain-dark relative overflow-hidden bg-stage text-paper" aria-labelledby="home-title">
          <div className="hero-type relative mx-auto max-w-[1280px] px-5 pb-14 pt-28 sm:px-10 xl:pb-20 xl:pt-32">
            {/* 三个块都显式定位：册子跨两行放在右侧，大字和正文各占左列一行。
                只靠自动排布的话，先占了格子的册子会把大字挤到下一行（实测过）。 */}
            <div className="xl:grid xl:grid-cols-[1fr_340px] xl:gap-x-12">
              <div className="xl:col-span-2 xl:col-start-1 xl:row-start-1">
                <p className="rise flex items-center gap-4 text-[14px] tracking-[0.34em] text-stage-gold">
                  <span aria-hidden="true" className="draw-line h-px w-10 bg-stage-gold opacity-70" />
                  家庭纪念册
                </p>
                <h1 id="home-title" className="mt-6 font-serif text-paper">
                  <span className="line-reveal hero-lead font-medium leading-[1.1] tracking-[0.02em] text-paper/85"><span>把回忆</span></span>
                  <span className="hero-display mt-1 block font-black leading-[1.04] tracking-[-0.02em]">
                    {HERO_TITLE.map((char, index) => (
                      <span
                        key={`${char}${index}`}
                        className={`ink-char${HERO_TITLE_GOLD.has(index) ? ' text-stage-gold' : ''}`}
                        style={{ '--i': index, '--delay': '320ms' } as CSSProperties}
                      >
                        {char}
                      </span>
                    ))}
                  </span>
                </h1>
                {/* 金线只走到左列末尾：再长就会一头撞进右侧的照片里 */}
                <div className="hairline-gold draw-line mt-8 xl:mr-[388px]" style={{ '--delay': '1000ms' } as CSSProperties} />
              </div>

              <div className="mt-8 xl:col-start-1 xl:row-start-2">
                <p className="rise max-w-[34rem] text-[19px] leading-[1.85] text-paper/75" style={{ '--delay': '900ms' } as CSSProperties}>
                  选几张照片，写下故事，或录一段声音，做成能翻阅、能聆听、能分享、能打印的纪念册。给爸妈，给伴侣，也给自己。
                </p>
                <div className="rise mt-9 flex flex-wrap items-center gap-x-8 gap-y-4" style={{ '--delay': '1040ms' } as CSSProperties}>
                  <Button size="hero" className="bg-paper text-ink hover:bg-paper/90" onClick={create}>{hasDraft ? '继续制作' : '制作纪念册'}</Button>
                  <ArrowLink onClick={openDemo} className="text-paper/85 hover:text-paper">翻阅样书</ArrowLink>
                  <button type="button" aria-pressed={large} onClick={toggleLarge} className="min-h-11 text-[17px] font-medium text-paper/85 underline decoration-paper/40 underline-offset-4 transition-colors hover:text-paper">
                    {large ? '换回标准字号' : '字太小？换成大字'}
                  </button>
                </div>
                <ul className="rise mt-10 flex flex-wrap gap-x-9 gap-y-2 border-t border-paper/15 pt-6 text-[16px] text-paper/65" style={{ '--delay': '1180ms' } as CSSProperties}>
                  {HIGHLIGHTS.map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-stage-gold" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-12 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:mt-0 xl:self-end">
                <HeroCollage />
              </div>
            </div>
          </div>

          <div className="hairline-gold draw-line draw-line-center mx-auto max-w-[1280px]" style={{ '--delay': '1300ms' } as CSSProperties} />
        </section>

        <StepsSection />

        <SampleSpread onOpen={openDemo} />

        <section id="shelf" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 pb-16 sm:px-10" aria-labelledby="shelf-title">
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3 border-t border-line pt-10">
            <div>
              <p className="numeral text-sm">我的书架</p>
              <h2 id="shelf-title" className="mt-2 font-serif text-3xl font-medium sm:text-4xl">做好的纪念册</h2>
              <p className="mt-2 text-[17px] text-ink-soft">都收在这里，随时可以翻。</p>
            </div>
            <Button size="sm" variant="ghost" onClick={() => setTrashOpen(true)} icon={<Trash2 size={18} />}>回收站</Button>
          </div>

          {retryShelf && (
            <div className="mt-6 flex flex-wrap items-center gap-3" role="status">
              <p className="text-ink-soft">书架暂时无法同步。</p>
              <Button size="sm" variant="secondary" onClick={retryShelf}>重新读取</Button>
            </div>
          )}

          {shelfPending && personalBooks.length === 0 ? (
            <ShelfSkeleton />
          ) : personalBooks.length > 0 ? (
            <>
              <div className="my-7 flex flex-wrap items-center justify-between gap-3">
                <label className="flex min-h-12 w-full max-w-[340px] items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 text-ink-soft focus-within:border-moss">
                  <Search size={19} className="shrink-0" aria-hidden="true" />
                  <span className="sr-only">搜索纪念册</span>
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="按书名或名字搜索" className="min-h-12 min-w-0 flex-1 bg-transparent text-ink outline-none focus-visible:outline-none" />
                </label>
                <Button size="md" variant="secondary" onClick={create} icon={<Plus size={18} />}>{hasDraft ? '继续制作' : '制作纪念册'}</Button>
              </div>
              {results.length === 0 ? (
                <p className="py-14 text-ink-soft" role="status">没有找到匹配的纪念册。</p>
              ) : (
                <ul className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {results.map((book, index) => (
                    <li key={book.id} className="group relative min-w-0 overflow-hidden rounded-card border border-line bg-surface transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card">
                      {/* 书架是往下滚很久才到的地方：每张卡片等滚进视口再入场，依次错开 */}
                      <Reveal delayMs={Math.min(index * 70, 420)}>
                        <button type="button" onClick={() => onNavigate(ROUTES.READER, book.id)} className="block w-full text-left">
                          <div className="aspect-[4/3] overflow-hidden bg-soft">
                            {book.coverImageUrl
                              ? <BookImage src={book.coverImageUrl} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" decoding="async" fallbackClassName="size-full" retryable={false} message="封面暂时没有加载出来。" />
                              : <div className="grid size-full place-items-center bg-moss-soft text-moss"><BookOpen size={36} strokeWidth={1.4} /></div>}
                          </div>
                          <div className="px-4 pb-4 pt-3">
                            <h3 className="break-words font-serif text-xl font-semibold group-hover:text-moss">{book.title}</h3>
                            <p className="mt-1 text-[15px] text-ink-soft">{book.ownerName && book.ownerName !== book.title ? `${book.ownerName} · ` : ''}{book.pages.length} 篇</p>
                          </div>
                        </button>
                        <button type="button" onClick={() => { remove.reset(); setDeleting(book) }} aria-label={`移出《${book.title}》`} className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-surface/90 text-ink-soft shadow-sm transition-colors hover:text-danger"><Trash2 size={18} /></button>
                      </Reveal>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : !retryShelf && (
            /* 空书架不是一只空盒子：摆一本样书，让人先看见「做出来是这样」，再决定要不要开始 */
            <div className="mt-8 grid items-center gap-8 overflow-hidden rounded-module border border-line bg-surface p-6 sm:p-10 lg:grid-cols-[0.8fr_1fr] lg:gap-14 lg:p-12">
              {/* 样书站在和首屏、阅读器封面同一个深色舞台上：全站的「册子」都出现在同一个场景里 */}
              <div className="grain grain-dark grid min-h-[240px] place-items-center rounded-[20px] bg-stage p-6 sm:min-h-[320px]">
                <BookMock coverUrl={DEMO_BOOK.coverImageUrl} title={DEMO_BOOK.title} caption="样书" className="w-full max-w-[190px] sm:max-w-[210px]" />
              </div>
              <div>
                <p className="numeral text-sm">还没有做好的书</p>
                <h3 className="mt-3 font-serif text-2xl font-semibold sm:text-3xl">{hasDraft ? '手边还有一本在做' : '这里会收着你的纪念册'}</h3>
                <p className="mt-3 max-w-md text-[18px] leading-relaxed text-ink-soft">
                  {hasDraft ? '回到制作页，接着整理照片和故事。' : '从一张照片开始，做一本属于你的书。左边这本样书，就是做完之后的样子。'}
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3">
                  <Button size="lg" onClick={create}>{hasDraft ? '继续制作' : '开始制作'}</Button>
                  <ArrowLink onClick={openDemo}>先翻翻样书</ArrowLink>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      <SiteFooter onNavigate={onNavigate} />

      {trashOpen && <BookTrash onClose={() => setTrashOpen(false)} />}
      <ConfirmDialog open={Boolean(deleting)} title="移出书架" message={remove.isError ? remove.error.message : `《${deleting?.title ?? ''}》会移到回收站，可在清理前恢复。`} confirmText="移到回收站" danger loading={remove.isPending} onConfirm={() => { if (deleting) remove.mutate(deleting) }} onClose={() => { if (!remove.isPending) setDeleting(null) }} />
    </div>
  )
}
