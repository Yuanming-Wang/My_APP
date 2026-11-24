import type { ReactNode } from 'react'

interface PageContainerProps {
  children: ReactNode
  className?: string
  noBottomPadding?: boolean
}

export function PageContainer({ children, className, noBottomPadding }: PageContainerProps) {
  return (
    <div
      className={`min-h-screen bg-canvas text-ink flex flex-col ${
        !noBottomPadding ? 'pb-[104px]' : ''
      } ${className || ''}`}
    >
      {children}
    </div>
  )
}
