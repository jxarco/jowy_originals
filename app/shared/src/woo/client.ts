// Cliente de la API REST de WooCommerce (equivale a src/woocomerce.js). Lo usa el Worker (las claves solo están allí);
// la web pasa por /api/woo (web/src/lib/woo.ts).
// Escrituras: solo las que usa la app, una a una y con permiso. Hoy, el cambio de estado (WOO_WRITABLE_STATUSES).
// Notas y facturas, más adelante.

import type { WooOrder } from './orders'

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

export interface WooPage<T> {
  data: T
  total: number
  totalPages: number
}

export class WooError extends Error {
  readonly status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

/** Lo que la app lee de una tienda. Lo cumplen WooClient (Worker) y el cliente de la web por /api/woo. */
export interface WooReader {
  readonly store: string
  ordersByFilter(opts: { after?: Date; before?: Date; status?: string[] }): Promise<WooOrder[]>
  ordersByIds(ids: number[]): Promise<WooOrder[]>
}

/** Estados a los que la app puede pasar un pedido ("Marcar como…" de Gestión de pedidos). */
export const WOO_WRITABLE_STATUSES = ['enviado', 'recordatorio-rese', 'completed'] as const
export type WooWritableStatus = (typeof WOO_WRITABLE_STATUSES)[number]

/** Resultado de un cambio de estado: los que se han cambiado y los que no (con el motivo de WooCommerce). */
export interface StatusResult {
  updated: { id: number; status: string }[]
  failed: { id: number; error: string }[]
}

export class WooClient implements WooReader {
  readonly store: string
  private readonly ck: string
  private readonly cs: string
  private readonly fetchFn: FetchFn

  constructor(store: string, ck: string, cs: string, fetchFn: FetchFn = (url, init) => globalThis.fetch(url, init)) {
    this.store = store.replace(/\/$/, '')
    this.ck = ck
    this.cs = cs
    this.fetchFn = fetchFn
  }

  private get<T>(endpoint: string, params: Record<string, string | number> = {}): Promise<WooPage<T>> {
    return this.request<T>('GET', endpoint, params)
  }

  private async request<T>(method: 'GET' | 'PUT' | 'POST', endpoint: string, params: Record<string, string | number> = {}, body?: unknown): Promise<WooPage<T>> {
    const url = new URL(`${this.store}/wp-json/wc/v3/${endpoint}`)
    for (const [k, v] of Object.entries(params)) url.searchParams.append(k, String(v))
    url.searchParams.append('consumer_key', this.ck)
    url.searchParams.append('consumer_secret', this.cs)

    let res: Response
    try {
      res = await this.fetchFn(
        url.toString(),
        body === undefined ? { method } : { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      )
    } catch (e) {
      throw new WooError(`No se pudo conectar con ${this.store} (${e instanceof Error ? e.message : String(e)})`)
    }
    if (!res.ok) {
      let detail = ''
      try {
        const body = (await res.json()) as { message?: string }
        detail = body.message ?? ''
      } catch {
        // sin cuerpo JSON
      }
      throw new WooError(`WooCommerce ${res.status}${detail ? `: ${detail}` : ''}`, res.status)
    }
    return {
      data: (await res.json()) as T,
      total: Number(res.headers.get('X-WP-Total') ?? 0),
      totalPages: Number(res.headers.get('X-WP-TotalPages') ?? 0),
    }
  }

  private async getAllPages<T>(endpoint: string, params: Record<string, string | number>): Promise<T[]> {
    const all: T[] = []
    for (let page = 1; ; page++) {
      const r = await this.get<T[]>(endpoint, { ...params, page })
      all.push(...r.data)
      if (page >= r.totalPages) break
    }
    return all
  }

  /** Comprueba tienda y claves (checkConnection). */
  async ping(): Promise<void> {
    await this.get('')
  }

  /** Pedidos por fecha de creación y estado, todas las páginas (getAllOrdersByFilter). */
  ordersByFilter(opts: { after?: Date; before?: Date; status?: string[] }): Promise<WooOrder[]> {
    const params: Record<string, string | number> = { per_page: 100 }
    if (opts.after) params.after = opts.after.toISOString()
    if (opts.before) params.before = opts.before.toISOString()
    if (opts.status?.length) params.status = opts.status.join(',')
    return this.getAllPages<WooOrder>('orders', params)
  }

  /** Pedidos por id, todas las páginas (getAllOrdersByIds). */
  ordersByIds(ids: number[]): Promise<WooOrder[]> {
    if (!ids.length) return Promise.resolve([])
    const params: Record<string, string | number> = { per_page: 100 }
    ids.forEach((id, i) => {
      params[`include[${i}]`] = id
    })
    return this.getAllPages<WooOrder>('orders', params)
  }

  /**
   * Cambia el estado de uno o varios pedidos (updateOrderStatus / batchUpdateOrders). Uno: PUT orders/<id>;
   * varios: POST orders/batch, de 100 en 100 (el máximo de WooCommerce).
   */
  async setStatus(ids: number[], status: WooWritableStatus): Promise<StatusResult> {
    if (!(WOO_WRITABLE_STATUSES as readonly string[]).includes(status)) throw new WooError(`Estado no permitido: ${status}`)
    const result: StatusResult = { updated: [], failed: [] }
    if (ids.length === 1) {
      const r = await this.request<{ id: number; status: string }>('PUT', `orders/${ids[0]}`, {}, { status })
      result.updated.push({ id: r.data.id, status: r.data.status })
      return result
    }
    for (let i = 0; i < ids.length; i += 100) {
      const update = ids.slice(i, i + 100).map((id) => ({ id, status }))
      const r = await this.request<{ update?: { id: number; status?: string; error?: { message?: string } }[] }>('POST', 'orders/batch', {}, { update })
      for (const u of r.data.update ?? []) {
        if (u.error) result.failed.push({ id: u.id, error: u.error.message ?? 'Error de WooCommerce' })
        else result.updated.push({ id: u.id, status: u.status ?? status })
      }
    }
    return result
  }
}
