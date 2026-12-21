import { WOO_WRITABLE_STATUSES, WooClient, type WooWritableStatus } from '@jowy/shared/src/woo/client'
import { trackingMessage } from '@jowy/shared/src/woo/shipments'
import { WOO_STORE_IDS, WOO_STORES, type WooStoreId } from '@jowy/shared/src/woo/stores'
import { Hono } from 'hono'
import type { Env, HonoEnv } from './types'

// WooCommerce a través del Worker (README §21). Las claves de cada tienda son secretos del Worker
// (`wrangler secret put WOO_<TIENDA>_CK` / `_CS`): nunca llegan al navegador. Solo rutas concretas, nada de proxy
// genérico: lo que la app no usa, no se puede pedir.

export const woo = new Hono<HonoEnv>()

const isStore = (s: string): s is WooStoreId => (WOO_STORE_IDS as readonly string[]).includes(s)

function keysOf(env: Env, store: WooStoreId): { ck: string; cs: string } | null {
  const up = store.toUpperCase() as Uppercase<WooStoreId>
  const ck = env[`WOO_${up}_CK`]
  const cs = env[`WOO_${up}_CS`]
  return ck && cs ? { ck, cs } : null
}

/** Cliente de la tienda; `fetchFn` solo para los tests. */
export type WooFetch = (url: string, init?: RequestInit) => Promise<Response>
let fetchFn: WooFetch = (url, init) => fetch(url, init)
export const setWooFetch = (f: WooFetch) => {
  fetchFn = f
}

const STATUS = /^[a-z0-9-]{1,40}$/

/** Qué tiendas tienen claves en el Worker. */
woo.get('/woo/stores', (c) => c.json(Object.fromEntries(WOO_STORE_IDS.map((s) => [s, keysOf(c.env, s) !== null]))))

woo.use('/woo/:store/*', async (c, next) => {
  const store = c.req.param('store')
  if (!isStore(store)) return c.json({ error: 'Tienda desconocida' }, 404)
  if (!keysOf(c.env, store)) return c.json({ error: `Faltan las claves de ${WOO_STORES[store].name} en el Worker` }, 503)
  await next()
})

const client = (env: Env, store: WooStoreId) => {
  const k = keysOf(env, store)!
  return new WooClient(WOO_STORES[store].store, k.ck, k.cs, fetchFn)
}

/** Comprueba tienda y claves. */
woo.get('/woo/:store/ping', async (c) => {
  await client(c.env, c.req.param('store') as WooStoreId).ping()
  return c.json({ ok: true })
})

/**
 * Pedidos: `?ids=1,2,3` (por id) o `?after=&before=&status=a,b` (por fecha de creación, ISO, y estado).
 * Todas las páginas de WooCommerce en una sola respuesta.
 */
woo.get('/woo/:store/orders', async (c) => {
  const wc = client(c.env, c.req.param('store') as WooStoreId)
  const q = c.req.query()
  if (q.ids !== undefined) {
    const ids = q.ids.split(',').filter(Boolean).map(Number)
    if (ids.length > 500 || ids.some((n) => !Number.isSafeInteger(n) || n <= 0)) return c.json({ error: 'ids no válidos' }, 400)
    return c.json(await wc.ordersByIds(ids))
  }
  const date = (v?: string) => {
    if (!v) return undefined
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const after = date(q.after)
  const before = date(q.before)
  const status = q.status ? q.status.split(',').filter(Boolean) : undefined
  if (after === null || before === null || status?.some((s) => !STATUS.test(s))) return c.json({ error: 'Filtro no válido' }, 400)
  return c.json(await wc.ordersByFilter({ after, before, status }))
})

/** `WOO_WRITE_ALLOW` ("bathby:59422,jowy:1"): si está puesto, solo se puede escribir en esos pedidos (para probar). */
function writeAllowed(env: Env, store: WooStoreId, ids: number[]): boolean {
  const allow = env.WOO_WRITE_ALLOW?.trim()
  if (!allow) return true
  const set = new Set(allow.split(',').map((s) => s.trim()))
  return ids.every((id) => set.has(`${store}:${id}`))
}

/**
 * Cambia el estado de uno o varios pedidos: `{ ids: [id…], status }`, solo a los estados de WOO_WRITABLE_STATUSES.
 * Cada escritura queda en el registro del Worker con quién la hizo (Workers Logs).
 */
woo.post('/woo/:store/orders/status', async (c) => {
  const store = c.req.param('store') as WooStoreId
  const body = (await c.req.json().catch(() => null)) as { ids?: unknown; status?: unknown } | null
  const ids = Array.isArray(body?.ids) ? body.ids : []
  const status = body?.status
  if (!ids.length || ids.length > 500 || !ids.every((n) => Number.isSafeInteger(n) && (n as number) > 0)) return c.json({ error: 'ids no válidos' }, 400)
  if (!(WOO_WRITABLE_STATUSES as readonly unknown[]).includes(status)) return c.json({ error: 'Estado no permitido' }, 400)
  if (!writeAllowed(c.env, store, ids as number[])) return c.json({ error: 'Escritura no permitida en este pedido (WOO_WRITE_ALLOW)' }, 403)

  const result = await client(c.env, store).setStatus(ids as number[], status as WooWritableStatus)
  console.log(JSON.stringify({ woo: 'status', user: c.var.user.email, store, status, updated: result.updated.map((u) => u.id), failed: result.failed }))
  return c.json(result)
})

const TRANSPORTS = ['CBL', 'SEUR', 'CTT', 'GLS']
const TRACKING = /^[A-Za-z0-9][A-Za-z0-9 ./-]{0,59}$/

/**
 * Nota al cliente con el mensaje de seguimiento: `{ tracking, transport }`. El texto lo monta el Worker con la plantilla
 * de la marca (trackingMessage), así que la API no sirve para mandar a los clientes un texto cualquiera.
 */
woo.post('/woo/:store/orders/:id/tracking-note', async (c) => {
  const store = c.req.param('store') as WooStoreId
  const id = Number(c.req.param('id'))
  const body = (await c.req.json().catch(() => null)) as { tracking?: unknown; transport?: unknown } | null
  const tracking = typeof body?.tracking === 'string' ? body.tracking.trim() : ''
  const transport = body?.transport
  if (!Number.isSafeInteger(id) || id <= 0) return c.json({ error: 'Pedido no válido' }, 400)
  if (!TRACKING.test(tracking)) return c.json({ error: 'Número de seguimiento no válido' }, 400)
  if (typeof transport !== 'string' || !TRANSPORTS.includes(transport)) return c.json({ error: 'Transporte no válido' }, 400)
  if (!writeAllowed(c.env, store, [id])) return c.json({ error: 'Escritura no permitida en este pedido (WOO_WRITE_ALLOW)' }, 403)

  const noteId = await client(c.env, store).addCustomerNote(id, trackingMessage(store, tracking, transport))
  console.log(JSON.stringify({ woo: 'tracking-note', user: c.var.user.email, store, order: id, transport, tracking, noteId }))
  return c.json({ noteId })
})
