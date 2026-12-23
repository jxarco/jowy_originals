import { checkImport, type HistoryLine, type ImportPayload } from '@jowy/shared/src/history/import'
import { Hono } from 'hono'
import type { HonoEnv } from './types'

// Historial de pedidos en D1 (README §20). La web manda un lote cada vez que un pedido pasa por la app; cada lote
// completa las mismas líneas (clave única: empresa + canal + pedido + línea), nunca las duplica.
//
// Sin D1 (límite del día agotado o caído) responde 503: la web guarda lo pendiente y lo reintenta, y todo lo demás
// de la app sigue funcionando igual.

export const history = new Hono<HonoEnv>()

/** D1 no responde (o se ha agotado el límite del día): la API contesta 503 (index.ts). */
export class Unavailable extends Error {}

/** Las llamadas a D1 que fallen son "no disponible" (503), no un error de la app. */
async function d1<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (err) {
    console.error('D1', err)
    throw new Unavailable()
  }
}

// Orden de los estados: solo se avanza (volver a cargar el export de pedidos no "desenvía" un pedido enviado)
const RANK = (s: string) => `CASE ${s} WHEN 'received' THEN 0 WHEN 'shipped' THEN 1 ELSE 2 END`

const UPSERT = `
INSERT INTO order_lines (
  company_id, channel, order_id, line_key, order_date, country, province, platform_sku, sku, quantity,
  amount_net, amount_gross, status, shipped_at, carrier, tracking, first_import_id, last_import_id, created_at, updated_at
) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?17, ?18, ?18)
ON CONFLICT (company_id, channel, order_id, line_key) DO UPDATE SET
  order_date   = excluded.order_date,
  country      = excluded.country,
  province     = COALESCE(excluded.province, order_lines.province),
  platform_sku = excluded.platform_sku,
  sku          = COALESCE(excluded.sku, order_lines.sku),
  quantity     = excluded.quantity,
  amount_net   = COALESCE(excluded.amount_net, order_lines.amount_net),
  amount_gross = COALESCE(excluded.amount_gross, order_lines.amount_gross),
  status       = CASE WHEN ${RANK('excluded.status')} >= ${RANK('order_lines.status')} THEN excluded.status ELSE order_lines.status END,
  shipped_at   = COALESCE(excluded.shipped_at, order_lines.shipped_at),
  carrier      = COALESCE(excluded.carrier, order_lines.carrier),
  tracking     = COALESCE(excluded.tracking, order_lines.tracking),
  last_import_id = excluded.last_import_id,
  updated_at   = excluded.updated_at
RETURNING first_import_id`

/** Campos de la línea que un lote puede cambiar: lo que se guarda como "antes" y se restaura al deshacer. */
const TRACKED = [
  'order_date', 'country', 'province', 'platform_sku', 'sku', 'quantity', 'amount_net', 'amount_gross', 'status', 'shipped_at',
  'carrier', 'tracking', 'last_import_id', 'updated_at',
] as const

/**
 * Antes de las líneas, en el mismo batch: cómo estaban las que ya existían. Una sola consulta para todo el lote (D1
 * cuenta cada consulta): las claves van como un JSON `[[pedido, línea], …]` en un solo parámetro.
 */
const SNAPSHOT = `
INSERT OR IGNORE INTO import_changes (import_id, line_id, before)
SELECT ?1, ol.id, json_object(${TRACKED.map((f) => `'${f}', ol.${f}`).join(', ')})
FROM json_each(?4) AS k
JOIN order_lines AS ol
  ON ol.company_id = ?2 AND ol.channel = ?3 AND ol.order_id = json_extract(k.value, '$[0]') AND ol.line_key = json_extract(k.value, '$[1]')`

function lineValues(company: string, p: ImportPayload, l: HistoryLine, importId: number, now: string) {
  return [
    company, p.channel, l.orderId.trim(), l.lineKey.trim(), l.orderDate, l.country, l.province ?? null, l.platformSku.trim(),
    l.sku?.trim() || null, l.quantity, l.amountNet ?? null, l.amountGross ?? null, l.status ?? 'received',
    l.shippedAt ?? null, l.carrier?.trim() || null, l.tracking?.trim() || null, importId, now,
  ]
}

