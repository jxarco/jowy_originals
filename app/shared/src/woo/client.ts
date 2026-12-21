// Cliente de la API REST de WooCommerce (equivale a src/woocomerce.js). Lo usa el Worker (las claves solo están allí);
// la web pasa por /api/woo (web/src/lib/woo.ts).
// Escrituras: solo las que usa la app, una a una y con permiso. Hoy, el cambio de estado (statusAllowed) y la
// nota al cliente (el mensaje de seguimiento) y la factura de WP Overnight PDF Invoices.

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

/** Estados de pedido con su nombre en la app (core.orderStatus). */
export const WOO_ORDER_STATUS: Record<string, string> = {
  'pending': 'Pendiente de pago',
  'processing': 'Procesando',
  'on-hold': 'En espera',
  'enviado': 'Enviado',
  'completed': 'Completado',
  'cancelled': 'Cancelado',
  'refunded': 'Reembolsado',
  'failed': 'Fallido',
  'trash': 'Borrador',
  'recordatorio-rese': '1a Reseña',
}

/** Estados a los que la app pasa pedidos en lote ("Marcar como…" de Gestión de pedidos). */
export const WOO_WRITABLE_STATUSES = ['enviado', 'recordatorio-rese', 'completed'] as const
export type WooWritableStatus = (typeof WOO_WRITABLE_STATUSES)[number]

/**
 * ¿Se puede pasar a `status` este número de pedidos? Uno solo ("Guardar estado" del pedido suelto, como la app
 * actual): cualquier estado de WOO_ORDER_STATUS. Varios: solo WOO_WRITABLE_STATUSES.
 */
export function statusAllowed(status: unknown, count: number): boolean {
  if (typeof status !== 'string') return false
  if (count === 1) return Object.hasOwn(WOO_ORDER_STATUS, status)
  return (WOO_WRITABLE_STATUSES as readonly string[]).includes(status)
}

/** Resultado de un cambio de estado: los que se han cambiado y los que no (con el motivo de WooCommerce). */
export interface StatusResult {
  updated: { id: number; status: string }[]
  failed: { id: number; error: string }[]
}

/**
 * Agente de usuario de las peticiones a WooCommerce. Wordfence (Bathby) bloquea la IP que hace un POST sin agente ni
 * referente (21/12/2026: bloqueó la del usuario al probar en local). El navegador lo pone solo; el Worker, no.
 */
export const USER_AGENT = 'InoutTools/1.0 (+https://tools.comercialhxg.workers.dev)'

/** Datos de una factura nueva. `timestamp`: segundos Unix de la fecha y hora de factura (la web la calcula en hora local). */
export interface InvoiceInput {
  number: number
  timestamp: number
  prefix: string
  suffix?: string
  padding?: number
}

/**
 * Cuerpo del PUT que factura un pedido, idéntico al de updateInvoice de la app actual: el número con formato
 * (`<prefijo><número con ceros>`) y los metadatos que guarda WP Overnight PDF Invoices.
 */
export function invoicePayload(orderId: number, { number, timestamp, prefix, suffix = '', padding = 6 }: InvoiceInput) {
  const formattedNumber = `${prefix}${String(number).padStart(padding, '0')}${suffix}`
  return {
    wpo_wcpdf_invoice_number: formattedNumber,
    meta_data: [
      {
        key: '_wcpdf_invoice_number_data',
        value: { number, formatted_number: formattedNumber, prefix, suffix, document_type: 'invoice', order_id: orderId, padding },
      },
      { key: '_wcpdf_invoice_number', value: formattedNumber },
      { key: '_wcpdf_invoice_date', value: timestamp },
      { key: '_wcpdf_invoice_date_formatted', value: new Date(timestamp * 1000).toISOString() },
      { key: '_wcpdf_invoice_display_date', value: 'document_date' },
      { key: '_wcpdf_invoice_creation_trigger', value: 'document_data' },
    ],
  }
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
        body === undefined
          ? { method, headers: { 'User-Agent': USER_AGENT } }
          : { method, headers: { 'User-Agent': USER_AGENT, 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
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
  async setStatus(ids: number[], status: string): Promise<StatusResult> {
    if (!statusAllowed(status, ids.length)) throw new WooError(`Estado no permitido: ${status}`)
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

  /** Un pedido. */
  async order(orderId: number): Promise<WooOrder> {
    return (await this.get<WooOrder>(`orders/${orderId}`)).data
  }

  /** Factura el pedido (updateInvoice). Devuelve el pedido tal como queda. */
  async setInvoice(orderId: number, input: InvoiceInput): Promise<WooOrder> {
    return (await this.request<WooOrder>('PUT', `orders/${orderId}`, {}, invoicePayload(orderId, input))).data
  }

  /** Nota al cliente en el pedido (createOrderNote): WooCommerce se la manda por email. Devuelve el id de la nota. */
  async addCustomerNote(orderId: number, note: string): Promise<number> {
    const r = await this.request<{ id: number }>('POST', `orders/${orderId}/notes`, {}, { note, customer_note: true })
    return r.data.id
  }
}
