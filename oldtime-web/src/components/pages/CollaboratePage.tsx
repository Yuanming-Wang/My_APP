import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { BookOpen, CheckCircle2 } from 'lucide-react'
import { PageContainer } from '../layout/PageContainer'
import { TopBar } from '../layout/TopBar'
import { ArrowLink } from '../ui/ArrowLink'
import { BookMock } from '../ui/BookMock'
import { Button } from '../ui/Button'
import { ErrorState } from '../ui/ErrorState'
import { RequestError, draftsApi } from '../../lib/api'
import { runPool } from '../../lib/pool'
import { MAX_STORY_LENGTH, ROUTES, ROUTE_PATHS } from '../../lib/constants'

interface Draft {
  id: string
  owner_name: string
  status: 'pending' | 'completed' | 'expired'
  photos: Array<{ id: string; image_url: string; story: string }>
}

// 停笔这么久就自动存一次：手机被杀进程/切走时，最多只丢这一小段的字
const AUTOSAVE_DELAY_MS = 1500
// 一直不停笔（慢慢想、慢慢写）也不能一直不存：距上次保存超过这么久就强制存一次
const MAX_SAVE_GAP_MS = 8000

/**
 * 本机暂存「还没存出去的文字」——协作页是链接即能力、没有账号，
 * 手机被杀进程或浏览器崩溃后再打开同一个链接，还能把写了一半的字找回来。
 * 每条记录同时存下「动笔时服务端上的文字」（base）：重开链接时先比对——
 * 服务端没变（base 与现在一致）才自动放回输入框；
 * 服务端已经变了（家人在别处改过）就不自动放回，避免用这台设备上的旧字悄悄盖掉家人刚写好的字。
 * 只存没保存成功的差异；保存成功后自动清掉。隐私模式/配额不足时静默降级。
 */
type StoredEdit = { text: string; base: string | null }

const editsKey = (draftId: string) => `oldtime-help-edits:${draftId}`

function readStoredEdits(draftId: string): Record<string, StoredEdit> {
  try {
    const raw = localStorage.getItem(editsKey(draftId))
    const parsed: unknown = raw ? JSON.parse(raw) : null
    if (!parsed || typeof parsed !== 'object') return {}
    const result: Record<string, StoredEdit> = {}
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') {
        // 旧版本只存了文字、没有基准：无法证明服务端没变，按「有冲突」处理，绝不自动覆盖
        result[id] = { text: value, base: null }
      } else if (value && typeof value === 'object' && typeof (value as { text?: unknown }).text === 'string') {
        const candidate = value as { text: string; base?: unknown }
        result[id] = { text: candidate.text, base: typeof candidate.base === 'string' ? candidate.base : null }
      }
    }
    return result
  } catch {
    return {}
  }
}

function writeStoredEdits(draftId: string, entries: Record<string, StoredEdit>): void {
  try {
    if (Object.keys(entries).length === 0) localStorage.removeItem(editsKey(draftId))
    else localStorage.setItem(editsKey(draftId), JSON.stringify(entries))
  } catch {
    // 存不进去就算了，不能因此影响正常保存
  }
}

