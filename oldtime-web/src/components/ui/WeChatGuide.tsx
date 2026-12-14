import { useEffect } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { Button } from './Button'

/**
 * 微信内置浏览器里没有系统分享面板，网页也不能替用户点右上角菜单。
 * 所以点「发到微信」时把这层引导盖上来：指着右上角的「···」，告诉用户下一步点哪里。
 */
export function WeChatGuide({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center bg-canvas/95 px-6 pb-12 pt-14 text-center"
      role="dialog"
      aria-modal="true"
      aria-label="发到微信"
      onClick={onClose}
    >
      <div className="flex w-full max-w-sm items-center justify-end gap-3 text-ink" aria-hidden="true">
        <span className="text-lg">点这里</span>
        <span className="grid size-14 place-items-center rounded-full border border-line-strong bg-surface text-signal">
          <ArrowUpRight size={30} strokeWidth={1.8} />
        </span>
      </div>
      <p className="mt-12 font-serif text-3xl font-semibold text-ink">点右上角的「···」</p>
      <p className="mt-4 max-w-sm text-lg leading-relaxed text-ink-soft">
        再点「发送给朋友」，把这本纪念册发到家人的微信。
      </p>
      <Button variant="secondary" className="mt-8" onClick={onClose}>
        知道了
      </Button>
    </div>
  )
}
