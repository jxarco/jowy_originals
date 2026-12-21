/// <reference types="node" />
// D1 de mentira para los tests: SQLite de Node (node:sqlite) en memoria con las migraciones de verdad (api/migrations).
// Solo lo que usa la API: prepare/bind/first/all/run y batch (en una transacción, como D1).

import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { DatabaseSync as DB, SQLInputValue } from 'node:sqlite'

// Con require: vitest 2 no reconoce node:sqlite como módulo de Node
const { DatabaseSync } = createRequire(import.meta.url)('node:sqlite') as { DatabaseSync: typeof DB }

export function testD1(): { d1: D1Database; sql: DB } {
  const sql = new DatabaseSync(':memory:')
  const dir = fileURLToPath(new URL('../../migrations/', import.meta.url).href)
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) sql.exec(readFileSync(join(dir, f), 'utf8'))

  class Stmt {
    constructor(
      readonly query: string,
      readonly args: SQLInputValue[] = [],
    ) {}
    bind(...args: unknown[]) {
      return new Stmt(this.query, args as SQLInputValue[])
    }
    async first() {
      return sql.prepare(this.query).get(...this.args) ?? null
    }
    async all() {
      return { results: sql.prepare(this.query).all(...this.args), success: true, meta: {} }
    }
    async run() {
      const r = sql.prepare(this.query).run(...this.args)
      return { results: [], success: true, meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } }
    }
  }

  const d1 = {
    prepare: (q: string) => new Stmt(q),
    async batch(stmts: Stmt[]) {
      sql.exec('BEGIN')
      try {
        const out = stmts.map((s) => ({ results: sql.prepare(s.query).all(...s.args), success: true, meta: {} }))
        sql.exec('COMMIT')
        return out
      } catch (err) {
        sql.exec('ROLLBACK')
        throw err
      }
    },
  }
  return { d1: d1 as unknown as D1Database, sql }
}

/** D1 que falla siempre (límite del día agotado, caído…). */
export const brokenD1 = {
  prepare() {
    const fail = async () => {
      throw new Error('D1_ERROR: too many requests')
    }
    const s = { bind: () => s, first: fail, all: fail, run: fail }
    return s
  },
  batch: async () => {
    throw new Error('D1_ERROR')
  },
} as unknown as D1Database
