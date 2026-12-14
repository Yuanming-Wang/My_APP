import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { Button } from './Button'

/**
 * 书里的照片、视频、录音加载失败时不能只留一块空白：
 * 换成一句看得懂的话 + 一个「重新加载」按钮，并在恢复联网时自动再试一次。
 * （断网时阅读器显示的是本机缓存的版本，媒体本来就要等联网后再取。）
 */
function useMediaRetry(src: string) {
  const [failed, setFailed] = useState(false)
  // 每次重试换一个 key，让 <img>/<video>/<audio> 重新发起请求（同一个地址浏览器不会自己重取）
  const [attempt, setAttempt] = useState(0)

  const retry = useCallback(() => {
    setFailed(false)
    setAttempt((value) => value + 1)
  }, [])

  // 重新读取到新书、地址变了，就按新地址重新来一次
  useEffect(() => {
    setFailed(false)
  }, [src])

  useEffect(() => {
    if (!failed) return
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [failed, retry])

  return { failed, attempt, fail: () => setFailed(true), retry }
}

interface MediaFallbackProps {
  message: string
  retryable?: boolean
  onRetry: () => void
  className?: string
}

function MediaFallback({ message, retryable = true, onRetry, className }: MediaFallbackProps) {
  return (
    <div className={`grid place-items-center gap-3 bg-paper-soft px-6 py-10 text-center ${className ?? ''}`}>
      <p role="status" className="text-base text-paper-muted">{message}</p>
      {retryable && (
        <Button size="sm" variant="secondary" onClick={onRetry} icon={<RefreshCw size={16} />}>重新加载</Button>
      )}
    </div>
  )
}

interface BookImageProps {
  src: string
  alt: string
  className?: string
  loading?: 'eager' | 'lazy'
  decoding?: 'async' | 'sync' | 'auto'
  /** 失败占位的样式：要和原来图片占的位置对得上 */
  fallbackClassName?: string
  /** 放在按钮里的封面不能再放按钮，此时只给提示、自动重试 */
  retryable?: boolean
  message?: string
}

export function BookImage({
  src,
  alt,
  className,
  loading,
  decoding,
  fallbackClassName,
  retryable = true,
  message = '这张照片暂时没有加载出来。',
}: BookImageProps) {
  const { failed, attempt, fail, retry } = useMediaRetry(src)
  if (failed) return <MediaFallback message={message} retryable={retryable} onRetry={retry} className={fallbackClassName} />
  return <img key={attempt} src={src} alt={alt} className={className} loading={loading} decoding={decoding} onError={fail} />
}

export function BookVideo({ src, poster, className, fallbackClassName }: { src: string; poster?: string; className?: string; fallbackClassName?: string }) {
  const { failed, attempt, fail, retry } = useMediaRetry(src)
  if (failed) return <MediaFallback message="这段视频暂时没有加载出来。" onRetry={retry} className={fallbackClassName} />
  return <video key={attempt} src={src} poster={poster} controls playsInline preload="metadata" className={className} onError={fail} />
}

export function BookAudio({ src, label, className }: { src: string; label: string; className?: string }) {
  const { failed, attempt, fail, retry } = useMediaRetry(src)
  if (failed) return <MediaFallback message="这段录音暂时播放不了。" onRetry={retry} className="rounded-control" />
  return <audio key={attempt} src={src} controls preload="none" aria-label={label} className={className} onError={fail} />
}
