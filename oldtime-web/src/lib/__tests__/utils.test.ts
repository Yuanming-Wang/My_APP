import { describe, expect, it } from 'vitest'
import { formatArchiveNo, formatLocalDate } from '../utils'

describe('formatLocalDate', () => {
  it('空值返回空串', () => {
    expect(formatLocalDate(null)).toBe('')
    expect(formatLocalDate(undefined)).toBe('')
    expect(formatLocalDate('')).toBe('')
  })

  it('已经是本地日期串就原样返回', () => {
    expect(formatLocalDate('2026-12-14')).toBe('2026-12-14')
  })

  it('服务端 UTC 时间按本地时区取日期，不直接截前 10 位', () => {
    // UTC 2026-12-13T20:00 在东八区是 12-14 凌晨
    const utc = new Date('2026-12-13T20:00:00Z')
    const expected = `${utc.getFullYear()}-${String(utc.getMonth() + 1).padStart(2, '0')}-${String(utc.getDate()).padStart(2, '0')}`
    expect(formatLocalDate(utc)).toBe(expected)
    expect(formatLocalDate('2026-12-13T20:00:00.000Z')).toBe(expected)
  })

  it('解析不了的值退回截前 10 位或空串', () => {
    expect(formatLocalDate('不是日期')).toBe('不是日期'.slice(0, 10))
    expect(formatLocalDate(Number.NaN)).toBe('')
  })
})

describe('formatArchiveNo', () => {
  it('流水号补到三位', () => {
    expect(formatArchiveNo(1)).toMatch(/^\d{4}年\d{2}月\d{2}日-001$/)
    expect(formatArchiveNo(42)).toMatch(/-042$/)
    expect(formatArchiveNo(1234)).toMatch(/-1234$/)
  })
})
