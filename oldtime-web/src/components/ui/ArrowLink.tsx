import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '../../lib/utils'

interface ArrowLinkProps {
  children: ReactNode
  onClick?: () => void
  href?: string
  className?: string
  ariaLabel?: string
}

/**
 * 全站统一的次级入口：文字 + 细线圆圈箭头。
 * 主操作仍然用实心按钮；凡是"看看、预览、了解更多"这类不打断流程的入口都用它。
 */
export function ArrowLink({ children, onClick, href, className, ariaLabel }: ArrowLinkProps) {
  const content = (
    <>
      <span>{children}</span>
      <span
        aria-hidden="true"
        className="grid size-7 place-items-center rounded-full border border-moss/35 transition-all duration-200 group-hover:translate-x-1 group-hover:border-ink"
      >
        <ChevronRight size={15} strokeWidth={2} />
      </span>
    </>
  )

  const classes = cn(
    'group inline-flex min-h-11 items-center gap-2 text-[17px] font-medium text-moss transition-colors hover:text-ink',
    className,
  )

  if (href) {
    return (
      <a href={href} target="_blank" rel="noreferrer" aria-label={ariaLabel} className={classes}>
        {content}
      </a>
    )
  }

  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} className={classes}>
      {content}
    </button>
  )
}
