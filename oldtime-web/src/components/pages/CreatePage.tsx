import { useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, DragEvent, FormEvent } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, BookOpen, Film, Images, Plus, Trash2, Upload } from 'lucide-react'
import { useStore } from '../../hooks/useStore'
import { PageContainer } from '../layout/PageContainer'
import { PageHeader } from '../layout/PageHeader'
import { TopBar } from '../layout/TopBar'
import { StepRail } from '../layout/StepRail'
import { Button } from '../ui/Button'
import { BookMock } from '../ui/BookMock'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { MAX_OWNER_NAME_LENGTH, MAX_PHOTOS, MAX_VIDEOS, ROUTES } from '../../lib/constants'

function formatDuration(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
}

/** 空位占位：让老人先看见「这本书会有几页」，而不是面对一片空白 */
function EmptySlot({ index }: { index: number }) {
  return (
    <li className="overflow-hidden rounded-card border border-dashed border-line-strong/70 bg-canvas/60">
      <div className="grid aspect-[4/3] place-items-center text-ink-muted">
        <span className="numeral text-sm">{String(index + 1).padStart(2, '0')}</span>
      </div>
      <div className="px-1.5 py-1">
        <span className="px-1.5 text-sm text-ink-muted">{index === 0 ? '封面' : `第 ${index + 1} 页`}</span>
      </div>
    </li>
  )
}

