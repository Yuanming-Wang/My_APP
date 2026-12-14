// 生成 PWA 图标：与站内视觉一致（墨色底、米白字、金色压边、陶土红短线）
// 用法：node scripts/generate-icons.mjs   （在 oldtime-web 目录下执行）
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const outDir = join(root, 'public', 'icons')
mkdirSync(outDir, { recursive: true })

const glyph = `
  <circle cx="256" cy="236" r="132" fill="none" stroke="#A8874C" stroke-width="6" opacity="0.75"/>
  <text x="256" y="294" text-anchor="middle" font-family="'Noto Serif SC','Source Han Serif SC','Songti SC',serif" font-size="176" font-weight="700" fill="#F7F3EA">旧</text>
  <line x1="196" y1="352" x2="316" y2="352" stroke="#B55436" stroke-width="6" stroke-linecap="round"/>
  <text x="256" y="412" text-anchor="middle" font-family="'Noto Sans SC','PingFang SC','Microsoft YaHei',sans-serif" font-size="40" fill="#F7F3EA" opacity="0.85">旧时光</text>
`

const rounded = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="#2B241B"/>
  ${glyph}
</svg>`

// maskable：满铺底色，主体收进 80% 安全区
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#2B241B"/>
  <g transform="translate(51.2 51.2) scale(0.8)">
    ${glyph}
  </g>
</svg>`

const targets = [
  { name: 'icon-180.png', size: 180, svg: rounded },
  { name: 'icon-192.png', size: 192, svg: rounded },
  { name: 'icon-512.png', size: 512, svg: rounded },
  { name: 'icon-maskable-512.png', size: 512, svg: maskable },
]

for (const target of targets) {
  await sharp(Buffer.from(target.svg))
    .resize(target.size, target.size)
    .png({ compressionLevel: 9 })
    .toFile(join(outDir, target.name))
  console.log('generated', target.name)
}
