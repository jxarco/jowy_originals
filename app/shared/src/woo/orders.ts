// Pedidos de WooCommerce → filas de "Web: Pedidos" (orders_app.js) y datos de factura (getInvoiceData).

import { normalizeCountry } from '../countries'
import { type MasterData, mapSku } from '../master'
import { formatDateDMY } from '../util/dates'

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

/** Estados que salen en "Web: Pedidos". */
export const WOO_PENDING_STATUSES = ['processing', 'on-hold']

export const WEB_TRANSPORTS = ['CBL', 'SEUR', 'PENDIENTE DE RECOGIDA'] as const

/**
 * Transporte de una línea en "Web: Pedidos". Regla propia de esta pantalla, distinta de la de las plataformas
 * (ver PREGUNTAS_Y_BUGS): JW-D con más de 2 unidades, JW-RT y HG-AD van por CBL; el resto por SEUR.
 */
export function webTransport(order: WooOrder, sku: string, quantity: number): string {
  const lines = order.shipping_lines ?? []
  if (lines.length === 0) return 'ERROR_TRANSPORTE'
  if (lines[0]!.method_id === 'local_pickup') return 'PENDIENTE DE RECOGIDA'
  if ((sku.startsWith('JW-D') && quantity > 2) || sku.startsWith('JW-RT') || sku.startsWith('HG-AD')) return 'CBL'
  return 'SEUR'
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
        transport: webTransport(o, sku, item.quantity),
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

export interface WooInvoice {
  number: number
  numberFormatted: string
  /** d/m/yyyy */
  date: string
}

/** Factura de WP Overnight PDF Invoices guardada en los metadatos del pedido, o null si no está facturado. */
export function wooInvoice(order: WooOrder | undefined): WooInvoice | null {
  const meta = order?.meta_data
  if (!meta) return null
  const find = (key: string) => meta.find((m) => m.key === key)?.value
  const number = find('_wcpdf_invoice_number')
  const date = find('_wcpdf_invoice_date')
  const dateFormatted = find('_wcpdf_invoice_date_formatted')
  const numberData = find('_wcpdf_invoice_number_data') as { number?: unknown } | undefined
  if (!number || !date || !dateFormatted || !numberData) return null
  return {
    number: Number.parseInt(String(numberData.number), 10),
    numberFormatted: String(number),
    date: formatDateDMY(new Date(String(dateFormatted))),
  }
}
