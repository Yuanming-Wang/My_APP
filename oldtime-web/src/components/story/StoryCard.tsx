import { useEffect, useRef, useState } from 'react'
import { Mic, Square, Trash2 } from 'lucide-react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { AudioRecording, DraftMedia } from '../../types'
import { MAX_AUDIO_SECONDS, useAudioRecorder } from '../../hooks/useAudioRecorder'
import { MAX_STORY_LENGTH } from '../../lib/constants'
import { Button } from '../ui/Button'

// 按得比这久才算「按住说话」，松手就结束；更短的是轻点，变成「点一下开始、再点一下结束」
const HOLD_MIN_MS = 600

interface StoryCardProps {
  media: DraftMedia
  index: number
  onStoryChange: (id: string, story: string) => void
  onAudioChange: (id: string, audio: AudioRecording | null) => void
  onBusyChange: (busy: boolean) => void
  generating: boolean
}

export function StoryCard({ media, index, onStoryChange, onAudioChange, onBusyChange, generating }: StoryCardProps) {
  const { recording, requesting, seconds, level, quiet, error, start, stop } = useAudioRecorder((audio) => onAudioChange(media.id, audio))
  const storyId = `story-${media.id}`
  const isVideo = media.type === 'video'
  const audioUrl = media.audioUrl
  const pressAt = useRef(0)
  const [pressed, setPressed] = useState(false)

  useEffect(() => {
    onBusyChange(recording || requesting)
    return () => onBusyChange(false)
  }, [onBusyChange, recording, requesting])

  // 松手在 window 上听，不绑在按钮上：等麦克风权限时按钮是忙碌态，手指已经离开页面了也要收得到
  useEffect(() => {
    if (!pressed) return
    const release = () => {
      const at = pressAt.current
      pressAt.current = 0
      setPressed(false)
      if (at && Date.now() - at >= HOLD_MIN_MS && recording) stop()
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('blur', release)
    return () => {
      window.removeEventListener('pointerup', release)
      window.removeEventListener('pointercancel', release)
      window.removeEventListener('blur', release)
    }
  }, [pressed, recording, stop])

  const beginPress = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (generating || (event.pointerType === 'mouse' && event.button !== 0)) return
    if (recording) {
      // 已经在录：这一下就是「结束并保存」
      pressAt.current = 0
      setPressed(false)
      stop()
      return
    }
    pressAt.current = Date.now()
    setPressed(true)
    void start()
  }

  // 键盘（Enter / 空格）和没有指针事件的老浏览器：点一下开始、再点一下结束
  const toggle = (event: { detail: number }) => {
    if (event.detail === 0 || typeof window === 'undefined' || !window.PointerEvent) {
      if (recording) stop()
      else void start()
    }
  }

  return (
    <article className="rise overflow-hidden rounded-module border border-line bg-surface lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)]" aria-labelledby={`${storyId}-heading`}>
      <div className="grid min-h-[200px] place-items-center bg-canvas-deep p-4 sm:p-6 lg:min-h-[400px]">
        {isVideo ? (
          <video src={media.previewUrl} poster={media.thumbnailUrl} aria-label={`第 ${index + 1} 页的视频`} controls playsInline preload="metadata" className="max-h-[420px] w-full rounded-lg object-contain" />
        ) : (
          /* 切到这一页时照片像相纸一样显影 */
          <img src={media.previewUrl} alt={`第 ${index + 1} 页的照片`} className="develop max-h-[420px] w-full rounded-lg object-contain" />
        )}
      </div>

      <div className="p-5 sm:p-7">
        <h2 id={`${storyId}-heading`} className="font-serif text-2xl leading-tight text-ink sm:text-3xl">第 {index + 1} 页的故事</h2>

        <div className="mt-6">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <label htmlFor={storyId} className="text-base font-medium">写下您的回忆</label>
            <span className="text-sm tabular-nums text-ink-soft">{media.story.length}/{MAX_STORY_LENGTH} 字</span>
          </div>
          <textarea
            id={storyId}
            value={media.story}
            disabled={generating}
            onChange={(event) => onStoryChange(media.id, event.target.value)}
            placeholder={isVideo ? '这段录像里，哪一幕最让您难忘？' : '照片里有谁？那一天发生了什么？'}
            maxLength={MAX_STORY_LENGTH}
            rows={4}
            className="input min-h-[128px] resize-y leading-relaxed"
          />
        </div>

        <div className="mt-5 rounded-card border border-line bg-canvas-deep p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-y-1">
            <h3 className="flex items-center gap-2 text-base font-medium text-ink"><Mic size={18} aria-hidden="true" className="text-signal" /> 原声讲述</h3>
            <p className="text-sm tabular-nums text-ink-soft">{recording ? `${seconds} / ${MAX_AUDIO_SECONDS} 秒` : `最多 ${MAX_AUDIO_SECONDS} 秒`}</p>
          </div>
          {audioUrl ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <audio controls src={audioUrl} aria-label="试听录音" className="min-h-11 w-full min-w-0 flex-1" />
              <button
                type="button"
                onClick={() => onAudioChange(media.id, null)}
                disabled={generating}
                aria-label="删除录音"
                className="grid size-11 flex-none place-items-center rounded-lg text-ink-soft hover:bg-danger-soft hover:text-danger disabled:opacity-50"
              ><Trash2 size={18} aria-hidden="true" /></button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <Button
                type="button"
                size="lg"
                variant={recording ? 'danger' : 'secondary'}
                disabled={generating}
                aria-busy={requesting}
                aria-pressed={recording}
                onPointerDown={beginPress}
                onClick={toggle}
                onContextMenu={(event) => event.preventDefault()}
                className="touch-none"
                icon={recording ? <Square size={17} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
              >
                {recording ? (pressed ? '松手结束' : '点一下结束并保存') : requesting ? '等待麦克风权限' : '按住说话'}
              </Button>
              {recording && level !== null && (
                <div aria-hidden="true" className="min-w-[120px] flex-1">
                  <div className="h-3 overflow-hidden rounded-full bg-surface">
                    <div
                      className="h-full rounded-full bg-signal transition-[width] duration-100 ease-out"
                      style={{ width: `${Math.max(3, Math.round(level * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          {recording && level !== null && (
            <p className={`mt-2.5 text-sm leading-relaxed ${quiet ? 'font-medium text-ink' : 'text-ink-soft'}`}>
              {quiet ? '还没有听到声音，请确认手机麦克风没有被挡住。' : '对着手机说话，这条会跟着您的声音变化。'}
            </p>
          )}
          {!recording && !audioUrl && (
            <p className="mt-3 text-sm leading-relaxed text-ink-soft">按住按钮说话，说完松手。点一下也能开始，再点一下结束。</p>
          )}
          {error && <p role="alert" className="mt-3 text-base text-danger">{error}</p>}
        </div>
      </div>
    </article>
  )
}
