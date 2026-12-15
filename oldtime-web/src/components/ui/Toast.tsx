import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

interface ToastProps {
  message: string
  duration?: number
  onClose: () => void
}

export function Toast({ message, duration = 2500, onClose }: ToastProps) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const timer = setTimeout(() => {
      setVisible(false)
      setTimeout(onClose, 200)
    }, duration)
    return () => clearTimeout(timer)
  }, [duration, onClose])

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed left-0 right-0 top-24 z-[10000] flex justify-center pointer-events-none px-4 sm:bottom-24 sm:top-auto"
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(8px)',
        transition: 'all 220ms cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      <div className="px-6 py-3.5 bg-ink text-canvas text-[16px] font-medium rounded-xl max-w-[380px] text-center shadow-lift">
        {message}
      </div>
    </div>,
    document.body
  )
}
