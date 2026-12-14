import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../lib/utils'

interface RevealProps {
  children: ReactNode
  className?: string
  /** 同一屏里依次入场时给后一个一点延迟 */
  delayMs?: number
}

/**
 * 滚动到视口再入场。
 * 兜底：没有 IntersectionObserver、系统开了「减少动态效果」、或者 3 秒内没触发，都直接显示——
 * 内容永远不能因为动效而看不见。
 */
export function Reveal({ children, className, delayMs = 0 }: RevealProps) {
  const node = useRef<HTMLDivElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const target = node.current
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (!target || typeof IntersectionObserver === 'undefined' || reduced) {
      setShown(true)
      return
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true)
          observer.disconnect()
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -48px 0px' },
    )
    observer.observe(target)
    const fallback = window.setTimeout(() => setShown(true), 3000)

    return () => {
      observer.disconnect()
      window.clearTimeout(fallback)
    }
  }, [])

  const style: CSSProperties | undefined = delayMs ? { transitionDelay: `${delayMs}ms` } : undefined

  return (
    <div ref={node} className={cn('reveal', shown && 'is-shown', className)} style={style}>
      {children}
    </div>
  )
}
