import { existsSync, unlinkSync } from 'fs'
import { join, normalize, sep } from 'path'
import { uploadsDir } from '../lib/paths.js'

export function registerAsset(db, ownerId, asset) {
  db.prepare(`
    INSERT OR IGNORE INTO assets (id, owner_id, kind, url, thumbnail_url, mime_type, size, original_name)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    asset.id,
    ownerId || null,
    asset.kind,
    asset.url,
    asset.thumbnailUrl || null,
    asset.mimeType || null,
    asset.size || null,
    asset.originalName || null
  )
}

// 只绑定 owner 自己的资产：别人分享页里的照片地址不能拿来建书再删掉原件
export function attachAssetsToBook(db, bookId, urls, ownerId) {
  const unique = [...new Set(urls.filter(Boolean))]
  if (!ownerId || unique.length === 0) return
  const placeholders = unique.map(() => '?').join(', ')
  db.prepare(`UPDATE assets SET book_id = ? WHERE owner_id = ? AND url IN (${placeholders})`).run(bookId, ownerId, ...unique)
}

export function deleteAssetsForBook(db, bookId) {
  const rows = db.prepare('SELECT * FROM assets WHERE book_id = ?').all(bookId)
  db.prepare('DELETE FROM assets WHERE book_id = ?').run(bookId)
  return rows
}

// 未绑定、属于 owner 自己、且没有被任何草稿或书页引用的资产才删：
// 同一张照片被两份草稿引用时，删一份不能毁掉另一份
const UNBOUND_IN_USE = `
  book_id IS NULL AND owner_id = ?
  AND url NOT IN (SELECT image_url FROM draft_photos)
  AND url NOT IN (SELECT image_url FROM pages)
`

export function deleteUnboundAssetsByUrls(db, urls, ownerId) {
  const unique = [...new Set(urls.filter(Boolean))]
  if (!ownerId || unique.length === 0) return []
  const placeholders = unique.map(() => '?').join(', ')
  const condition = `${UNBOUND_IN_USE} AND url IN (${placeholders})`
  const rows = db.prepare(`SELECT * FROM assets WHERE ${condition}`).all(ownerId, ...unique)
  if (rows.length > 0) {
    db.prepare(`DELETE FROM assets WHERE ${condition}`).run(ownerId, ...unique)
  }
  return rows
}

export function cleanupOrphanAssets(db, { olderThanDays = 7 } = {}) {
  // 草稿自创建起 7 天有效，照片可能比草稿更早传上来——仍被草稿或书页引用的一律不清理
  const rows = db.prepare(`
    SELECT * FROM assets
    WHERE book_id IS NULL
      AND created_at < datetime('now', ?)
      AND url NOT IN (SELECT image_url FROM draft_photos)
      AND url NOT IN (SELECT image_url FROM pages)
  `).all(`-${olderThanDays} days`)

  if (rows.length > 0) {
    const placeholders = rows.map(() => '?').join(', ')
    db.prepare(`DELETE FROM assets WHERE id IN (${placeholders})`).run(...rows.map((row) => row.id))
  }

  return rows
}

export function assetFilePath(url) {
  if (!url || !url.startsWith('/uploads/')) return null
  const root = normalize(uploadsDir)
  const full = normalize(join(root, url.slice('/uploads/'.length)))
  if (full !== root && !full.startsWith(root + sep)) return null
  return full
}

export function deleteAssetFiles(rows) {
  const files = new Set()
  for (const row of rows) {
    for (const url of [row.url, row.thumbnail_url]) {
      const filePath = assetFilePath(url)
      if (filePath) files.add(filePath)
    }
  }
  for (const filePath of files) {
    if (existsSync(filePath)) {
      try {
        unlinkSync(filePath)
      } catch {
        continue
      }
    }
  }
}
