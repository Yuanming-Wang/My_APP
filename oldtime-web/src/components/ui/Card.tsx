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
