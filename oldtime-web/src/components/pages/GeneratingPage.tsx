import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CircleAlert, RotateCcw, WifiOff } from 'lucide-react'
import { useStore } from '../../hooks/useStore'
import { Button } from '../ui/Button'
import { BookMock } from '../ui/BookMock'
import { PageContainer } from '../layout/PageContainer'
import { PageHeader } from '../layout/PageHeader'
import { StepRail } from '../layout/StepRail'
import { TopBar } from '../layout/TopBar'
import { ROUTES, TEXTS } from '../../lib/constants'
import type { Book } from '../../types'

export function GeneratingPage({ onNavigate }: { onNavigate: (route: string, bookId?: string) => void }) {
  const draftMedia = useStore((s) => s.draftMedia)
  const ownerName = useStore((s) => s.ownerName)
  const generate = useStore((s) => s.generate)
  const progress = useStore((s) => s.generationProgress) ?? 0
  const queryClient = useQueryClient()
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  // 断网不是失败：照片、故事和录音都还在本机，联网后自动接着装订
  const [waiting, setWaiting] = useState(false)

  useEffect(() => {
    let active = true
    void generate().then(
      (book) => {
        if (!active) return
        queryClient.setQueryData(['owned-book', book.id], book)
        queryClient.setQueryData<Book[]>(['books'], (books) => books && [book, ...books.filter((item) => item.id !== book.id)])
        onNavigate(ROUTES.READER, book.id)
      },
      (err: unknown) => {
        if (!active) return
        if (!navigator.onLine) { setWaiting(true); return }
        setError(err instanceof Error ? err.message : TEXTS.GENERATE_FAILED)
      },
    )
    return () => { active = false }
  }, [attempt, generate, onNavigate, queryClient])

  useEffect(() => {
    if (!waiting) return
    const resume = () => { setWaiting(false); setAttempt((value) => value + 1) }
    window.addEventListener('online', resume)
    return () => window.removeEventListener('online', resume)
  }, [waiting])

  const cover = draftMedia[0]
  const coverUrl = cover?.thumbnailUrl || cover?.previewUrl
  const hasDraft = Boolean(cover && ownerName.trim())
  const allUploaded = hasDraft && progress === draftMedia.length
  const status = allUploaded ? '照片、视频与录音已上传，正在保存纪念册。' : `已上传 ${progress} / ${draftMedia.length} 页的内容`

  return (
    <PageContainer noBottomPadding>
      <TopBar title="制作纪念册" brand />
      <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-6 sm:px-10 sm:pt-10">
        <StepRail current={3} />

        <PageHeader
          label="第 3 步 · 装订成书"
          title={error ? '暂时未能装订' : waiting ? '网络暂时断了' : '正在装订纪念册'}
          description={error || (waiting ? '照片、故事和录音都还在。恢复联网后会自动继续装订，不用重新选。' : status)}
        />

        <div className="mt-8 grid items-center gap-8 sm:mt-10 lg:grid-cols-[0.85fr_1fr] lg:gap-16">
          {/* 册子站在深色舞台上：和首页首屏、阅读器封面是同一个场景，「装订」这件事因此有分量 */}
          <div className="grain grain-dark relative grid min-h-[264px] place-items-center overflow-hidden rounded-module bg-stage p-6 sm:min-h-[340px] lg:min-h-[400px]">
            <BookMock
              coverUrl={coverUrl}
              title={ownerName.trim() || '你的纪念册'}
              caption="家庭纪念册"
              className="w-full max-w-[200px] sm:max-w-[224px]"
              delayMs={260}
            />
          </div>

          <div className="rise" style={{ '--delay': '200ms' } as CSSProperties}>
            {error ? (
              <div role="alert">
                <CircleAlert size={29} className="mb-4 text-danger" aria-hidden="true" />
                {hasDraft && <p className="text-lg leading-relaxed text-ink-soft">草稿还在这个页面中，可以重新装订。</p>}

                <div className="mt-7 flex flex-wrap gap-3">
                  {hasDraft && (
                    <Button size="lg" icon={<RotateCcw size={17} />} onClick={() => { setError(''); setAttempt((value) => value + 1) }}>
                      重新装订
                    </Button>
                  )}
                  <Button size="lg" variant={hasDraft ? 'secondary' : 'primary'} icon={<ArrowLeft size={17} />} onClick={() => onNavigate(hasDraft ? ROUTES.STORIES : ROUTES.CREATE)}>
                    {hasDraft ? '返回故事' : '返回选照片'}
                  </Button>
                </div>
              </div>
            ) : waiting ? (
              <div role="status">
                <WifiOff size={29} className="mb-4 text-gold" aria-hidden="true" />
                <p className="text-lg leading-relaxed text-ink-soft">正在等待网络恢复…</p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Button size="lg" icon={<RotateCcw size={17} />} onClick={() => { setWaiting(false); setAttempt((value) => value + 1) }}>
                    重新装订
                  </Button>
                  <Button size="lg" variant="secondary" icon={<ArrowLeft size={17} />} onClick={() => onNavigate(ROUTES.STORIES)}>
                    返回故事
                  </Button>
                </div>
              </div>
            ) : (
              <div>
                <p role="status" className="sr-only">{status}</p>
                <progress aria-label="页面上传进度" className="h-[3px] w-full overflow-hidden rounded-full bg-line accent-ink [&::-moz-progress-bar]:bg-ink [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-ink" max={Math.max(1, draftMedia.length)} value={progress} />
                <div className="mt-3 flex items-baseline justify-between gap-4">
                  <p className="text-base leading-relaxed text-ink-soft">请保持页面打开，完成后会自动打开纪念册。</p>
                  <p className="numeral shrink-0 text-sm">{progress} / {draftMedia.length}</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  )
}
