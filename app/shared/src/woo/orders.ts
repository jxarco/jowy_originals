// Pedidos de WooCommerce → filas de "Web: Pedidos" (orders_app.js) y datos de factura (getInvoiceData).

import { normalizeCountry } from '../countries'
import { type MasterData, mapSku } from '../master'
import { transportForItem } from '../transport'
import { formatDateDMY } from '../util/dates'
export { type WooInvoice, wooInvoice } from './invoice'

/** Lo que se usa de un pedido de la API (wc/v3/orders). */
export interface WooOrder {
  id: number
  number: string
  status: string
  date_created: string
  payment_method_title?: string
  shipping?: { country?: string }
  shipping_lines?: { method_id?: string }[]
  line_items?: WooLineItem[]
  meta_data?: { key: string; value: unknown }[]
  wpo_wcpdf_invoice_number?: string
}

export interface WooLineItem {
  name?: string
  sku?: string
  quantity: number
  image?: { src?: string }
}


/** Estados que salen en "Web: Pedidos". */
export const WOO_PENDING_STATUSES = ['processing', 'on-hold']

export const WEB_TRANSPORTS = ['CBL', 'SEUR', 'PENDIENTE DE RECOGIDA'] as const

/**
 * Transporte de una línea en "Web: Pedidos". CBL o SEUR, con las mismas reglas que las plataformas (perfil de empresa).
 */
export function webTransport(master: MasterData, order: WooOrder, sku: string, quantity: number): string {
  const lines = order.shipping_lines ?? []
  if (lines.length === 0) return 'ERROR_TRANSPORTE'
  if (lines[0]!.method_id === 'local_pickup') return 'PENDIENTE DE RECOGIDA'
  return transportForItem(master, sku, quantity)
}

export interface WebOrderLine {
  orderNumber: string
  payment: string
  image: string
  productName: string
  /** d/m/yyyy */
  date: string
  sku: string
  quantity: number
  transport: string
  platform: string
  country: string
  /** Nº de pedido, + " TRANSFERENCIA" si está en espera. */
  notes: string
}

/** Una fila por producto de cada pedido, como la tabla de "Web: Pedidos". */
export function webOrderLines(orders: WooOrder[], master: MasterData): WebOrderLine[] {
  const out: WebOrderLine[] = []
  for (const o of orders) {
    for (const item of o.line_items ?? []) {
      const sku = mapSku(master, item.sku ?? '').sku
      out.push({
        orderNumber: String(o.number),
        payment: o.payment_method_title ?? '',
        image: item.image?.src ?? '',
        productName: item.name ?? '',
        date: formatDateDMY(new Date(o.date_created)),
        sku,
        quantity: item.quantity,
        transport: webTransport(master, o, sku, item.quantity),
        platform: 'WEB',
        country: normalizeCountry(o.shipping?.country ?? ''),
        notes: `${o.number}${o.status === 'on-hold' ? ' TRANSFERENCIA' : ''}`,
      })
    }
  }
  return out
}

/** Lo que copia el botón "Copiar" para pegar en el Excel de stock (con una columna vacía de descripción). */
export function webOrderLineTsv(l: WebOrderLine): string {
  return [l.date, l.sku, '', l.quantity, l.transport, l.platform, l.country, l.notes].join('\t')
}

