import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

export const uploadsDir = process.env.OLD_TIME_UPLOADS_DIR || join(__dirname, '..', 'uploads')
export const databasePath = process.env.OLD_TIME_DB_PATH || join(__dirname, '..', 'data', 'oldtime.db')
export const backupsDir = process.env.OLD_TIME_BACKUP_DIR || join(dirname(databasePath), 'backups')
