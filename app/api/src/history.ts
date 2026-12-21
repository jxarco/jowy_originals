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
  let results: D1Result<{ first_import_id: number }>[]
  try {
    results = await d1(() => db.batch<{ first_import_id: number }>(p.lines.map((l) => stmt.bind(...lineValues(company, p, l, importId, now)))))
  } catch (err) {
    // Sin líneas, el lote no vale: se quita para que el reintento no choque con "fichero ya guardado"
    await db.prepare('DELETE FROM imports WHERE id = ?').bind(importId).run().catch(() => undefined)
    throw err
  }
  const fresh = results.filter((r) => r.results[0]?.first_import_id === importId).length
  await d1(() => db.prepare('UPDATE imports SET lines_new = ? WHERE id = ?').bind(fresh, importId).run())

  return c.json({ importId, total: p.lines.length, new: fresh, updated: p.lines.length - fresh })
})

/** ¿Está D1 disponible? Para el indicador de la web. `SELECT 1` no lee ninguna fila (no gasta del límite). */
history.get('/history/status', async (c) => {
  await d1(() => c.env.DB.prepare('SELECT 1').first())
  return c.json({ ok: true })
})

/** Últimos lotes guardados (para enseñar qué se ha guardado y deshacer). */
history.get('/imports', async (c) => {
  const limit = Math.min(Math.max(Number.parseInt(c.req.query('limit') ?? '20') || 20, 1), 100)
  const { results } = await d1(() =>
    c.env.DB.prepare(
      `SELECT id, channel, kind, file_name AS fileName, created_by AS createdBy, created_at AS createdAt,
              lines_total AS total, lines_new AS new, undone_at AS undoneAt
       FROM imports WHERE company_id = ? ORDER BY created_at DESC LIMIT ?`,
    )
      .bind(c.env.COMPANY_ID, limit)
      .all(),
  )
  return c.json(results)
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
