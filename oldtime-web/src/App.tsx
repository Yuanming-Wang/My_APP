import { useCallback, useEffect, useLayoutEffect, lazy, Suspense, useMemo, useRef, useState } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BookOpen } from 'lucide-react'
import { useStore } from './hooks/useStore'
import { Toast } from './components/ui/Toast'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { Button } from './components/ui/Button'
import { BrandMark } from './components/ui/BrandMark'
import { ROUTES, ROUTE_PATHS } from './lib/constants'
import { booksApi } from './lib/api'
import { mapBook } from './lib/mappers'
import { DEMO_BOOK } from './lib/demo'
import { recallSharedBook, rememberSharedBook } from './lib/offline'
import type { Book } from './types'

type NavigatePage = (route: string, bookId?: string) => void

const HomePage = lazy(() => import('./components/pages/HomePage').then(m => ({ default: m.HomePage })))
const CreatePage = lazy(() => import('./components/pages/CreatePage').then(m => ({ default: m.CreatePage })))
const StoriesPage = lazy(() => import('./components/pages/StoriesPage').then(m => ({ default: m.StoriesPage })))
const GeneratingPage = lazy(() => import('./components/pages/GeneratingPage').then(m => ({ default: m.GeneratingPage })))
const ReaderPage = lazy(() => import('./components/pages/ReaderPage').then(m => ({ default: m.ReaderPage })))
const SharePage = lazy(() => import('./components/pages/SharePage').then(m => ({ default: m.SharePage })))
const CollaboratePage = lazy(() => import('./components/pages/CollaboratePage').then(m => ({ default: m.CollaboratePage })))
const PrivacyPage = lazy(() => import('./components/pages/PrivacyPage').then(m => ({ default: m.PrivacyPage })))
const TermsPage = lazy(() => import('./components/pages/TermsPage').then(m => ({ default: m.TermsPage })))
const AccountPage = lazy(() => import('./components/pages/AccountPage').then(m => ({ default: m.AccountPage })))

function PageLoader() {
  return <div className="grid min-h-screen place-items-center bg-canvas text-moss" role="status">正在打开旧时光…</div>
}

// 恢复联网后自动重新读取：断网时显示的是本机缓存或错误页，
// 网回来了不该等老人自己去找「再试一次」。
function useOnlineRefetch(refetch: () => unknown, active: boolean) {
  useEffect(() => {
    if (!active) return
    const onOnline = () => { void refetch() }
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [active, refetch])
}

function BooksHomeRoute({ onNavigate }: { onNavigate: NavigatePage }) {
  const setBooks = useStore((state) => state.setBooks)
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['books'],
    queryFn: async () => {
      const first = await booksApi.list(1, 50)
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.pagination.totalPages - 1) }, (_, index) => booksApi.list(index + 2, 50)))
      return [first, ...rest].flatMap((result) => result.data.map(mapBook))
    },
    refetchOnMount: 'always',
    // 失败一次就停：书架已经先用本机缓存渲染出来了，不该让老人对着转圈等 4 次超时
    // （阅读器打开书也是 retry: false）。恢复联网会自动重读，页面上也有「重新读取」。
    retry: false,
  })
  useOnlineRefetch(refetch, isError)

  useEffect(() => { if (data) setBooks(data) }, [data, setBooks])

  return <HomePage onNavigate={onNavigate} shelfPending={isPending} retryShelf={isError ? () => void refetch() : undefined} />
}

