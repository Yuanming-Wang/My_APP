import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { booksApi } from '../../lib/api'
import { mapBook } from '../../lib/mappers'
import { formatLocalDate } from '../../lib/utils'
import { useStore } from '../../hooks/useStore'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

export function BookTrash({ onClose }: { onClose: () => void }) {
  const [page, setPage] = useState(1)
  const queryClient = useQueryClient()
  const trash = useQuery({ queryKey: ['books-trash', page], queryFn: () => booksApi.trash(page) })
  const restore = useMutation({
    mutationFn: (id: string) => booksApi.restore(id),
    onSuccess: async ({ data }) => {
      const book = mapBook(data)
      await queryClient.cancelQueries({ queryKey: ['books'], exact: true })
      useStore.setState((state) => ({ books: [book, ...state.books.filter((item) => item.id !== book.id)] }))
      queryClient.setQueryData(['owned-book', book.id], book)
      if (trash.data?.data.length === 1 && page > 1) setPage(page - 1)
      void queryClient.invalidateQueries({ queryKey: ['books'], exact: true })
      void queryClient.invalidateQueries({ queryKey: ['books-trash'] })
      void queryClient.invalidateQueries({ queryKey: ['shared-book', book.shareSlug] })
    },
  })

  return (
    <Modal open onClose={onClose} title="回收站">
      <div className="space-y-4 p-5 sm:p-6">
        <p className="text-base text-ink-muted">恢复后，纪念册会回到书架，原分享链接也会重新生效。</p>
        {trash.isPending && <p role="status" className="text-ink-muted">正在读取回收站…</p>}
        {trash.isError && (
          <div className="space-y-3">
            <p role="alert" className="text-danger">{trash.error.message}</p>
            <Button variant="secondary" onClick={() => void trash.refetch()}>重新读取</Button>
          </div>
        )}
        {trash.data && trash.data.data.length === 0 && <p className="rounded-xl border border-line bg-canvas p-4 text-ink">回收站是空的。</p>}
        {trash.data && trash.data.data.length > 0 && (
          <ul className="divide-y divide-line border-y border-line">
            {trash.data.data.map((book) => (
              <li key={book.id} className="flex items-center justify-between gap-4 py-3">
                <div className="min-w-0">
                  <p className="break-words font-serif text-lg text-ink">{book.title}</p>
                  <p className="text-sm text-ink-muted">{formatLocalDate(book.deleted_at)} 移出</p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label={`恢复《${book.title}》`}
                  disabled={restore.isPending}
                  loading={restore.isPending && restore.variables === book.id}
                  onClick={() => restore.mutate(book.id)}
                >
                  恢复
                </Button>
              </li>
            ))}
          </ul>
        )}
        {restore.error && <p role="alert" className="text-danger">{restore.error.message}</p>}
        {restore.isSuccess && <p role="status" className="text-ink">已恢复《{restore.data.data.title}》。</p>}
        {trash.data && (page > 1 || trash.data.pagination.hasNext) && (
          <div className="flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" disabled={page === 1 || restore.isPending} onClick={() => setPage(page - 1)}>上一页</Button>
            <span className="text-sm text-ink-muted">第 {page} 页</span>
            <Button variant="ghost" size="sm" disabled={!trash.data.pagination.hasNext || restore.isPending} onClick={() => setPage(page + 1)}>下一页</Button>
          </div>
        )}
      </div>
    </Modal>
  )
}
