import { BookOpen } from 'lucide-react'
import { cn } from '../../lib/utils'
import { APP_NAME } from '../../lib/constants'

const SIZES = {
  sm: { seal: 'size-9 rounded-[9px]', icon: 18, text: 'text-[19px]' },
  md: { seal: 'size-10 rounded-[10px]', icon: 20, text: 'text-[22px]' },
  lg: { seal: 'size-12 rounded-[12px]', icon: 24, text: 'text-[26px]' },
} as const

/**
 * 品牌字标：一方藏书章 + 衬线字。
 * 印章用深棕（和主按钮同一族），不占用陶土红——陶土红只留给短线、步骤编号、声波和焦点。
 * inverse：深色背景上用（印章翻成纸色、字翻成纸色），首屏和页脚用。
 */
export function BrandMark({ size = 'md', inverse = false, className }: { size?: keyof typeof SIZES; inverse?: boolean; className?: string }) {
  const current = SIZES[size]

  return (
    <span className={cn('inline-flex items-center gap-3', className)}>
      <span
        aria-hidden="true"
        className={cn(
          'relative grid place-items-center shadow-[0_1px_2px_rgba(43,36,27,0.2)]',
          inverse ? 'bg-paper text-ink' : 'bg-ink text-canvas',
          current.seal,
        )}
      >
        {/* 印章的压边：一圈极细的内线 */}
        <span className={cn('pointer-events-none absolute inset-[3px] rounded-[7px] border', inverse ? 'border-ink/25' : 'border-canvas/30')} />
        <BookOpen size={current.icon} strokeWidth={1.7} />
      </span>
      <span className={cn('brand-word font-serif font-semibold tracking-[0.16em]', inverse ? 'text-paper' : 'text-ink', current.text)}>{APP_NAME}</span>
    </span>
  )
}
