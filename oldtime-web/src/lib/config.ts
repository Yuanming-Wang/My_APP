/* ═══════════════════════════════════════════════════════════════
   运行时配置 — 后端形态、API 基址、匿名 owner 身份
   本地开发走 Express（/api），Qoder Sites 走 Edge Function（/functions/v1/app/api）
   ═══════════════════════════════════════════════════════════════ */

const env = import.meta.env

export const BACKEND: 'server' | 'sites' = env.VITE_BACKEND === 'sites' ? 'sites' : 'server'
export const IS_SITES = BACKEND === 'sites'

/** API 基址。Sites 形态必须走网关的逻辑函数路径，不能用 /api（静态托管不转发）。 */
export const API_BASE =
  (typeof env.VITE_API_BASE === 'string' && env.VITE_API_BASE.trim()) ||
  (IS_SITES ? '/functions/v1/app/api' : '/api')

export const REQUEST_TIMEOUT_MS = 20_000
export const UPLOAD_TIMEOUT_MS = 120_000

const OWNER_KEY = 'oldtime-owner-id'
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

let cachedOwnerId = ''

function randomUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = new Uint8Array(16)
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * 匿名 owner 身份：存在 localStorage，随每个请求用 X-Owner-Id 发送。
 * 服务端仍兼容 cookie，但显式头能保证 Sites（无 cookie 依赖）下书架不丢。
 */
export function getOwnerId(): string {
  if (cachedOwnerId) return cachedOwnerId
  try {
    const stored = localStorage.getItem(OWNER_KEY)
    if (stored && UUID_RE.test(stored)) {
      cachedOwnerId = stored
      return stored
    }
    const created = randomUuid()
    localStorage.setItem(OWNER_KEY, created)
    cachedOwnerId = created
    return created
  } catch {
    // 隐私模式等场景：退化为本次会话内的固定身份
    if (!cachedOwnerId) cachedOwnerId = randomUuid()
    return cachedOwnerId
  }
}
