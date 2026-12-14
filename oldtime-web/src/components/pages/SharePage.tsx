import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { BookOpen, Check, ExternalLink, Link2, QrCode, Send } from 'lucide-react'
import type { Book } from '../../types'
import { useStore } from '../../hooks/useStore'
import { PageContainer } from '../layout/PageContainer'
import { PageHeader } from '../layout/PageHeader'
import { TopBar } from '../layout/TopBar'
import { Button } from '../ui/Button'
import { ROUTES } from '../../lib/constants'
import { ShareQr } from '../ui/ShareQr'
import { WeChatGuide } from '../ui/WeChatGuide'
import { isWeChat, shareCardUrl, shareMessage } from '../../lib/share'

export function SharePage({ book, onNavigate }: { book: Book; onNavigate: (route: string, bookId?: string) => void }) {
  const [copied, setCopied] = useState(false)
  const [copyMessage, setCopyMessage] = useState('')
  const [guideOpen, setGuideOpen] = useState(false)
  const link = useRef<HTMLInputElement>(null)
  const showToast = useStore((state) => state.showToast)
  // 真实路径的卡片页：微信里发出去带书名和封面，不是光秃秃的网址
  const url = shareCardUrl(book.shareSlug, window.location.origin)
  const inWeChat = isWeChat(navigator.userAgent)
  const canShare = typeof navigator.share === 'function'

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

  const shareToWeChat = async () => {
    // 微信内置浏览器：没有系统分享面板，只能引导用户点右上角「···」
    if (inWeChat) {
      setGuideOpen(true)
      return
    }
    if (canShare) {
      try {
        await navigator.share({ title: `${book.title} · 旧时光`, text: shareMessage(book.title), url })
        return
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return
      }
    }
    // 电脑浏览器等没有分享面板的设备：复制链接，用户自己去微信里粘贴
    await copy()
    showToast('已复制链接，打开微信粘贴就能发送')
  }

  return (
    <PageContainer noBottomPadding>
      <TopBar title="分享纪念册" brand onBack={() => onNavigate(ROUTES.READER, book.id)} />
      <section className="mx-auto w-full max-w-[1020px] px-5 pb-16 pt-6 sm:px-10 sm:pt-10">
        <PageHeader label="分享" title="把纪念册送给家人" description="家人点开链接就能翻阅。有链接的人都可以打开这本书。" />
        {book.isDemo || !book.shareSlug ? (
          <div className="mt-8 rounded-2xl border border-line bg-surface p-6"><p className="text-ink-soft">这本纪念册暂时没有分享链接。</p><Button className="mt-4" onClick={() => onNavigate(ROUTES.READER, book.id)}>返回阅读</Button></div>
        ) : (
          <div className="mt-8 grid gap-5 md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="rise rounded-module border border-line bg-surface p-5 shadow-card sm:p-7" style={{ '--delay': '120ms' } as CSSProperties}>
              <div className="flex items-center gap-4 border-b border-line pb-5">
                {book.coverImageUrl ? <img src={book.coverImageUrl} alt="" className="h-24 w-20 rounded-lg bg-soft object-cover" decoding="async" /> : <div className="grid h-24 w-20 place-items-center rounded-lg bg-soft text-ink-soft"><BookOpen size={30} /></div>}
                <div className="min-w-0"><h2 className="break-words font-serif text-2xl font-semibold">{book.title}</h2><p className="mt-1 text-ink-soft">{book.ownerName && book.ownerName !== book.title ? `${book.ownerName} · ` : ''}{book.pages.length} 篇回忆</p></div>
              </div>
              <label htmlFor="share-link" className="mt-5 block font-medium text-ink">阅读链接</label>
              <input id="share-link" type="url" ref={link} readOnly value={url} onFocus={(event) => event.target.select()} className="input mt-2 text-base" />
              <p className="mt-2 text-base text-ink-soft" role="status">{copyMessage || '发到微信时，链接会带上书名和封面。'}</p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button size="lg" onClick={() => void shareToWeChat()} icon={<Send size={18} />}>发到微信</Button>
                <Button size="lg" variant="secondary" onClick={() => void copy()} icon={copied ? <Check size={19} /> : <Link2 size={19} />}>{copied ? '再次复制' : '复制链接'}</Button>
              </div>
              <a href={url} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-11 items-center gap-2 text-ink-soft underline underline-offset-4 hover:text-ink">预览家人看到的页面 <ExternalLink size={17} /></a>
            </div>
            <div className="rise flex flex-col items-center rounded-module border border-line bg-canvas-deep p-5 text-center sm:p-7" style={{ '--delay': '220ms' } as CSSProperties}>
              <h2 className="flex items-center gap-2 font-medium text-ink"><QrCode size={21} className="text-gold" /> 分享二维码</h2>
              <div className="mt-4 overflow-hidden rounded-xl bg-white"><ShareQr url={url} label="纪念册分享二维码" /></div>
              <p className="mt-4 text-base text-ink-soft">用手机相机或微信扫一扫</p>
            </div>
          </div>
        )}
      </section>
      <WeChatGuide open={guideOpen} onClose={() => setGuideOpen(false)} />
    </PageContainer>
  )
}
