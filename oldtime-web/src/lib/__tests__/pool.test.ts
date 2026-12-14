import { describe, expect, it, vi } from 'vitest'
import { runPool } from '../pool'

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

describe('runPool', () => {
  it('结果按原顺序返回，跟谁先跑完无关', async () => {
    const result = await runPool(
      [5, 1, 3, 2, 4],
      async (item) => {
        await tick(item * 5)
        return item * 2
      },
      { concurrency: 3, retryDelayMs: 0 },
    )
    expect(result).toEqual([10, 2, 6, 4, 8])
  })

  it('同时在途的任务数不超过并发上限', async () => {
    let inFlight = 0
    let peak = 0
    await runPool(
      Array.from({ length: 9 }, (_, index) => index),
      async () => {
        inFlight += 1
        peak = Math.max(peak, inFlight)
        await tick()
        inFlight -= 1
        return 1
      },
      { concurrency: 3, retryDelayMs: 0 },
    )
    expect(peak).toBe(3)
  })

  it('每完成一项回调一次，完成数单调递增', async () => {
    const progress: number[] = []
    await runPool([1, 2, 3, 4], async () => 1, {
      concurrency: 2,
      retryDelayMs: 0,
      onProgress: (completed) => progress.push(completed),
    })
    expect(progress).toEqual([1, 2, 3, 4])
  })

  it('抖动一次自动补做，补成功就当没事', async () => {
    const attempts: number[] = []
    const result = await runPool(
      [1],
      async (item) => {
        attempts.push(item)
        if (attempts.length === 1) throw new Error('抖了一下')
        return 'ok'
      },
      { retryDelayMs: 0 },
    )
    expect(result).toEqual(['ok'])
    expect(attempts).toEqual([1, 1])
  })

  it('首个失败后不再领取新任务，在途的跑完，抛的是第一次的错误', async () => {
    const started: number[] = []
    const failure = new Error('第一次的错')
    const run = async (item: number) => {
      started.push(item)
      if (item === 0) throw failure
      await tick(20)
      return item
    }
    await expect(
      runPool(Array.from({ length: 8 }, (_, index) => index), run, { concurrency: 2, retryDelayMs: 0 }),
    ).rejects.toBe(failure)
    expect([...new Set(started)].sort((a, b) => a - b)).toEqual([0, 1])
  })

  it('抛的不是 Error 时换成能直接展示给用户的文案', async () => {
    await expect(
      runPool([1], async () => { throw '断了' }, { retryDelayMs: 0 }),
    ).rejects.toThrow('操作失败，请重试。')
  })

  it('空数组直接返回空结果', async () => {
    const run = vi.fn(async () => 1)
    await expect(runPool([], run)).resolves.toEqual([])
    expect(run).not.toHaveBeenCalled()
  })
})
