import { useCallback, useEffect, lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useStore } from './hooks/useStore'
import { Toast } from './components/ui/Toast'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { Button } from './components/ui/Button'
import { ROUTES, ROUTE_PATHS } from './lib/constants'
import { booksApi } from './lib/api'
import { mapBook } from './lib/mappers'
import { DEMO_BOOK } from './lib/demo'

type NavigatePage = (route: string, bookId?: string) => void

const HomePage = lazy(() => import('./components/pages/HomePage').then(m => ({ default: m.HomePage })))
const CreatePage = lazy(() => import('./components/pages/CreatePage').then(m => ({ default: m.CreatePage })))
const StoriesPage = lazy(() => import('./components/pages/StoriesPage').then(m => ({ default: m.StoriesPage })))
const GeneratingPage = lazy(() => import('./components/pages/GeneratingPage').then(m => ({ default: m.GeneratingPage })))
const ReaderPage = lazy(() => import('./components/pages/ReaderPage').then(m => ({ default: m.ReaderPage })))
const SharePage = lazy(() => import('./components/pages/SharePage').then(m => ({ default: m.SharePage })))
const CollaboratePage = lazy(() => import('./components/pages/CollaboratePage').then(m => ({ default: m.CollaboratePage })))

function PageLoader() {
  return <div className="grid min-h-screen place-items-center bg-canvas text-moss" role="status">正在打开旧时光…</div>
}

function BooksHomeRoute({ onNavigate }: { onNavigate: NavigatePage }) {
  const setBooks = useStore((state) => state.setBooks)
  const loadBooks = useStore((state) => state.loadBooks)
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['books'],
    queryFn: async () => {
      const first = await booksApi.list(1, 50)
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.pagination.totalPages - 1) }, (_, index) => booksApi.list(index + 2, 50)))
      return [first, ...rest].flatMap((result) => result.data.map(mapBook))
    },
    refetchOnMount: 'always',
  })

  useEffect(() => { if (data) setBooks(data) }, [data, setBooks])
  useEffect(() => { if (isError && !data) void loadBooks() }, [data, isError, loadBooks])

  return <HomePage onNavigate={onNavigate} shelfPending={isPending} retryShelf={isError ? () => void refetch() : undefined} />
}

function ReaderError({ shared, onNavigate, retry }: { shared?: boolean; onNavigate: NavigatePage; retry?: () => void }) {
  return (
    <section className="mx-auto grid min-h-screen max-w-lg content-center justify-items-center gap-4 px-6 text-center">
      <h1 className="font-serif text-3xl font-semibold">{shared ? '暂时无法打开分享' : '没有打开这本纪念册'}</h1>
      <p className="text-lg text-ink-soft">{shared ? '请确认链接是否完整，或请家人重新发送。' : '可以重新尝试，或回到书架选择一本纪念册。'}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {retry && <Button onClick={retry}>重新尝试</Button>}
        <Button variant="secondary" onClick={() => onNavigate(ROUTES.HOME)}>回到首页</Button>
      </div>
    </section>
  )
}

function OwnedReaderRoute({ onNavigate, sharing }: { onNavigate: NavigatePage; sharing?: boolean }) {
  const { bookId } = useParams()
  const activeBookId = useStore((state) => state.activeBookId)
  const id = bookId ?? activeBookId
  const demo = id === DEMO_BOOK.id
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['owned-book', id],
    queryFn: async () => mapBook((await booksApi.get(id!)).data),
    enabled: Boolean(id) && !demo,
    retry: false,
    refetchOnMount: 'always',
  })
  const book = demo ? DEMO_BOOK : data

  if (!id || isError) return <ReaderError onNavigate={onNavigate} retry={id ? () => void refetch() : undefined} />
  if (isPending && !book) return <PageLoader />
  if (!book) return <ReaderError onNavigate={onNavigate} />
  if (sharing) return <SharePage key={book.id} book={book} onNavigate={onNavigate} />
  return <ReaderPage key={book.id} book={book} onNavigate={onNavigate} />
}

function SharedReaderRoute({ onNavigate }: { onNavigate: NavigatePage }) {
  const { slug } = useParams()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['shared-book', slug],
    queryFn: async () => mapBook((await booksApi.getBySlug(slug!)).data),
    enabled: Boolean(slug),
    retry: false,
    refetchOnMount: 'always',
  })

  if (isPending) return <PageLoader />
  if (isError || !data) return <ReaderError shared onNavigate={onNavigate} retry={() => void refetch()} />
  return <ReaderPage key={data.id} book={data} shared onNavigate={onNavigate} />
}

export default function App() {
  const navigate = useNavigate()
  const toast = useStore((state) => state.toast)
  const go = useCallback<NavigatePage>((route, bookId) => {
    const id = bookId ?? useStore.getState().activeBookId
    const path = ROUTE_PATHS[route] || ROUTE_PATHS[ROUTES.HOME]
    navigate(id && (route === ROUTES.READER || route === ROUTES.SHARE)
      ? `/reader/${encodeURIComponent(id)}${route === ROUTES.SHARE ? '/share' : ''}`
      : path)
    window.scrollTo({ top: 0 })
  }, [navigate])

  return (
    <ErrorBoundary>
      <main className="min-h-screen">
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Navigate to={ROUTE_PATHS[ROUTES.HOME]} replace />} />
            <Route path={ROUTE_PATHS[ROUTES.HOME]} element={<BooksHomeRoute onNavigate={go} />} />
            <Route path={ROUTE_PATHS[ROUTES.CREATE]} element={<CreatePage onNavigate={go} />} />
            <Route path={ROUTE_PATHS[ROUTES.STORIES]} element={<StoriesPage onNavigate={go} />} />
            <Route path={ROUTE_PATHS[ROUTES.GENERATING]} element={<GeneratingPage onNavigate={go} />} />
            <Route path={ROUTE_PATHS[ROUTES.READER]} element={<OwnedReaderRoute onNavigate={go} />} />
            <Route path="/reader/:bookId" element={<OwnedReaderRoute onNavigate={go} />} />
            <Route path="/reader/:bookId/share" element={<OwnedReaderRoute onNavigate={go} sharing />} />
            <Route path={ROUTE_PATHS[ROUTES.SHARE]} element={<OwnedReaderRoute onNavigate={go} sharing />} />
            <Route path="/share/:slug" element={<SharedReaderRoute onNavigate={go} />} />
            <Route path="/help/:draftId" element={<CollaboratePage />} />
            <Route path="*" element={<Navigate to={ROUTE_PATHS[ROUTES.HOME]} replace />} />
          </Routes>
        </Suspense>
        {toast && <Toast message={toast} onClose={() => useStore.setState({ toast: '' })} />}
      </main>
    </ErrorBoundary>
  )
}
