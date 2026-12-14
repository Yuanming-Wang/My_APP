import { useState, useEffect } from 'react'
import { v4 as uuid } from 'uuid'
import { Link2, MessageSquare, Phone, Plus, Trash2 } from 'lucide-react'
import { Button } from './Button'
import { Modal } from './Modal'
import { ShareQr } from './ShareQr'
import { draftsApi } from '../../lib/api'
import { uploadDraftMedia } from '../../lib/media'
import type { UploadedMedia } from '../../lib/media'
import { runPool } from '../../lib/pool'
import { useStore } from '../../hooks/useStore'

interface Child {
  id: string
  name: string
  phone: string
}

const CONTACTS_KEY = 'oldtime-children'

/**
 * 邀请链接创建失败后重试时复用已上传成功的照片（慢网下不必整批重传）。
 * 以媒体文件本身做指纹：换了照片就自动重新上传。
 * 创建成功后必须清空——两份草稿不能共用同一个媒体地址，
 * 否则删除其中一份草稿会连带清掉另一份还在用的照片。
 */
const inviteUploads = new Map<string, { file: File | null; uploaded: UploadedMedia }>()

function getSavedChildren(): Child[] {
  try {
    const data = localStorage.getItem(CONTACTS_KEY)
    if (!data) return []
    const parsed: unknown = JSON.parse(data)
    if (!Array.isArray(parsed)) return []
    // 本机数据可能被旧版本或手动改坏，缺字段的条目直接丢掉，不能让列表渲染崩掉
    return (parsed as Child[]).filter(
      (child) => child && typeof child.id === 'string' && typeof child.name === 'string' && typeof child.phone === 'string',
    )
  } catch {
    return []
  }
}

function saveChildren(children: Child[]): boolean {
  try {
    localStorage.setItem(CONTACTS_KEY, JSON.stringify(children))
    return true
  } catch {
    return false
  }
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
  const [progress, setProgress] = useState(0)
  const [photoTotal, setPhotoTotal] = useState(0)
  const [shareUrl, setShareUrl] = useState('')
  const [status, setStatus] = useState('')
  const [shareError, setShareError] = useState('')
  const [contactNotice, setContactNotice] = useState('')

  const draftMedia = useStore((s) => s.draftMedia)
  const ownerName = useStore((s) => s.ownerName)

  useEffect(() => {
    if (open) {
      // 上次失败留下的上传缓存里，已经被移出草稿的照片不必再留着
      const alive = new Set(useStore.getState().draftMedia.map((media) => media.id))
      for (const id of [...inviteUploads.keys()]) if (!alive.has(id)) inviteUploads.delete(id)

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
      setContactNotice('')
      setProgress(0)
      setPhotoTotal(0)
    }
  }, [open])

  // 上传途中误关页面，照片就白传了；能拦就拦一下
  useEffect(() => {
    if (!creating) return
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [creating])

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
    setChildren(updated)
    setContactNotice(saveChildren(updated) ? '' : '这台设备现在存不了联系人，关掉页面后就没有了。')
    setNewName('')
    setNewPhone('')
    setStep('list')
  }

  const handleDelete = (id: string) => {
    const updated = children.filter((c) => c.id !== id)
    setChildren(updated)
    setContactNotice(saveChildren(updated) ? '' : '这台设备现在存不了联系人，关掉页面后就没有了。')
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
      setProgress(0)
      setPhotoTotal(photos.length)

      let helpUrl = shareUrl
      if (!helpUrl) {
        // 3 路并发 + 每张一次自动重试；已成功的照片留在缓存里，重试只补传失败的那张。
        const uploaded = await runPool(
          photos,
          async (media, index) => {
            try {
              const cached = inviteUploads.get(media.id)
              if (cached && cached.file === (media.file ?? null)) return cached.uploaded
              const result = await uploadDraftMedia({ ...media, audioFile: undefined })
              inviteUploads.set(media.id, { file: media.file ?? null, uploaded: result })
              return result
            } catch (err) {
              throw new Error(`第 ${index + 1} 张照片上传失败：${err instanceof Error ? err.message : '请重试。'}`)
            }
          },
          { onProgress: (done) => setProgress(done) },
        )
        const res = await draftsApi.create(ownerName.trim(), uploaded.map((item, index) => ({ imageUrl: item.url, story: photos[index].story })))
        inviteUploads.clear()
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
      const reason = err instanceof Error ? err.message : '创建链接失败，请重试。'
      // 弱网下老人最怕「又要从头再来」——明确告诉他们已经传好的照片不用再传
      const cached = inviteUploads.size
      const hint = cached === 0 ? '' : cached >= photos.length ? '照片已经全部上传好，再试一次不用重新上传。' : '已经上传成功的照片不用重传，再试一次只会补传剩下的。'
      setShareError(`${reason}${hint}`)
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
                <div className="rounded-xl border border-line bg-surface p-4">
                  <label className="block text-base text-ink">
                    协作链接
                    <input readOnly value={shareUrl} onFocus={(event) => event.target.select()} className="input mt-1" />
                  </label>
                  {/* 老人不会复制链接：当面让家人扫一扫最省事 */}
                  <div className="mt-4 flex flex-col items-center gap-2 text-center">
                    <div className="overflow-hidden rounded-xl bg-white p-1">
                      <ShareQr url={shareUrl} label="协作邀请二维码" className="h-40 w-40" />
                    </div>
                    <p className="text-base text-ink-soft">家人用手机相机或微信扫一扫，就能打开这个链接帮您写。</p>
                  </div>
                </div>
              )}
              <Button className="w-full" size="lg" loading={creating} icon={<Link2 size={18} />} onClick={() => void createDraftAndShare()}>
                {creating
                  ? (photoTotal > 0 && progress < photoTotal ? `正在上传照片 ${progress} / ${photoTotal}…` : '正在创建链接…')
                  : shareUrl ? '复制链接' : '创建并复制链接'}
              </Button>
              {creating && photoTotal > 0 && progress < photoTotal && (
                <p role="status" className="text-base text-ink-soft">已上传 {progress} / {photoTotal} 张照片，请保持页面打开。</p>
              )}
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

              {contactNotice && <p role="alert" className="text-base text-danger">{contactNotice}</p>}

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
