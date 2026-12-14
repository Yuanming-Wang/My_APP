import { describe, expect, it } from 'vitest'
import { isWeChat, readerShareUrl, shareCardPath, shareCardUrl, shareHashFromPath, shareMessage } from '../share'

describe('shareCardPath', () => {
  it('本地走 /api/s，线上走 /functions/v1/app/s', () => {
    expect(shareCardPath('Ab3xY9kLm2', '/api')).toBe('/api/s/Ab3xY9kLm2')
    expect(shareCardPath('Ab3xY9kLm2', '/functions/v1/app/api')).toBe('/functions/v1/app/s/Ab3xY9kLm2')
  })

  it('token 做百分号编码', () => {
    expect(shareCardPath('a/b', '/api')).toBe('/api/s/a%2Fb')
  })

  it('拼上站点地址', () => {
    expect(shareCardUrl('Ab3xY9kLm2', 'https://example.com', '/functions/v1/app/api')).toBe(
      'https://example.com/functions/v1/app/s/Ab3xY9kLm2',
    )
    expect(readerShareUrl('Ab3xY9kLm2', 'https://example.com')).toBe('https://example.com/#/share/Ab3xY9kLm2')
  })
})

describe('isWeChat', () => {
  it('认微信内置浏览器', () => {
    expect(isWeChat('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) MicroMessenger/8.0.50')).toBe(true)
    expect(isWeChat('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0')).toBe(false)
  })
})

describe('shareHashFromPath', () => {
  it('卡片路径没有哈希时换算成阅读器路由', () => {
    expect(shareHashFromPath('/functions/v1/app/s/Ab3xY9kLm2', '')).toBe('#/share/Ab3xY9kLm2')
    expect(shareHashFromPath('/api/s/Ab3xY9kLm2/', '')).toBe('#/share/Ab3xY9kLm2')
  })

  it('已经有哈希、token 不合法或不是卡片路径时不动', () => {
    expect(shareHashFromPath('/functions/v1/app/s/Ab3xY9kLm2', '#/home')).toBeNull()
    expect(shareHashFromPath('/functions/v1/app/s/short', '')).toBeNull()
    expect(shareHashFromPath('/home', '')).toBeNull()
  })
})

describe('shareMessage', () => {
  it('带上书名', () => {
    expect(shareMessage('一桌团圆饭')).toContain('一桌团圆饭')
  })
})
