import type { Book } from '../types'

/** 首页主视觉：老人翻看旧相册 */
export const HERO_IMAGE = '/demo/hero-album.webp'

export const DEMO_BOOK: Book = {
  id: 'demo-family-table',
  title: '一桌团圆饭',
  subtitle: '从厨房的第一声招呼，到围桌吃饭的一家人。',
  theme: 'family_warmth',
  archiveNo: '',
  ownerName: '',
  createdAt: '',
  coverImageUrl: '/demo/sample-cover.webp',
  shareSlug: '',
  isDemo: true,
  certificateText: '这本样书记录的，是全家一起准备一顿饭的寻常时光。图片为 AI 生成的示例，故事为虚构。',
  pages: [
    {
      id: 'demo-page-1',
      pageIndex: 1,
      chapterTitle: '厨房里的饺子',
      rawStory: '',
      polishedStory: '外婆把一勺馅放在饺子皮中间，教我从一头慢慢捏紧。我包的总是歪，放进蒸笼就认不出来了。等第一笼端出来，我们俩先在厨房各尝了一个。',
      mediaUrl: '/demo/sample-kitchen.webp',
      mediaType: 'image',
    },
    {
      id: 'demo-page-2',
      pageIndex: 2,
      chapterTitle: '等大家都坐下',
      rawStory: '',
      polishedStory: '菜摆满桌的时候，最先到的人也没有动筷。外婆喊了一声，里屋里、门口的人都过来了。大家一边吃，一边问我这次能在家住几天。',
      mediaUrl: '/demo/sample-table.webp',
      mediaType: 'image',
    },
  ],
}
