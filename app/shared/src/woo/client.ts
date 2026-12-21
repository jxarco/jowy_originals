// Cliente de la API REST de WooCommerce (equivale a src/woocomerce.js), SOLO LECTURA. Lo usa el Worker (las claves
// solo están allí); la web lee a través de /api/woo con un `WooReader` (web/src/lib/woo.ts).
// A propósito no tiene PUT/POST: cambiar estados, notas y facturas se añadirá más adelante, con permiso.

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

  private async get<T>(endpoint: string, params: Record<string, string | number> = {}): Promise<WooPage<T>> {
    const url = new URL(`${this.store}/wp-json/wc/v3/${endpoint}`)
    for (const [k, v] of Object.entries(params)) url.searchParams.append(k, String(v))
    url.searchParams.append('consumer_key', this.ck)
    url.searchParams.append('consumer_secret', this.cs)

    let res: Response
    try {
      res = await this.fetchFn(url.toString(), { method: 'GET' })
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
}
