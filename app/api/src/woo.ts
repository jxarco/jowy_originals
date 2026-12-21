import { WooClient } from '@jowy/shared/src/woo/client'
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