/**
 * Guarda un lote. Respuestas:
 * - 200 `{ importId, total, new, updated }`
 * - 409 `{ duplicate: { importId, at, by } }`: ese mismo fichero ya se guardó (no se hace nada)
 * - 400 `{ error, errors }`: el lote no es válido; 503: D1 no disponible (reintentar más tarde)
 */
history.post('/imports', async (c) => {
  const body = await c.req.json().catch(() => null)
  const check = checkImport(body)
  if (!check.ok) return c.json({ error: 'Lote no válido', errors: check.errors }, 400)
  const p = check.value
  const db = c.env.DB
  const company = c.env.COMPANY_ID
  const now = new Date().toISOString()

  if (p.file) {
    const dup = await d1(() =>
      db
        .prepare(
          `SELECT id, created_at, created_by FROM imports
           WHERE company_id = ? AND file_hash = ? AND channel = ? AND kind = ? AND undone_at IS NULL LIMIT 1`,
        )
        .bind(company, p.file!.hash, p.channel, p.kind)
        .first<{ id: number; created_at: string; created_by: string }>(),
    )
    if (dup) return c.json({ error: 'Fichero ya guardado', duplicate: { importId: dup.id, at: dup.created_at, by: dup.created_by } }, 409)
  }

  const created = await d1(() =>
    db
      .prepare(
        `INSERT INTO imports (company_id, channel, kind, file_hash, file_name, created_by, created_at, lines_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(company, p.channel, p.kind, p.file?.hash ?? null, p.file?.name ?? null, c.var.user.email, now, p.lines.length)
      .first<{ id: number }>(),
  )
  const importId = created!.id

  // Todas las líneas en un solo batch: D1 lo hace en una transacción (o entran todas o ninguna)
  const stmt = db.prepare(UPSERT)
  const keys = JSON.stringify(p.lines.map((l) => [l.orderId.trim(), l.lineKey.trim()]))
  let results: D1Result<{ first_import_id: number }>[]
  try {
    results = await d1(() =>
      db.batch<{ first_import_id: number }>([
        db.prepare(SNAPSHOT).bind(importId, company, p.channel, keys),
        ...p.lines.map((l) => stmt.bind(...lineValues(company, p, l, importId, now))),
      ]),
    )
  } catch (err) {
    // Sin líneas, el lote no vale: se quita para que el reintento no choque con "fichero ya guardado"
    await db.prepare('DELETE FROM imports WHERE id = ?').bind(importId).run().catch(() => undefined)
    throw err
  }
  const fresh = results.slice(1).filter((r) => r.results[0]?.first_import_id === importId).length
  await d1(() => db.prepare('UPDATE imports SET lines_new = ? WHERE id = ?').bind(fresh, importId).run())

  return c.json({ importId, total: p.lines.length, new: fresh, updated: p.lines.length - fresh })
})

/** ¿Está D1 disponible? Para el indicador de la web. `SELECT 1` no lee ninguna fila (no gasta del límite). */
history.get('/history/status', async (c) => {
  await d1(() => c.env.DB.prepare('SELECT 1').first())
  return c.json({ ok: true })
})

const IMPORT_COLUMNS = `id, channel, kind, file_name AS fileName, created_by AS createdBy, created_at AS createdAt,
  lines_total AS total, lines_new AS new, undone_at AS undoneAt, undone_by AS undoneBy`

export interface ImportRow {
  id: number
  channel: string
  kind: string
  fileName: string | null
  createdBy: string
  createdAt: string
  total: number
  new: number
  undoneAt: string | null
  undoneBy: string | null
}

/**
 * Lotes guardados, del más nuevo al más viejo: `?limit=50&before=<id>` (página siguiente: los de id menor) y filtros
 * `channel`, `kind`, `mine=1` (solo los de quien pregunta) y `undone` (1 = solo los deshechos, 0 = solo los activos).
 */
history.get('/imports', async (c) => {
  const q = c.req.query()
  const limit = Math.min(Math.max(Number.parseInt(q.limit ?? '50') || 50, 1), 100)
  const where = ['company_id = ?']
  const args: unknown[] = [c.env.COMPANY_ID]
  const before = Number.parseInt(q.before ?? '')
  if (Number.isSafeInteger(before)) {
    where.push('id < ?')
    args.push(before)
  }
  if (q.channel) {
    where.push('channel = ?')
    args.push(q.channel)
  }
  if (q.kind) {
    where.push('kind = ?')
    args.push(q.kind)
  }
  if (q.mine === '1') {
    where.push('created_by = ?')
    args.push(c.var.user.email)
  }
  if (q.undone === '1') where.push('undone_at IS NOT NULL')
  if (q.undone === '0') where.push('undone_at IS NULL')
  const { results } = await d1(() =>
    c.env.DB.prepare(`SELECT ${IMPORT_COLUMNS} FROM imports WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ?`)
      .bind(...args, limit + 1)
      .all<ImportRow>(),
  )
  const more = results.length > limit
  return c.json({ imports: more ? results.slice(0, limit) : results, more })
})

/** Líneas que tocó un lote: las que creó y las que modificó (con su estado de ahora). */
const TOUCHED = `
SELECT ol.id, ol.order_id AS orderId, ol.line_key AS lineKey, ol.order_date AS orderDate, ol.country, ol.platform_sku AS platformSku,
       ol.sku, ol.quantity, ol.status, ol.carrier, ol.tracking, ol.last_import_id AS lastImportId, 1 AS created
FROM order_lines ol WHERE ol.first_import_id = ?1 AND ol.company_id = ?2
UNION ALL
SELECT ol.id, ol.order_id, ol.line_key, ol.order_date, ol.country, ol.platform_sku, ol.sku, ol.quantity, ol.status, ol.carrier,
       ol.tracking, ol.last_import_id, 0
FROM import_changes ch JOIN order_lines ol ON ol.id = ch.line_id
WHERE ch.import_id = ?1 AND ol.company_id = ?2 AND ol.first_import_id != ?1`

interface TouchedLine {
  id: number
  orderId: string
  lineKey: string
  orderDate: string
  country: string
  platformSku: string
  sku: string | null
  quantity: number
  status: string
  carrier: string | null
  tracking: string | null
  lastImportId: number
  created: number
}

/** Un lote, sus líneas y si se puede deshacer (`blockedBy`: lotes posteriores que tocaron sus líneas y hay que deshacer antes). */
async function importDetail(env: HonoEnv['Bindings'], id: number) {
  const db = env.DB
  const imp = await d1(() => db.prepare(`SELECT ${IMPORT_COLUMNS} FROM imports WHERE id = ? AND company_id = ?`).bind(id, env.COMPANY_ID).first<ImportRow>())
  if (!imp) return null
  const { results: lines } = await d1(() => db.prepare(`${TOUCHED} ORDER BY 2, 3`).bind(id, env.COMPANY_ID).all<TouchedLine>())
  const later = [...new Set(lines.filter((l) => l.lastImportId !== id).map((l) => l.lastImportId))]
  let blockedBy: ImportRow[] = []
  if (later.length) {
    const { results } = await d1(() =>
      db
        .prepare(`SELECT ${IMPORT_COLUMNS} FROM imports WHERE company_id = ? AND id IN (SELECT value FROM json_each(?)) ORDER BY id DESC`)
        .bind(env.COMPANY_ID, JSON.stringify(later))
        .all<ImportRow>(),
    )
    blockedBy = results
  }
  return {
    import: imp,
    lines: lines.map(({ created, lastImportId: _, ...l }) => ({ ...l, created: created === 1 })),
    created: lines.filter((l) => l.created === 1).length,
    restored: lines.filter((l) => l.created !== 1).length,
    blockedBy,
  }
}

/** Un lote con sus líneas, cuántas se borrarían y cuántas se restaurarían al deshacerlo, y qué lo impide (si algo). */
history.get('/imports/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id) || id <= 0) return c.json({ error: 'Lote no válido' }, 400)
  const detail = await importDetail(c.env, id)
  if (!detail) return c.json({ error: 'No existe ese lote' }, 404)
  return c.json(detail)
})

/** Restaura las líneas que el lote modificó (las que creó se borran después). */
const RESTORE = `
UPDATE order_lines SET ${TRACKED.map((f) => `${f} = json_extract(ch.before, '$.${f}')`).join(', ')}
FROM import_changes AS ch
WHERE ch.import_id = ?1 AND ch.line_id = order_lines.id AND order_lines.company_id = ?2 AND order_lines.first_import_id != ?1`

/**
 * Deshace un lote: borra las líneas que creó y devuelve a como estaban las que modificó. El lote queda marcado como
 * deshecho (con quién y cuándo). Si un lote posterior tocó sus líneas, 409 con cuáles hay que deshacer antes.
 */
history.post('/imports/:id/undo', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id) || id <= 0) return c.json({ error: 'Lote no válido' }, 400)
  const detail = await importDetail(c.env, id)
  if (!detail) return c.json({ error: 'No existe ese lote' }, 404)
  if (detail.import.undoneAt) return c.json({ error: 'Ese lote ya está deshecho', import: detail.import }, 409)
  if (detail.blockedBy.length) return c.json({ error: 'Antes hay que deshacer los lotes posteriores', blockedBy: detail.blockedBy }, 409)

  const db = c.env.DB
  const company = c.env.COMPANY_ID
  const now = new Date().toISOString()
  const user = c.var.user.email
  // En un batch (una transacción). La última condición evita deshacer dos veces si dos personas pulsan a la vez.
  await d1(() =>
    db.batch([
      db.prepare(RESTORE).bind(id, company),
      db.prepare('DELETE FROM order_lines WHERE first_import_id = ? AND company_id = ?').bind(id, company),
      db.prepare('DELETE FROM import_changes WHERE import_id = ?').bind(id),
      db.prepare('UPDATE imports SET undone_at = ?, undone_by = ? WHERE id = ? AND company_id = ? AND undone_at IS NULL').bind(now, user, id, company),
    ]),
  )
  console.log(JSON.stringify({ history: 'undo', user, import: id, channel: detail.import.channel, deleted: detail.created, restored: detail.restored }))
  return c.json({ deleted: detail.created, restored: detail.restored, undoneAt: now, undoneBy: user })
})

/**
 * Elimina del todo un lote ya deshecho (no se puede recuperar). Sus líneas se quitaron al deshacerlo, así que aquí solo
 * se borra su registro. Un lote activo no se puede eliminar: 409, antes hay que deshacerlo.
 */
history.delete('/imports/:id', async (c) => {
  const id = Number(c.req.param('id'))
  if (!Number.isSafeInteger(id) || id <= 0) return c.json({ error: 'Lote no válido' }, 400)
  const db = c.env.DB
  const company = c.env.COMPANY_ID
  const gone = await d1(() =>
    db.prepare('DELETE FROM imports WHERE id = ? AND company_id = ? AND undone_at IS NOT NULL RETURNING id').bind(id, company).first<{ id: number }>(),
  )
  if (!gone) {
    const active = await d1(() => db.prepare('SELECT id FROM imports WHERE id = ? AND company_id = ?').bind(id, company).first())
    return active ? c.json({ error: 'Antes de eliminar el lote hay que deshacerlo' }, 409) : c.json({ error: 'No existe ese lote' }, 404)
  }
  console.log(JSON.stringify({ history: 'delete', user: c.var.user.email, import: id }))
  return c.json({ ok: true })
})

const DATE = /^\d{4}-\d{2}-\d{2}$/
/** Tope de líneas por petición (plan gratuito: cada fila leída cuenta). Con el histórico actual sobra. */
export const LINES_LIMIT = 100_000

/**
 * Líneas de pedido entre dos fechas (incluidas), para el Dashboard y las fichas de producto. Anónimas como todo D1.
 * `truncated: true` si hay más de LINES_LIMIT (se devuelven las primeras por fecha).
 */
history.get('/history/lines', async (c) => {
  const from = c.req.query('from') ?? ''
  const to = c.req.query('to') ?? ''
  if (!DATE.test(from) || !DATE.test(to) || from > to) return c.json({ error: 'Fechas no válidas (from y to, AAAA-MM-DD)' }, 400)
  const { results } = await d1(() =>
    c.env.DB.prepare(
      `SELECT channel, order_id AS orderId, order_date AS orderDate, country, province, platform_sku AS platformSku, sku,
              quantity, amount_net AS amountNet, amount_gross AS amountGross, status, carrier
       FROM order_lines WHERE company_id = ? AND order_date BETWEEN ? AND ?
       ORDER BY order_date LIMIT ?`,
    )
      .bind(c.env.COMPANY_ID, from, to, LINES_LIMIT + 1)
      .all(),
  )
  const truncated = results.length > LINES_LIMIT
  return c.json({ lines: truncated ? results.slice(0, LINES_LIMIT) : results, truncated })
})
