import { Router } from 'express'
import multer from 'multer'
import sharp from 'sharp'
import { v4 as uuid } from 'uuid'
import { join, extname } from 'path'
import { closeSync, mkdirSync, openSync, readSync, unlinkSync, writeFileSync } from 'fs'
import db from '../db.js'
import { uploadsDir } from '../lib/paths.js'
import { registerAsset } from '../services/assets.js'

const thumbsDir = join(uploadsDir, 'thumbs')
const videosDir = join(uploadsDir, 'videos')
const audiosDir = join(uploadsDir, 'audios')

for (const dir of [uploadsDir, thumbsDir, videosDir, audiosDir]) {
  mkdirSync(dir, { recursive: true })
}

// 匿名 owner 也能上传，必须有上限，否则磁盘会被写满
const OWNER_QUOTA_BYTES = Number(process.env.OWNER_STORAGE_MAX_BYTES || 2 * 1024 ** 3)
const GLOBAL_QUOTA_BYTES = Number(process.env.STORAGE_MAX_BYTES || 20 * 1024 ** 3)

// 扩展名白名单：上传目录是同源静态服务，任意扩展名等于把 .html/.js 放进自家站点
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.3gp'])
const AUDIO_EXTENSIONS = new Set(['.webm', '.m4a', '.mp3', '.wav', '.ogg', '.aac', '.mp4'])

// 扩展名 → 期望的文件头签名；内容对不上就拒收（改扩展名、伪造 MIME 都过不去）
const SIGNATURES = {
  '.mp4': 'mp4',
  '.mov': 'mp4',
  '.m4v': 'mp4',
  '.3gp': 'mp4',
  '.m4a': 'mp4',
  '.webm': 'webm',
  '.mkv': 'webm',
  '.avi': 'avi',
  '.mp3': 'mp3',
  '.aac': 'mp3',
  '.wav': 'wav',
  '.ogg': 'ogg',
}
const QUICKTIME_ATOMS = new Set(['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip', 'pnot'])

const badRequest = (message) => Object.assign(new Error(message), { status: 400 })
const tooLarge = (message) => Object.assign(new Error(message), { status: 413 })

function removeFile(path) {
  try {
    unlinkSync(path)
  } catch {
    // 文件不存在或被占用：不影响本次拒绝，残留由维护脚本清理
  }
}

function overQuota(ownerId, incomingBytes) {
  if (!Number.isFinite(incomingBytes) || incomingBytes <= 0) return false
  const owner = db.prepare('SELECT COALESCE(SUM(size), 0) AS total FROM assets WHERE owner_id = ?').get(ownerId).total
  if (owner + incomingBytes > OWNER_QUOTA_BYTES) return true
  const global = db.prepare('SELECT COALESCE(SUM(size), 0) AS total FROM assets').get().total
  return global + incomingBytes > GLOBAL_QUOTA_BYTES
}

function detectSignature(head) {
  if (head.length < 12) return null
  if (QUICKTIME_ATOMS.has(head.toString('latin1', 4, 8))) return 'mp4'
  if (head.toString('latin1', 0, 4) === 'OggS') return 'ogg'
  if (head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3) return 'webm'
  if (head.toString('latin1', 0, 4) === 'RIFF') {
    const type = head.toString('latin1', 8, 12)
    if (type === 'WAVE') return 'wav'
    if (type === 'AVI ') return 'avi'
  }
  if (head.toString('latin1', 0, 3) === 'ID3') return 'mp3'
  if (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) return 'mp3'
  return null
}

function verifyMediaContent(file, label) {
  const expected = SIGNATURES[extname(file.filename).toLowerCase()]
  const head = Buffer.alloc(16)
  const fd = openSync(file.path, 'r')
  let bytes = 0
  try {
    bytes = readSync(fd, head, 0, head.length, 0)
  } finally {
    closeSync(fd)
  }
  if (!expected || detectSignature(head.subarray(0, bytes)) !== expected) {
    throw badRequest(`这个文件不是有效的${label}，请换一个文件试试。`)
  }
}

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (allowed.includes(file.mimetype)) return cb(null, true)
    cb(badRequest('只能上传图片文件。'))
  },
})

const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, videosDir),
    filename: (_req, file, cb) => {
      const id = uuid()
      file.assetId = id
      const ext = extname(file.originalname).toLowerCase()
      cb(null, `${id}${VIDEO_EXTENSIONS.has(ext) ? ext : '.mp4'}`)
    },
  }),
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = extname(file.originalname).toLowerCase()
    if (!file.mimetype.startsWith('video/') || !VIDEO_EXTENSIONS.has(ext)) {
      return cb(badRequest('只能上传视频文件（MP4、MOV、WebM 等格式）。'))
    }
    if (overQuota(req.ownerId, Number(req.headers['content-length']))) {
      return cb(tooLarge('存储空间不足，请稍后再试。'))
    }
    cb(null, true)
  },
})

const audioUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, audiosDir),
    filename: (_req, file, cb) => {
      const id = uuid()
      file.assetId = id
      const ext = extname(file.originalname).toLowerCase()
      cb(null, `${id}${AUDIO_EXTENSIONS.has(ext) ? ext : '.webm'}`)
    },
  }),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = extname(file.originalname).toLowerCase()
    if (!file.mimetype.startsWith('audio/') || !AUDIO_EXTENSIONS.has(ext)) {
      return cb(badRequest('只能上传录音文件（WebM、M4A、MP3 等格式）。'))
    }
    if (overQuota(req.ownerId, Number(req.headers['content-length']))) {
      return cb(tooLarge('存储空间不足，请稍后再试。'))
    }
    cb(null, true)
  },
})

/** 主图压缩到 2000px 内，另存一张 400px 封面缩略图 */
async function processImage(buffer) {
  try {
    const processed = await sharp(buffer)
      .rotate()
      .resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 85, progressive: true })
      .toBuffer()
    const thumb = await sharp(buffer)
      .rotate()
      .resize(400, 400, { fit: 'cover' })
      .webp({ quality: 75 })
      .toBuffer()
    return { processed, thumb }
  } catch {
    throw badRequest('这张图片无法处理，请换一张照片试试。')
  }
}

function saveImage(buffer, originalName, ownerId) {
  if (overQuota(ownerId, buffer.processed.length)) throw tooLarge('存储空间不足，请稍后再试。')

  const id = uuid()
  const filename = `${id}.jpg`
  const thumbFilename = `${id}_thumb.webp`
  const url = `/uploads/${filename}`
  const thumbnailUrl = `/uploads/thumbs/${thumbFilename}`
  const filePath = join(uploadsDir, filename)
  const thumbPath = join(thumbsDir, thumbFilename)
  writeFileSync(filePath, buffer.processed)
  writeFileSync(thumbPath, buffer.thumb)

  try {
    registerAsset(db, ownerId, {
      id,
      kind: 'image',
      url,
      thumbnailUrl,
      mimeType: 'image/jpeg',
      size: buffer.processed.length,
      originalName,
    })
  } catch (err) {
    // 登记失败就立刻删文件，否则留下永远不会被清理的孤儿
    removeFile(filePath)
    removeFile(thumbPath)
    throw err
  }

  return { id, url, thumbnail: thumbnailUrl, size: buffer.processed.length }
}

const router = Router()

router.post('/video', videoUpload.single('video'), (req, res, next) => {
  const file = req.file
  if (!file) return res.status(400).json({ success: false, error: '没有收到视频文件。' })

  const url = `/uploads/videos/${file.filename}`
  try {
    verifyMediaContent(file, '视频')
    if (overQuota(req.ownerId, file.size)) throw tooLarge('存储空间不足，请稍后再试。')
    registerAsset(db, req.ownerId, {
      id: file.assetId,
      kind: 'video',
      url,
      mimeType: file.mimetype,
      size: file.size,
      originalName: file.originalname,
    })
  } catch (err) {
    removeFile(file.path)
    return next(err)
  }

  res.json({ success: true, data: { id: file.assetId, url, size: file.size } })
})

router.post('/audio', audioUpload.single('audio'), (req, res, next) => {
  const file = req.file
  if (!file) return res.status(400).json({ success: false, error: '没有收到录音文件。' })

  const url = `/uploads/audios/${file.filename}`
  try {
    verifyMediaContent(file, '录音')
    if (overQuota(req.ownerId, file.size)) throw tooLarge('存储空间不足，请稍后再试。')
    registerAsset(db, req.ownerId, {
      id: file.assetId,
      kind: 'audio',
      url,
      mimeType: file.mimetype,
      size: file.size,
      originalName: file.originalname,
    })
  } catch (err) {
    removeFile(file.path)
    return next(err)
  }

  res.json({ success: true, data: { id: file.assetId, url, size: file.size } })
})

router.post('/', imageUpload.single('image'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, error: '没有收到图片文件。' })

    const processed = await processImage(req.file.buffer)
    res.json({ success: true, data: saveImage(processed, req.file.originalname, req.ownerId) })
  } catch (err) {
    next(err)
  }
})

router.post('/batch', imageUpload.array('images', 6), async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, error: '没有收到图片文件。' })
    }

    const results = []
    for (const file of req.files) {
      const processed = await processImage(file.buffer)
      results.push(saveImage(processed, file.originalname, req.ownerId))
    }

    res.json({ success: true, data: results })
  } catch (err) {
    next(err)
  }
})

export default router
