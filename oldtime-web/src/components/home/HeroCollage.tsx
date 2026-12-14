import type { CSSProperties } from 'react'
import { DEMO_BOOK, HERO_IMAGE } from '../../lib/demo'
import { BookMock } from '../ui/BookMock'

/**
 * 首屏主视觉：一本立着的册子站在桌面中央，两张家常照片摊在它身后。
 * 册子是绝对主角（首页看到的就是最后拿到的那本），照片只是告诉人「这是关于人的」。
 *
 * 刻意不加的东西：不跟随指针、不做视差、不发光、不漂浮。
 * 简约是靠构图和留白站住的，动得越多越廉价。
 * 动效只有两样：照片像相纸一样显影（从暖色的模糊里清楚起来），册子最后升起、站定；
 * 系统开了「减少动态效果」时都不生效。材质只有纸和布面：相纸白边、柔和投影。
 *
 * 定位和入场动画不写在同一层：动画的 transform 会把定位用的 -translate-x-1/2 盖掉，
 * 册子会贴到容器右边，而不是站在正中。
 */
export function HeroCollage() {
  return (
    <div className="relative mx-auto w-full max-w-[420px] aspect-[4/5] xl:max-w-none">
      {/* 左后方：老人翻相册 */}
      <figure className="develop absolute left-0 top-[3%] w-[58%] -rotate-6 overflow-hidden rounded-[4px] border-[8px] border-surface bg-soft shadow-lift" style={{ '--delay': '140ms' } as CSSProperties}>
        <img
          src={HERO_IMAGE}
          alt="奶奶坐在窗边的木桌前，翻看一本旧相册"
          width="1600"
          height="1067"
          fetchPriority="high"
          className="aspect-[3/2] w-full object-cover"
        />
      </figure>

      {/* 右后方：样书里的一页 */}
      <figure className="develop absolute right-0 top-[20%] w-[46%] rotate-3 overflow-hidden rounded-[4px] border-[8px] border-surface bg-soft shadow-lift" style={{ '--delay': '320ms' } as CSSProperties}>
        <img
          src={DEMO_BOOK.pages[1].mediaUrl}
          alt="一家人围坐在桌边吃饭"
          width="1400"
          height="1050"
          className="aspect-[4/3] w-full object-cover"
        />
      </figure>

      {/* 主角：立着的册子。外层只管定位，内层管入场 */}
      <div className="absolute bottom-0 left-1/2 w-[66%] max-w-[300px] -translate-x-1/2">
        <div className="rise" style={{ '--delay': '520ms' } as CSSProperties}>
          <BookMock coverUrl={DEMO_BOOK.coverImageUrl} title={DEMO_BOOK.title} caption="家庭纪念册 · 样书" delayMs={520} />
        </div>
      </div>
    </div>
  )
}
