/* ═══════════════════════════════════════════════════════════════
   并发任务池 — 弱网下把一串串行往返重叠起来（上传、保存都用它）
   ═══════════════════════════════════════════════════════════════ */

/**
 * 一份媒体要 3–4 个串行往返（申请签名 → 直传 → 核验），12 张就是几十个 RTT；
 * 一页故事保存也是一个往返，十几页串行同样慢。
 * 并发把往返重叠起来，单次抖动自动补一次；首个失败后不再领取新任务，
 * 但在途任务会自然跑完——它们的结果由调用方决定是否缓存（重试时零重传）。
 */
export interface PoolOptions {
  /** 同时在途的任务数，默认 3 */
  concurrency?: number
  /** 失败后补做前的等待，默认 1200ms */
  retryDelayMs?: number
  /** 每完成一项回调一次（完成数单调递增） */
  onProgress?: (completed: number) => void
}

export async function runPool<T, R>(
  items: readonly T[],
  run: (item: T, index: number) => Promise<R>,
  options: PoolOptions = {},
): Promise<R[]> {
  const { concurrency = 3, retryDelayMs = 1200, onProgress } = options
  const results = new Array<R>(items.length)
  const total = items.length
  let cursor = 0
  let completed = 0
  let failure: Error | undefined

  const runWithRetry = async (item: T, index: number): Promise<R> => {
    try {
      return await run(item, index)
    } catch (first) {
      // 抖动补一次；确定性错误（文件失效/超限）重试也只会多耗约 1.2 秒
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs))
      try {
        return await run(item, index)
      } catch {
        throw first
      }
    }
  }

  const worker = async () => {
    while (!failure) {
      const index = cursor++
      if (index >= total) return
      try {
        results[index] = await runWithRetry(items[index], index)
        completed += 1
        onProgress?.(completed)
      } catch (err) {
        failure ??= err instanceof Error ? err : new Error('操作失败，请重试。')
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => worker()))
  if (failure) throw failure
  return results
}
