import { resolve } from 'path'
import { backupsDir, databasePath } from '../lib/paths.js'
import { restoreBackup } from '../services/backup.js'

const source = process.argv[2]
const confirmed = process.argv.includes('--yes')

if (!source || source.startsWith('--')) {
  console.error('用法：npm run db:restore -- <备份文件> --yes')
  process.exit(1)
}
if (!confirmed) {
  console.error('恢复会覆盖当前数据库。确认无误后加上 --yes 再执行。')
  process.exit(1)
}

try {
  const result = restoreBackup({ source: resolve(source), target: databasePath, dir: backupsDir })
  console.log(`已恢复到：${result.target}`)
  console.log(`备份内容：books ${result.counts.books} / pages ${result.counts.pages} / drafts ${result.counts.drafts} / assets ${result.counts.assets}`)
  console.log(result.savedAs ? `恢复前的数据库已另存到：${result.savedAs}` : '恢复前没有现存的数据库文件')
} catch (err) {
  console.error(`恢复失败：${err.message}`)
  console.error('如果服务还在运行，请先停掉服务再恢复。')
  process.exit(1)
}
