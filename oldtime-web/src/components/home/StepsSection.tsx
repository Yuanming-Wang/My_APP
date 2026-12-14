import { BookOpen, Images, Mic } from 'lucide-react'
import type { ComponentType } from 'react'
import { Reveal } from '../ui/Reveal'

const STEPS: { icon: ComponentType<{ size?: number; strokeWidth?: number; className?: string }>; title: string; description: string }[] = [
  {
    icon: Images,
    title: '选照片',
    description: '从相册里挑几张照片，或一段老录像。第一张就是封面，最多十二张。',
  },
  {
    icon: Mic,
    title: '讲故事',
    description: '写几句，或者按住屏幕说一段。声音会原样留在书里，随时能听。',
  },
  {
    icon: BookOpen,
    title: '装订成书',
    description: '标题和章节自动排好。做成能翻阅、能分享、也能打印出来的一本书。',
  },
]

export function StepsSection() {
  return (
    <section id="how" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-16 sm:px-10 sm:py-20" aria-labelledby="how-title">
      <Reveal>
        <p className="numeral text-sm">怎么做</p>
        <h2 id="how-title" className="mt-2 font-serif text-3xl font-medium sm:text-4xl">三步，做完一本</h2>
      </Reveal>

      <Reveal delayMs={120}>
        <ol className="mt-10 grid gap-5 sm:grid-cols-3 sm:gap-6">
          {STEPS.map((step, index) => {
            const Icon = step.icon
            return (
              <li
                key={step.title}
                className="flex flex-col rounded-card border border-line bg-surface p-7 transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-card"
              >
                <div className="flex items-center justify-between">
                  <span className="grid size-12 place-items-center rounded-full bg-moss-soft text-moss">
                    <Icon size={22} strokeWidth={1.7} />
                  </span>
                  <span className="numeral text-sm">0{index + 1}</span>
                </div>
                <h3 className="mt-6 font-serif text-2xl font-semibold">{step.title}</h3>
                <p className="mt-2.5 text-[17px] leading-relaxed text-ink-soft">{step.description}</p>
              </li>
            )
          })}
        </ol>
      </Reveal>
    </section>
  )
}
