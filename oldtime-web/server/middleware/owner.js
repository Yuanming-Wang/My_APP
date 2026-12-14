import { v4 as uuid } from 'uuid'
import db from '../db.js'
import { findSessionUser, readSessionToken } from '../services/auth.js'

const COOKIE_NAME = 'oldtime_owner'
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function parseCookies(header = '') {
  return header.split(';').reduce((cookies, part) => {
    const index = part.indexOf('=')
    if (index === -1) return cookies
    const key = part.slice(0, index).trim()
    const value = part.slice(index + 1).trim()
    if (key) cookies[key] = decodeURIComponent(value)
    return cookies
  }, {})
}

export function ownerContext(req, res, next) {
  const header = req.get('x-owner-id')
  const cookies = parseCookies(req.headers.cookie)
  const candidate = UUID_PATTERN.test(header || '') ? header : cookies[COOKIE_NAME]
  // 匿名身份是「这台设备」的：登录后它仍然是本机的匿名书架，退出登录后回到它
  const anonymousId = UUID_PATTERN.test(candidate || '') ? candidate : uuid()

  // 登录用户的身份来自服务端会话。没登录、会话过期一律按匿名处理，
  // 这样账号功能上线前后，现有的匿名书架都不受影响。
  const user = findSessionUser(db, readSessionToken(req))

  req.anonymousId = anonymousId
  req.user = user
  req.ownerId = user ? `u:${user.id}` : anonymousId
  res.cookie(COOKIE_NAME, anonymousId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: 365 * 24 * 60 * 60 * 1000,
    path: '/',
  })

  next()
}
