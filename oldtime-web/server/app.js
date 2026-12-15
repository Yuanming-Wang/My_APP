import express from 'express'
import cors from 'cors'
import multer from 'multer'
import { randomUUID } from 'crypto'
import { join, dirname, sep } from 'path'
import { fileURLToPath } from 'url'
import { existsSync } from 'fs'
import booksRouter from './routes/books.js'
import uploadRouter from './routes/upload.js'
import draftsRouter from './routes/drafts.js'
import authRouter from './routes/auth.js'
import db from './db.js'
import { renderShareCard } from './services/share-card.js'
import { ownerContext } from './middleware/owner.js'
import { securityHeaders } from './middleware/security.js'
import { rateLimit } from './middleware/rate-limit.js'
import { uploadsDir } from './lib/paths.js'
import { logger, redactPath } from './lib/logger.js'
import { openapi } from './openapi.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const isProd = process.env.NODE_ENV === 'production'

export function createApp() {
  const app = express()

  app.disable('x-powered-by')
  // 直连部署时不能信任 X-Forwarded-For，否则伪造一个头就能轮换 IP 绕过限流；
  // 前面真的放了反向代理再设 TRUST_PROXY=1
  app.set('trust proxy', process.env.TRUST_PROXY === '1' ? 1 : false)

  const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map((item) => item.trim())
    : ['https://oldtime.app']

  app.use(securityHeaders({ enableCsp: isProd }))

  app.use(cors({
    origin: isProd ? corsOrigins : true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID', 'X-Owner-Id', 'X-Session-Token'],
    exposedHeaders: ['X-Request-Id', 'X-Total-Count', 'X-Page-Count'],
    maxAge: 86400,
    credentials: true,
  }))

  // 上传走 multipart，JSON 只承载书页与故事，1MB 足够
  app.use(express.json({ limit: '1mb' }))
  app.use(express.urlencoded({ extended: true, limit: '1mb' }))

  app.use((req, res, next) => {
    const incoming = req.get('x-request-id')
    const requestId = /^[A-Za-z0-9_-]{8,64}$/.test(incoming || '') ? incoming : randomUUID()
    req.id = requestId
    res.setHeader('X-Request-Id', requestId)

    // 进入子路由后 req.path 会变成相对挂载点的路径，这里先记下完整路径（不带查询串）
    const path = redactPath(req.originalUrl.split('?')[0])
    const start = process.hrtime.bigint()
    res.on('finish', () => {
      const durationMs = Math.round(Number(process.hrtime.bigint() - start) / 1e6)
      const status = res.statusCode
      const level = path === '/api/health' ? 'debug' : status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info'
      logger[level]('request', { requestId, method: req.method, path, status, durationMs })
    })
    next()
  })

  app.use('/uploads', express.static(uploadsDir, { maxAge: '30d', etag: true }))

  const distDir = existsSync(join(__dirname, 'dist'))
    ? join(__dirname, 'dist')
    : join(__dirname, '..', 'dist')

  app.use(express.static(distDir, {
    setHeaders(res, filePath) {
      if (filePath.includes(`${sep}assets${sep}`)) {
        // 构建产物带内容哈希，可以长期缓存
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      } else if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-cache')
      } else {
        res.setHeader('Cache-Control', 'public, max-age=3600')
      }
    },
  }))

  app.use('/api', rateLimit({ max: 300 }))
  app.use('/api/upload', rateLimit({ max: 60, message: '上传过于频繁，请稍后再试。' }))
  app.use('/api', ownerContext)

  // 账号接口单独限流：登录、注册、找回都要跑一遍 60 万次哈希，不能让人拿它当算力用。
  // 只限这四个要验密码的接口。/me 和 /logout 只是读会话，不跑哈希，也不该占用这 30 次额度：
  // 一家人共用一个 Wi-Fi 时每翻一页就读一次 /me，30 次很快用光，之后整个账号页会被判成「尝试太多」（批 4.29 实测撞到 429）。
  const authAttemptLimit = rateLimit({ windowMs: 15 * 60_000, max: 30, message: '尝试次数太多，请 15 分钟后再试。' })
  app.use(['/api/auth/login', '/api/auth/register', '/api/auth/password', '/api/auth/recover'], authAttemptLimit)
  app.use('/api/auth', authRouter)
  app.use('/api/books', booksRouter)
  app.use('/api/upload', uploadRouter)
  app.use('/api/drafts', draftsRouter)

  // 分享卡片页：真实路径，微信等爬虫能读到书名和封面；不需要 owner
  app.get('/api/s/:slug', (req, res) => {
    const { status, html } = renderShareCard(db, req.params.slug, `${req.protocol}://${req.get('host')}`)
    res.status(status).set('Cache-Control', 'public, max-age=60').type('html').send(html)
  })

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
      memory: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    })
  })

  app.get('/api/openapi.json', (_req, res) => {
    res.json(openapi)
  })

  app.get('/api', (_req, res) => {
    res.json({
      name: 'OldTime API',
      version: '4.0.0',
      endpoints: {
        'POST /api/auth/register': '注册账号，本机匿名书架归到账号，返回一次性恢复码',
        'POST /api/auth/login': '登录，本机匿名书架归到账号',
        'POST /api/auth/logout': '退出登录',
        'GET /api/auth/me': '当前登录的账号（未登录为 null）',
        'POST /api/auth/password': '修改密码（需登录）',
        'POST /api/auth/recover': '用恢复码重设密码，返回新的恢复码',
        'GET /api/books': '获取当前 owner 的书籍列表 (?page=1&limit=20)',
        'GET /api/books/trash': '获取当前 owner 的回收站书籍列表',
        'GET /api/books/:id': '获取当前 owner 的单本书籍',
        'GET /api/books/slug/:slug': '按分享 token 获取书籍',
        'GET /api/s/:slug': '分享卡片页（HTML）：带书名、封面和篇数，微信等爬虫能读到；真人打开会跳到阅读器',
        'POST /api/books': '创建新书',
        'PATCH /api/books/:id': '更新书籍',
        'DELETE /api/books/:id': '软删除书籍（移入回收站，30 天后由维护脚本彻底清理）',
        'POST /api/books/:id/restore': '从回收站恢复书籍',
        'POST /api/upload': '上传图片',
        'POST /api/upload/batch': '批量上传图片',
        'POST /api/upload/video': '上传视频',
        'POST /api/upload/audio': '上传录音',
        'POST /api/drafts': '创建协作草稿',
        'GET /api/drafts/:id': '按草稿 ID 获取协作草稿',
        'PUT /api/drafts/:id/photos/:photoId': '更新草稿故事',
        'POST /api/drafts/:id/complete': '完成草稿生成书籍',
        'DELETE /api/drafts/:id': '删除草稿并清理未绑定资产',
        'GET /api/health': '健康检查',
        'GET /api/openapi.json': 'OpenAPI 契约',
      },
    })
  })

  app.use('/api/{*path}', (_req, res) => {
    res.status(404).json({ success: false, error: '接口不存在' })
  })

  app.get('/{*path}', (_req, res) => {
    res.sendFile(join(distDir, 'index.html'))
  })

  app.use((err, req, res, _next) => {
    let status = err.status || err.statusCode || 500
    let message = err.message

    if (err instanceof multer.MulterError) {
      status = 400
      message = err.code === 'LIMIT_FILE_SIZE' ? '文件太大，请压缩或裁剪后重试。' : '文件上传失败，请重试。'
    } else if (err.type === 'entity.too.large') {
      status = 413
      message = '请求内容太大，请减少后重试。'
    } else if (status >= 500) {
      message = isProd ? '服务器繁忙，请稍后再试。' : err.message
    }

    logger[status >= 500 ? 'error' : 'warn']('request_failed', {
      requestId: req.id,
      status,
      reason: err.message,
      ...(status >= 500 ? { stack: err.stack } : {}),
    })
    res.status(status).json({ success: false, error: message, requestId: req.id })
  })

  return app
}
