import type { BookPage, MediaType } from '../types'

export interface BookPayload {
  title: string
  subtitle: string
  theme: 'years_gold'
  coverImageUrl: string
  /** 这本书记的是哪件事（时间 + 事情）。接口字段名沿用 ownerName，线上旧书的值是人名。 */
  ownerName: string
  certificateText: string
  pages: Array<{
    pageIndex: number
    imageUrl: string
    mediaType: MediaType
    thumbnailUrl: string
    audioUrl: string
    rawStory: string
    chapterTitle: string
    polishedStory: string
  }>
}

export function buildBookPayload(
  event: string,
  pages: BookPage[],
  coverImageUrl: string
): BookPayload {
  const name = event.trim()
  const firstStory = pages[0]?.rawStory || '我的旧时光'

  return {
    // 书名就是用户写下的那件事：「1998年春节，全家吃年夜饭」比「家的温度」具体得多
    title: name || createTitle(firstStory),
    subtitle: '把那些值得想起的日子，珍藏成一本书',
    theme: 'years_gold',
    coverImageUrl,
    ownerName: name || '旧时光用户',
    certificateText: '这本纪念册记录了一段珍贵旧时光。愿每一次翻阅，都能想起那天的温暖。',
    pages: pages.map((page) => ({
      pageIndex: page.pageIndex,
      imageUrl: page.mediaUrl,
      mediaType: page.mediaType,
      thumbnailUrl: page.thumbnailUrl || '',
      audioUrl: page.audioUrl || '',
      rawStory: page.rawStory,
      chapterTitle: page.chapterTitle,
      polishedStory: page.polishedStory,
    })),
  }
}

export function buildPageText(story: string, index: number) {
  return {
    chapterTitle: createChapterTitle(story, index),
    polishedStory: story.trim(),
  }
}

function createTitle(story: string): string {
  if (story.includes('战友')) return '老战友的重逢'
  if (story.includes('家') || story.includes('孩子')) return '家的温度'
  if (story.includes('旅行') || story.includes('公园')) return '那天的好时光'
  return '值得珍藏的一天'
}

// 没有可识别关键词时按页序取不同后缀：目录里连着几个「珍藏瞬间」会让老人分不清哪一页是哪一页
const SILENT_TITLES = ['珍藏瞬间', '留在照片里', '那一天', '我记得', '慢慢想起', '舍不得忘']
const PLAIN_TITLES = ['这一刻', '那天的光景', '值得记下', '心里的画面', '慢慢说', '如今回头看']

function createChapterTitle(story: string, index: number): string {
  const chapters = ['第一章', '第二章', '第三章', '第四章', '第五章', '第六章']
  const prefix = chapters[index] || `第${index + 1}章`

  if (!story.trim()) return `${prefix} · ${SILENT_TITLES[index % SILENT_TITLES.length]}`

  if (story.includes('战友')) return `${prefix} · 老友重逢`
  if (story.includes('吃饭')) return `${prefix} · 一顿团圆饭`
  if (story.includes('公园')) return `${prefix} · 公园里的笑声`
  if (story.includes('孩子')) return `${prefix} · 家人在身边`
  return `${prefix} · ${PLAIN_TITLES[index % PLAIN_TITLES.length]}`
}
