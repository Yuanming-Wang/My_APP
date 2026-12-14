import { DEMO_BOOK, HERO_IMAGE } from '../../lib/demo'
import { BookMock } from '../ui/BookMock'

/**
 * 首屏主视觉：一张生活照 + 一本有厚度的册子。
 * 册子用纯 CSS 的封面、书脊、纸口拼出来，材质只有纸和布面，不发光、不做金属质感。
 */
export function HeroCollage() {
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
      <BookMock
        coverUrl={DEMO_BOOK.coverImageUrl}
        title={DEMO_BOOK.title}
        caption="家庭纪念册 · 样书"
        className="absolute bottom-0 right-[3%] w-[60%]"
      />
    </div>
  )
}
