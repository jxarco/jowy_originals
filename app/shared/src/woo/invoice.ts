// Factura de WP Overnight PDF Invoices en los metadatos del pedido. Aparte de orders.ts para que el Worker no cargue
// el mapa de SKUs (y con él la lectura de xlsx).

import { formatDateDMY } from '../util/dates'
import type { WooOrder } from './orders'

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
