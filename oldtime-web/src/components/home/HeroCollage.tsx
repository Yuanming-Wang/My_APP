import { useEffect, useRef } from 'react'
import { DEMO_BOOK, HERO_IMAGE } from '../../lib/demo'
import { BookMock } from '../ui/BookMock'

/**
 * 首屏主视觉：一本立着的册子站在桌面中央，两张家常照片摊在它身后。
 * 册子是绝对主角（首页看到的就是最后拿到的那本），照片只是告诉人「这是关于人的」。
 *
 * 动效：指针移动时整组静物跟着轻轻转，照片反向偏移做出景深；
 * 进场时照片先落位、册子最后升起。系统开了「减少动态效果」时全部不生效。
 * 注意：视差写在**外层**的 transform 上，入场动画放在**内层**——
 * 动画的 fill-mode 会一直占着 transform，写在同一层会把视差盖掉。
 * 材质只有纸和布面：相纸白边、柔和投影，不发光、不做金属质感。
 */
export function HeroCollage() {
  const stage = useRef<HTMLDivElement>(null)

  // 直接写 CSS 变量、不走 state：指针每动一下不触发 React 渲染
  useEffect(() => {
    const node = stage.current
    if (!node) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return

    let frame = 0
    const apply = (px: number, py: number) => {
      node.style.setProperty('--rx', `${(-py * 7).toFixed(2)}deg`)
      node.style.setProperty('--ry', `${(px * 9).toFixed(2)}deg`)
      node.style.setProperty('--px', px.toFixed(3))
      node.style.setProperty('--py', py.toFixed(3))
    }
    const onMove = (event: PointerEvent) => {
      const rect = node.getBoundingClientRect()
      const px = Math.max(-0.6, Math.min(0.6, (event.clientX - rect.left) / rect.width - 0.5))
      const py = Math.max(-0.6, Math.min(0.6, (event.clientY - rect.top) / rect.height - 0.5))
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => apply(px, py))
    }
    const onLeave = () => {
      cancelAnimationFrame(frame)
      apply(0, 0)
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    document.documentElement.addEventListener('mouseleave', onLeave)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      document.documentElement.removeEventListener('mouseleave', onLeave)
    }
  }, [])

  return (
    <div ref={stage} className="relative mx-auto w-full max-w-[500px] aspect-[4/5]" style={{ perspective: '1400px' }}>
      {/* 左后方：老人翻相册 */}
      <div
        className="absolute left-0 top-[3%] w-[58%] transition-transform duration-700 ease-out"
        style={{ transform: 'translate3d(calc(var(--px, 0) * -20px), calc(var(--py, 0) * -14px), 0)' }}
      >
        <figure className="-rotate-6 animate-fade-up overflow-hidden rounded-[4px] border-[8px] border-surface bg-soft shadow-lift [animation-delay:80ms]">
          <img
            src={HERO_IMAGE}
            alt="奶奶坐在窗边的木桌前，翻看一本旧相册"
            width="1600"
            height="1067"
            fetchPriority="high"
            className="aspect-[3/2] w-full object-cover"
          />
        </figure>
      </div>

      {/* 右后方：样书里的一页 */}
      <div
        className="absolute right-0 top-[20%] w-[46%] transition-transform duration-700 ease-out"
        style={{ transform: 'translate3d(calc(var(--px, 0) * -32px), calc(var(--py, 0) * -22px), 0)' }}
      >
        <figure className="rotate-3 animate-fade-up overflow-hidden rounded-[4px] border-[8px] border-surface bg-soft shadow-lift [animation-delay:200ms]">
          <img
            src={DEMO_BOOK.pages[1].mediaUrl}
            alt="一家人围坐在桌边吃饭"
            width="1400"
            height="1050"
            className="aspect-[4/3] w-full object-cover"
          />
        </figure>
      </div>

      {/* 主角：立着的册子 */}
      <div
        className="absolute bottom-0 left-1/2 w-[66%] max-w-[300px] transition-transform duration-500 ease-out"
        style={{ transform: 'translateX(-50%) rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg))' }}
      >
        <div className="animate-fade-up [animation-delay:320ms]">
          <BookMock coverUrl={DEMO_BOOK.coverImageUrl} title={DEMO_BOOK.title} caption="家庭纪念册 · 样书" />
        </div>
      </div>
    </div>
  )
}
