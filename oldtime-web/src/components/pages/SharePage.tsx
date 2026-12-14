import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Check, ExternalLink, Link2, QrCode, Share2 } from 'lucide-react'
import type { Book } from '../../types'
import { useStore } from '../../hooks/useStore'
import { PageContainer } from '../layout/PageContainer'
import { TopBar } from '../layout/TopBar'
import { Button } from '../ui/Button'
import { ROUTES } from '../../lib/constants'
import { generateQrMatrix } from '../../lib/qrcode'

function ShareQr({ url }: { url: string }) {
  const matrix = useMemo(() => generateQrMatrix(url), [url])
  const size = matrix.length + 8
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="h-48 w-48" shapeRendering="crispEdges" role="img" aria-label="纪念册分享二维码">
      <rect width={size} height={size} fill="#fff" />
      <path d={matrix.flatMap((row, y) => row.flatMap((dark, x) => dark ? `M${x + 4},${y + 4}h1v1h-1z` : [])).join('')} fill="#26251f" />
    </svg>
  )
}

export function SharePage({ book, onNavigate }: { book: Book; onNavigate: (route: string, bookId?: string) => void }) {
  const [copied, setCopied] = useState(false)
  const [copyMessage, setCopyMessage] = useState('')
  const link = useRef<HTMLInputElement>(null)
  const showToast = useStore((state) => state.showToast)
  const url = `${window.location.origin}${window.location.pathname}#/share/${encodeURIComponent(book.shareSlug)}`

  useEffect(() => {
    const previous = document.title
    document.title = `分享《${book.title}》 · 旧时光`
    return () => {
      document.title = previous
    }
  }, [book.title])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setCopyMessage('已复制，可以粘贴到微信或家庭群。')
    } catch {
      link.current?.focus()
      link.current?.select()
      setCopyMessage('请长按或按复制快捷键，复制已选中的链接。')
    }
  }

  const share = async () => {
    try {
      await navigator.share({ title: book.title, url })
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== 'AbortError') showToast('请复制链接后发送给家人')
    }
  }

  return (
    <PageContainer noBottomPadding>
      <TopBar title="分享纪念册" brand onBack={() => onNavigate(ROUTES.READER, book.id)} />
      <section className="mx-auto w-full max-w-[1020px] px-5 pb-16 pt-10 sm:px-10 sm:pt-16">
        <h1 className="font-serif text-[clamp(2rem,5vw,3.5rem)] font-semibold leading-tight">把纪念册送给家人</h1>
        <p className="mt-3 text-lg text-ink-soft">家人点开链接就能翻阅。有链接的人都可以打开这本书。</p>
        {book.isDemo || !book.shareSlug ? (
          <div className="mt-8 rounded-2xl border border-line bg-surface p-6"><p className="text-ink-soft">这本纪念册暂时没有分享链接。</p><Button className="mt-4" onClick={() => onNavigate(ROUTES.READER, book.id)}>返回阅读</Button></div>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-7">
              <div className="flex items-center gap-4 border-b border-line pb-5">
                {book.coverImageUrl ? <img src={book.coverImageUrl} alt="" className="h-24 w-20 rounded-lg bg-soft object-cover" decoding="async" /> : <div className="grid h-24 w-20 place-items-center rounded-lg bg-moss-soft text-moss"><BookOpen size={30} /></div>}
                <div className="min-w-0"><h2 className="break-words font-serif text-2xl font-semibold">{book.title}</h2><p className="mt-1 text-ink-soft">{book.ownerName} · {book.pages.length} 篇回忆</p></div>
              </div>
              <label htmlFor="share-link" className="mt-5 block font-medium text-moss">阅读链接</label>
              <input id="share-link" type="url" ref={link} readOnly value={url} onFocus={(event) => event.target.select()} className="input mt-2 text-base" />
              <p className="mt-2 text-base text-moss" role="status">{copyMessage}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button size="lg" onClick={() => void copy()} icon={copied ? <Check size={19} /> : <Link2 size={19} />}>{copied ? '再次复制' : '复制链接'}</Button>
                {typeof navigator.share === 'function' && <Button size="lg" variant="secondary" onClick={() => void share()} icon={<Share2 size={18} />}>发送给家人</Button>}
              </div>
              <a href={url} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center gap-2 text-moss underline underline-offset-4">预览家人看到的页面 <ExternalLink size={17} /></a>
            </div>
            <div className="flex flex-col items-center rounded-2xl border border-moss/15 bg-moss-soft p-5 text-center sm:p-7">
              <h2 className="flex items-center gap-2 font-medium text-moss"><QrCode size={21} /> 分享二维码</h2>
              <div className="mt-4 overflow-hidden rounded-xl bg-white"><ShareQr url={url} /></div>
              <p className="mt-4 text-base text-ink-soft">用手机相机或微信扫一扫</p>
            </div>
          </div>
        )}
      </section>
    </PageContainer>
  )
}
