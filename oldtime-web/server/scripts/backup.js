import db from '../db.js'
import { backupsDir } from '../lib/paths.js'
import { createBackup } from '../services/backup.js'

function readNumberArg(name, fallback) {
  const arg = process.argv.find((item) => item.startsWith(`--${name}=`))
  const value = Number(arg ? arg.split('=')[1] : fallback)
  return value
}

const keep = readNumberArg('keep', 14)

try {
  const { file, counts, pruned } = await createBackup(db, { dir: backupsDir, keep })
  console.log(`备份完成：${file}`)
  console.log(`校验通过，books ${counts.books} / pages ${counts.pages} / drafts ${counts.drafts} / assets ${counts.assets}`)
  if (pruned.length > 0) console.log(`已清掉 ${pruned.length} 份超出保留份数（${keep}）的旧备份`)
} catch (err) {
  console.error(`备份失败：${err.message}`)
  process.exitCode = 1
} finally {
  db.close()
}
