import { useState } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Check, Film, Users } from 'lucide-react'
import { useStore } from '../../hooks/useStore'
import { PageContainer } from '../layout/PageContainer'
import { TopBar } from '../layout/TopBar'
import { StepRail } from '../layout/StepRail'
import { Button } from '../ui/Button'
import { HelpModal } from '../ui/HelpModal'
import { StoryCard } from '../story/StoryCard'
import { ROUTES } from '../../lib/constants'

export function StoriesPage({ onNavigate }: { onNavigate: (v: string) => void }) {
  const draftMedia = useStore((s) => s.draftMedia)
  const ownerName = useStore((s) => s.ownerName)
  const updateStory = useStore((s) => s.updateStory)
  const setMediaAudio = useStore((s) => s.setMediaAudio)
  const generating = useStore((s) => s.generationProgress !== null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [recordingBusy, setRecordingBusy] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const index = Math.max(0, draftMedia.findIndex((media) => media.id === selectedId))
  const current = draftMedia[index]
  const storiesCount = draftMedia.filter((media) => media.story.trim() || media.audioUrl).length
  const canInvite = draftMedia.some((media) => media.type === 'image')

  const selectPage = (pageIndex: number) => setSelectedId(draftMedia[pageIndex].id)

  return (
    <PageContainer noBottomPadding>
      <TopBar title="制作纪念册" brand onBack={recordingBusy ? undefined : () => onNavigate(ROUTES.CREATE)} />

      <div className="mx-auto w-full max-w-6xl flex-1 px-5 pb-48 pt-6 sm:px-10 sm:pb-32 sm:pt-10">
        <StepRail current={2} />

        <header className="mb-7 mt-9 sm:mb-9 sm:mt-12">
          <h1 className="font-serif text-4xl leading-tight text-ink sm:text-5xl">讲讲画面里的故事</h1>
          <p className="mt-3 text-base leading-relaxed text-ink-soft sm:text-lg">写几句，录下自己的声音，或直接把画面留在书里。</p>
        </header>

        {current && ownerName.trim() ? (
          <>
            <nav aria-label="选择要编辑的页面" className="mb-4 flex max-w-full gap-2 overflow-x-auto rounded-2xl border border-line bg-surface p-2 sm:inline-flex sm:max-w-full sm:gap-3">
              {draftMedia.map((media, pageIndex) => {
                const complete = Boolean(media.story.trim() || media.audioUrl)
                return (
                  <button
                    type="button"
                    key={media.id}
                    aria-current={pageIndex === index ? 'page' : undefined}
                    aria-label={`第 ${pageIndex + 1} 页，${complete ? '已添加故事' : '还未添加故事'}`}
                    disabled={recordingBusy}
                    onClick={() => selectPage(pageIndex)}
                    className={`relative flex w-[76px] flex-none flex-col items-center rounded-xl border p-1.5 text-center text-sm font-medium focus-visible:-outline-offset-2 ${pageIndex === index ? 'border-moss bg-moss-soft text-moss' : 'border-transparent text-ink-soft hover:bg-soft'}`}
                  >
                    <img src={media.thumbnailUrl || media.previewUrl} alt="" className="aspect-[4/3] w-full rounded-md object-cover" loading="lazy" decoding="async" />
                    <span className="mt-1.5 flex items-center gap-1">
                      {media.type === 'video' && <Film size={13} aria-hidden="true" />} 第 {pageIndex + 1} 页
                    </span>
                    {complete && <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-moss text-white"><Check size={13} aria-hidden="true" /></span>}
                  </button>
                )
              })}
            </nav>

            <StoryCard key={current.id} media={current} index={index} onStoryChange={updateStory} onAudioChange={setMediaAudio} onBusyChange={setRecordingBusy} generating={generating} />

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
              <Button type="button" size="sm" variant="ghost" icon={<ArrowLeft size={17} />} disabled={recordingBusy || index === 0} onClick={() => selectPage(index - 1)}>
                上一页
              </Button>
              <span className="text-sm tabular-nums text-ink-soft sm:text-base">{index + 1} / {draftMedia.length} 页</span>
              <Button type="button" size="sm" variant="ghost" icon={<ArrowRight size={17} />} disabled={recordingBusy || index === draftMedia.length - 1} onClick={() => selectPage(index + 1)}>
                下一页
              </Button>
            </div>
          </>
        ) : (
          <section className="rounded-[24px] border border-line bg-surface p-6 sm:p-8">
            <h2 className="font-serif text-2xl">先准备纪念册的素材</h2>
            <p className="mb-5 mt-2 text-base text-ink-soft">添加照片或视频，并写下这本书记的是哪件事。</p>
            <Button size="lg" onClick={() => onNavigate(ROUTES.CREATE)}>返回选照片</Button>
          </section>
        )}
      </div>

      {current && ownerName.trim() && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl flex-col gap-2.5 px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:flex-row sm:items-center sm:px-10">
            <p role="status" className="text-center text-sm text-ink-soft sm:mr-auto sm:text-left sm:text-base">
              {recordingBusy ? '结束录音后即可继续' : `已为 ${storiesCount} / ${draftMedia.length} 页留下故事`}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              {canInvite && (
                <Button type="button" size="lg" variant="secondary" disabled={recordingBusy || generating} onClick={() => setHelpOpen(true)} icon={<Users size={18} />}>
                  邀请家人帮写
                </Button>
              )}
              <Button type="button" size="lg" disabled={recordingBusy} onClick={() => onNavigate(ROUTES.GENERATING)} icon={<BookOpen size={18} />}>
                {generating ? '查看装订进度' : '生成纪念册'}
              </Button>
            </div>
          </div>
        </div>
      )}

      <HelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </PageContainer>
  )
}
