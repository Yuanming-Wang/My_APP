import { DEMO_BOOK, HERO_IMAGE } from '../../lib/demo'
import { BookMock } from '../ui/BookMock'

/**
 * 首屏主视觉：一本立着的册子站在桌面中央，两张家常照片摊在它身后。
 * 册子是绝对主角（首页看到的就是最后拿到的那本），照片只是告诉人「这是关于人的」。
 *
 * 刻意不加的东西：不跟随指针、不做视差、不发光、不漂浮。
 * 简约是靠构图和留白站住的，动得越多越廉价。唯一的动效是进场时照片先落位、册子最后升起，
 * 系统开了「减少动态效果」时不生效。
 * 材质只有纸和布面：相纸白边、柔和投影。
 */
export function HeroCollage() {
  return (
    <div className="relative mx-auto w-full max-w-[500px] aspect-[4/5]">
      {/* 左后方：老人翻相册 */}
      <figure className="absolute left-0 top-[3%] w-[58%] -rotate-6 animate-fade-up overflow-hidden rounded-[4px] border-[8px] border-surface bg-soft shadow-lift [animation-delay:80ms]">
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
      <figure className="absolute right-0 top-[20%] w-[46%] rotate-3 animate-fade-up overflow-hidden rounded-[4px] border-[8px] border-surface bg-soft shadow-lift [animation-delay:200ms]">
        <img
          src={DEMO_BOOK.pages[1].mediaUrl}
          alt="一家人围坐在桌边吃饭"
          width="1400"
          height="1050"
          className="aspect-[4/3] w-full object-cover"
        />
      </figure>

      {/* 主角：立着的册子 */}
      <div className="absolute bottom-0 left-1/2 w-[66%] max-w-[300px] -translate-x-1/2 animate-fade-up [animation-delay:320ms]">
        <BookMock coverUrl={DEMO_BOOK.coverImageUrl} title={DEMO_BOOK.title} caption="家庭纪念册 · 样书" />
      </div>
    </div>
  )
}
