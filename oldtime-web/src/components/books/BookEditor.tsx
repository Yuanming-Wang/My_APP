import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { booksApi, type BookUpdate } from '../../lib/api'
import { MAX_BOOK_TITLE_LENGTH, MAX_STORY_LENGTH } from '../../lib/constants'
import { mapBook } from '../../lib/mappers'
import { useStore } from '../../hooks/useStore'
import type { Book } from '../../types'
import { Button } from '../ui/Button'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { Modal } from '../ui/Modal'

const fieldClass = 'mt-1.5 w-full min-h-12 rounded-xl border border-line-strong bg-canvas px-3 py-2.5 text-base text-ink'

interface BookEditorProps {
  book: Book
  initialPageId?: string
  onClose: () => void
}

export function BookEditor({ book, initialPageId, onClose }: BookEditorProps) {
  const queryClient = useQueryClient()
  const showToast = useStore((state) => state.showToast)
  const [originalBook] = useState(book)
  const [title, setTitle] = useState(book.title)
  const [cover, setCover] = useState(book.coverImageUrl)
  const [pageId, setPageId] = useState(initialPageId || book.pages[0]?.id)
  const [entries, setEntries] = useState(() => book.pages.map((page) => ({
    id: page.id,
    chapterTitle: page.chapterTitle,
    story: page.polishedStory || page.rawStory,
  })))
  const [validation, setValidation] = useState('')
  const [discarding, setDiscarding] = useState(false)
  const current = entries.find((entry) => entry.id === pageId)
  const covers = book.pages.flatMap((page, index) => {
    const image = page.mediaType === 'image' ? page.mediaUrl : page.thumbnailUrl
    return image ? [{ image, index }] : []
  })

  // 改了一半就关掉，修改会悄悄丢掉——这是全站唯一一处「没保存也不提醒」的地方。
  const dirty = useMemo(() => {
    if (title !== originalBook.title || cover !== originalBook.coverImageUrl) return true
    return entries.some((entry, index) => {
      const original = originalBook.pages[index]
      return !original
        || entry.chapterTitle !== original.chapterTitle
        || entry.story !== (original.polishedStory || original.rawStory)
    })
  }, [cover, entries, originalBook, title])

  // 关页面/切走前提醒：手机浏览器不一定弹，但桌面端能拦住误关
  useEffect(() => {
    if (!dirty) return
    const guard = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])

  const save = useMutation({
    mutationFn: (update: BookUpdate) => booksApi.update(book.id, update),
    onSuccess: async ({ data }) => {
      const updated = mapBook(data)
      await queryClient.cancelQueries({ queryKey: ['books'], exact: true })
      useStore.setState((state) => ({ books: state.books.map((item) => item.id === book.id ? updated : item) }))
      queryClient.setQueryData<Book[]>(['books'], (items) => items?.map((item) => item.id === book.id ? updated : item))
      queryClient.setQueryData(['owned-book', book.id], updated)
      void queryClient.invalidateQueries({ queryKey: ['books'], exact: true })
      void queryClient.invalidateQueries({ queryKey: ['shared-book', book.shareSlug] })
      onClose()
      showToast('纪念册已保存')
    },
  })

  const updateEntry = (values: { chapterTitle?: string; story?: string }) => {
    setEntries((items) => items.map((item) => item.id === pageId ? { ...item, ...values } : item))
    setValidation('')
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (save.isPending) return

    const update: BookUpdate = {}
    if (title.trim() !== originalBook.title) update.title = title.trim()
    if (cover !== originalBook.coverImageUrl) update.coverImageUrl = cover
    const pages = entries.flatMap((entry, index) => {
      const original = originalBook.pages[index]
      const edit: NonNullable<BookUpdate['pages']>[number] = { id: entry.id }
      if (entry.chapterTitle !== original.chapterTitle) edit.chapterTitle = entry.chapterTitle.trim()
      if (entry.story !== (original.polishedStory || original.rawStory)) edit.story = entry.story.trim()
      return edit.chapterTitle !== undefined || edit.story !== undefined ? [edit] : []
    })

    if (update.title === '') {
      setValidation('请填写纪念册书名。')
      return
    }
    const blankChapter = pages.find((page) => page.chapterTitle === '')
    if (blankChapter) {
      setPageId(blankChapter.id)
      setValidation('请填写这一页的标题。')
      return
    }

    if (pages.length) update.pages = pages
    if (Object.keys(update).length === 0) {
      onClose()
      return
    }
    setValidation('')
    save.mutate(update)
  }

  const close = () => {
    if (save.isPending) return
    if (dirty) {
      setDiscarding(true)
      return
    }
    onClose()
  }

  return (
    <>
    <Modal open onClose={close} title="编辑纪念册">
      <form className="flex flex-col gap-5 p-5 sm:p-6" onSubmit={submit}>
        <fieldset className="space-y-5" disabled={save.isPending}>
          <label className="block text-base font-medium text-ink">
            书名
            <input
              value={title}
              onChange={(event) => {
                setTitle(event.target.value)
                setValidation('')
              }}
              maxLength={MAX_BOOK_TITLE_LENGTH}
              className={fieldClass}
              required
            />
          </label>

          {covers.length > 0 && (
            <div className="flex items-end gap-4">
              {cover && <img src={cover} alt="封面预览" className="h-16 w-14 shrink-0 rounded-lg border border-line object-cover" />}
              <label className="min-w-0 flex-1 text-base font-medium text-ink">
                封面照片
                <select value={cover} onChange={(event) => setCover(event.target.value)} className={fieldClass}>
                  {!covers.some(({ image }) => image === originalBook.coverImageUrl) && <option value={originalBook.coverImageUrl}>原封面</option>}
                  {covers.map(({ image, index }) => <option key={index} value={image}>第 {index + 1} 页</option>)}
                </select>
              </label>
            </div>
          )}

          {current && (
            <div className="space-y-4 border-t border-line pt-5">
              <label className="block text-base font-medium text-ink">
                编辑哪一页
                <select value={pageId} onChange={(event) => setPageId(event.target.value)} className={fieldClass}>
                  {entries.map((entry, index) => <option key={entry.id} value={entry.id}>第 {index + 1} 页{entry.chapterTitle ? ` · ${entry.chapterTitle}` : ''}</option>)}
                </select>
              </label>
              <label className="block text-base font-medium text-ink">
                本页标题
                <input value={current.chapterTitle} onChange={(event) => updateEntry({ chapterTitle: event.target.value })} maxLength={MAX_BOOK_TITLE_LENGTH} className={fieldClass} />
              </label>
              <label className="block text-base font-medium text-ink">
                本页故事
                <textarea value={current.story} onChange={(event) => updateEntry({ story: event.target.value })} maxLength={MAX_STORY_LENGTH} rows={4} className={`${fieldClass} resize-y leading-relaxed`} />
              </label>
            </div>
          )}
        </fieldset>

        {(validation || save.error) && <p role="alert" className="text-base text-danger">{validation || save.error?.message}</p>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button type="button" variant="secondary" onClick={close} disabled={save.isPending}>取消</Button>
          <Button type="submit" size="lg" loading={save.isPending}>{save.isPending ? '正在保存' : '保存修改'}</Button>
        </div>
      </form>
    </Modal>

    <ConfirmDialog
      open={discarding}
      title="修改还没有保存"
      message="现在关闭，这次改的内容就会丢掉。"
      confirmText="放弃修改"
      cancelText="继续修改"
      danger
      onConfirm={() => { setDiscarding(false); onClose() }}
      onClose={() => setDiscarding(false)}
    />
    </>
  )
}