function ReaderError({ shared, onNavigate, retry }: { shared?: boolean; onNavigate: NavigatePage; retry?: () => void }) {
  return (
    <section className="mx-auto grid min-h-screen max-w-lg content-center justify-items-center gap-4 px-6 text-center">
      {/* 家人收到失效链接时看到的就是这一屏：先认品牌，再给下一步 */}
      <BrandMark size="lg" />
      <span aria-hidden="true" className="mt-2 grid size-14 place-items-center rounded-full bg-moss-soft text-moss">
        <BookOpen size={26} strokeWidth={1.6} />
      </span>
      <h1 className="mt-1 font-serif text-3xl font-semibold">{shared ? '暂时无法打开分享' : '没有打开这本纪念册'}</h1>
      <p className="text-lg text-ink-soft">{shared ? '请确认链接是否完整，或请家人重新发送。' : '可以重新尝试，或回到书架选择一本纪念册。'}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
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
  useOnlineRefetch(refetch, isError)

  // 断网兜底：书架会把整本书（含故事文本）持久化到 localStorage。
  // 服务端打不开时先显示本机缓存的版本，避免"网一断，自己的书都打不开"。
  const cached = useMemo(() => (demo || !id || data ? undefined : readCachedBook(id)), [demo, id, data])
  const book = demo ? DEMO_BOOK : data ?? cached

  if (!id || (isError && !book)) return <ReaderError onNavigate={onNavigate} retry={id ? () => void refetch() : undefined} />
  if (isPending && !book) return <PageLoader />
  if (!book) return <ReaderError onNavigate={onNavigate} />
  if (sharing) return <SharePage key={book.id} book={book} onNavigate={onNavigate} />
  return <ReaderPage key={book.id} book={book} onNavigate={onNavigate} offline={isError} onRetry={() => void refetch()} />
}

function readCachedBook(id: string): Book | undefined {
  const inStore = useStore.getState().books.find((item) => item.id === id)
  if (inStore) return inStore
  try {
    const stored = localStorage.getItem('oldtime-books')
    if (!stored) return undefined
    return (JSON.parse(stored) as Book[]).find((item) => item.id === id)
  } catch {
    return undefined
  }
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
  useOnlineRefetch(refetch, isError)

  // 断网兜底：打开过的分享链接留一份在本机，地铁里没信号也能再翻一遍刚看过的那本
  const cached = useMemo(() => (slug ? recallSharedBook(slug) : undefined), [slug])
  const book = data ?? cached
  useEffect(() => { if (data && slug) rememberSharedBook(slug, data) }, [data, slug])

  if (isPending && !book) return <PageLoader />
  if (!book) return <ReaderError shared onNavigate={onNavigate} retry={() => void refetch()} />
  return <ReaderPage key={book.id} book={book} shared offline={!data} onRetry={() => void refetch()} onNavigate={onNavigate} />
}

export default function App() {
  const navigate = useNavigate()
  const toast = useStore((state) => state.toast)
  const toastDuration = useStore((state) => state.toastDuration)
  const go = useCallback<NavigatePage>((route, bookId) => {
    const id = bookId ?? useStore.getState().activeBookId
    const path = ROUTE_PATHS[route] || ROUTE_PATHS[ROUTES.HOME]
    navigate(id && (route === ROUTES.READER || route === ROUTES.SHARE)
      ? `/reader/${encodeURIComponent(id)}${route === ROUTES.SHARE ? '/share' : ''}`
      : path)
    window.scrollTo({ top: 0 })
  }, [navigate])

  // 恢复本机草稿：手机被杀进程后回来，照片和故事还在
  useEffect(() => {
    void useStore.getState().hydrateDraft()
  }, [])

  // 打开后悄悄把其余页面的代码取回来（合计约 20KB）：换页不用等，离线时这些页面也打得开。
  // 只预取主流程的五个页面；协作、隐私、条款不预取。
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import('./components/pages/CreatePage')
      void import('./components/pages/StoriesPage')
      void import('./components/pages/GeneratingPage')
      void import('./components/pages/ReaderPage')
      void import('./components/pages/SharePage')
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [])

  // 换页时整页轻轻浮上来。第一次打开不播：首屏自己有入场编排，再叠一层淡入只会拖慢第一眼。
  // 用 layout effect 是为了在浏览器画出新页面之前就把动画类挂上，否则会先闪一下完整页面再开始淡入。
  const location = useLocation()
  const [entering, setEntering] = useState(false)
  const previous = useRef(location.pathname)
  useLayoutEffect(() => {
    if (previous.current === location.pathname) return
    previous.current = location.pathname
    setEntering(true)
  }, [location.pathname])

  return (
    <ErrorBoundary>
      <main className="min-h-screen">
        <div key={location.pathname} className={entering ? 'route-enter min-h-screen' : 'min-h-screen'}>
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
              <Route path={ROUTE_PATHS[ROUTES.PRIVACY]} element={<PrivacyPage onNavigate={go} />} />
              <Route path={ROUTE_PATHS[ROUTES.TERMS]} element={<TermsPage onNavigate={go} />} />
              <Route path={ROUTE_PATHS[ROUTES.ACCOUNT]} element={<AccountPage onNavigate={go} />} />
              <Route path="*" element={<Navigate to={ROUTE_PATHS[ROUTES.HOME]} replace />} />
            </Routes>
          </Suspense>
        </div>
        {toast && <Toast message={toast} duration={toastDuration} onClose={() => useStore.setState({ toast: '' })} />}
      </main>
    </ErrorBoundary>
  )
}
