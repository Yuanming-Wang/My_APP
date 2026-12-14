/* 结构化日志：每条一行 JSON，方便按 requestId / status 检索。
 * 不记 owner 标识、查询串和带能力的路径（分享 token、草稿 ID 都是链接凭据）。 */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 }
const threshold = LEVELS[process.env.LOG_LEVEL] ?? LEVELS.info

const SENSITIVE_SEGMENTS = [
  [/\/books\/slug\/[^/]+/g, '/books/slug/:token'],
  [/\/api\/s\/[^/]+/g, '/api/s/:token'],
  [/\/drafts\/[0-9a-f-]{36}/gi, '/drafts/:id'],
  [/\/photos\/[0-9a-f-]{36}/gi, '/photos/:id'],
]

export function redactPath(path = '') {
  return SENSITIVE_SEGMENTS.reduce((result, [pattern, replacement]) => result.replace(pattern, replacement), path)
}

function emit(level, message, fields) {
  if (LEVELS[level] < threshold) return
  process.stdout.write(`${JSON.stringify({ time: new Date().toISOString(), level, message, ...fields })}\n`)
}

export const logger = {
  debug: (message, fields) => emit('debug', message, fields),
  info: (message, fields) => emit('info', message, fields),
  warn: (message, fields) => emit('warn', message, fields),
  error: (message, fields) => emit('error', message, fields),
}
