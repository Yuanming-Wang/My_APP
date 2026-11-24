import { cn } from '../../lib/utils'
import type { ReactNode, CSSProperties } from 'react'

interface CardProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
  elevated?: boolean
  onClick?: () => void
}

export function Card({
  children,
  className,
  style,
  elevated = false,
  onClick,
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-2xl overflow-hidden transition-all duration-200 border border-line bg-surface',
        elevated ? 'shadow-card' : '',
        onClick &&
          'cursor-pointer hover:border-line-strong hover:shadow-lift hover:-translate-y-0.5 active:translate-y-0',
        className
      )}
      style={style}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onClick()
              }
            }
          : undefined
      }
    >
      {children}
    </div>
  )
}

interface CardHeaderProps {
  title: string
  subtitle?: string
  action?: ReactNode
}

export function CardHeader({ title, subtitle, action }: CardHeaderProps) {
  return (
    <div className="flex items-center justify-between px-5 py-4 border-b border-line">
      <div>
        <h3 className="text-[16px] font-semibold text-ink tracking-heading">{title}</h3>
        {subtitle && <p className="text-[13px] text-ink-muted mt-0.5">{subtitle}</p>}
      </div>
      {action && <div>{action}</div>}
    </div>
  )
}

export function CardContent({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('px-5 pb-5 pt-3', className)}>{children}</div>
}
