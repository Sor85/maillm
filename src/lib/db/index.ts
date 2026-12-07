import "server-only"

import fs from "node:fs"
import path from "node:path"
import { createClient } from "@libsql/client"
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql"
import { migrate } from "drizzle-orm/libsql/migrator"
import * as schema from "./schema"

type DB = LibSQLDatabase<typeof schema>

const globalForDb = globalThis as unknown as {
  __maillmDb?: DB
  __maillmMigrated?: Promise<void>
}

function resolveUrl() {
  const url = process.env.DATABASE_URL ?? "file:./data/maillm.db"
  if (url.startsWith("file:")) {
    const file = path.resolve(url.slice("file:".length))
    fs.mkdirSync(path.dirname(file), { recursive: true })
    return `file:${file}`
  }
  return url
}

function create(): DB {
  const client = createClient({ url: resolveUrl() })
  void client.execute("PRAGMA journal_mode = WAL")
  void client.execute("PRAGMA foreign_keys = ON")
  return drizzle(client, { schema })
}

export const db: DB = (globalForDb.__maillmDb ??= create())

/** 首次访问时执行 drizzle/ 下的迁移，之后复用同一个 Promise。 */
export function ready() {
  globalForDb.__maillmMigrated ??= migrate(db, {
    migrationsFolder: path.resolve("drizzle"),
  })
  return globalForDb.__maillmMigrated
}

export * from "./schema"
