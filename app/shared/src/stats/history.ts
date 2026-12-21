import { COUNTRY_CODES } from '../history/import'
import { type MasterData, packComponents } from '../master'
import { round } from '../util/format'
import type { SaleLine } from './index'

// Del historial de pedidos (D1) a las líneas de venta del Dashboard y las fichas de producto.

/** Una línea tal como la devuelve `GET /api/history/lines`. */
export interface HistoryRow {
  channel: string
  orderId: string
  orderDate: string
  /** ES, PT, FR, IT. */
  country: string
  province: string | null
  platformSku: string
  sku: string | null
  quantity: number
  amountNet: number | null
  amountGross: number | null
  status: string
  carrier: string | null
}

const COUNTRY_NAMES: Record<string, string> = Object.fromEntries(Object.entries(COUNTRY_CODES).map(([name, code]) => [code, name]))

const STATUS: Record<string, SaleLine['status']> = { cancelled: 'cancelled', returned: 'refunded' }

/**
 * Cada línea de D1 en una o varias líneas de venta: los packs se desglosan en sus productos (unidades × las del
 * pack, y el importe repartido con `price_distr`), como en el LAL. Importe: sin IVA (`amount_net`, el del albarán).
 * Sin SKU interno (no estaba en el mapa) sale con el de la plataforma. D1 no guarda clientes: `customerKey` es null.
 */
export function saleLinesFromHistory(rows: readonly HistoryRow[], master: MasterData | null): SaleLine[] {
  const out: SaleLine[] = []
  for (const r of rows) {
    const sku = r.sku ?? r.platformSku
    const packUnits = master?.skuMap[r.platformSku]?.quantity ?? 1
    const parts = master ? packComponents(master, sku) : [{ sku, price: 1 }]
    for (const part of parts) {
      out.push({
        channel: r.channel,
        orderId: r.orderId,
        date: r.orderDate,
        sku: part.sku,
        units: r.quantity * packUnits,
        revenue: round((r.amountNet ?? 0) * (part.price ?? 1 / parts.length)),
        country: COUNTRY_NAMES[r.country] ?? r.country,
        province: r.province,
        carrier: r.carrier,
        customerKey: null,
        status: STATUS[r.status] ?? 'ok',
      })
    }
  }
  return out
}
