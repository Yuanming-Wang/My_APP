import { useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  onClose: () => void
  children: React.ReactNode
  title?: string
  label?: string
}

// 弹窗可能叠开（编辑弹窗里再弹确认框）。各自记「之前的 overflow」会在外层先卸载时
// 提前解锁，背景就跟着滚了；用引用计数，只有最后一个关闭时才还原。
let scrollLocks = 0
let overflowBeforeLock = ''

function lockBodyScroll() {
  if (scrollLocks === 0) overflowBeforeLock = document.body.style.overflow
  scrollLocks += 1
  document.body.style.overflow = 'hidden'
}

function unlockBodyScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1)
  if (scrollLocks === 0) document.body.style.overflow = overflowBeforeLock
}

export function Modal({ open, onClose, children, title, label }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!open || !dialog) return

    lockBodyScroll()
    dialog.showModal()
    return () => {
      dialog.close()
      unlockBodyScroll()
    }
  }, [open])

  if (!open) return null

  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={title ? titleId : undefined}
      aria-label={label}
      className="fixed inset-x-0 bottom-0 top-auto mx-auto my-0 max-h-[85dvh] w-full max-w-[480px] overflow-auto rounded-t-[28px] border border-line bg-surface p-0 text-ink shadow-lift backdrop:bg-ink/40 backdrop:backdrop-blur-sm sm:inset-y-0 sm:my-auto sm:w-[calc(100%-3rem)] sm:rounded-[24px]"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target !== event.currentTarget) return
        const { left, right, top, bottom } = event.currentTarget.getBoundingClientRect()
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) onClose()
      }}
    >
      {title && (
        <div className="sticky top-0 z-10 bg-surface border-b border-line px-6 py-4 flex items-center justify-between">
          <h2 id={titleId} className="text-lg font-semibold text-ink tracking-heading">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭窗口"
            className="w-11 h-11 -mr-2 flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-soft active:scale-95 transition-all"
          >
            <X size={20} strokeWidth={1.8} />
          </button>
        </div>
      )}
      {children}
    </dialog>,
    document.body
  )
}