export function CreatePage({ onNavigate }: { onNavigate: (v: string) => void }) {
  const fileRef = useRef<HTMLInputElement>(null)
  const pickerRef = useRef<HTMLButtonElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)
  const draftMedia = useStore((s) => s.draftMedia)
  const ownerName = useStore((s) => s.ownerName)
  const setOwnerName = useStore((s) => s.setOwnerName)
  const addMedia = useStore((s) => s.addMedia)
  const moveMedia = useStore((s) => s.moveMedia)
  const removeMedia = useStore((s) => s.removeMedia)
  const clearDraft = useStore((s) => s.clearDraft)
  const processing = useStore((s) => s.processingMedia)
  const generating = useStore((s) => s.generationProgress !== null)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [mediaError, setMediaError] = useState('')
  const [nameError, setNameError] = useState('')
  const [dragging, setDragging] = useState(false)
  const imageCount = draftMedia.filter((item) => item.type === 'image').length
  const videoCount = draftMedia.length - imageCount
  const busy = processing || generating
  const full = imageCount === MAX_PHOTOS && videoCount === MAX_VIDEOS
  const cover = draftMedia[0]

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    setMediaError('')
    setMediaError(await addMedia(files))
  }

  const handleDrop = async (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (busy || full) return
    const files = Array.from(event.dataTransfer.files ?? [])
    if (!files.length) return
    setMediaError('')
    setMediaError(await addMedia(files))
  }

  const handleNext = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    if (!draftMedia.length) {
      setMediaError('请先添加照片或视频。')
      pickerRef.current?.focus()
      return
    }
    if (!ownerName.trim()) {
      setNameError('请先写下这件事的时间和事情。')
      nameRef.current?.focus()
      return
    }
    onNavigate(ROUTES.STORIES)
  }

  const handleDelete = () => {
    if (deleteId === 'all') clearDraft()
    else if (deleteId) removeMedia(deleteId)
    setDeleteId(null)
  }

  const slots = Math.max(MAX_PHOTOS, draftMedia.length)

  return (
    <PageContainer noBottomPadding>
      <TopBar title="制作纪念册" brand onBack={() => onNavigate(ROUTES.HOME)} />

      <form onSubmit={handleNext} className="mx-auto w-full max-w-6xl flex-1 px-5 pb-32 pt-6 sm:px-10 sm:pt-10">
        <StepRail current={1} />

        <PageHeader label="第 1 步 · 选照片" title="从几张照片开始" description="一张全家福、一段老录像，都能成为纪念册的一页。" />

        <div className="mt-8 grid items-stretch gap-4 sm:mt-10 lg:grid-cols-[1.55fr_1fr]">
          <div
            onDragOver={(event) => {
              event.preventDefault()
              if (!busy && !full) setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`rise flex flex-col rounded-module border bg-surface p-3 transition-colors sm:p-4 ${
              dragging ? 'border-ink bg-soft' : 'border-line'
            }`}
            style={{ '--delay': '120ms' } as CSSProperties}
          >
            <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleFiles} />
            <button
              ref={pickerRef}
              type="button"
              disabled={busy || full}
              onClick={() => fileRef.current?.click()}
              className="group flex min-h-[268px] w-full flex-1 flex-col items-center justify-center rounded-card border border-dashed border-line-strong px-4 py-6 text-center transition-colors hover:border-ink hover:bg-soft disabled:opacity-60 lg:max-h-[320px]"
            >
              <span className="mb-4 grid size-14 place-items-center rounded-full bg-soft text-ink-soft transition-colors group-hover:bg-ink group-hover:text-canvas">
                {processing ? (
                  <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : dragging ? (
                  <Upload size={26} aria-hidden="true" />
                ) : (
                  <Images size={25} aria-hidden="true" />
                )}
              </span>
              <span className="text-balance font-serif text-xl font-semibold sm:text-2xl">
                {!busy && !dragging && <Plus size={18} aria-hidden="true" className="mr-2 inline-block align-[-0.15em]" />}
                {processing ? '正在读取文件…' : dragging ? '松手就加进来' : full ? '已经放满了' : (
                  <>
                    从相册<span className="whitespace-nowrap">选择</span>照片或视频
                  </>
                )}
              </span>
              <span className="mt-2 text-sm leading-relaxed text-ink-soft sm:text-base">
                {full ? `最多 ${MAX_PHOTOS} 张照片和 ${MAX_VIDEOS} 个视频` : '也可以把照片直接拖到这里'}
              </span>
              <span className="mt-1 text-sm leading-relaxed text-ink-muted sm:text-base">
                最多 {MAX_PHOTOS} 张照片和 {MAX_VIDEOS} 个视频
              </span>
            </button>
            {mediaError && <p role="alert" className="px-2 pt-3 text-base text-danger">{mediaError}</p>}
          </div>

          <section aria-labelledby="cover-details" className="rise flex flex-col rounded-module border border-line bg-surface p-5 sm:p-7" style={{ '--delay': '220ms' } as CSSProperties}>
            <h2 id="cover-details" className="flex items-center gap-2 font-serif text-xl font-semibold text-ink">
              <BookOpen size={20} aria-hidden="true" className="text-gold" /> 封面信息
            </h2>
            <label htmlFor="draft-owner" className="mt-5 block text-base font-medium text-ink">这是什么时候的什么事？</label>
            <input
              id="draft-owner"
              ref={nameRef}
              value={ownerName}
              disabled={generating}
              onChange={(event) => {
                setOwnerName(event.target.value)
                setNameError('')
              }}
              placeholder="例如：1998年春节，全家吃年夜饭"
              className="input mt-2"
              maxLength={MAX_OWNER_NAME_LENGTH}
              aria-invalid={Boolean(nameError)}
              aria-describedby={nameError ? 'draft-name-error' : 'draft-name-hint'}
            />
            {nameError && <p role="alert" id="draft-name-error" className="mt-2 text-base text-danger">{nameError}</p>}
            <p id="draft-name-hint" className="mt-3 text-base leading-relaxed text-ink-soft">写上时间和事情，它就是这本书的名字。</p>

            {/* 实时封面预览：选了照片、填了名字，右边这本书就跟着变 */}
            <div className="mt-6 flex flex-1 flex-col border-t border-line/70 pt-5">
              <p className="text-sm font-medium text-ink-soft">封面预览</p>
              <div className="flex flex-1 items-center justify-center py-4">
                <div className="book-stage--compact w-full max-w-[148px] sm:max-w-[200px]">
                  <BookMock
                    coverUrl={cover?.thumbnailUrl || cover?.previewUrl}
                    title={ownerName.trim() || '你的纪念册'}
                    caption={cover ? '家庭纪念册' : '选一张照片做封面'}
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        <section aria-labelledby="selected-media" className="mt-9 sm:mt-11">
          <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
            <div>
              <h2 id="selected-media" className="font-serif text-2xl font-semibold">
                {draftMedia.length ? '已选内容' : '这本书的页面'}
              </h2>
              <p className="mt-1.5 text-base text-ink-soft">
                {draftMedia.length
                  ? '第一项会作为封面。用箭头调整顺序。'
                  : `最多 ${MAX_PHOTOS} 页，第一页是封面。选好照片后会出现在这里。`}
              </p>
            </div>
            {draftMedia.length > 0 && (
              <button type="button" disabled={busy} onClick={() => setDeleteId('all')} className="min-h-11 text-base text-ink-soft underline underline-offset-4 hover:text-danger disabled:opacity-50">
                清空草稿
              </button>
            )}
          </div>
          <ol className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,148px),1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(208px,1fr))] sm:gap-5">
            {draftMedia.map((item, index) => {
              const label = `第 ${index + 1} 项${item.type === 'video' ? '视频' : '照片'}`
              return (
                <li key={item.id} className="overflow-hidden rounded-card border border-line bg-surface shadow-sm">
                  <div className="relative aspect-[4/3] overflow-hidden bg-soft">
                    {/* 新加进来的照片像相纸一样显影：每加一张都有一次「出来了」的反馈 */}
                    <img src={item.thumbnailUrl || item.previewUrl} alt={label} className="develop size-full object-cover" decoding="async" />
                    {index === 0 && <span className="absolute left-2 top-2 rounded-md bg-ink px-2.5 py-1 text-sm font-medium text-canvas">封面</span>}
                    {item.type === 'video' && (
                      <span className="absolute bottom-2 right-2 flex min-h-8 items-center gap-1.5 rounded-full bg-surface px-2 tabular-nums text-ink">
                        <Film size={16} aria-hidden="true" />
                        {item.duration !== undefined && <span className="text-sm">{formatDuration(item.duration)}</span>}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between px-1.5 py-1">
                    <span className="px-1.5 text-sm font-medium tabular-nums text-ink-soft">第 {index + 1} 页</span>
                    <div className="flex items-center">
                      <button type="button" aria-label={`前移${label}`} title="前移" disabled={busy || index === 0} onClick={() => moveMedia(item.id, -1)} className="grid size-11 place-items-center rounded-lg text-ink-soft hover:bg-soft hover:text-ink disabled:opacity-30"><ArrowUp size={18} aria-hidden="true" /></button>
                      <button type="button" aria-label={`后移${label}`} title="后移" disabled={busy || index === draftMedia.length - 1} onClick={() => moveMedia(item.id, 1)} className="grid size-11 place-items-center rounded-lg text-ink-soft hover:bg-soft hover:text-ink disabled:opacity-30"><ArrowDown size={18} aria-hidden="true" /></button>
                      <button type="button" aria-label={`移除${label}`} title="移除" disabled={busy} onClick={() => setDeleteId(item.id)} className="grid size-11 place-items-center rounded-lg text-ink-soft hover:bg-danger-soft hover:text-danger disabled:opacity-30"><Trash2 size={17} aria-hidden="true" /></button>
                    </div>
                  </div>
                </li>
              )
            })}
            {Array.from({ length: Math.max(0, slots - draftMedia.length) }, (_, i) => (
              <EmptySlot key={`empty-${draftMedia.length + i}`} index={draftMedia.length + i} />
            ))}
          </ol>
        </section>

        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-canvas/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3.5 sm:px-10">
            <p role="status" className="hidden text-base text-ink-soft sm:block">
              {generating ? '正在装订纪念册' : `已选 ${imageCount} 张照片 · ${videoCount} 个视频`}
            </p>
            <Button type="submit" size="lg" disabled={busy} className="w-full sm:w-auto" icon={<ArrowRight size={19} />}>
              下一步，讲故事
            </Button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={Boolean(deleteId)}
        title={deleteId === 'all' ? '清空草稿？' : '移除这一项？'}
        message={deleteId === 'all' ? '已选照片、视频、文字和录音都会从这份草稿移除。' : '这一项和它的文字、录音都会从草稿中移除。'}
        confirmText={deleteId === 'all' ? '清空草稿' : '移除'}
        danger
        onConfirm={handleDelete}
        onClose={() => setDeleteId(null)}
      />
    </PageContainer>
  )
}
