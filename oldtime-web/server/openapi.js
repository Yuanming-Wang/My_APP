import { v4 as uuid } from 'uuid'

const errorSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean' },
    error: { type: 'string' },
    requestId: { type: 'string', description: '与响应头 X-Request-Id 一致，反馈问题时报这个编号' },
  },
}

const pageSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    pageIndex: { type: 'integer' },
    mediaUrl: { type: 'string' },
    mediaType: { type: 'string', enum: ['image', 'video'] },
    thumbnailUrl: { type: 'string' },
    audioUrl: { type: 'string' },
    rawStory: { type: 'string' },
    chapterTitle: { type: 'string' },
    polishedStory: { type: 'string' },
  },
}

const bookSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    archiveNo: { type: 'string' },
    ownerName: { type: 'string' },
    title: { type: 'string' },
    subtitle: { type: 'string' },
    theme: { type: 'string' },
    coverImageUrl: { type: 'string' },
    certificateText: { type: 'string' },
    shareSlug: { type: 'string' },
    shareToken: { type: 'string' },
    createdAt: { type: 'string' },
    pages: { type: 'array', items: pageSchema },
  },
}

const bookPatchSchema = {
  type: 'object',
  properties: {
    title: { type: 'string', minLength: 1, maxLength: 50 },
    subtitle: { type: 'string' },
    theme: { type: 'string' },
    coverImageUrl: { type: 'string', description: '本册现有内页的照片或视频封面 URL' },
    certificateText: { type: 'string' },
    pages: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        required: ['id'],
        anyOf: [{ required: ['chapterTitle'] }, { required: ['story'] }],
        properties: {
          id: { type: 'string', minLength: 1 },
          chapterTitle: { type: 'string', minLength: 1, maxLength: 50 },
          story: { type: 'string', maxLength: 500 },
        },
      },
    },
  },
}

const draftSchema = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    ownerName: { type: 'string' },
    status: { type: 'string', enum: ['pending', 'completed', 'expired'] },
    expiresAt: { type: 'string' },
    photos: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          imageUrl: { type: 'string' },
          story: { type: 'string' },
        },
      },
    },
  },
}