function CollaborationEditor({ draft }: { draft: Draft }) {
  const queryClient = useQueryClient()
  const serverStory = useCallback(
    (photoId: string) => draft.photos.find((photo) => photo.id === photoId)?.story ?? '',
    [draft.photos],
  )
  // 打开页面先把本机没存出去的文字放回输入框：
  // 服务端文字没变（base 一致）才自动放回；已经变了就先问，不悄悄覆盖。
  const [boot] = useState(() => {
    const stored = readStoredEdits(draft.id)
    const restorable: Record<string, string> = {}
    const bases: Record<string, string> = {}
    const conflicts: Record<string, StoredEdit> = {}
    for (const photo of draft.photos) {
      const entry = stored[photo.id]
      if (!entry) continue
      const server = photo.story ?? ''
      if (entry.text === server) continue
      if (entry.base === server) {
        restorable[photo.id] = entry.text
        bases[photo.id] = server
      } else {
        conflicts[photo.id] = entry
      }
    }
    return { edits: restorable, bases, conflicts, restored: Object.keys(restorable).length }
  })
  const [edits, setEdits] = useState(boot.edits)
  // 每处未保存修改各自记下「动笔时服务端上的文字」，写进本机暂存作为比对基准。
  // 用 ref：基准只在「动笔那一刻」和「保存成功那一刻」变化，不需要触发渲染。
  const bases = useRef(boot.bases)
  const [conflicts, setConflicts] = useState(boot.conflicts)
  // 家人先一步存过、本机后存被拒的照片：文字仍留在输入框里，等用户拍板用哪一版
  const [blocked, setBlocked] = useState<Record<string, string>>({})
  const blockedRef = useRef(blocked)
  useEffect(() => { blockedRef.current = blocked }, [blocked])
  const [restored, setRestored] = useState(boot.restored)
  const [saving, setSaving] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [error, setError] = useState('')
  const dirty = Object.keys(edits).length > 0
  const changed = draft.photos.map((photo) => ({ ...photo, story: edits[photo.id] ?? photo.story ?? '' }))
  const written = changed.filter((photo) => photo.story.trim()).length
  // 两类冲突都要用户拍板：本机暂存里对不上的旧字（conflicts）+ 刚被家人抢先改过的（blocked）
  const conflictCount = Object.keys(conflicts).length + Object.keys(blocked).length

  useEffect(() => {
    if (!dirty) return
    const confirm = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', confirm)
    return () => window.removeEventListener('beforeunload', confirm)
  }, [dirty])

  // 同一张照片的保存必须排队：弱网下后发起的请求可能先到，
  // 不排队就会用旧文字覆盖新文字。链上的失败由调用方处理，链本身不中断。
  const chains = useRef<Record<string, Promise<unknown>>>({})
  const lastSaveAt = useRef(0)

  const savePhotos = useCallback(async (snapshot: Record<string, string>, options: { force?: boolean } = {}) => {
    // 已被家人抢先改过的照片不再自动写：等用户拍板
    const ids = Object.keys(snapshot).filter((id) => options.force || !(id in blocked))
    if (ids.length === 0) return true
    lastSaveAt.current = Date.now()
    setSaving(true)
    setError('')
    const conflicted: string[] = []
    try {
      await runPool(ids, async (id) => {
        const index = draft.photos.findIndex((photo) => photo.id === id)
        const story = snapshot[id]
        const previous = chains.current[id] ?? Promise.resolve()
        const next = previous.then(async () => {
          // 条件写入：带上动笔时服务端上的文字，家人先存过就由服务端拒绝，而不是悄悄盖掉
          const base = bases.current[id]
          let saved: { story?: string }
          try {
            saved = (await draftsApi.updateStory(draft.id, id, story, {
              base: options.force || typeof base !== 'string' ? undefined : base,
            })).data ?? {}
          } catch (err) {
            // 409 = 家人先改过：不重试、不当成故障，交给用户选择用哪一版
            if (err instanceof RequestError && err.status === 409) {
              conflicted.push(id)
              return
            }
            throw new Error(`第 ${index + 1} 张照片保存失败：${err instanceof Error ? err.message : '请重试。'}`)
          }
          // 服务端存下的文字（会去掉首尾空格）才是之后的比对基准
          const savedStory = typeof saved.story === 'string' ? saved.story : story
          queryClient.setQueryData<Draft>(['draft', draft.id], (current) =>
            current ? { ...current, photos: current.photos.map((photo) => (photo.id === id ? { ...photo, story: savedStory } : photo)) } : current,
          )
          // 保存成功后服务端上的文字就是刚存的这版：之后继续写的字以它为比对基准
          bases.current[id] = savedStory
          // 保存期间又改了字就继续留着，下一次自动保存会带上新文字
          setEdits((items) => {
            if (items[id] !== story) return items
            const rest = { ...items }
            delete rest[id]
            return rest
          })
        })
        chains.current[id] = next.catch(() => undefined)
        await next
      })
      if (conflicted.length > 0) {
        // 拉一次最新草稿，拿到家人写的那版文字（拉不到就先用本机知道的那版）
        let fresh: Draft | undefined
        try {
          fresh = (await draftsApi.get(draft.id)).data as Draft
        } catch {
          // 弱网下拉不到也不影响：文字都还在输入框里
        }
        const server: Record<string, string> = {}
        for (const id of conflicted) {
          const story = fresh?.photos?.find((photo) => photo.id === id)?.story
          server[id] = typeof story === 'string' ? story : serverStory(id)
        }
        setBlocked((items) => ({ ...items, ...server }))
        setRestored(0)
        return false
      }
      setRestored(0)
      return true
    } catch (err) {
      // 失败后重新计时：弱网下不因为还在打字就每敲一个字打一次接口
      lastSaveAt.current = Date.now()
      setError(err instanceof Error ? err.message : '保存失败，请重试。')
      return false
    } finally {
      setSaving(false)
    }
  }, [blocked, draft.id, draft.photos, queryClient, serverStory])

  // 没存出去的文字同步写进本机：进程被杀也不丢。
  // 有冲突的那几条原样保留（不自动放回输入框，但也不能悄悄丢掉）。
  useEffect(() => {
    const entries: Record<string, StoredEdit> = { ...conflicts }
    for (const [id, text] of Object.entries(edits)) {
      const base = bases.current[id]
      entries[id] = { text, base: typeof base === 'string' ? base : null }
    }
    writeStoredEdits(draft.id, entries)
  }, [conflicts, draft.id, edits])

  // 新一轮动笔重新按「停笔 1.5 秒」计；一直不停笔时由最长间隔兜底
  const wasDirty = useRef(false)
  useEffect(() => {
    if (dirty && !wasDirty.current) lastSaveAt.current = Date.now()
    wasDirty.current = dirty
  }, [dirty])

  useEffect(() => {
    if (!dirty || completing) return
    const wait = Math.max(0, Math.min(AUTOSAVE_DELAY_MS, MAX_SAVE_GAP_MS - (Date.now() - lastSaveAt.current)))
    const timer = setTimeout(() => { void savePhotos(edits) }, wait)
    return () => clearTimeout(timer)
  }, [completing, dirty, edits, savePhotos])

  // 离开页面（切走/关掉/刷新）时把还没存出去的文字立刻发出去。
  // 走同一条保存链保证先后顺序；keepalive 让页面卸载后浏览器仍把这次请求送出去；
  // 万一没发出去，本机暂存会在下次打开链接时把字找回来。
  const editsRef = useRef(edits)
  useEffect(() => { editsRef.current = edits }, [edits])
  const completingRef = useRef(false)
  useEffect(() => { completingRef.current = completing }, [completing])

  useEffect(() => {
    const flush = () => {
      if (completingRef.current) return
      for (const [id, story] of Object.entries(editsRef.current)) {
        // 已被家人抢先改过的照片不冲刷：冲出去只会盖掉家人刚写的字
        if (id in blockedRef.current) continue
        const base = bases.current[id]
        const previous = chains.current[id] ?? Promise.resolve()
        chains.current[id] = previous
          .then(() => draftsApi.updateStory(draft.id, id, story, { keepalive: true, base: typeof base === 'string' ? base : undefined }))
          .catch(() => undefined)
      }
    }
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [draft.id])

  const complete = async () => {
    if (conflictCount > 0) {
      setError('有照片的文字和家人改的不一样，请先选择用哪一版。')
      return
    }
    setCompleting(true)
    const saved = await savePhotos(edits)
    if (!saved) {
      setCompleting(false)
      return
    }
    try {
      const finished = await draftsApi.complete(draft.id)
      // 成书结果只在这一刻拿得到：存进缓存，交给完成页展示成品
      queryClient.setQueryData(['finished-book', draft.id], finished.data ?? null)
      writeStoredEdits(draft.id, {})
      queryClient.setQueryData<Draft>(['draft', draft.id], (current) => (current ? { ...current, status: 'completed' } : current))
    } catch (err) {
      setError(`${err instanceof Error ? err.message : '成书失败'}，可以再试一次。`)
    } finally {
      setCompleting(false)
    }
  }

  // 动笔：第一次改这张照片时记下「当时服务端上的文字」，之后写进本机暂存作为比对基准
  const startEdit = (photoId: string, value: string) => {
    if (!(photoId in edits)) bases.current[photoId] = serverStory(photoId)
    setEdits((items) => ({ ...items, [photoId]: value }))
    // 亲手改了这张照片，就以当前这版为准；之前留着没放回的那版不再需要
    setConflicts((items) => {
      if (!(photoId in items)) return items
      const rest = { ...items }
      delete rest[photoId]
      return rest
    })
    setError('')
  }

  // 用户明确选择「用我写的这版」：由本人拍板覆盖服务端上的文字，不悄悄发生。
  // 按张处理：冲突就显示在那张照片的卡片里，拍板也只影响那一张。
  const keepMine = async (photoId: string) => {
    const next = { ...edits }
    // 本机暂存里对不上的那一条不在输入框里：先把它放回输入框再存
    if (photoId in conflicts && !(photoId in edits)) {
      bases.current[photoId] = serverStory(photoId)
      next[photoId] = conflicts[photoId].text
      setEdits(next)
    }
    setConflicts((items) => {
      if (!(photoId in items)) return items
      const rest = { ...items }
      delete rest[photoId]
      return rest
    })
    // 被拒的那条文字已经在输入框里：不带基准再存一次，由用户拍板覆盖
    if (!(photoId in blocked) || !(photoId in next)) return
    setBlocked((items) => {
      const rest = { ...items }
      delete rest[photoId]
      return rest
    })
    await savePhotos({ [photoId]: next[photoId] }, { force: true })
  }

  // 用户明确选择「改用家人写的」：放弃本机这版，输入框换成家人写的字
  const takeTheirs = (photoId: string) => {
    if (photoId in blocked) {
      const theirs = blocked[photoId]
      queryClient.setQueryData<Draft>(['draft', draft.id], (current) =>
        current ? { ...current, photos: current.photos.map((photo) => (photo.id === photoId ? { ...photo, story: theirs } : photo)) } : current,
      )
      setEdits((items) => {
        if (!(photoId in items)) return items
        const rest = { ...items }
        delete rest[photoId]
        return rest
      })
      delete bases.current[photoId]
      setBlocked((items) => {
        const rest = { ...items }
        delete rest[photoId]
        return rest
      })
    }
    // 本机暂存里对不上的那一条也一并放弃（输入框里本来就是家人写的字）
    setConflicts((items) => {
      if (!(photoId in items)) return items
      const rest = { ...items }
      delete rest[photoId]
      return rest
    })
  }

  return (
    <section className="mx-auto w-full max-w-[1020px] px-5 pb-16 pt-6 sm:px-10 sm:pt-10" aria-labelledby="collaborate-title">
      <h1 id="collaborate-title" className="break-words font-serif text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-tight">一起写「{draft.owner_name}」的故事</h1>
      <p className="mt-2 text-lg text-ink-soft sm:mt-3">可以先存下写好的文字。准备好了，再把这些照片和回忆做成一本书。</p>
      <ol className="mt-6 space-y-4 sm:mt-7">
        {changed.map((photo, index) => {
          const isBlocked = photo.id in blocked
          const isStale = photo.id in conflicts
          const hasConflict = isBlocked || isStale
          return (
            <li
              className={`grid overflow-hidden rounded-2xl border bg-surface shadow-card sm:grid-cols-[minmax(160px,1fr)_2fr] ${hasConflict ? 'border-signal' : 'border-line'}`}
              key={photo.id}
            >
              <img src={photo.image_url} alt={`第 ${index + 1} 张回忆照片`} className="aspect-[16/10] h-full w-full bg-moss-soft object-contain sm:aspect-auto" loading="lazy" decoding="async" />
              <div className="p-5 sm:p-6">
                <label htmlFor={`story-${photo.id}`} className="block font-serif text-xl font-semibold text-moss">第 {index + 1} 张照片</label>
                <textarea id={`story-${photo.id}`} value={photo.story} maxLength={MAX_STORY_LENGTH} onChange={(event) => startEdit(photo.id, event.target.value)} disabled={completing} className="input mt-3 min-h-32" placeholder="照片里是谁？那天发生了什么？" />
                <p className="mt-1 text-right text-base text-ink-soft">{photo.story.length} / {MAX_STORY_LENGTH}</p>
                {/* 冲突就摆在这张照片旁边：老人不用去猜「哪一张」和「去哪选」 */}
                {hasConflict && (
                  <div className="mt-3 rounded-control border border-line bg-soft/60 p-4">
                    <p role="status" className="text-base leading-relaxed text-ink-soft">
                      第 {index + 1} 张照片的文字和家人改的不一样，可能是家人在别处改过。为了不覆盖家人写的字，没有自动保存。
                      {isBlocked ? '您写的字还留在输入框里。' : '这台设备上还留着上次没存完的字。'}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-3">
                      <Button variant="secondary" size="md" disabled={completing} onClick={() => void keepMine(photo.id)}>用我写的这版</Button>
                      <Button variant="ghost" size="md" disabled={completing} onClick={() => takeTheirs(photo.id)}>改用家人写的</Button>
                    </div>
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {/* 照片多的时候（最多 12 张）不用滚到底才能保存和成书：手机上这一条始终贴在屏幕底部 */}
      <div className="sticky bottom-0 z-30 -mx-5 mt-5 flex flex-wrap items-center justify-between gap-3 border border-line bg-surface/95 px-5 py-4 shadow-[0_-12px_28px_-20px_rgba(43,36,27,0.5)] backdrop-blur-md sm:static sm:mx-0 sm:rounded-xl sm:p-5 sm:shadow-card">
        <p className="text-ink-soft" role="status">
          已写 {written} / {draft.photos.length} 张 · {saving ? '正在保存…' : error ? '有文字还没保存' : conflictCount > 0 ? `有 ${conflictCount} 张需要您选择用哪一版` : dirty ? '停笔后会自动保存' : '已保存'}
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" size="lg" disabled={!dirty || completing || conflictCount > 0} loading={saving && !completing} onClick={() => void savePhotos(edits)}>先保存</Button>
          <Button size="lg" disabled={completing || conflictCount > 0} loading={completing} icon={<BookOpen size={19} />} onClick={() => void complete()}>完成并成书</Button>
        </div>
        {restored > 0 && !error && conflictCount === 0 && (
          <p role="status" className="basis-full text-base text-moss">已找回上次没存完的文字（共 {restored} 张），会自动保存。</p>
        )}
        {error && <p role="alert" className="basis-full text-danger">{error}</p>}
      </div>
    </section>
  )
}

/** 成书接口返回的书（服务端原样字段）；重新打开已完成的链接时拿不到它，用草稿兜底 */
interface FinishedBook {
  title?: string
  cover_image_url?: string
  archive_no?: string
  owner_name?: string
  pages?: unknown[]
}

/**
 * 完成页：把刚做好的那本书摆出来——家人写完字，看到的不是一句「做好了」，
 * 而是自己的话已经变成了一本有封面、有编号、有篇幅的册子。
 */
function FinishedBook({ draft, book }: { draft: Draft; book?: FinishedBook | null }) {
  const navigate = useNavigate()
  const coverUrl = book?.cover_image_url || draft.photos[0]?.image_url
  const title = book?.title || draft.owner_name || '值得珍藏的一天'
  const pageCount = book?.pages?.length ?? draft.photos.length
  const ownerName = book?.owner_name || draft.owner_name

  return (
    <section className="mx-auto w-full max-w-[1020px] px-5 pb-20 pt-6 sm:px-10 sm:pt-12">
      <div className="grid items-center gap-7 rounded-[28px] border border-line bg-surface p-5 sm:p-10 lg:grid-cols-[0.8fr_1fr] lg:gap-14 lg:p-12">
        <div className="grid min-h-[264px] place-items-center rounded-[20px] bg-moss-soft p-6 sm:min-h-[340px]">
          <BookMock coverUrl={coverUrl} title={title} caption="家庭纪念册" className="w-full max-w-[200px] sm:max-w-[224px]" />
        </div>
        <div>
          <p className="inline-flex items-center gap-2 text-moss">
            <CheckCircle2 size={22} strokeWidth={1.8} aria-hidden="true" />
            <span className="text-base">已经装订好</span>
          </p>
          <h1 className="mt-3 font-serif text-[clamp(2rem,4.4vw,3rem)] font-semibold leading-tight text-ink">纪念册已做好</h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-soft">
            您写的每一段话，都已经收进这本纪念册里。发出邀请的家人可以在原来的设备上打开「我的书架」，翻阅整本。
          </p>
          <dl className="mt-7 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-5 text-base">
            {book?.archive_no && (
              <div>
                <dt className="text-ink-muted">编号</dt>
                <dd className="numeral mt-1 text-ink">{book.archive_no}</dd>
              </div>
            )}
            {/* 书名就是那件事时不再重复一遍；旧书（书名是「家的温度」这类）才显示珍藏人 */}
            {ownerName && ownerName !== title && (
              <div>
                <dt className="text-ink-muted">珍藏</dt>
                <dd className="mt-1 break-words text-ink">{ownerName}</dd>
              </div>
            )}
            <div>
              <dt className="text-ink-muted">篇幅</dt>
              <dd className="mt-1 text-ink">{pageCount} 篇</dd>
            </div>
          </dl>
          <div className="mt-7">
            <ArrowLink onClick={() => navigate(ROUTE_PATHS[ROUTES.CREATE])}>我也要为家人做一本</ArrowLink>
          </div>
        </div>
      </div>
    </section>
  )
}

export function CollaboratePage() {
  const { draftId = '' } = useParams()
  const queryClient = useQueryClient()
  const draft = useQuery<Draft>({
    queryKey: ['draft', draftId],
    queryFn: async () => {
      try {
        return (await draftsApi.get(draftId)).data
      } catch (err) {
        // 过期链接服务端一律回 410：当成一种状态显示，而不是通用错误——
        // 通用错误态带一个「重新尝试」按钮，可链接过期后再点多少次都不会成功。
        if (err instanceof RequestError && err.status === 410) {
          return { id: draftId, owner_name: '', status: 'expired', photos: [] } as Draft
        }
        throw err
      }
    },
    retry: false,
  })
  // 只在刚成书的那一刻有值；刷新后没有也不影响，FinishedBook 会用草稿里的照片兜底
  const finishedBook = draft.data?.status === 'completed' ? queryClient.getQueryData<FinishedBook>(['finished-book', draftId]) : undefined

  return (
    <PageContainer noBottomPadding>
      <TopBar title="家人协作" brand />
      {draft.isPending && <p role="status" className="mx-auto p-12 text-moss">正在打开协作草稿…</p>}
      {draft.isError && <ErrorState title="无法打开协作草稿" message={draft.error.message} onRetry={() => void draft.refetch()} />}
      {draft.data?.status === 'pending' && <CollaborationEditor key={draftId} draft={draft.data} />}
      {draft.data?.status === 'expired' && <ErrorState title="协作链接已过期" message="请家人重新发送一份邀请。" />}
      {draft.data?.status === 'completed' && <FinishedBook draft={draft.data} book={finishedBook} />}
    </PageContainer>
  )
}
