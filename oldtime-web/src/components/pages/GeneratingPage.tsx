import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BookOpen, CircleAlert, RotateCcw } from 'lucide-react'
import { useStore } from '../../hooks/useStore'
import { Button } from '../ui/Button'
import { PageContainer } from '../layout/PageContainer'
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

  useEffect(() => {
    let active = true
    void generate().then(
      (book) => {
        if (!active) return
        queryClient.setQueryData(['owned-book', book.id], book)
        queryClient.setQueryData<Book[]>(['books'], (books) => books && [book, ...books.filter((item) => item.id !== book.id)])
        onNavigate(ROUTES.READER, book.id)
      },
      (err: unknown) => { if (active) setError(err instanceof Error ? err.message : TEXTS.GENERATE_FAILED) },
    )
    return () => { active = false }
  }, [attempt, generate, onNavigate, queryClient])

  const cover = draftMedia[0]
  const coverUrl = cover?.thumbnailUrl || cover?.previewUrl
  const hasDraft = Boolean(cover && ownerName.trim())
  const allUploaded = hasDraft && progress === draftMedia.length

  return (
    <PageContainer noBottomPadding>
      <TopBar title="制作纪念册" brand />
      <div className="mx-auto w-full max-w-6xl px-5 pb-16 pt-6 sm:px-10 sm:pt-10">
        <StepRail current={3} />

        <div className="mt-9 grid items-center gap-8 rounded-[28px] border border-line bg-surface p-5 sm:p-10 lg:mt-12 lg:grid-cols-[0.85fr_1fr] lg:gap-16 lg:p-12">
          <div className="grid min-h-[264px] place-items-center rounded-[20px] bg-moss-soft p-6 sm:min-h-[340px] lg:min-h-[400px]">
            <div className="relative w-full max-w-[200px] rounded-r-xl border-l-8 border-black/15 bg-moss px-4 pb-5 pt-4 text-surface shadow-book sm:max-w-[224px] sm:px-5 sm:pb-7">
              <div className="grid aspect-[4/3] place-items-center overflow-hidden rounded-sm bg-surface/10">
                {coverUrl ? <img src={coverUrl} alt="封面照片" className="size-full object-cover" decoding="async" /> : <BookOpen size={34} strokeWidth={1.3} aria-hidden="true" />}
              </div>
              <p className="mt-4 break-words font-serif text-lg leading-snug sm:text-xl">{ownerName.trim() || '我的'}纪念册</p>
            </div>
          </div>

          <div>
            {error ? (
              <div role="alert">
                <CircleAlert size={29} className="mb-4 text-danger" aria-hidden="true" />
                <h1 className="font-serif text-3xl leading-tight text-ink sm:text-4xl">暂时未能装订</h1>
                <p className="mt-4 text-base leading-relaxed text-ink-soft sm:text-lg">{error}</p>
                {hasDraft && <p className="mt-2 text-base text-ink-soft">草稿还在这个页面中，可以重新装订。</p>}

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
            ) : (
              <div>
                <h1 className="font-serif text-3xl leading-tight text-ink sm:text-5xl">正在装订纪念册</h1>
                <p role="status" className="mt-4 text-base leading-relaxed text-ink-soft sm:text-lg">
                  {allUploaded ? '照片、视频与录音已上传，正在保存纪念册。' : `已上传 ${progress} / ${draftMedia.length} 页的内容`}
                </p>
                <progress aria-label="页面上传进度" className="mt-5 h-3 w-full overflow-hidden rounded-full bg-soft accent-moss [&::-moz-progress-bar]:bg-moss [&::-webkit-progress-bar]:bg-soft [&::-webkit-progress-value]:bg-moss" max={Math.max(1, draftMedia.length)} value={progress} />
                <p className="mt-3 text-base leading-relaxed text-ink-soft">请保持页面打开，完成后会自动打开纪念册。</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </PageContainer>
  )
}
