/**
 * 构建期性能预算门禁：gzip 后的 JS 体积超过阈值就让构建失败。
 * 起因：批 2.4 发现 framer-motion 悄悄挤进首屏必经路径（+40KB gz），当时没有任何自动化防线。
 * 阈值 = 2026-12-14 基线（index 43 / vendor 57 / 全部 138）上浮约 15%，给正常迭代留余量。
 * 批 4.19（内页视觉统一：统一页头、步骤条、入场动效）让全部 JS 合计到 160.1KB，确认收益后把 total 上调到 168；
 * 首屏必经（entry + vendor + runtime）没有变化，仍是 104.5KB / 115KB。
 */
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIR = 'dist-sites/assets'
const BUDGETS = {
  entry: 50, // index-*.js（入口业务代码）
  vendor: 65, // vendor-*.js（react 等三方）
  runtime: 5, // rolldown-runtime-*.js
  initial: 115, // 首屏必经（entry + vendor + runtime）
  lazyMax: 15, // 单个按需加载块上限
  total: 168, // 全部 JS 合计
}

if (!existsSync(DIR)) {
  console.error(`[budgets] 找不到 ${DIR}，请先运行 npm run build:sites`)
  process.exit(1)
}

const files = readdirSync(DIR).filter((name) => name.endsWith('.js'))
const rows = files.map((name) => {
  const bytes = gzipSync(readFileSync(join(DIR, name)), { level: 9 }).length
  return { name, kb: bytes / 1024 }
})

const sum = (list) => list.reduce((total, row) => total + row.kb, 0)
const pick = (pattern) => rows.filter((row) => pattern.test(row.name))
const entry = pick(/^index-.*\.js$/)
const vendor = pick(/^vendor-.*\.js$/)
const runtime = pick(/^rolldown-runtime-.*\.js$/)
const lazy = rows.filter((row) => ![...entry, ...vendor, ...runtime].includes(row))
const initial = sum([...entry, ...vendor, ...runtime])
const total = sum(rows)
const lazyMax = lazy.length ? Math.max(...lazy.map((row) => row.kb)) : 0

if (!entry.length || !vendor.length) {
  console.error('[budgets] 产物结构异常：缺少入口或 vendor 块')
  process.exit(1)
}

const checks = [
  ['入口 index', sum(entry), BUDGETS.entry],
  ['vendor', sum(vendor), BUDGETS.vendor],
  ['runtime', sum(runtime), BUDGETS.runtime],
  ['首屏合计', initial, BUDGETS.initial],
  ['最大惰性块', lazyMax, BUDGETS.lazyMax],
  ['全部 JS 合计', total, BUDGETS.total],
]

let failed = false
console.log('[budgets] 性能预算（gzip）')
for (const [label, value, limit] of checks) {
  const ok = value <= limit
  if (!ok) failed = true
  console.log(`  ${ok ? '✓' : '✗'} ${label}: ${value.toFixed(1)}KB / ${limit}KB`)
}

if (failed) {
  console.error('\n[budgets] 超出预算。若属有意增长，确认收益后同步上调 scripts/check-budgets.mjs 中的阈值；否则检查是否新增了体积过大的依赖或 manualChunks 配置。')
  process.exit(1)
}
console.log('[budgets] 通过')
