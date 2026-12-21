import { type StatusResult, WOO_STORE_IDS, WOO_STORES, type WooOrder, type WooReader, type WooStoreId, type WooWritableStatus } from '@jowy/shared'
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
    throw new WooApiError('Sin conexión con la API')
  }
  if (isSessionResponse(r)) {
    reportSessionExpired()
    throw new WooApiError('La sesión ha caducado')
  }
  const body = (await r.json().catch(() => null)) as (T & { error?: string }) | null
  if (!r.ok) throw new WooApiError(body?.error ?? `La API respondió ${r.status}`)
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

/** Cambia el estado de pedidos en WooCommerce (por su id, no su número). Solo los estados que usa la app. */
export function setWooStatus(id: WooStoreId, orderIds: number[], status: WooWritableStatus): Promise<StatusResult> {
  return api(`${id}/orders/status`, { ids: orderIds, status })
}

/** Nota al cliente con el mensaje de seguimiento. El texto lo monta el Worker con la plantilla de la marca. */
export function sendTrackingNote(id: WooStoreId, orderId: number, tracking: string, transport: string): Promise<{ noteId: number }> {
  return api(`${id}/orders/${orderId}/tracking-note`, { tracking, transport })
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
