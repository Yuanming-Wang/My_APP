import { Router } from 'express'
import db from '../db.js'
import { HttpError } from '../lib/http-error.js'
import * as auth from '../services/auth.js'

const router = Router()

function setSessionCookie(req, res, token) {
  res.cookie(auth.SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: req.secure,
    maxAge: auth.SESSION_TTL_SECONDS * 1000,
    path: '/',
  })
}

function requireUser(req) {
  if (!req.user) throw new HttpError(401, '请先登录。')
  return req.user
}

router.get('/me', (req, res) => {
  res.json({ success: true, data: { user: req.user ? auth.publicUser(req.user) : null } })
})

router.post('/register', async (req, res) => {
  const result = await auth.register(db, req.body ?? {}, req.anonymousId)
  setSessionCookie(req, res, result.token)
  res.status(201).json({ success: true, data: result })
})

router.post('/login', async (req, res) => {
  const result = await auth.login(db, req.body ?? {}, req.anonymousId)
  setSessionCookie(req, res, result.token)
  res.json({ success: true, data: result })
})

router.post('/logout', (req, res) => {
  auth.logout(db, auth.readSessionToken(req))
  res.clearCookie(auth.SESSION_COOKIE, { path: '/' })
  res.json({ success: true, data: { ok: true } })
})

router.post('/password', async (req, res) => {
  const result = await auth.changePassword(db, requireUser(req), req.body ?? {})
  setSessionCookie(req, res, result.token)
  res.json({ success: true, data: result })
})

router.post('/recover', async (req, res) => {
  const result = await auth.recover(db, req.body ?? {})
  setSessionCookie(req, res, result.token)
  res.json({ success: true, data: result })
})

export default router
