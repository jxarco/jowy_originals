import { type StatusResult, WOO_STORE_IDS, WOO_STORES, type WooOrder, type WooReader, type WooStoreId } from '@jowy/shared'
import { useSyncExternalStore } from 'react'
import { isSessionResponse, reportSessionExpired } from '@/lib/auth'

// Conexión con cada tienda WooCommerce, a través de la API (/api/woo, README §21). Las claves son secretos del
// Worker: el navegador nunca las ve ni las guarda. En local, `npm run dev:api` las lee de app/.dev.vars.

export type WooConnection =
  | { status: 'idle' }
  | { status: 'connecting' }
  | { status: 'connected'; client: WooReader }
  | { status: 'error'; error: string }

const state: Record<WooStoreId, WooConnection> = {
  jowy: { status: 'idle' },
  hxg: { status: 'idle' },
  bathby: { status: 'idle' },
}
const listeners = new Set<() => void>()

function set(id: WooStoreId, c: WooConnection) {
  state[id] = c
  for (const l of listeners) l()
}

// Las claves que guardaba la primera versión de la app nueva en el navegador ya no se usan: se borran
if (typeof localStorage !== 'undefined') {
  for (const id of WOO_STORE_IDS) {
    localStorage.removeItem(`${id}_wooc_ck`)
    localStorage.removeItem(`${id}_wooc_cs`)
  }
}

class WooApiError extends Error {}

async function api<T>(path: string, payload?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/woo/${path}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'manual',
      ...(payload !== undefined && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
    })
  } catch {
    throw new WooApiError('Sin conexión con el servidor')
  }
  if (isSessionResponse(r)) {
    reportSessionExpired()
    throw new WooApiError('La sesión ha caducado')
  }
  const body = (await r.json().catch(() => null)) as (T & { error?: string }) | null
  if (!r.ok) throw new WooApiError(body?.error ?? `El servidor ha dado un error (${r.status})`)
  return body as T
}

/** Lee de una tienda a través de /api/woo. */
class ApiWooReader implements WooReader {
  readonly store: string
  private readonly id: WooStoreId
  constructor(id: WooStoreId) {
    this.id = id
    this.store = WOO_STORES[id].store
  }

  ordersByFilter(opts: { after?: Date; before?: Date; status?: string[] }): Promise<WooOrder[]> {
    const q = new URLSearchParams()
    if (opts.after) q.set('after', opts.after.toISOString())
    if (opts.before) q.set('before', opts.before.toISOString())
    if (opts.status?.length) q.set('status', opts.status.join(','))
    return api(`${this.id}/orders?${q}`)
  }

  async ordersByIds(ids: number[]): Promise<WooOrder[]> {
    if (!ids.length) return []
    // La API acepta hasta 500 por llamada
    const out: WooOrder[] = []
    for (let i = 0; i < ids.length; i += 500) out.push(...(await api<WooOrder[]>(`${this.id}/orders?ids=${ids.slice(i, i + 500).join(',')}`)))
    return out
  }
}

/**
 * Cambia el estado de pedidos en WooCommerce (por su id, no su número). Varios: solo WOO_WRITABLE_STATUSES; uno,
 * cualquier estado de la app (statusAllowed).
 */
export function setWooStatus(id: WooStoreId, orderIds: number[], status: string): Promise<StatusResult> {
  return api(`${id}/orders/status`, { ids: orderIds, status })
}

/** Nota al cliente con el mensaje de seguimiento. El texto lo monta el Worker con la plantilla de la marca. */
export function sendTrackingNote(id: WooStoreId, orderId: number, tracking: string, transport: string): Promise<{ noteId: number }> {
  return api(`${id}/orders/${orderId}/tracking-note`, { tracking, transport })
}

/**
 * Factura un pedido (WP Overnight PDF Invoices) con el prefijo de la tienda. El Worker no factura dos veces el mismo
 * pedido. Devuelve el pedido tal como queda.
 */
export function setWooInvoice(id: WooStoreId, orderId: number, number: number, timestamp: number): Promise<WooOrder> {
  return api(`${id}/orders/${orderId}/invoice`, { number, timestamp })
}

/** Número de factura escrito por el usuario: entero positivo, o null. */
export function parseInvoiceNumber(text: string): number | null {
  const t = text.trim()
  if (!/^\d+$/.test(t)) return null
  const n = Number(t)
  return n > 0 && Number.isSafeInteger(n) ? n : null
}

/** Hoy en formato de <input type="date"> (AAAA-MM-DD, hora local). */
export function todayInput(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Fecha de factura (AAAA-MM-DD) con la hora y minuto actuales, en hora local y en segundos Unix (como la app actual). */
export function invoiceTimestamp(date: string, now = new Date()): number | null {
  const [y, m, d] = date.split('-').map(Number)
  if (!y || !m || !d) return null
  return Math.floor(new Date(y, m - 1, d, now.getHours(), now.getMinutes()).getTime() / 1000)
}

/** Comprueba que el Worker llega a la tienda (claves puestas y válidas). */
export async function connectWoo(id: WooStoreId): Promise<boolean> {
  set(id, { status: 'connecting' })
  try {
    await api(`${id}/ping`)
  } catch (e) {
    set(id, { status: 'error', error: e instanceof Error ? e.message : String(e) })
    return false
  }
  set(id, { status: 'connected', client: new ApiWooReader(id) })
  return true
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useWoo(id: WooStoreId): WooConnection {
  return useSyncExternalStore(subscribe, () => state[id])
}
