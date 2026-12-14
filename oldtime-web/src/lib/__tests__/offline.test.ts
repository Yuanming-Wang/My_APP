import { describe, expect, it } from 'vitest'
import { collectOfflineUrls } from '../offline'
import type { Book } from '../../types'

function book(overrides: Partial<Book> = {}): Book {
  return {
    id: 'b1',
    title: '1998年春节，全家吃年夜饭',
    subtitle: '',
    theme: 'years_gold',
    coverImageUrl: '/uploads/cover.webp',
    archiveNo: 'OT-2026-001',
    ownerName: '',
    certificateText: '',
    shareSlug: 'slug',
    createdAt: '2026-12-14',
    pages: [
      {
        id: 'p1',
        pageIndex: 1,
        mediaUrl: '/uploads/p1.webp',
        mediaType: 'image',
        thumbnailUrl: '/uploads/p1-thumb.webp',
        audioUrl: '/uploads/p1.webm',
        rawStory: '',
        chapterTitle: '',
        polishedStory: '',
      },
      {
        id: 'p2',
        pageIndex: 2,
        mediaUrl: '/uploads/p2.mp4',
        mediaType: 'video',
        thumbnailUrl: '/uploads/p2-thumb.webp',
        rawStory: '',
        chapterTitle: '',
        polishedStory: '',
      },
    ],
    ...overrides,
  }
}

describe('collectOfflineUrls', () => {
  it('留封面、照片和录音，不留视频文件和缩略图', () => {
    expect(collectOfflineUrls(book(), 'https://example.com')).toEqual([
      'https://example.com/uploads/cover.webp',
      'https://example.com/uploads/p1.webp',
      'https://example.com/uploads/p1.webm',
    ])
  })

  it('跳过别的域名、blob 和 data 地址', () => {
    const value = book({
      coverImageUrl: 'https://cdn.example.net/cover.webp',
      pages: [
        {
          id: 'p1',
          pageIndex: 1,
          mediaUrl: 'blob:https://example.com/abc',
          mediaType: 'image',
          rawStory: '',
          chapterTitle: '',
          polishedStory: '',
        },
      ],
    })
    expect(collectOfflineUrls(value, 'https://example.com')).toEqual([])
  })

  it('同一个地址只算一次', () => {
    const value = book({
      coverImageUrl: '/uploads/p1.webp',
      pages: [
        {
          id: 'p1',
          pageIndex: 1,
          mediaUrl: '/uploads/p1.webp',
          mediaType: 'image',
          audioUrl: '/uploads/p1.webp',
          rawStory: '',
          chapterTitle: '',
          polishedStory: '',
        },
      ],
    })
    expect(collectOfflineUrls(value, 'https://example.com')).toEqual(['https://example.com/uploads/p1.webp'])
  })
})