export const openapi = {
  openapi: '3.1.0',
  info: {
    title: 'OldTime API',
    version: '4.0.0',
    description: '旧时光数字纪念册 API。书籍按 owner 隔离，分享使用随机 token，删除为软删除。',
  },
  servers: [{ url: '/api' }],
  paths: {
    '/health': {
      get: { summary: '健康检查', responses: { 200: { description: 'OK' } } },
    },
    '/auth/register': {
      post: {
        summary: '注册账号；本机匿名身份下的书、草稿、照片录音归到这个账号',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['account', 'password'],
                properties: {
                  account: { type: 'string', description: '中国大陆手机号或邮箱，统一小写' },
                  password: { type: 'string', minLength: 8, maxLength: 64 },
                  displayName: { type: 'string', maxLength: 20 },
                },
              },
            },
          },
        },
        responses: {
          201: { description: '注册成功，返回会话令牌和一次性恢复码' },
          400: { description: '账号或密码格式不对' },
          409: { description: '账号已注册' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: '登录；本机匿名身份下的书、草稿、照片录音归到这个账号',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['account', 'password'],
                properties: { account: { type: 'string' }, password: { type: 'string' } },
              },
            },
          },
        },
        responses: {
          200: { description: '登录成功，返回会话令牌' },
          401: { description: '账号或密码不正确' },
          429: { description: '连续 5 次密码错，锁定 15 分钟' },
        },
      },
    },
    '/auth/logout': {
      post: { summary: '退出登录；书架回到本机匿名身份', responses: { 200: { description: '已退出' } } },
    },
    '/auth/me': {
      get: { summary: '当前登录的账号', responses: { 200: { description: '账号信息；未登录时 user 为 null' } } },
    },
    '/auth/password': {
      post: {
        summary: '修改密码（需登录）；其他设备的会话全部失效',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['currentPassword', 'newPassword'],
                properties: { currentPassword: { type: 'string' }, newPassword: { type: 'string', minLength: 8, maxLength: 64 } },
              },
            },
          },
        },
        responses: { 200: { description: '修改成功，返回新的会话令牌' }, 401: { description: '未登录或当前密码不正确' } },
      },
    },
    '/auth/recover': {
      post: {
        summary: '用一次性恢复码重设密码；返回一张新的恢复码',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['account', 'recoveryCode', 'newPassword'],
                properties: {
                  account: { type: 'string' },
                  recoveryCode: { type: 'string', description: '16 位，分四组' },
                  newPassword: { type: 'string', minLength: 8, maxLength: 64 },
                },
              },
            },
          },
        },
        responses: { 200: { description: '重设成功' }, 401: { description: '账号或恢复码不正确' } },
      },
    },
    '/books': {
      get: {
        summary: '获取当前 owner 的书籍列表',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
        ],
        responses: { 200: { description: '书籍列表' } },
      },
      post: {
        summary: '创建书籍',
        requestBody: { required: true, content: { 'application/json': { schema: bookSchema } } },
        responses: { 201: { description: '创建成功' }, 400: { description: '参数错误' } },
      },
    },
    '/books/{id}': {
      get: { summary: '获取单本书籍', responses: { 200: { description: 'OK' }, 404: { description: '不存在' } } },
      patch: {
        summary: '更新书籍封面或内页文字',
        requestBody: { required: true, content: { 'application/json': { schema: bookPatchSchema } } },
        responses: { 200: { description: '更新成功' }, 400: { description: '参数错误' }, 404: { description: '不存在' } },
      },
      delete: { summary: '软删除书籍（移入回收站）', responses: { 200: { description: '删除成功' }, 404: { description: '不存在' } } },
    },
    '/books/trash': {
      get: {
        summary: '获取当前 owner 的回收站书籍',
        parameters: [
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 50 } },
        ],
        responses: { 200: { description: '回收站书籍列表（不包含内页）' } },
      },
    },
    '/books/{id}/restore': {
      post: { summary: '把书籍恢复到当前 owner 的书架', responses: { 200: { description: '恢复成功' }, 404: { description: '不存在' } } },
    },
    '/books/slug/{slug}': {
      get: { summary: '按分享 token 获取书籍', responses: { 200: { description: 'OK' }, 404: { description: '链接失效' } } },
    },
    '/s/{slug}': {
      get: {
        summary: '分享卡片页（HTML）：带书名、封面和篇数，微信等爬虫能读到；真人打开会跳到阅读器',
        parameters: [
          { name: 'slug', in: 'path', required: true, schema: { type: 'string', pattern: '^[A-Za-z0-9_-]{8,64}$' } },
        ],
        responses: {
          200: { description: '卡片页 HTML', content: { 'text/html': { schema: { type: 'string' } } } },
          404: { description: '链接失效（同样是 HTML 页面）' },
        },
      },
    },
    '/upload': {
      post: {
        summary: '上传图片',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: { type: 'object', properties: { image: { type: 'string', format: 'binary' } } },
            },
          },
        },
        responses: { 200: { description: '上传成功' } },
      },
    },
    '/upload/batch': {
      post: {
        summary: '批量上传图片',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { images: { type: 'array', items: { type: 'string', format: 'binary' } } },
              },
            },
          },
        },
        responses: { 200: { description: '上传成功' } },
      },
    },
    '/upload/video': {
      post: { summary: '上传视频', responses: { 200: { description: '上传成功' } } },
    },
    '/upload/audio': {
      post: { summary: '上传录音', responses: { 200: { description: '上传成功' } } },
    },
    '/drafts': {
      post: {
        summary: '创建协作草稿',
        requestBody: { required: true, content: { 'application/json': { schema: draftSchema } } },
        responses: { 201: { description: '创建成功' }, 400: { description: '参数错误' } },
      },
    },
    '/drafts/{id}': {
      get: { summary: '按草稿 ID 获取草稿', responses: { 200: { description: 'OK' }, 410: { description: '草稿已过期' } } },
      delete: { summary: '删除草稿', responses: { 200: { description: '删除成功' } } },
    },
    '/drafts/{id}/photos/{photoId}': {
      put: {
        summary: '更新草稿照片故事',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['story'],
                properties: {
                  story: { type: 'string', maxLength: 500 },
                  base: {
                    type: 'string',
                    maxLength: 500,
                    description: '动笔时服务端上的文字。带上它即为条件写入：服务端文字已不是 base 时返回 409，不会覆盖。',
                  },
                },
              },
            },
          },
        },
        responses: {
          200: { description: '更新成功' },
          400: { description: '参数错误' },
          409: { description: '状态不允许，或基准已过期（家人先改过）' },
          410: { description: '草稿已过期' },
        },
      },
    },
    '/drafts/{id}/complete': {
      post: { summary: '完成草稿并生成书籍', responses: { 200: { description: '生成成功' }, 409: { description: '状态不允许' } } },
    },
  },
  components: {
    schemas: {
      Error: errorSchema,
      Book: bookSchema,
      Page: pageSchema,
      Draft: draftSchema,
      OwnerHeader: {
        type: 'string',
        format: 'uuid',
        description: '可选，用于测试或非浏览器客户端；浏览器使用 oldtime_owner cookie。',
        example: uuid(),
      },
    },
  },
}
