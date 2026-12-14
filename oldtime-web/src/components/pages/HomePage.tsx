import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BookOpen, Plus, Search, Trash2 } from 'lucide-react'
import { useStore } from '../../hooks/useStore'
import { booksApi } from '../../lib/api'
import { ROUTES } from '../../lib/constants'
import { DEMO_BOOK, HERO_IMAGE } from '../../lib/demo'
import type { Book } from '../../types'
import { BookTrash } from '../books/BookTrash'
import { ArrowLink } from '../ui/ArrowLink'
import { BookImage } from '../ui/BookMedia'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'

const STEPS = [
  { title: '选照片', description: '从相册里挑几张照片或一段老录像，第一张就是封面。' },
  { title: '讲故事', description: '写几句，或者录一段声音，原声会一起留在书里。' },
  { title: '装订成书', description: '一键生成标题和章节，做成能翻阅、能分享、能打印的书。' },
]

export function HomePage({ onNavigate, shelfPending, retryShelf }: { onNavigate: (route: string, bookId?: string) => void; shelfPending: boolean; retryShelf?: () => void }) {
  const books = useStore((state) => state.books)
  const hasDraft = useStore((state) => Boolean(state.draftMedia.length || state.ownerName.trim()))
  const showToast = useStore((state) => state.showToast)
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [trashOpen, setTrashOpen] = useState(false)
  const [deleting, setDeleting] = useState<Book | null>(null)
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
  const goToShelf = () => document.getElementById('shelf')?.scrollIntoView({ block: 'start' })

  return (
    <div className="bg-canvas text-ink">
      <header className="sticky top-0 z-40 bg-canvas/90 backdrop-blur-md">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-10">
          <div className="flex h-16 items-center justify-between gap-4 border-b border-line">
            <span className="whitespace-nowrap font-serif text-[22px] font-semibold tracking-[0.18em]">旧时光</span>
            <ArrowLink onClick={goToShelf}>我的书架</ArrowLink>
          </div>
        </div>
      </header>

      <main>
        {/* 主视觉：一整块海报级模块，文字和照片是一个构图 */}
        <section className="mx-auto max-w-[1200px] px-5 pt-8 sm:px-10 sm:pt-12" aria-labelledby="home-title">
          <div className="grain overflow-hidden rounded-module border border-line bg-surface shadow-card lg:grid lg:grid-cols-[0.92fr_1.08fr]">
            <div className="flex flex-col justify-center px-6 py-10 sm:px-12 sm:py-16">
              <p className="text-sm font-medium tracking-[0.2em] text-moss">家庭纪念册</p>
              <h1 id="home-title" className="mt-5 font-serif text-[clamp(2.6rem,5vw,4.4rem)] font-semibold leading-[1.16] tracking-tight">
                把回忆<br />做成一本书。
              </h1>
              <p className="mt-5 max-w-[360px] text-[18px] leading-relaxed text-ink-soft">
                选几张照片，写下故事，或录一段声音，做成可以翻阅和分享的家庭纪念册。
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-3">
                <Button size="lg" onClick={create}>{hasDraft ? '继续制作' : '制作纪念册'}</Button>
                <ArrowLink onClick={openDemo}>翻阅样书</ArrowLink>
              </div>
            </div>
            <img
              src={HERO_IMAGE}
              alt="奶奶坐在窗边的木桌前，翻看一本旧相册"
              width="1600"
              height="1067"
              fetchPriority="high"
              className="aspect-[3/2] w-full bg-soft object-cover lg:aspect-auto lg:h-full"
            />
          </div>
        </section>

        {/* 三步说明：编号 + 标题 + 一行说明 */}
        <section className="mx-auto max-w-[1200px] px-5 py-14 sm:px-10 sm:py-20" aria-label="怎么做出纪念册">
          <ol className="grid gap-8 border-t border-line pt-10 sm:grid-cols-3 sm:gap-10">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <p className="numeral text-sm">0{index + 1}</p>
                <h2 className="mt-2 font-serif text-2xl font-semibold">{step.title}</h2>
                <p className="mt-2 text-[17px] leading-relaxed text-ink-soft">{step.description}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="shelf" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 pb-16 sm:px-10" aria-labelledby="shelf-title">
          <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-3 border-t border-line pt-10">
            <div>
              <h2 id="shelf-title" className="font-serif text-3xl font-medium sm:text-4xl">我的书架</h2>
              <p className="mt-2 text-[17px] text-ink-soft">做好的纪念册都收在这里。</p>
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
            <p className="py-14 text-ink-soft" role="status">正在打开书架…</p>
          ) : personalBooks.length > 0 ? (
            <>
              <div className="my-7 flex flex-wrap items-center justify-between gap-3">
                <label className="flex min-h-12 w-full max-w-[340px] items-center gap-2 rounded-control border border-line-strong bg-surface px-3.5 text-ink-soft focus-within:border-moss">
                  <Search size={19} className="shrink-0" aria-hidden="true" />
                  <span className="sr-only">搜索纪念册</span>
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="按书名或姓名搜索" className="min-h-12 min-w-0 flex-1 bg-transparent text-ink outline-none focus-visible:outline-none" />
                </label>
                <Button size="md" variant="secondary" onClick={create} icon={<Plus size={18} />}>{hasDraft ? '继续制作' : '制作纪念册'}</Button>
              </div>
              {results.length === 0 ? (
                <p className="py-14 text-ink-soft" role="status">没有找到匹配的纪念册。</p>
              ) : (
                <ul className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                  {results.map((book) => (
                    <li key={book.id} className="group relative min-w-0 overflow-hidden rounded-card border border-line bg-surface transition-all duration-200 hover:border-line-strong hover:shadow-card">
                      <button type="button" onClick={() => onNavigate(ROUTES.READER, book.id)} className="block w-full text-left">
                        <div className="aspect-[4/3] overflow-hidden bg-soft">
                          {book.coverImageUrl
                            ? <BookImage src={book.coverImageUrl} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" decoding="async" fallbackClassName="size-full" retryable={false} message="封面暂时没有加载出来。" />
                            : <div className="grid size-full place-items-center bg-moss-soft text-moss"><BookOpen size={36} strokeWidth={1.4} /></div>}
                        </div>
                        <div className="px-4 pb-4 pt-3">
                          <h3 className="break-words font-serif text-xl font-semibold group-hover:text-moss">{book.title}</h3>
                          <p className="mt-1 text-[15px] text-ink-soft">{book.ownerName} · {book.pages.length} 篇</p>
                        </div>
                      </button>
                      <button type="button" onClick={() => { remove.reset(); setDeleting(book) }} aria-label={`移出《${book.title}》`} className="absolute right-3 top-3 grid size-11 place-items-center rounded-full bg-surface/90 text-ink-soft shadow-sm transition-colors hover:text-danger"><Trash2 size={18} /></button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : !retryShelf && (
            <div className="mt-8 rounded-card border border-dashed border-line-strong bg-surface/60 px-6 py-14 text-center">
              <BookOpen size={40} className="mx-auto text-moss" strokeWidth={1.3} aria-hidden="true" />
              <h3 className="mt-5 font-serif text-2xl font-semibold">{hasDraft ? '手边还有一本在做' : '这里会收着你的纪念册'}</h3>
              <p className="mx-auto mt-2 max-w-sm text-[17px] text-ink-soft">{hasDraft ? '回到制作页，接着整理照片和故事。' : '从一张照片开始，做一本属于你的书。'}</p>
              <Button className="mt-7" size="lg" onClick={create}>{hasDraft ? '继续制作' : '开始制作'}</Button>
            </div>
          )}
        </section>
      </main>

      <footer className="mx-auto max-w-[1200px] px-5 pb-12 sm:px-10">
        <p className="border-t border-line pt-6 text-[15px] text-ink-muted">旧时光 · 把回忆做成一本书</p>
      </footer>

      {trashOpen && <BookTrash onClose={() => setTrashOpen(false)} />}
      <ConfirmDialog open={Boolean(deleting)} title="移出书架" message={remove.isError ? remove.error.message : `《${deleting?.title ?? ''}》会移到回收站，可在清理前恢复。`} confirmText="移到回收站" danger loading={remove.isPending} onConfirm={() => { if (deleting) remove.mutate(deleting) }} onClose={() => { if (!remove.isPending) setDeleting(null) }} />
    </div>
  )
}
