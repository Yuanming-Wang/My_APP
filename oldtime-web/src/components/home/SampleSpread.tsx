import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { DEMO_BOOK } from '../../lib/demo'
import type { BookPage } from '../../types'
import { ArrowLink } from '../ui/ArrowLink'
import { Button } from '../ui/Button'
import { Reveal } from '../ui/Reveal'

const PAGES = DEMO_BOOK.pages
const ORDINALS = ['一', '二', '三', '四']
/** 和 index.css 里 .leaf--next / .leaf--prev 的时长一致，用来做超时兜底 */
const LEAF_MS = 1150

type Direction = 'next' | 'prev'
interface Flip {
  from: number
  to: number
  dir: Direction
}

const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
const wideScreen = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(min-width: 768px)').matches)

function PhotoPage({ page }: { page: BookPage }) {
  return (
    <div className="relative h-full overflow-hidden bg-paper-soft">
      <img
        src={page.mediaUrl}
        alt={`样书第${ORDINALS[page.pageIndex - 1] ?? page.pageIndex}篇《${page.chapterTitle}》的配图`}
        width="1400"
        height="1050"
        loading="lazy"
        decoding="async"
        className="aspect-[4/3] w-full object-cover md:absolute md:inset-0 md:size-full"
      />
      <span className="numeral absolute bottom-3 left-4 rounded-full bg-paper/90 px-2.5 py-0.5 text-sm">{String(page.pageIndex).padStart(2, '0')}</span>
    </div>
  )
}

function StoryPage({ page }: { page: BookPage }) {
  return (
    <div className="flex h-full flex-col justify-center px-7 py-10 sm:px-12 sm:py-14 lg:px-16">
      <p className="numeral text-sm">第{ORDINALS[page.pageIndex - 1] ?? page.pageIndex}篇</p>
      <h3 className="mt-3 font-serif text-2xl font-semibold text-paper-ink sm:text-[28px]">{page.chapterTitle}</h3>
      <p className="mt-4 text-[19px] leading-[1.9] text-paper-muted">{page.polishedStory}</p>
      <p className="mt-6 border-t border-paper-line pt-4 text-[15px] text-paper-muted">这本样书的图片为示例，故事为虚构。</p>
    </div>
  )
}

/**
 * 样书预览：把样书摊开成左右两页，让人先看到「做出来是一本书」，而不是只给一张封面图让人去猜。
 * 中缝加了渐变阴影和一道细线——没有这道缝，两栏就只是并排的两个框，看不出是一本书。
 *
 * 翻页是真的翻：一张纸绕书脊转过去，正面是这一篇的文字，背面是下一篇的照片（样式在 index.css 的 .leaf 系列）。
 * 三条硬规矩：
 * 1. 窄屏是上下两栏，没有「翻页」这回事，直接换页；系统开了「减少动态效果」也直接换页。
 * 2. 纸页是整张卡片的直接子元素，卡片本身不能 overflow-hidden——纸页立起来时靠近镜头的一侧会变大，裁掉就露馅。
 * 3. 动画结束事件要判 event.target === event.currentTarget（子元素的阴影动画会冒泡上来），再加一个超时兜底，
 *    否则标签页切到后台时页面会永远停在「翻到一半」。
 */
