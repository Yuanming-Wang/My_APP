import type { CSSProperties } from 'react'
import { cn } from '../../lib/utils'
import { Reveal } from '../ui/Reveal'

const STEPS = [
  {
    title: '选照片',
    description: '从相册里挑几张照片，或一段老录像。第一张就是封面，最多十二张。',
  },
  {
    title: '讲故事',
    description: '写几句，或者按住屏幕说一段。声音会原样留在书里，随时能听。',
  },
  {
    title: '装订成书',
    description: '标题和章节自动排好。做成能翻阅、能分享、也能打印出来的一本书。',
  },
]

/**
 * 「三步」用杂志式的排法：大号衬线编号 + 一条细线 + 一段话。
 * 不做卡片、不做图标——首屏已经是深色的重头戏，这里该安静下来，让节奏有松有紧。
 *
 * 编号从遮罩里滚上来、细线跟着画出来，三步依次错开。动画类名等 Reveal 说「滚进视口了」才挂上，
 * 否则页面一打开就播完，滚到这里时什么也看不到。
 */
export function StepsSection() {
  return (
    <section id="how" className="mx-auto max-w-[1280px] scroll-mt-20 px-5 pb-16 pt-24 sm:px-10 sm:pb-20 sm:pt-28" aria-labelledby="how-title">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 border-b border-line pb-9">
          <div>
            <p className="numeral text-sm">怎么做</p>
            <h2 id="how-title" className="mt-3 font-serif text-[clamp(2.2rem,4.2vw,3.4rem)] font-medium leading-tight">三步，做完一本</h2>
          </div>
          <p className="max-w-[22rem] text-balance text-[17px] leading-relaxed text-ink-soft">不用注册，也不用学软件。做过一次，就会做第二本。</p>
        </div>
      </Reveal>

      <Reveal delayMs={120}>
        {(shown) => (
          <ol className="mt-14 grid gap-12 sm:grid-cols-3 sm:gap-10">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <span className={cn('numeral block font-serif text-[56px] leading-none', shown && 'roll')}>
                  <span style={{ '--delay': `${index * 150}ms` } as CSSProperties}>0{index + 1}</span>
                </span>
                <span aria-hidden="true" className={cn('mt-6 block h-px w-full bg-line', shown && 'draw-line')} style={{ '--delay': `${220 + index * 150}ms` } as CSSProperties} />
                <h3 className="mt-6 font-serif text-2xl font-semibold">{step.title}</h3>
                <p className="mt-3.5 text-[17px] leading-relaxed text-ink-soft">{step.description}</p>
              </li>
            ))}
          </ol>
        )}
      </Reveal>
    </section>
  )
}
