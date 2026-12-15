import { BookOpen } from 'lucide-react'
import { cn } from '../../lib/utils'

interface BookMockProps {
  coverUrl?: string
  title: string
  caption?: string
  className?: string
  /** 册子「站定」动画的延迟。外层也有入场动画时传同一个值，否则册子会在看不见的时候就已经转完了 */
  delayMs?: number
}

/**
 * 实体册子：封面 + 书脊 + 纸口，纯 CSS 拼出来（样式在 index.css 的 .book3d 系列）。
 * 首页主视觉和阅读器封面页共用这一套——首页看到的那本书，就是打开后真正拿到的那本。
 */
/**
 * 书名在封面标签里占几个字宽：汉字和全角标点算 1，数字、字母、空格算 0.55。
 * 小册子（装订页、协作完成页）的标签只有一百多像素宽，长书名按 16px 排会断成「…全家吃年 / 夜饭」，
 * 所以超过 9.5 个字宽就降一档字号，尽量排成一行。
 */
function titleWidth(title: string) {
  return [...title].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 0x2e7f ? 1 : 0.55), 0)
}

export function BookMock({ coverUrl, title, caption = '家庭纪念册', className, delayMs }: BookMockProps) {
  const splitAt = caption.indexOf(' · ')
  const captionMain = splitAt === -1 ? caption : caption.slice(0, splitAt)
  const captionExtra = splitAt === -1 ? '' : caption.slice(splitAt + 3)
  return (
    <div className={cn('book-stage', className)}>
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-4 left-[8%] right-[10%] h-7 rounded-full bg-ink/25 blur-xl" />
      <div className="book3d" style={delayMs ? { animationDelay: `${delayMs}ms` } : undefined}>
        <div className="book3d__back" aria-hidden="true" />
        <div className="book3d__top" aria-hidden="true" />
        <div className="book3d__spine" aria-hidden="true" />
        <div className="book3d__cover">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <div className="grid size-full place-items-center bg-paper-soft text-paper-accent">
              <BookOpen size={56} strokeWidth={1} />
            </div>
          )}
          {/* 压边：金色细线，和藏品编号同一族 */}
          <span aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-[6px] border border-gold/55" />
          <div className="absolute inset-x-3.5 bottom-3.5 rounded-[6px] bg-paper/95 px-3.5 py-2.5 shadow-sm">
            <p className={cn('line-clamp-2 text-balance font-serif font-semibold leading-snug text-paper-ink', titleWidth(title) > 9.5 ? 'text-[14px]' : 'text-[16px]')}>{title}</p>
            <p className="mt-0.5 text-[14px] tracking-[0.12em] text-paper-muted">
              {captionMain}
              {captionExtra && <span className="book-caption-extra">{` · ${captionExtra}`}</span>}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
