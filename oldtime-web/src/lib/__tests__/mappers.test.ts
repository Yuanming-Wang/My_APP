import { describe, expect, it } from 'vitest'
import { mapBook } from '../mappers'

describe('mapBook', () => {
  it('认服务端的 snake_case 字段', () => {
    const book = mapBook({
      id: 'b1',
      title: '奶奶的旧时光',
      subtitle: '一九八八年的夏天',
      theme: 'years_gold',
      cover_image_url: '/cover.jpg',
      archive_no: 'OT-2026-001',
      owner_name: '张奶奶',
      certificate_text: '记录一段珍贵旧时光。',
      share_slug: 'abc123',
      created_at: '2026-12-14',
      pages: [
        {
          id: 'p1',
          page_index: 1,
          image_url: '/p1.jpg',
          media_type: 'video',
          thumbnail_url: '/p1-thumb.jpg',
          audio_url: '/p1.webm',
          raw_story: '那年夏天',
          chapter_title: '第一章 · 这一刻',
          polished_story: '那年夏天，真好。',
        },
      ],
    })
    expect(book).toMatchObject({
      id: 'b1',
      title: '奶奶的旧时光',
      coverImageUrl: '/cover.jpg',
      archiveNo: 'OT-2026-001',
      ownerName: '张奶奶',
      shareSlug: 'abc123',
      createdAt: '2026-12-14',
    })
    expect(book.pages[0]).toEqual({
      id: 'p1',
      pageIndex: 1,
      mediaUrl: '/p1.jpg',
      mediaType: 'video',
      thumbnailUrl: '/p1-thumb.jpg',
      audioUrl: '/p1.webm',
      rawStory: '那年夏天',
      chapterTitle: '第一章 · 这一刻',
      polishedStory: '那年夏天，真好。',
    })
  })

  it('认 camelCase 字段（本地缓存里的旧数据）', () => {
    const book = mapBook({
      id: 'b2',
      title: '值得珍藏的一天',
      coverImageUrl: '/cover.jpg',
      archiveNo: 'OT-2026-002',
      ownerName: '李爷爷',
      shareSlug: 'xyz',
      createdAt: '2026-12-14',
      pages: [{ id: 'p1', pageIndex: 2, mediaUrl: '/p1.jpg', mediaType: 'image', rawStory: '故事', chapterTitle: '第二章', polishedStory: '故事' }],
    })
    expect(book.coverImageUrl).toBe('/cover.jpg')
    expect(book.ownerName).toBe('李爷爷')
    expect(book.pages[0].pageIndex).toBe(2)
    expect(book.pages[0].thumbnailUrl).toBe('')
    expect(book.pages[0].audioUrl).toBe('')
  })

  it('缺字段给默认值，pages 不是数组时给空数组', () => {
    const book = mapBook({ id: 'b3', pages: 'oops' })
    expect(book.title).toBe('值得珍藏的一天')
    expect(book.theme).toBe('years_gold')
    expect(book.subtitle).toBe('')
    expect(book.coverImageUrl).toBe('')
    expect(book.archiveNo).toBe('')
    expect(book.ownerName).toBe('')
    expect(book.certificateText).toBe('')
    expect(book.shareSlug).toBe('')
    expect(book.createdAt).toBe('')
    expect(book.pages).toEqual([])
  })

  it('页码缺失时退回 0，媒体类型缺失时退回图片', () => {
    const book = mapBook({ id: 'b4', pages: [{ id: 'p1' }] })
    expect(book.pages[0].pageIndex).toBe(0)
    expect(book.pages[0].mediaType).toBe('image')
    expect(book.pages[0].mediaUrl).toBe('')
  })
})
