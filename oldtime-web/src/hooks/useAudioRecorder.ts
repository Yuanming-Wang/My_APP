import { useCallback, useEffect, useRef, useState } from 'react'
import type { AudioRecording } from '../types'

export const MAX_AUDIO_SECONDS = 30
// 约 3 秒内一直低于这个电平就提示「还没听到声音」：壳挡住麦克风、选错输入设备时，
// 老人只会看到电平条不动，录完整段才发现是静音。
const QUIET_LEVEL = 0.04
const QUIET_AFTER_MS = 3000

export function useAudioRecorder(onComplete?: (recording: AudioRecording) => void) {
  const [recording, setRecording] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const [seconds, setSeconds] = useState(0)
  // 实时音量（0–1，指数平滑）：老人按下录音后能立刻看到「话筒确实在听」。
  // AudioContext 不可用（老浏览器/jsdom）时保持 null，界面隐藏电平条，录音本身不受影响。
  const [level, setLevel] = useState<number | null>(null)
  const [quiet, setQuiet] = useState(false)
  const [error, setError] = useState('')

  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const levelContextRef = useRef<AudioContext | null>(null)
  const levelTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const heardRef = useRef(false)
  const quietSinceRef = useRef(0)
  const secondsRef = useRef(0)
  const completeRef = useRef(onComplete)
  const unmountedRef = useRef(false)
  const requestingRef = useRef(false)

  useEffect(() => {
    completeRef.current = onComplete
  }, [onComplete])

  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current)
      timerRef.current = null
    }
    if (levelTimerRef.current !== null) {
      clearInterval(levelTimerRef.current)
      levelTimerRef.current = null
    }
    const context = levelContextRef.current
    levelContextRef.current = null
    if (context) {
      try {
        void context.close().catch(() => {})
      } catch {
        /* 关闭失败不影响录音收尾 */
      }
    }
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    recorderRef.current = null
    chunksRef.current = []
    heardRef.current = false
    if (!unmountedRef.current) {
      setLevel(null)
      setQuiet(false)
    }
  }, [])

  const stop = useCallback(() => {
    const recorder = recorderRef.current
    if (!recorder || recorder.state === 'inactive') return
    recorder.stop()
  }, [])

  const start = useCallback(async () => {
    if (requestingRef.current || recorderRef.current) return false
    setError('')

    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setError('当前浏览器不支持录音，请换一个浏览器。')
      return false
    }

    requestingRef.current = true
    setRequesting(true)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (unmountedRef.current) {
        stream.getTracks().forEach((track) => track.stop())
        return false
      }
      streamRef.current = stream

      const mimeType = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ].find((type) => MediaRecorder.isTypeSupported(type)) || ''

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)

      chunksRef.current = []
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data)
      }
      recorder.onstop = () => {
        if (unmountedRef.current) return
        const duration = secondsRef.current
        const type = recorder.mimeType || 'audio/webm'
        const blob = new Blob(chunksRef.current, { type })
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
        cleanup()
        setRecording(false)

        if (!blob.size) {
          setError('没有录到声音，请再试一次。')
          return
        }
        const file = new File([blob], `story-${Date.now()}.${ext}`, { type })
        completeRef.current?.({ file, url: URL.createObjectURL(blob), duration })
      }

      recorderRef.current = recorder
      secondsRef.current = 0
      setSeconds(0)
      setRecording(true)
      recorder.start()

      // 静音检测的起点：这次录音开始的时间；一旦听到过声音就不再提示
      heardRef.current = false
      quietSinceRef.current = Date.now()
      setQuiet(false)

      // 电平采样：只是旁路监听音量，不参与录音本身；任何失败都静默跳过。
      // 用 interval 而不是 rAF：标签页被遮挡/切走时浏览器会完全暂停 rAF，
      // 电平条会「冻结」；interval 最多被节流到约 1 秒一次，回到前台立即恢复。
      try {
        const AudioContextCtor =
          window.AudioContext ??
          (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (AudioContextCtor) {
          const context = new AudioContextCtor()
          const analyser = context.createAnalyser()
          analyser.fftSize = 256
          context.createMediaStreamSource(stream).connect(analyser)
          levelContextRef.current = context
          void context.resume().catch(() => {})
          const buffer = new Uint8Array(analyser.frequencyBinCount)
          levelTimerRef.current = setInterval(() => {
            analyser.getByteTimeDomainData(buffer)
            let sum = 0
            for (let i = 0; i < buffer.length; i++) {
              const deviation = (buffer[i] - 128) / 128
              sum += deviation * deviation
            }
            const rms = Math.sqrt(sum / buffer.length)
            const next = Math.min(1, rms * 3.4)
            // 快起慢落，电平条不闪跳
            setLevel((previous) => (previous === null ? next : Math.max(next, previous * 0.72)))
            if (next > QUIET_LEVEL) {
              heardRef.current = true
              setQuiet(false)
            } else if (!heardRef.current && Date.now() - quietSinceRef.current > QUIET_AFTER_MS) {
              setQuiet(true)
            }
          }, 90)
        }
      } catch {
        levelContextRef.current = null
        setLevel(null)
      }

      timerRef.current = setInterval(() => {
        secondsRef.current += 1
        setSeconds(secondsRef.current)
        if (secondsRef.current >= MAX_AUDIO_SECONDS) stop()
      }, 1000)

      return true
    } catch (err) {
      if (unmountedRef.current) return false
      console.error('录音失败:', err)
      cleanup()
      setRecording(false)
      setError('无法使用麦克风，请检查浏览器权限。')
      return false
    } finally {
      requestingRef.current = false
      if (!unmountedRef.current) setRequesting(false)
    }
  }, [cleanup, stop])

  useEffect(() => {
    unmountedRef.current = false
    return () => {
      unmountedRef.current = true
      const recorder = recorderRef.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      cleanup()
    }
  }, [cleanup])

  return { recording, requesting, seconds, level, quiet, error, start, stop }
}
