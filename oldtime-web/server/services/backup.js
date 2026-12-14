import Database from 'better-sqlite3'
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'fs'
import { join } from 'path'

const TABLES = ['books', 'pages', 'drafts', 'draft_photos', 'assets']
const BACKUP_NAME = /^oldtime-.*\.db$/

export function verifyBackup(file) {
  if (!existsSync(file)) throw new Error(`备份文件不存在：${file}`)
  const copy = new Database(file)
  try {
    const integrity = copy.pragma('integrity_check', { simple: true })
    if (integrity !== 'ok') throw new Error(`备份文件校验失败：${integrity}`)
    const counts = Object.fromEntries(
      TABLES.map((table) => [table, copy.prepare(`SELECT COUNT(*) AS total FROM ${table}`).get().total]),
    )
    return { integrity, counts }
  } finally {
    copy.close()
  }
}

function listBackups(dir) {
  if (!existsSync(dir)) return []
  // 文件名带 ISO 时间戳，按名字倒序即最新的在前，不受文件系统时间精度影响
  return readdirSync(dir)
    .filter((name) => BACKUP_NAME.test(name))
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((name) => join(dir, name))
}

function stamp(now) {
  return now.toISOString().replace(/[:.]/g, '-')
}

/** 在线备份（不阻塞写入），备份后立刻校验，再按保留份数清掉最旧的。 */
export async function createBackup(db, { dir, keep = 14, now = new Date() }) {
  if (!Number.isInteger(keep) || keep < 1) throw new Error('keep 必须是正整数')
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `oldtime-${stamp(now)}.db`)
  await db.backup(file)
  const { counts } = verifyBackup(file)
  const pruned = listBackups(dir).slice(keep)
  for (const stale of pruned) rmSync(stale)
  return { file, counts, pruned }
}

/**
 * 恢复前先把现库（含 -wal/-shm）整份挪到 backups/pre-restore-*，恢复错了可以原样放回。
 * 服务还在跑时 Windows 会锁住数据库文件，删除会失败——这正是要的：宁可报错也不覆盖正在写的库。
 */
export function restoreBackup({ source, target, dir, now = new Date() }) {
  const { counts } = verifyBackup(source)
  const aside = join(dir, `pre-restore-${stamp(now)}`)
  const sidecars = ['', '-wal', '-shm'].map((suffix) => `${target}${suffix}`)
  const existing = sidecars.filter((file) => existsSync(file))

  mkdirSync(dir, { recursive: true })
  if (existing.length > 0) {
    mkdirSync(aside, { recursive: true })
    for (const file of existing) copyFileSync(file, join(aside, file.split(/[\\/]/).pop()))
  }

  for (const file of existing) rmSync(file)
  copyFileSync(source, target)

  return { source, target, counts, savedAs: existing.length > 0 ? aside : null }
}