export function SampleSpread({ onOpen }: { onOpen: () => void }) {
  const card = useRef<HTMLDivElement>(null)
  const [spread, setSpread] = useState(0)
  const [flip, setFlip] = useState<Flip | null>(null)
  const latest = useRef({ spread: 0, flipping: false })
  useEffect(() => {
    latest.current = { spread, flipping: Boolean(flip) }
  }, [spread, flip])

  const turn = (dir: Direction) => {
    const to = dir === 'next' ? spread + 1 : spread - 1
    if (flip || to < 0 || to >= PAGES.length) return
    if (reducedMotion() || !wideScreen()) {
      setSpread(to)
      return
    }
    setFlip({ from: spread, to, dir })
  }

  useEffect(() => {
    if (!flip) return
    const timer = window.setTimeout(() => {
      setSpread(flip.to)
      setFlip(null)
    }, LEAF_MS + 400)
    return () => window.clearTimeout(timer)
  }, [flip])

  // 两篇的配图先悄悄加载好，免得翻到一半背面还是白的
  useEffect(() => {
    PAGES.forEach((page) => {
      const image = new Image()
      image.src = page.mediaUrl
    })
  }, [])

  // 第一次滚到这里时自己翻一页，让人看见「这真的是一本书」；只翻一次，不反复打扰
  useEffect(() => {
    const target = card.current
    if (!target || typeof IntersectionObserver === 'undefined' || reducedMotion()) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        window.setTimeout(() => {
          const { spread: now, flipping } = latest.current
          if (flipping || now !== 0 || reducedMotion() || !wideScreen()) return
          setFlip({ from: 0, to: 1, dir: 'next' })
        }, 1500)
      },
      { threshold: 0.4 },
    )
    observer.observe(target)
    return () => observer.disconnect()
  }, [])

  const settle = (event: { target: EventTarget; currentTarget: EventTarget }) => {
    if (flip && event.target === event.currentTarget) {
      setSpread(flip.to)
      setFlip(null)
    }
  }

  const next = flip?.dir === 'next'
  // 翻的时候，底下两页已经摆成翻完之后的最终状态，纸页负责把「翻过去」这个过程演出来
  const left = flip ? PAGES[next ? flip.from : flip.to] : PAGES[spread]
  const right = flip ? PAGES[next ? flip.to : flip.from] : PAGES[spread]
  const leafFront = flip ? PAGES[next ? flip.from : flip.to] : null
  const leafBack = flip ? PAGES[next ? flip.to : flip.from] : null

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

        {/* 透视别太近：镜头越近，纸页立起来时靠近镜头的那一侧越大，大到比整本书还高就假了 */}
        <div ref={card} className="relative mt-10 rounded-module border border-paper-line bg-paper shadow-book transition-transform duration-700 ease-out hover:-translate-y-1 [perspective:4800px]">
          <div className="relative grid overflow-hidden rounded-module md:grid-cols-2">
            <div className="relative border-b border-paper-line bg-paper-soft md:min-h-[440px] md:border-b-0">
              <PhotoPage page={left} />
              {flip && <span aria-hidden="true" className="spread-shade spread-shade--left absolute inset-0" />}
            </div>
            <div className="relative">
              <StoryPage page={right} />
              {flip && <span aria-hidden="true" className="spread-shade spread-shade--right absolute inset-0" />}
            </div>
            {/* 中缝：两侧向里渐暗，中间一道细线 */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-20 -translate-x-1/2 bg-gradient-to-r from-transparent via-ink/15 to-transparent md:block" />
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 hidden w-px -translate-x-1/2 bg-ink/15 md:block" />
          </div>

          {flip && leafFront && leafBack && (
            <div aria-hidden="true" className={`leaf hidden md:block ${next ? 'leaf--next' : 'leaf--prev'}`} onAnimationEnd={settle}>
              <div className="leaf__face rounded-r-module"><StoryPage page={leafFront} /></div>
              <div className="leaf__face leaf__face--back rounded-r-module"><PhotoPage page={leafBack} /></div>
            </div>
          )}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <p className="numeral text-sm" aria-live="polite">第 {spread + 1} / {PAGES.length} 篇</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" disabled={spread === 0 || Boolean(flip)} onClick={() => turn('prev')} icon={<ChevronLeft size={18} />}>上一页</Button>
            <Button size="sm" variant="ghost" disabled={spread === PAGES.length - 1 || Boolean(flip)} onClick={() => turn('next')} icon={<ChevronRight size={18} />}>下一页</Button>
          </div>
        </div>
      </Reveal>
    </section>
  )
}
