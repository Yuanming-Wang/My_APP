import { cn } from '../../lib/utils'

interface SkeletonProps {
  className?: string
  width?: string | number
  height?: string | number
  rounded?: 'sm' | 'md' | 'lg' | 'full'
}

const roundedMap = {
  sm: 'rounded-lg',
  md: 'rounded-xl',
  lg: 'rounded-2xl',
  full: 'rounded-full',
}

export function Skeleton({ className, width, height, rounded = 'sm' }: SkeletonProps) {
  return (
    <div
      className={cn('skeleton', roundedMap[rounded], className)}
      style={{ width, height }}
    />
  )
}

export function CardSkeleton() {
  return (
    <div className="border border-line rounded-2xl overflow-hidden bg-surface">
      <Skeleton height={200} rounded="sm" />
      <div className="p-4 space-y-2">
        <Skeleton height={16} width="60%" />
        <Skeleton height={12} width="40%" />
      </div>
    </div>
  )
}

export function BookCardSkeleton() {
  return (
    <div className="aspect-[3/4] rounded-2xl overflow-hidden bg-surface border border-line">
      <Skeleton height="100%" rounded="sm" />
    </div>
  )
}

export function ListSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
}
