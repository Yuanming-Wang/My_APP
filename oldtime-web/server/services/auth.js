/* 旧时光 · 账号服务（本地 Express 版）
 *
 * 账号规则和会话规则与云端 sites-function/auth.mjs 保持一致：账号 = 大陆手机号或邮箱（统一小写），
 * 密码 8–64 位，PBKDF2-SHA256 60 万次，会话令牌服务端只存 SHA-256、30 天有效，
 * 恢复码 16 位、一次性。两边数据库不同，密码哈希格式各自独立。
 */
import { createHash, pbkdf2, randomBytes, timingSafeEqual } from 'crypto'
import { promisify } from 'util'
import { v4 as uuid } from 'uuid'
import { HttpError } from '../lib/http-error.js'

const derive = promisify(pbkdf2)

export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 64
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60
export const SESSION_COOKIE = 'oldtime_session'
export const MAX_FAILED_ATTEMPTS = 5
export const LOCK_MS = 15 * 60 * 1000

const PBKDF2_ITERATIONS = 600_000
const TOKEN_RE = /^[A-Za-z0-9_-]{32,128}$/
const PHONE_RE = /^1[3-9]\d{9}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const RECOVERY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

let dummyHash = null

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

export function normalizeRecoveryCode(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
}

export async function hashPassword(password) {
  const salt = randomBytes(16)
  const hash = await derive(password, salt, PBKDF2_ITERATIONS, 32, 'sha256')
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${salt.toString('base64')}$${hash.toString('base64')}`
}

export async function verifyPassword(password, stored) {
  const [scheme, iterations, salt, hash] = String(stored || '').split('$')
  if (scheme !== 'pbkdf2-sha256') return false
  const rounds = Number(iterations)
  if (!Number.isInteger(rounds) || rounds < 1 || rounds > 10_000_000) return false
  try {
    const expected = Buffer.from(hash, 'base64')
    const actual = await derive(password, Buffer.from(salt, 'base64'), rounds, expected.length, 'sha256')
    return expected.length > 0 && timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

export function sha256Hex(value) {
  return createHash('sha256').update(value).digest('hex')
}

function sameHex(left, right) {
  const a = Buffer.from(String(left || ''), 'hex')
  const b = Buffer.from(String(right || ''), 'hex')
  return a.length > 0 && a.length === b.length && timingSafeEqual(a, b)
}

/** 会话令牌：只发给浏览器一次，服务端只存它的 SHA-256。 */
export function newSessionToken() {
  return randomBytes(32).toString('base64url')
}

/** 恢复码：16 位、32 个不会看错的字符，分四组。 */
export function newRecoveryCode() {
  const bytes = randomBytes(16)
  let code = ''
  for (let index = 0; index < bytes.length; index += 1) {
    if (index > 0 && index % 4 === 0) code += '-'
    code += RECOVERY_ALPHABET[bytes[index] % RECOVERY_ALPHABET.length]
  }
  return code
}

/** 令牌优先走显式头（localStorage），其次 HttpOnly cookie。 */
export function readSessionToken(req) {
  const header = String(req.get?.('x-session-token') || '').trim()
  if (TOKEN_RE.test(header)) return header
  const match = String(req.headers.cookie || '').match(/(?:^|;\s*)oldtime_session=([^;]+)/)
  const cookie = (match?.[1] || '').trim()
  return TOKEN_RE.test(cookie) ? cookie : ''
}

export function publicUser(row) {
  return {
    id: row.id,
    account: row.account,
    displayName: row.display_name || '',
    createdAt: row.created_at,
  }
}

export function findAccount(db, account) {
  return db.prepare('SELECT * FROM accounts WHERE account = ?').get(account) || null
}

/** 查不到（没登录、会话过期）一律返回 null，按匿名处理。 */
export function findSessionUser(db, token) {
  if (!TOKEN_RE.test(token || '')) return null
  const session = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?').get(sha256Hex(token))
  if (!session || !(Date.parse(session.expires_at) > Date.now())) return null
  return db.prepare('SELECT * FROM accounts WHERE id = ?').get(session.user_id) || null
}

function createSession(db, userId) {
  // 顺手清掉过期的会话；ISO 字符串按字典序比较就是按时间比较
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString())
  const token = newSessionToken()
  db.prepare('INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(
    uuid(),
    userId,
    sha256Hex(token),
    new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString(),
  )
  return token
}

function dropSessions(db, userId) {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}

export function logout(db, token) {
  if (TOKEN_RE.test(token || '')) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256Hex(token))
}

function assertNotLocked(user) {
  if (user.locked_until && Date.parse(user.locked_until) > Date.now()) {
    throw new HttpError(429, '密码试错次数太多，请 15 分钟后再试。')
  }
}

// 登录失败要计数；连续错够次数就锁 15 分钟
function recordFailure(db, user) {
  const attempts = (Number(user.failed_attempts) || 0) + 1
  const locked = attempts >= MAX_FAILED_ATTEMPTS
  db.prepare('UPDATE accounts SET failed_attempts = ?, locked_until = COALESCE(?, locked_until), updated_at = ? WHERE id = ?').run(
    locked ? 0 : attempts,
    locked ? new Date(Date.now() + LOCK_MS).toISOString() : null,
    new Date().toISOString(),
    user.id,
  )
}

/** 本机匿名身份下的书、草稿、照片录音，在注册或登录的那一刻归到这个账号。 */
export function claimAnonymous(db, anonymous, userId, displayName) {
  const claimed = { books: 0, drafts: 0, assets: 0 }
  if (!anonymous) return claimed
  const target = `u:${userId}`
  return db.transaction(() => {
    // books.owner_id 有外键指向 users：先把这个账号补进 users，再搬书
    db.prepare('INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)').run(target, displayName || '旧时光用户')
    for (const table of ['books', 'drafts', 'assets']) {
      claimed[table] = db.prepare(`UPDATE ${table} SET owner_id = ? WHERE owner_id = ?`).run(target, anonymous).changes
    }
    return claimed
  }).immediate()
}

export async function register(db, body, anonymous) {
  const account = normalizeAccount(body?.account)
  const password = checkPassword(body?.password)
  if (!account) throw new HttpError(400, '请填写手机号或邮箱。')
  if (!password) throw new HttpError(400, `密码需要 ${MIN_PASSWORD} 到 ${MAX_PASSWORD} 位。`)
  if (findAccount(db, account)) throw new HttpError(409, '这个账号已经注册过了，请直接登录。')

  const recoveryCode = newRecoveryCode()
  const user = {
    id: uuid(),
    account,
    display_name: typeof body?.displayName === 'string' ? body.displayName.trim().slice(0, 20) : '',
    password_hash: await hashPassword(password),
    recovery_hash: sha256Hex(normalizeRecoveryCode(recoveryCode)),
  }

  try {
    db.prepare(`
      INSERT INTO accounts (id, account, display_name, password_hash, recovery_hash)
      VALUES (@id, @account, @display_name, @password_hash, @recovery_hash)
    `).run(user)
  } catch (error) {
    // 两个请求同时注册同一个账号：唯一约束兜底
    if (String(error.code || '').startsWith('SQLITE_CONSTRAINT')) throw new HttpError(409, '这个账号已经注册过了，请直接登录。')
    throw error
  }

  const claimed = claimAnonymous(db, anonymous, user.id, user.display_name)
  const token = createSession(db, user.id)
  return { user: publicUser(user), token, recoveryCode, claimed }
}

export async function login(db, body, anonymous) {
  const account = normalizeAccount(body?.account)
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!account || !password) throw new HttpError(400, '请填写账号和密码。')

  const user = findAccount(db, account)
  if (!user) {
    // 账号不存在也走一遍哈希：不能用响应时间探测某个账号是否注册过
    dummyHash ??= hashPassword('这个密码不对应任何账号')
    await verifyPassword(password, await dummyHash)
    throw new HttpError(401, '账号或密码不正确。')
  }
  assertNotLocked(user)
  if (!(await verifyPassword(password, user.password_hash))) {
    recordFailure(db, user)
    throw new HttpError(401, '账号或密码不正确。')
  }

  const token = createSession(db, user.id)
  const claimed = claimAnonymous(db, anonymous, user.id, user.display_name)
  return { user: publicUser(user), token, claimed }
}

export async function changePassword(db, user, body) {
  const current = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
  const next = checkPassword(body?.newPassword)
  if (!next) throw new HttpError(400, `新密码需要 ${MIN_PASSWORD} 到 ${MAX_PASSWORD} 位。`)
  assertNotLocked(user)
  if (!(await verifyPassword(current, user.password_hash))) {
    recordFailure(db, user)
    throw new HttpError(401, '当前密码不正确。')
  }

  db.prepare('UPDATE accounts SET password_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?').run(
    await hashPassword(next),
    new Date().toISOString(),
    user.id,
  )
  dropSessions(db, user.id)
  return { token: createSession(db, user.id) }
}

export async function recover(db, body) {
  const account = normalizeAccount(body?.account)
  const code = normalizeRecoveryCode(body?.recoveryCode)
  const next = checkPassword(body?.newPassword)
  if (!account || code.length !== 16) throw new HttpError(400, '请填写账号和 16 位恢复码。')
  if (!next) throw new HttpError(400, `新密码需要 ${MIN_PASSWORD} 到 ${MAX_PASSWORD} 位。`)

  const user = findAccount(db, account)
  if (!user) throw new HttpError(401, '账号或恢复码不正确。')
  assertNotLocked(user)
  if (!sameHex(sha256Hex(code), user.recovery_hash)) {
    recordFailure(db, user)
    throw new HttpError(401, '账号或恢复码不正确。')
  }

  // 恢复码一次性：用过就换一张新的，旧的立刻失效
  const recoveryCode = newRecoveryCode()
  db.prepare(`
    UPDATE accounts
    SET password_hash = ?, recovery_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ?
    WHERE id = ?
  `).run(await hashPassword(next), sha256Hex(normalizeRecoveryCode(recoveryCode)), new Date().toISOString(), user.id)
  dropSessions(db, user.id)
  const token = createSession(db, user.id)
  return { user: publicUser(user), token, recoveryCode }
}
