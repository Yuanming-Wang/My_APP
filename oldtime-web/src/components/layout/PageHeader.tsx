import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../lib/utils'

interface PageHeaderProps {
  /** 小标签：金色等宽小字，和首页各区块的标签是同一族 */
  label: string
  title: ReactNode
  description?: ReactNode
  className?: string
}

/**
 * 内页统一的页头：金线小标签 + 杂志级衬线大标题 + 一段说明 + 一条画出来的细线。
 * 和首页各区块是同一套排法，内页和首页看起来才是同一个产品。
 *
 * 入场顺序：标签先升起，标题逐行从遮罩里升起，说明随后，细线最后画出来。
 */
export function PageHeader({ label, title, description, className }: PageHeaderProps) {
  return (
    <header className={cn('mt-9 sm:mt-12', className)}>
      <p className="rise numeral text-sm">{label}</p>
      <h1 className="mt-3 text-balance font-serif text-[clamp(2.2rem,4.6vw,3.6rem)] font-medium leading-[1.12] tracking-[-0.01em] text-ink">
        <span className="line-reveal"><span>{title}</span></span>
      </h1>
      {description && (
        <p className="rise mt-4 max-w-[34rem] text-lg leading-relaxed text-ink-soft" style={{ '--delay': '300ms' } as CSSProperties}>
          {description}
        </p>
      )}
      <span aria-hidden="true" className="draw-line mt-7 block h-px w-full bg-line" style={{ '--delay': '480ms' } as CSSProperties} />
    </header>
  )
}
