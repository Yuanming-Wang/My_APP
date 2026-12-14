import { DEMO_BOOK, HERO_IMAGE } from '../../lib/demo'

/**
 * 首屏主视觉：一张生活照 + 一本有厚度的册子。
 * 册子用纯 CSS 的封面、书脊、纸口拼出来，材质只有纸和布面，不发光、不做金属质感。
 */
export function HeroCollage() {
  const cover = DEMO_BOOK.coverImageUrl

  return (
    <div className="relative mx-auto w-full max-w-[460px] aspect-[4/5]">
      {/* 压在后面的生活照：先让人看见「这是关于人的」 */}
      <figure className="absolute left-0 top-0 w-[82%] -rotate-2 overflow-hidden rounded-[10px] border-[6px] border-surface bg-soft shadow-lift">
        <img
          src={HERO_IMAGE}
          alt="奶奶坐在窗边的木桌前，翻看一本旧相册"
          width="1600"
          height="1067"
          fetchPriority="high"
          className="aspect-[3/2] w-full object-cover"
        />
      </figure>

      {/* 压在上面的册子 */}
      <div className="book-stage absolute bottom-0 right-[3%] w-[60%]">
        <span aria-hidden="true" className="pointer-events-none absolute -bottom-4 left-[8%] right-[10%] h-7 rounded-full bg-ink/25 blur-xl" />
        <div className="book3d">
          <div className="book3d__back" aria-hidden="true" />
          <div className="book3d__top" aria-hidden="true" />
          <div className="book3d__spine" aria-hidden="true" />
          <div className="book3d__cover">
            <img src={cover} alt="" width="1400" height="1050" className="size-full object-cover" />
            {/* 压边：金色细线，和藏品编号同一族 */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-3 rounded-[6px] border border-gold/55" />
            <div className="absolute inset-x-3.5 bottom-3.5 rounded-[6px] bg-paper/95 px-3.5 py-2.5 shadow-sm">
              <p className="font-serif text-[16px] font-semibold leading-snug text-paper-ink">{DEMO_BOOK.title}</p>
              <p className="mt-0.5 text-[12px] tracking-[0.12em] text-paper-muted">家庭纪念册 · 样书</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
