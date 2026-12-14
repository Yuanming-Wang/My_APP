import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { BrandMark } from '../ui/BrandMark'

interface TopBarProps {
  title: string
  onBack?: () => void
  right?: ReactNode
  icon?: ReactNode
  transparent?: boolean
  /** 制作流程里显示品牌字标，让内页和首页是同一个产品 */
  brand?: boolean
}

/**
 * 内页顶栏：返回 + 品牌字标 + 一道竖线 + 页面名，靠左排；右侧放操作。
 * 页面名不居中——每页正文上方已经有一个杂志级的大标题，顶栏再来一个居中小标题是重复。
 * 窄屏只留返回和字标，页面名交给下面的大标题。
 */
export function TopBar({ title, onBack, right, icon, transparent, brand }: TopBarProps) {
  return (
    <header
      className={`sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between px-4 sm:px-8 ${
        transparent ? 'bg-transparent' : 'border-b border-line bg-canvas/90 backdrop-blur-md'
      }`}
    >
      <div className="flex min-w-11 items-center gap-1 sm:gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="返回上一页"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-ink-soft transition-colors hover:bg-soft hover:text-ink"
          >
            <ArrowLeft size={21} strokeWidth={1.8} />
          </button>
        )}
        {brand && <BrandMark size="sm" />}
        <span aria-hidden="true" className="hidden h-4 w-px bg-line-strong sm:block" />
        <p className="hidden max-w-[46vw] truncate text-[15px] text-ink-soft sm:flex sm:items-center sm:gap-2">
          {icon && <span className="flex-shrink-0 text-ink-muted">{icon}</span>}
          {title}
        </p>
      </div>

      {right ? (
        <div className="flex min-w-11 items-center justify-end">{right}</div>
      ) : (
        <div className="w-11" />
      )}
    </header>
  )
}
