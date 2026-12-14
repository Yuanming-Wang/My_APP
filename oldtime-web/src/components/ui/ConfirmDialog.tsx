import { Modal } from './Modal'
import { Button } from './Button'

interface ConfirmDialogProps {
  open: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  message: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  loading?: boolean
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmText = '确定',
  cancelText = '取消',
  danger = false,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal open={open} onClose={() => { if (!loading) onClose() }} label={title}>
      <div className="p-6 sm:p-7">
        <h3 className="text-[21px] font-semibold text-ink mb-2 tracking-heading">{title}</h3>
        <p className="text-[16px] text-ink-soft leading-[1.8] mb-8">{message}</p>
        <div className="flex gap-3">
          <Button variant="secondary" size="md" className="flex-1" onClick={onClose} disabled={loading} autoFocus={danger}>
            {cancelText}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            size="md"
            className="flex-1"
            onClick={onConfirm}
            loading={loading}
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
