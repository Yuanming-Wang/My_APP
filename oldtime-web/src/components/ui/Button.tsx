import { cn } from '../../lib/utils'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger'
  size?: 'sm' | 'md' | 'lg' | 'hero'
  loading?: boolean
  icon?: ReactNode
  children: ReactNode
}

const variants = {
  primary:
    'shine bg-ink text-canvas font-medium shadow-[0_1px_2px_rgba(43,36,27,0.18)] hover:bg-[#3A3126] active:scale-[0.99]',
  secondary:
    'bg-surface text-ink font-medium border border-line-strong hover:border-ink hover:bg-elevated active:scale-[0.99]',
  ghost:
    'bg-transparent text-ink-soft font-medium hover:text-ink hover:bg-soft active:scale-[0.99]',
  danger:
    'bg-danger text-white font-medium hover:bg-[#9E1F18] active:scale-[0.99]',
}

const sizes = {
  sm: 'min-h-[44px] px-4 text-[15px] rounded-control',
  md: 'min-h-[52px] px-6 text-[16px] rounded-control',
  lg: 'min-h-[60px] px-7 text-[17px] rounded-control',
  hero: 'min-h-[68px] px-8 text-[18px] rounded-control',
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className,
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2.5',
        'transition-all duration-200 ease-out',
        'disabled:opacity-40 disabled:pointer-events-none disabled:active:scale-100',
        'select-none whitespace-nowrap cursor-pointer',
        variants[variant],
        sizes[size],
        className
      )}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? (
        <span className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
      ) : icon ? (
        <span className="w-5 h-5 flex items-center justify-center flex-shrink-0">{icon}</span>
      ) : null}
      <span>{children}</span>
    </button>
  )
}
