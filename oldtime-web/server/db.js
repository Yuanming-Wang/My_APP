import Database from 'better-sqlite3'
import { dirname } from 'path'
import { mkdirSync } from 'fs'
import { migrate } from './db/migrations.js'
import { databasePath } from './lib/paths.js'

if (databasePath !== ':memory:') {
  mkdirSync(dirname(databasePath), { recursive: true })
}

export function createDatabase(path = databasePath) {
  const instance = new Database(path)
  migrate(instance)
  return instance
}

const db = createDatabase()

export default db
