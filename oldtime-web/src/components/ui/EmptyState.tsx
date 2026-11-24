import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Button } from './Button'

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  action?: {
    label: string
    onClick: () => void
  }
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <motion.div
      className="flex flex-col items-center justify-center py-16 px-6 text-center"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      <div className="w-16 h-16 rounded-2xl bg-soft border border-line flex items-center justify-center text-ink mb-6">
        {icon}
      </div>

      <h3 className="text-[21px] font-semibold text-ink tracking-heading mb-2">{title}</h3>
      <p className="text-[16px] text-ink-muted mb-8 max-w-[340px] leading-relaxed">
        {description}
      </p>

      {action && (
        <Button variant="primary" size="lg" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </motion.div>
  )
}
