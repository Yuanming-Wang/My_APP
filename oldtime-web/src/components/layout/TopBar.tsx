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

export function TopBar({ title, onBack, right, icon, transparent, brand }: TopBarProps) {
  return (
    <header
      className={`sticky top-0 z-40 flex h-16 shrink-0 items-center justify-between px-4 sm:px-8 ${
        transparent ? 'bg-transparent' : 'border-b border-line bg-canvas/90 backdrop-blur-md'
      }`}
    >
      <div className="flex min-w-11 items-center gap-2">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="返回上一页"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-lg text-moss transition-colors hover:bg-moss-soft"
          >
            <ArrowLeft size={21} strokeWidth={1.8} />
          </button>
        )}
        {brand && <BrandMark size="sm" className="hidden sm:inline-flex" />}
      </div>

      <div className="flex items-center gap-2 max-w-[64%]">
        {icon && <span className="flex-shrink-0 text-ink-muted">{icon}</span>}
        <p className="truncate text-[17px] font-medium text-ink-soft">
          {title}
        </p>
      </div>

      {right ? (
        <div className="flex items-center justify-end min-w-11">{right}</div>
      ) : (
        <div className="w-11" />
      )}
    </header>
  )
}
