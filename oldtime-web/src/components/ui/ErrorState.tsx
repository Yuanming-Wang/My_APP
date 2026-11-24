import { CircleAlert } from 'lucide-react'
import { Button } from './Button'

interface ErrorStateProps {
  title?: string
  message: string
  onRetry?: () => void
}

export function ErrorState({ title = '出了点小问题', message, onRetry }: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-danger-soft border border-danger/20 flex items-center justify-center text-danger mb-5">
        <CircleAlert size={28} strokeWidth={1.7} />
      </div>
      <h3 className="text-[20px] font-semibold text-ink tracking-heading mb-2">{title}</h3>
      <p className="text-[16px] text-ink-muted mb-6 max-w-[340px] leading-relaxed">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="md" onClick={onRetry}>
          重新尝试
        </Button>
      )}
    </div>
  )
}
