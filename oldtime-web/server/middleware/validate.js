import { z } from 'zod'

const pageSchema = z.object({
  pageIndex: z.number().optional(),
  imageUrl: z.string().min(1, 'imageUrl 不能为空'),
  mediaType: z.enum(['image', 'video']).optional(),
  thumbnailUrl: z.string().optional(),
  audioUrl: z.string().optional(),
  rawStory: z.string().optional(),
  chapterTitle: z.string().optional(),
  polishedStory: z.string().optional(),
})

const bookSchema = z.object({
  title: z.string().trim().min(1, 'title 是必填字段').max(50, 'title 最多 50 个字符'),
  ownerName: z.string().trim().min(1, 'ownerName 是必填字段').max(30, 'ownerName 最多 30 个字符'),
  subtitle: z.string().optional(),
  theme: z.string().optional(),
  coverImageUrl: z.string().optional(),
  certificateText: z.string().optional(),
  pages: z.array(pageSchema).max(12, 'pages 最多 12 页').optional(),
})

const bookPatchSchema = bookSchema.omit({ ownerName: true, pages: true }).partial().extend({
  pages: z.array(z.object({
    id: z.string().min(1),
    chapterTitle: z.string().trim().min(1).max(50).optional(),
    story: z.string().trim().max(500).optional(),
  }).refine((page) => page.chapterTitle !== undefined || page.story !== undefined)).min(1).optional(),
})

const draftSchema = z.object({
  ownerName: z.string().trim().min(1, 'ownerName 是必填字段').max(30, 'ownerName 最多 30 个字符'),
  photos: z
    .array(
      z.object({
        imageUrl: z.string().min(1, 'photos 中的每一项都必须包含 imageUrl'),
        story: z.string().max(500, 'story 最多 500 个字符').optional(),
      })
    )
    .min(1, 'photos 必须是非空数组')
    .max(12, 'photos 最多 12 张'),
})

const storySchema = z.object({
  story: z.string().max(500, 'story 最多 500 个字符'),
  // 动笔时服务端上的文字：带上它就是条件写入，家人先存过会被拒绝
  base: z.string().max(500, 'base 最多 500 个字符').optional(),
})

const paginationSchema = z.object({
  page: z.coerce.number().int().catch(1).transform((value) => Math.max(1, value)),
  limit: z.coerce.number().int().catch(20).transform((value) => Math.min(50, Math.max(1, value))),
})

function respondInvalid(res, error) {
  const details = error.issues.map((issue) => {
    const path = issue.path.join('.')
    return path ? `${path}: ${issue.message}` : issue.message
  })
  return res.status(400).json({ success: false, error: '请求验证失败', details })
}

export function validateBook(req, res, next) {
  const result = bookSchema.safeParse(req.body)
  if (!result.success) return respondInvalid(res, result.error)
  req.body = result.data
  next()
}

export function validateBookPatch(req, res, next) {
  const result = bookPatchSchema.safeParse(req.body)
  if (!result.success) return respondInvalid(res, result.error)
  req.body = result.data
  next()
}

export function validateDraft(req, res, next) {
  const result = draftSchema.safeParse(req.body)
  if (!result.success) return respondInvalid(res, result.error)
  req.body = result.data
  next()
}

export function validateStory(req, res, next) {
  const result = storySchema.safeParse(req.body)
  if (!result.success) return respondInvalid(res, result.error)
  req.body = result.data
  next()
}

export function validatePagination(req, _res, next) {
  const { page, limit } = paginationSchema.parse({
    page: req.query.page,
    limit: req.query.limit,
  })
  req.pagination = { page, limit }
  next()
}
