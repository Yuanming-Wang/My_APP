import { describe, expect, it } from 'vitest'
import { buildBookPayload, buildPageText } from '../generator'
import type { BookPage } from '../../types'

const page = (overrides: Partial<BookPage> = {}): BookPage => ({
  id: 'p1',
  pageIndex: 1,
  mediaUrl: '/api/media/1',
  mediaType: 'image',
  rawStory: '那年夏天',
  chapterTitle: '第一章 · 这一刻',
  polishedStory: '那年夏天',
  ...overrides,
})

describe('buildBookPayload', () => {
  it('没写事件和故事时用默认文案', () => {
    const payload = buildBookPayload('', [page({ rawStory: '' })], '/cover.jpg')
    expect(payload.ownerName).toBe('旧时光用户')
    expect(payload.title).toBe('值得珍藏的一天')
    expect(payload.certificateText).toContain('珍贵旧时光')
    expect(payload.coverImageUrl).toBe('/cover.jpg')
    expect(payload.theme).toBe('years_gold')
  })

  it('书名就是写下的那件事；没写才按第一页故事的关键词定', () => {
    expect(buildBookPayload('1998年春节，全家吃年夜饭', [page({ rawStory: '和战友重逢' })], '').title).toBe('1998年春节，全家吃年夜饭')
    expect(buildBookPayload('  1998年春节  ', [page()], '').title).toBe('1998年春节')
    expect(buildBookPayload('', [page({ rawStory: '和战友重逢' })], '').title).toBe('老战友的重逢')
    expect(buildBookPayload('', [page({ rawStory: '一家人吃饭' })], '').title).toBe('家的温度')
    expect(buildBookPayload('', [page({ rawStory: '去公园散步' })], '').title).toBe('那天的好时光')
  })

  it('逐页透传媒体地址，缺省的缩略图和录音补成空串', () => {
    const payload = buildBookPayload(
      '张奶奶',
      [page({ pageIndex: 3, mediaUrl: '/v.mp4', mediaType: 'video' })],
      '/cover.jpg',
    )
    expect(payload.pages).toHaveLength(1)
    expect(payload.pages[0]).toMatchObject({
      pageIndex: 3,
      imageUrl: '/v.mp4',
      mediaType: 'video',
      thumbnailUrl: '',
      audioUrl: '',
      rawStory: '那年夏天',
      chapterTitle: '第一章 · 这一刻',
      polishedStory: '那年夏天',
    })
  })

  it('没有内页时也不崩', () => {
    const payload = buildBookPayload('', [], '')
    expect(payload.pages).toEqual([])
    expect(payload.title).toBe('值得珍藏的一天')
  })
})

describe('buildPageText', () => {
  it('章节号按顺序排，第七页起退回「第N章」', () => {
    expect(buildPageText('故事', 0).chapterTitle).toBe('第一章 · 这一刻')
    expect(buildPageText('故事', 5).chapterTitle).toBe('第六章 · 如今回头看')
    expect(buildPageText('故事', 6).chapterTitle).toBe('第7章 · 这一刻')
  })

  it('空故事给「珍藏瞬间」，关键词给对应小标题', () => {
    expect(buildPageText('   ', 0).chapterTitle).toBe('第一章 · 珍藏瞬间')
    expect(buildPageText('和战友重逢', 0).chapterTitle).toBe('第一章 · 老友重逢')
    expect(buildPageText('一起吃饭', 1).chapterTitle).toBe('第二章 · 一顿团圆饭')
    expect(buildPageText('公园里散步', 2).chapterTitle).toBe('第三章 · 公园里的笑声')
    expect(buildPageText('孩子长大了', 3).chapterTitle).toBe('第四章 · 家人在身边')
  })

  // 目录里连着几个同名章节会让老人分不清哪一页是哪一页，所以没关键词时按页序换后缀
  it('连续多页没有关键词时小标题不重复', () => {
    const silent = [0, 1, 2, 3, 4, 5].map((i) => buildPageText('   ', i).chapterTitle.split(' · ')[1])
    const plain = [0, 1, 2, 3, 4, 5].map((i) => buildPageText('故事', i).chapterTitle.split(' · ')[1])
    expect(new Set(silent).size).toBe(silent.length)
    expect(new Set(plain).size).toBe(plain.length)
  })

  it('正文去掉首尾空白', () => {
    expect(buildPageText('  那天真开心  ', 0).polishedStory).toBe('那天真开心')
  })
})
