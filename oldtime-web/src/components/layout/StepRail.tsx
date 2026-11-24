import { Check } from 'lucide-react'

interface StepRailProps {
  current: 1 | 2 | 3
}

const steps = [
  { id: 1, label: '选照片' },
  { id: 2, label: '写故事' },
  { id: 3, label: '装订成书' },
]

export function StepRail({ current }: StepRailProps) {
  return (
    <ol aria-label="纪念册制作步骤" className="flex max-w-[620px] flex-wrap items-center gap-y-2">
      {steps.map((step) => {
        const done = step.id < current
        const active = step.id === current
        return (
          <li key={step.id} aria-current={active ? 'step' : undefined} className="flex flex-1 items-center gap-2 last:flex-none sm:gap-4">
            <span className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-sm font-medium sm:gap-2.5 sm:text-base ${active || done ? 'text-moss' : 'text-ink-soft'}`}>
              <span aria-hidden="true" className={`grid size-7 place-items-center rounded-full tabular-nums sm:size-8 ${active ? 'bg-moss text-surface' : done ? 'bg-moss-soft' : 'border border-line-strong'}`}>
                {done ? <Check size={15} strokeWidth={2} /> : step.id}
              </span>
              {step.label}
            </span>
            {step.id < steps.length && (
              <span aria-hidden="true" className="mr-2 h-px min-w-2 flex-1 bg-line-strong sm:mr-4" />
            )}
          </li>
        )
      })}
    </ol>
  )
}
