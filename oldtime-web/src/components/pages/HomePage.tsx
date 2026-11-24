import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, BookOpen, Plus, Search, Trash2 } from 'lucide-react'
import { useStore } from '../../hooks/useStore'
import { booksApi } from '../../lib/api'
import { ROUTES } from '../../lib/constants'
import { DEMO_BOOK } from '../../lib/demo'
import type { Book } from '../../types'
import { BookTrash } from '../books/BookTrash'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'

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
      <header className="sticky top-0 z-40 bg-canvas">
        <div className="mx-auto max-w-[1320px] px-5 sm:px-10 lg:px-14">
          <div className="flex min-h-[72px] items-center justify-between gap-4 border-b border-line">
            <span className="whitespace-nowrap font-serif text-[25px] font-semibold tracking-[0.14em]">旧时光</span>
            <button type="button" onClick={goToShelf} className="min-h-11 text-base font-medium text-moss underline decoration-transparent underline-offset-4 hover:decoration-current">我的书架</button>
          </div>
        </div>
      </header>

      <section className="mx-auto grid max-w-[1320px] items-center gap-9 px-5 pb-10 pt-12 sm:px-10 sm:py-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-12 lg:px-14 lg:py-20" aria-labelledby="home-title">
        <div>
          <h1 id="home-title" className="font-serif text-[clamp(2.65rem,5.4vw,4.8rem)] font-medium leading-[1.18] tracking-tight">
            把回忆<br />做成一本书。
          </h1>
          <p className="mt-5 max-w-[355px] text-lg leading-relaxed text-ink-soft">选几张照片，写下故事，或录一段声音，做成可以翻阅和分享的家庭纪念册。</p>
          <Button size="lg" onClick={create} className="mt-7">{hasDraft ? '继续制作' : '制作纪念册'} <ArrowRight className="ml-1 inline" size={19} strokeWidth={1.8} /></Button>
        </div>
        <figure>
          <img src={DEMO_BOOK.coverImageUrl} alt="祖孙俩在家一起包饺子" width="1400" height="933" fetchPriority="high" className="aspect-[3/2] w-full rounded-lg bg-soft object-cover" />
          <figcaption className="flex flex-wrap items-center justify-between gap-x-4 text-ink-soft">
            <span className="font-serif">《{DEMO_BOOK.title}》</span>
            <button type="button" onClick={openDemo} className="inline-flex min-h-11 items-center gap-2 font-medium text-moss underline decoration-moss/40 underline-offset-4 hover:decoration-current">翻阅样书 <ArrowRight size={17} /></button>
          </figcaption>
        </figure>
      </section>

      <section id="shelf" className="mx-auto max-w-[1320px] scroll-mt-20 px-5 pb-16 sm:px-10 lg:px-14" aria-labelledby="shelf-title">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-t border-line pt-6">
          <h2 id="shelf-title" className="font-serif text-3xl font-medium sm:text-4xl">我的书架</h2>
          <Button size="sm" variant="ghost" onClick={() => setTrashOpen(true)} icon={<Trash2 size={18} />}>回收站</Button>
        </div>
        {retryShelf && <div className="mt-4 flex flex-wrap items-center gap-3" role="status"><p className="text-ink-soft">书架暂时无法同步。</p><Button size="sm" variant="secondary" onClick={retryShelf}>重新读取</Button></div>}
        {shelfPending && personalBooks.length === 0 ? <p className="py-10 text-ink-soft" role="status">正在打开书架…</p> : personalBooks.length > 0 ? (
          <>
            <div className="my-6 flex flex-wrap items-center justify-between gap-3">
              <label className="flex min-h-11 w-full max-w-[320px] items-center gap-2 rounded-xl border border-line-strong bg-surface px-3 text-ink-soft focus-within:border-moss">
                <Search size={19} className="shrink-0" aria-hidden="true" />
                <span className="sr-only">搜索纪念册</span>
                <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="按书名或姓名搜索" className="min-h-11 min-w-0 flex-1 bg-transparent text-ink outline-none focus-visible:outline-none" />
              </label>
              <Button size="md" variant="secondary" onClick={create} icon={<Plus size={18} />}>{hasDraft ? '继续制作' : '制作纪念册'}</Button>
            </div>
            {results.length === 0 ? <p className="py-10 text-ink-soft" role="status">没有找到匹配的纪念册。</p> : (
              <ul className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {results.map((book) => (
                  <li key={book.id} className="relative min-w-0 rounded-2xl border border-line bg-surface p-3 shadow-card">
                    <button type="button" onClick={() => onNavigate(ROUTES.READER, book.id)} className="group block w-full rounded-lg text-left">
                      {book.coverImageUrl ? <img src={book.coverImageUrl} alt="" className="aspect-[4/3] w-full rounded-lg bg-soft object-cover" loading="lazy" /> : <div className="grid aspect-[4/3] place-items-center rounded-lg bg-moss-soft text-moss"><BookOpen size={36} strokeWidth={1.4} /></div>}
                      <h3 className="mt-3 break-words font-serif text-xl font-semibold group-hover:text-moss">{book.title}</h3>
                      <p className="mt-1 text-base text-ink-soft">{book.ownerName} · {book.pages.length} 篇</p>
                    </button>
                    <button type="button" onClick={() => { remove.reset(); setDeleting(book) }} aria-label={`移出《${book.title}》`} className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface text-ink-soft hover:text-danger"><Trash2 size={18} /></button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : !retryShelf && (
          <div className="mt-6 flex flex-col gap-5 rounded-2xl border border-line bg-surface p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-start gap-4"><BookOpen size={27} className="mt-1 shrink-0 text-moss" strokeWidth={1.55} /><div><h3 className="font-serif text-xl font-semibold">{hasDraft ? '手边还有一本在做' : '这里会收着你的纪念册'}</h3><p className="mt-1 text-ink-soft">{hasDraft ? '回到制作页，接着整理照片和故事。' : '从一张照片开始，做一本属于你的书。'}</p></div></div>
            <Button size="md" variant="secondary" onClick={create}>{hasDraft ? '继续制作' : '开始制作'}</Button>
          </div>
        )}
      </section>

      {trashOpen && <BookTrash onClose={() => setTrashOpen(false)} />}
      <ConfirmDialog open={Boolean(deleting)} title="移出书架" message={remove.isError ? remove.error.message : `《${deleting?.title ?? ''}》会移到回收站，可在清理前恢复。`} confirmText="移到回收站" danger loading={remove.isPending} onConfirm={() => { if (deleting) remove.mutate(deleting) }} onClose={() => { if (!remove.isPending) setDeleting(null) }} />
    </div>
  )
}
