import { DEMO_BOOK } from '../../lib/demo'
import { ArrowLink } from '../ui/ArrowLink'
import { Reveal } from '../ui/Reveal'

/**
 * 样书预览：把样书摊开成左右两页，让人先看到「做出来是一本书」，
 * 而不是只给一张封面图让人去猜。
 * 中缝加了渐变阴影和一道细线——没有这道缝，两栏就只是并排的两个框，看不出是一本书。
 */
export function SampleSpread({ onOpen }: { onOpen: () => void }) {
  const page = DEMO_BOOK.pages[0]

  return (
    <section id="sample" className="mx-auto max-w-[1200px] scroll-mt-20 px-5 pb-16 sm:px-10 sm:pb-24" aria-labelledby="sample-title">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 border-t border-line pt-10">
          <div>
            <p className="numeral text-sm">样书</p>
            <h2 id="sample-title" className="mt-2 font-serif text-3xl font-medium sm:text-4xl">先翻一翻，看看做出来是什么样</h2>
          </div>
          <ArrowLink onClick={onOpen}>翻阅样书</ArrowLink>
        </div>

        <div className="mt-10 overflow-hidden rounded-module border border-paper-line bg-paper shadow-book transition-transform duration-700 ease-out hover:-translate-y-1">
          <div className="relative grid md:grid-cols-2">
            <div className="relative overflow-hidden border-b border-paper-line bg-paper-soft md:min-h-[440px] md:border-b-0">
              <img
                src={page.mediaUrl}
                alt={`样书第一篇《${page.chapterTitle}》的配图`}
                width="1400"
                height="1050"
                loading="lazy"
                decoding="async"
                className="ken-burns aspect-[4/3] w-full object-cover md:absolute md:inset-0 md:size-full"
              />
              <span className="numeral absolute bottom-3 left-4 rounded-full bg-paper/90 px-2.5 py-0.5 text-sm">01</span>
            </div>
            <div className="flex flex-col justify-center px-7 py-10 sm:px-12 sm:py-14 lg:px-16">
              <p className="numeral text-sm">第一篇</p>
              <h3 className="mt-3 font-serif text-2xl font-semibold text-paper-ink sm:text-[28px]">{page.chapterTitle}</h3>
              <p className="mt-4 text-[19px] leading-[1.9] text-paper-muted">{page.polishedStory}</p>
              <p className="mt-6 border-t border-paper-line pt-4 text-[15px] text-paper-muted">
                这本样书的图片为示例，故事为虚构。
              </p>
            </div>
            {/* 中缝：两侧向里渐暗，中间一道细线 */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-20 -translate-x-1/2 bg-gradient-to-r from-transparent via-ink/15 to-transparent md:block" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-ink/15 md:block" />
          </div>
        </div>
      </Reveal>
    </section>
  )
}
