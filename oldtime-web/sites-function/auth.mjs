/* 旧时光 · 账号相关的纯函数（Qoder Sites Edge Function）
 *
 * 只用 Web Crypto，不碰数据库。账号规则（账号格式、密码长度、会话有效期、恢复码）
 * 和本地 Express 版（server/services/auth.js）保持一致；两边数据库不同，密码哈希格式各自独立。
 */

export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 64
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60
export const SESSION_COOKIE = 'oldtime_session'

const PBKDF2_ITERATIONS = 600_000
const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/
const PHONE_RE = /^1[3-9]\d{9}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** 手机号（中国大陆 11 位）或邮箱；统一小写。格式不对返回空串。 */
export function normalizeAccount(value) {
  const raw = String(value ?? '').trim().toLowerCase()
  if (PHONE_RE.test(raw)) return raw
  if (raw.length <= 64 && EMAIL_RE.test(raw)) return raw
  return ''
}

/** 密码不做 trim：前后空格是用户自己敲的。长度不合规返回空串。 */
export function checkPassword(value) {
  const password = typeof value === 'string' ? value : ''
  if (password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) return ''
  return password
}

function toBase64(bytes) {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

function fromBase64(value) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function safeEqual(left, right) {
  if (left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index += 1) diff |= left[index] ^ right[index]
  return diff === 0
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await derive(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`
}

export async function verifyPassword(password, stored) {
  const [scheme, iterations, salt, hash] = String(stored || '').split('$')
  if (scheme !== 'pbkdf2-sha256') return false
  const rounds = Number(iterations)
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 10_000_000) return false
  try {
    return safeEqual(await derive(password, fromBase64(salt), rounds), fromBase64(hash))
  } catch {
    return false
  }
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 会话令牌：只发给浏览器一次，服务端只存它的 SHA-256。 */
export function newSessionToken() {
  return toBase64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 恢复码：16 位、32 个不会看错的字符，分四组。 */
export function newRecoveryCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  let code = ''
  for (let index = 0; index < bytes.length; index += 1) {
    if (index > 0 && index % 4 === 0) code += '-'
    code += RECOVERY_ALPHABET[bytes[index] % RECOVERY_ALPHABET.length]
  }
  return code
}

export function normalizeRecoveryCode(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

/** 令牌优先走显式头（localStorage），其次 HttpOnly cookie。 */
export function readSessionToken(request) {
  const header = (request.headers.get('x-session-token') || '').trim()
  if (TOKEN_RE.test(header)) return header
  const match = (request.headers.get('cookie') || '').match(/(?:^|;\s*)oldtime_session=([^;]+)/)
  const cookie = (match?.[1] || '').trim()
  return TOKEN_RE.test(cookie) ? cookie : ''
}

export function sessionCookie(token, secure) {
  return `${SESSION_COOKIE}=${token}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
}

export function clearSessionCookie(secure) {
  return `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`
}
