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

/**
 * 「三步」是全页唯一一块深色：暖墨棕底 + 纸色字。
 * 页面其余部分都是米白，没有这一块压阵，整页会像一份文档而不是产品。
 * 用的是品牌自己的墨色（暖棕），不是冷黑。
 */
export function StepsSection() {
  return (
    <section id="how" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 py-16 sm:px-10 sm:py-20" aria-labelledby="how-title">
      <Reveal>
        <div className="grain relative overflow-hidden rounded-module bg-ink px-6 py-12 sm:px-12 sm:py-16 lg:px-16">
          {/* 两团缓慢游走的暖光：深色块因此不是一块死黑，而是有空气的暗室 */}
          <span aria-hidden="true" className="drift pointer-events-none absolute -left-24 -top-28 size-[30rem] rounded-full bg-[radial-gradient(circle,rgba(168,135,76,0.30),transparent_66%)] blur-2xl" />
          <span aria-hidden="true" className="drift pointer-events-none absolute -bottom-36 -right-16 size-[28rem] rounded-full bg-[radial-gradient(circle,rgba(181,84,54,0.24),transparent_66%)] blur-2xl [animation-delay:-11s]" />

          <div className="relative">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div>
              <p className="numeral text-sm">怎么做</p>
              <h2 id="how-title" className="mt-2 font-serif text-3xl font-medium text-paper sm:text-4xl">三步，做完一本</h2>
            </div>
            <p className="max-w-[22rem] text-[17px] leading-relaxed text-paper/70">不用注册，也不用学软件。做过一次，就会做第二本。</p>
          </div>

          <ol className="mt-12 grid gap-10 sm:grid-cols-3 sm:gap-8 lg:mt-14">
            {STEPS.map((step, index) => {
              const Icon = step.icon
              return (
                <li key={step.title} className="border-t border-paper/15 pt-6 transition-transform duration-500 ease-out hover:-translate-y-1">
                  <div className="flex items-center justify-between">
                    <span className="numeral font-serif text-[44px] leading-none">0{index + 1}</span>
                    <Icon size={24} strokeWidth={1.5} className="text-gold" aria-hidden="true" />
                  </div>
                  <h3 className="mt-6 font-serif text-2xl font-semibold text-paper">{step.title}</h3>
                  <p className="mt-3 text-[17px] leading-relaxed text-paper/75">{step.description}</p>
                </li>
              )
            })}
          </ol>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
