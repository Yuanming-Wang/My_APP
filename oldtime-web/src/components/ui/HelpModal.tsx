import { useState, useEffect } from 'react'
import { v4 as uuid } from 'uuid'
import { Link2, MessageSquare, Phone, Plus, Trash2 } from 'lucide-react'
import { Button } from './Button'
import { Modal } from './Modal'
import { draftsApi } from '../../lib/api'
import { uploadDraftMedia } from '../../lib/media'
import { useStore } from '../../hooks/useStore'

interface Child {
  id: string
  name: string
  phone: string
}

const CONTACTS_KEY = 'oldtime-children'

function getSavedChildren(): Child[] {
  try {
    const data = localStorage.getItem(CONTACTS_KEY)
    return data ? JSON.parse(data) : []
  } catch {
    return []
  }
}

function saveChildren(children: Child[]) {
  localStorage.setItem(CONTACTS_KEY, JSON.stringify(children))
}

interface HelpModalProps {
  open: boolean
  onClose: () => void
}

export function HelpModal({ open, onClose }: HelpModalProps) {
  const [step, setStep] = useState<'list' | 'add'>('list')
  const [children, setChildren] = useState<Child[]>([])
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [nameError, setNameError] = useState('')
  const [phoneError, setPhoneError] = useState('')
  const [creating, setCreating] = useState(false)
  const [shareUrl, setShareUrl] = useState('')
  const [status, setStatus] = useState('')
  const [shareError, setShareError] = useState('')

  const draftMedia = useStore((s) => s.draftMedia)
  const ownerName = useStore((s) => s.ownerName)

  useEffect(() => {
    if (open) {
      const saved = getSavedChildren()
      setChildren(saved)
      setStep('list')
      setNewName('')
      setNewPhone('')
      setNameError('')
      setPhoneError('')
      setShareUrl('')
      setStatus('')
      setShareError('')
    }
  }, [open])

  if (!open) return null

  const handleAdd = () => {
    setNameError('')
    setPhoneError('')

    if (!newName.trim()) {
      setNameError('请输入孩子姓名')
      return
    }
    if (!newPhone.trim()) {
      setPhoneError('请输入手机号')
      return
    }
    if (!/^1[3-9]\d{9}$/.test(newPhone.trim())) {
      setPhoneError('手机号格式不正确，请输入 11 位手机号')
      return
    }
    if (children.some((c) => c.phone === newPhone.trim())) {
      setPhoneError('该手机号已添加过')
      return
    }

    const updated = [...children, { id: uuid(), name: newName.trim(), phone: newPhone.trim() }]
    saveChildren(updated)
    setChildren(updated)
    setNewName('')
    setNewPhone('')
    setStep('list')
  }

  const handleDelete = (id: string) => {
    const updated = children.filter((c) => c.id !== id)
    saveChildren(updated)
    setChildren(updated)
  }

  const handleCall = (child: Child) => {
    window.location.href = `tel:${child.phone}`
  }

  const createDraftAndShare = async (child?: Child) => {
    const photos = draftMedia.filter((media) => media.type === 'image')
    if (photos.length === 0) {
      setShareError('请先添加照片再邀请家人。')
      return
    }

    setStatus('')
    setShareError('')
    try {
      setCreating(true)

      let helpUrl = shareUrl
      if (!helpUrl) {
        const uploadedPhotos: Array<{ imageUrl: string; story: string }> = []
        for (const media of photos) {
          const uploaded = await uploadDraftMedia({ ...media, audioFile: undefined })
          uploadedPhotos.push({ imageUrl: uploaded.url, story: media.story })
        }
        const res = await draftsApi.create(ownerName.trim(), uploadedPhotos)
        helpUrl = `${window.location.origin}${window.location.pathname}#/help/${res.data.id}`
        setShareUrl(helpUrl)
      }

      if (child) {
        const msg = `我是${ownerName || '家人'}，我正在用“旧时光”做纪念册，需要你帮忙。请打开这个链接帮我一起完成：${helpUrl}`
        window.location.href = `sms:${child.phone}?body=${encodeURIComponent(msg)}`
      } else {
        try {
          await navigator.clipboard.writeText(helpUrl)
          setStatus('链接已复制，可以发给家人。')
        } catch {
          setStatus('请选中链接并手动复制。')
        }
      }
    } catch (err) {
      setShareError(err instanceof Error ? err.message : '创建链接失败，请重试。')
    } finally {
      setCreating(false)
    }
  }

  const handleClose = () => {
    if (creating) return
    setStep('list')
    onClose()
  }

  return (
    <Modal open={open} onClose={handleClose} title="邀请家人帮写">
        <div className="p-5">
          {step === 'list' && (
            <div className="space-y-3">
              <div className="rounded-xl border border-line bg-moss-soft p-4">
                <p className="text-base leading-relaxed text-ink-soft">
                  链接包含已选的照片和故事文字。家人打开链接就能继续帮您写，视频和录音留在当前草稿里。
                </p>
              </div>
              {shareUrl && (
                <label className="block text-base text-ink">
                  协作链接
                  <input readOnly value={shareUrl} onFocus={(event) => event.target.select()} className="input mt-1" />
                </label>
              )}
              <Button className="w-full" size="lg" loading={creating} icon={<Link2 size={18} />} onClick={() => void createDraftAndShare()}>
                {creating ? '正在创建链接…' : shareUrl ? '复制链接' : '创建并复制链接'}
              </Button>
              {status && <p role="status" className="text-base text-moss">{status}</p>}
              {shareError && <p role="alert" className="text-base text-danger">{shareError}</p>}

              {children.map((child) => (
                <div key={child.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4">
                  <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-soft text-[17px] font-semibold text-ink">
                    {child.name.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[16px] font-medium text-ink">{child.name}</p>
                    <p className="text-sm tabular-nums text-ink-soft">{child.phone}</p>
                  </div>
                  <div className="flex flex-shrink-0 gap-1">
                    <button
                      onClick={() => handleCall(child)}
                      aria-label={`给${child.name}打电话`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-soft hover:text-ink"
                    >
                      <Phone size={17} strokeWidth={1.8} />
                    </button>
                    <button
                      onClick={() => void createDraftAndShare(child)}
                      disabled={creating}
                      aria-label={`给${child.name}发短信`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-soft hover:text-ink disabled:opacity-40"
                    >
                      <MessageSquare size={17} strokeWidth={1.8} />
                    </button>
                    <button
                      onClick={() => handleDelete(child.id)}
                      aria-label={`删除${child.name}`}
                      className="flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 size={17} strokeWidth={1.8} />
                    </button>
                  </div>
                </div>
              ))}

              <button
                onClick={() => setStep('add')}
                disabled={creating}
                className="flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-[15px] font-medium text-ink-soft transition-colors hover:border-ink hover:bg-soft hover:text-ink"
              >
                <Plus size={18} strokeWidth={1.8} />
                添加孩子的联系方式
              </button>
            </div>
          )}

          {step === 'add' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-line bg-soft/60 p-4">
                <p className="text-[15px] font-medium text-ink">添加儿女联系方式</p>
                <p className="mt-1 text-[13px] text-ink-muted">添加后保存在本机，下次可直接一键呼叫或发链接求助。</p>
              </div>

              <div>
                <label htmlFor="help-contact-name" className="mb-1.5 block text-base font-medium text-ink-soft">孩子姓名</label>
                <input
                  id="help-contact-name"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value)
                    setNameError('')
                  }}
                  placeholder="例如：大儿子小明 / 女儿丽丽"
                  className="input"
                  maxLength={20}
                />
                {nameError && <p className="mt-1 text-[13px] text-danger">{nameError}</p>}
              </div>

              <div>
                <label htmlFor="help-contact-phone" className="mb-1.5 block text-base font-medium text-ink-soft">手机号码</label>
                <input
                  id="help-contact-phone"
                  type="tel"
                  value={newPhone}
                  onChange={(e) => {
                    setNewPhone(e.target.value.replace(/\D/g, ''))
                    setPhoneError('')
                  }}
                  placeholder="请输入 11 位手机号码"
                  className="input font-mono"
                  maxLength={11}
                />
                {phoneError && <p className="mt-1 text-[13px] text-danger">{phoneError}</p>}
              </div>

              <div className="flex gap-3 pt-2">
                <Button
                  variant="secondary"
                  size="md"
                  className="flex-1"
                  onClick={() => setStep('list')}
                >
                  取消
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  className="flex-1"
                  onClick={handleAdd}
                  disabled={!newName.trim() || !newPhone.trim()}
                >
                  保存联系人
                </Button>
              </div>
            </div>
          )}
        </div>
    </Modal>
  )
}
