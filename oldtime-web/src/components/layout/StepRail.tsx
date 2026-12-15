import type { CSSProperties } from 'react'
import { Check } from 'lucide-react'

interface StepRailProps {
  current: 1 | 2 | 3
}

const steps: { id: number; label: string; shortLabel?: string }[] = [
  { id: 1, label: '选照片' },
  { id: 2, label: '写故事' },
  { id: 3, label: '装订成书', shortLabel: '装订' },
]

/**
 * 制作流程的步骤条：当前步是墨色实心圆，走完的步是金线勾，连线跟着画出来。
 * 用墨色和金色（和首页的编号、细线同一族），不再用苔绿——内页和首页要像同一个产品。
 */
export function StepRail({ current }: StepRailProps) {
  return (
    <ol aria-label="纪念册制作步骤" className="step-rail flex max-w-[620px] flex-wrap items-center gap-y-2">
      {steps.map((step, index) => {
        const done = step.id < current
        const active = step.id === current
        return (
          <li key={step.id} aria-current={active ? 'step' : undefined} className="rise flex flex-1 items-center gap-2 last:flex-none sm:gap-4" style={{ '--delay': `${index * 90}ms` } as CSSProperties}>
            <span className={`inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-sm font-medium sm:gap-2.5 sm:text-base ${active ? 'text-ink' : done ? 'text-ink-soft' : 'text-ink-muted'}`}>
              <span aria-hidden="true" className={`step-dot grid size-7 place-items-center rounded-full tabular-nums sm:size-8 ${active ? 'bg-ink text-canvas' : done ? 'border border-gold/60 text-gold' : 'border border-line-strong'}`}>
                {done ? <Check size={15} strokeWidth={2} /> : step.id}
              </span>
              {step.shortLabel ? (
                <>
                  <span className="step-label-long">{step.label}</span>
                  <span className="step-label-short hidden">{step.shortLabel}</span>
                </>
              ) : step.label}
            </span>
            {step.id < steps.length && (
              <span aria-hidden="true" className="step-line relative mr-2 h-px min-w-2 flex-1 bg-line-strong sm:mr-4">
                {done && <span className="draw-line absolute inset-0 bg-gold" style={{ '--delay': `${index * 90 + 200}ms` } as CSSProperties} />}
              </span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
