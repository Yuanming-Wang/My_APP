import { useCallback, useEffect, useState } from 'react'

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

/**
 * 浏览器允许把站点安装到桌面时给出入口；不支持（iOS Safari）、已经安装过、或者入口用过了，就不显示。
 */
export function useInstallPrompt() {
  const [event, setEvent] = useState<InstallPromptEvent | null>(null)

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault()
      setEvent(e as InstallPromptEvent)
    }
    const onInstalled = () => setEvent(null)
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const install = useCallback(async () => {
    if (!event) return
    // 同一个事件只能唤起一次安装面板，用完即弃
    setEvent(null)
    try {
      await event.prompt()
      await event.userChoice
    } catch {
      // 用户取消或浏览器拒绝，什么都不用做
    }
  }, [event])

  return { available: Boolean(event), install }
}
