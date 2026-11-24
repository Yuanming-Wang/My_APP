import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { BookOpen, CheckCircle2 } from 'lucide-react'
import { PageContainer } from '../layout/PageContainer'
import { TopBar } from '../layout/TopBar'
import { Button } from '../ui/Button'
import { ErrorState } from '../ui/ErrorState'
import { draftsApi } from '../../lib/api'
import { MAX_STORY_LENGTH } from '../../lib/constants'

interface Draft {
  id: string
  owner_name: string
  status: 'pending' | 'completed' | 'expired'
  photos: Array<{ id: string; image_url: string; story: string }>
}

function CollaborationEditor({ draft }: { draft: Draft }) {
  const queryClient = useQueryClient()
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState(false)
  const dirty = Object.keys(edits).length > 0
  const changed = draft.photos.map((photo) => ({ ...photo, story: edits[photo.id] ?? photo.story ?? '' }))
  const written = changed.filter((photo) => photo.story.trim()).length

  useEffect(() => {
    if (!dirty) return
    const confirm = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', confirm)
    return () => window.removeEventListener('beforeunload', confirm)
  }, [dirty])

  const submit = useMutation({
    mutationFn: async (complete: boolean) => {
      for (const [id, story] of Object.entries(edits)) await draftsApi.updateStory(draft.id, id, story)
      if (complete) await draftsApi.complete(draft.id)
      return { ...draft, status: complete ? 'completed' as const : draft.status, photos: changed }
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['draft', draft.id], updated)
      setEdits({})
      setSaved(true)
    },
  })

  return (
    <section className="mx-auto w-full max-w-[1020px] px-5 pb-16 pt-10 sm:px-10" aria-labelledby="collaborate-title">
      <h1 id="collaborate-title" className="break-words font-serif text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-tight">帮 {draft.owner_name} 写故事</h1>
      <p className="mt-3 text-lg text-ink-soft">可以先存下写好的文字。准备好了，再把这些照片和回忆做成一本书。</p>
      <ol className="mt-7 space-y-4">
        {changed.map((photo, index) => (
          <li className="grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card sm:grid-cols-[minmax(160px,1fr)_2fr]" key={photo.id}>
            <img src={photo.image_url} alt={`第 ${index + 1} 张回忆照片`} className="aspect-[4/3] h-full w-full bg-moss-soft object-contain sm:aspect-auto" loading="lazy" />
            <div className="p-5 sm:p-6">
              <label htmlFor={`story-${photo.id}`} className="block font-serif text-xl font-semibold text-moss">第 {index + 1} 张照片</label>
              <textarea id={`story-${photo.id}`} value={photo.story} maxLength={MAX_STORY_LENGTH} onChange={(event) => { const value = event.target.value; setEdits((items) => ({ ...items, [photo.id]: value })); setSaved(false); submit.reset() }} disabled={submit.isPending} className="input mt-3 min-h-32" placeholder="照片里是谁？那天发生了什么？" />
              <p className="mt-1 text-right text-base text-ink-soft">{photo.story.length} / {MAX_STORY_LENGTH}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
        <p className="text-ink-soft" role="status">已写 {written} / {draft.photos.length} 张{saved && ' · 已保存'}</p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" size="lg" disabled={!dirty || submit.isPending} loading={submit.isPending && submit.variables === false} onClick={() => submit.mutate(false)}>先保存</Button>
          <Button size="lg" disabled={submit.isPending} loading={submit.isPending && submit.variables === true} icon={<BookOpen size={19} />} onClick={() => submit.mutate(true)}>完成并成书</Button>
        </div>
        {submit.isError && <p role="alert" className="basis-full text-danger">{submit.error.message}，可以重新尝试。</p>}
      </div>
    </section>
  )
}

export function CollaboratePage() {
  const { draftId = '' } = useParams()
  const draft = useQuery<Draft>({ queryKey: ['draft', draftId], queryFn: async () => (await draftsApi.get(draftId)).data, retry: false })

  return (
    <PageContainer noBottomPadding>
      <TopBar title="家人协作" />
      {draft.isPending && <p role="status" className="mx-auto p-12 text-moss">正在打开协作草稿…</p>}
      {draft.isError && <ErrorState title="无法打开协作草稿" message={draft.error.message} onRetry={() => void draft.refetch()} />}
      {draft.data?.status === 'pending' && <CollaborationEditor key={draftId} draft={draft.data} />}
      {draft.data?.status === 'expired' && <ErrorState title="协作链接已过期" message="请家人重新发送一份邀请。" />}
      {draft.data?.status === 'completed' && (
        <section className="mx-auto grid max-w-lg justify-items-center gap-4 px-5 py-16 text-center">
          <CheckCircle2 size={46} className="text-moss" strokeWidth={1.5} />
          <h1 className="font-serif text-4xl font-semibold">纪念册已做好</h1>
          <p className="text-lg text-ink-soft">发出邀请的家人可以在原来的设备上打开「我的书架」，翻阅这本纪念册。</p>
        </section>
      )}
    </PageContainer>
  )
}
