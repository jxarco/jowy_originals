import { COUNTRY_IVA, type Country, isCountry } from '../countries'
import type { PreparedRows } from '../engine/prepare'
import type { PlatformConfig } from '../engine/types'
import { round } from '../util/format'
import type { Row } from '../xlsx'
import { COUNTRY_CODES, type HistoryChannel, type HistoryLine, type LineStatus, MAX_IMPORT_LINES, netAmount, provinceFromZip } from './import'

// De filas de un export de plataforma (ya preparadas por el motor) a líneas del historial (README §20).
// Solo se copian los campos anónimos de HistoryLine: nada de nombres, direcciones ni teléfonos.

const MONTHS: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
  // Abreviados (Temu: "3 nov 2026, 10:12 pm")
  ene: 1, feb: 2, mar: 3, abr: 4, jun: 6, jul: 7, ago: 8, sep: 9, sept: 9, oct: 10, nov: 11, dic: 12,
  // En inglés (Miravia: "23 Jul 2026 21:55")
  jan: 1, apr: 4, may: 5, aug: 8, dec: 12,
}

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null
}

/**
 * Fecha de pedido de un export → AAAA-MM-DD. Admite "10 julio 2026 16:34" (Shein), "2026-07-10 16:34:00",
 * "10/07/2026" o "10-07-2026", y Date. null si no se entiende.
 * `order`: si la fecha con barras es día/mes (por defecto) o mes/día (TikTok: "10/14/2026 4:09:54 PM").
 */
export function toIsoDate(value: unknown, order: 'dmy' | 'mdy' = 'dmy'): string | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : iso(value.getFullYear(), value.getMonth() + 1, value.getDate())
  const s = String(value ?? '').trim().toLowerCase()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  if (m) return iso(+m[1]!, +m[2]!, +m[3]!)
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/.exec(s)
  if (m) return order === 'mdy' ? iso(+m[3]!, +m[1]!, +m[2]!) : iso(+m[3]!, +m[2]!, +m[1]!)
  m = /^(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)\.?\s+(?:de\s+)?(\d{4})/.exec(s)
  if (m && MONTHS[m[2]!]) return iso(+m[3]!, MONTHS[m[2]!]!, +m[1]!)
  return null
}

export interface LinesResult {
  lines: HistoryLine[]
  /** Las mismas líneas, por canal (un lote por canal). Casi siempre solo el de la plataforma. */
  byChannel: Partial<Record<HistoryChannel, HistoryLine[]>>
  /** Filas que no se pueden guardar (sin fecha, país desconocido…): se avisa, el resto se guarda igual. */
  skipped: string[]
}

export interface LinesOptions {
  status?: LineStatus
  /** Lote de etiquetas: fecha de envío (AAAA-MM-DD) y transportista. */
  shippedAt?: string
  carrier?: string
}

/** Líneas del historial de un export preparado. La plataforma tiene que declarar `history` en su config. */
export function historyLines(prepared: PreparedRows, config: PlatformConfig, options: LinesOptions = {}): LinesResult {
  const h = config.history
  if (!h) throw new Error(`${config.name} no guarda historial`)
  const c = config.columns
  const lines: HistoryLine[] = []
  const byChannel: LinesResult['byChannel'] = {}
  const skipped: string[] = []
  const seen = new Set<string>()

  for (const row of prepared.rows) {
    const orderId = String(row[c.order] ?? '').trim()
    const lineKey = String(h.lineKey(row) ?? '').trim()
    const country = row[c.country] as string
    const orderDate = toIsoDate(row[c.orderDate], h.dateOrder)
    const quantity = Number.parseInt(row[c.quantity])
    const platformSku = String(row[c.oldSku] ?? '').trim()
    const channel = h.channel ? h.channel(row) : config.id
    const why = !orderId
      ? 'sin nº de pedido'
      : !lineKey || !platformSku
        ? 'sin SKU'
        : !isCountry(country)
          ? `país desconocido (${country ?? '—'})`
          : !orderDate
            ? `fecha no válida (${String(row[c.orderDate] ?? '—')})`
            : !(quantity > 0)
              ? 'cantidad no válida'
              : !channel
                ? 'canal no detectado'
                : null
    if (why) {
      skipped.push(`${orderId || '?'}: ${why}`)
      continue
    }
    const key = `${channel}\u0000${orderId}\u0000${lineKey}`
    if (seen.has(key)) {
      skipped.push(`${orderId}: línea repetida (${lineKey})`)
      continue
    }
    seen.add(key)

    const price = Number.parseFloat(row[c.price])
    const hasPrice = Number.isFinite(price)
    const sku = String(row[c.sku] ?? '').trim()
    const status = options.status ?? h.status?.(row)
    const line: HistoryLine = {
      orderId,
      lineKey,
      orderDate: orderDate!,
      country: COUNTRY_CODES[country as Country],
      province: provinceFromZip(row[c.zip]),
      platformSku,
      sku: sku || null,
      quantity,
      ...amounts(c.priceKind, hasPrice, quantity, price, country as Country),
      ...(status && { status }),
      ...(options.shippedAt && { shippedAt: options.shippedAt }),
      ...(options.carrier && { carrier: options.carrier }),
    }
    lines.push(line)
    ;(byChannel[channel!] ??= []).push(line)
  }
  return { lines, byChannel, skipped }
}

/** Importes de la línea, con el mismo criterio que el albarán (engine/albaran.ts). */
function amounts(kind: PlatformConfig['columns']['priceKind'], hasPrice: boolean, quantity: number, price: number, country: Country) {
  if (!hasPrice) return { amountNet: null, amountGross: null }
  // Temu (B21): la columna ya es el total de la línea sin IVA
  if (kind === 'lineNet') return { amountNet: round(price), amountGross: round(price * COUNTRY_IVA[country]) }
  // Mirakl, Shein y Miravia: la columna es el total de la línea con IVA
  const units = kind === 'lineGross' ? 1 : quantity
  return { amountNet: netAmount(units, price, country), amountGross: round(units * price) }
}

/** Parte las líneas en lotes que caben en una petición. */
export function chunkLines(lines: HistoryLine[], size = MAX_IMPORT_LINES): HistoryLine[][] {
  const out: HistoryLine[][] = []
  for (let i = 0; i < lines.length; i += size) out.push(lines.slice(i, i + size))
  return out
}

/** Filas que entran en el fichero de etiquetas (las mismas que usa buildLabels). */
export function labelRows(prepared: PreparedRows, config: PlatformConfig): PreparedRows {
  const include = config.labels?.include
  return include ? { ...prepared, rows: prepared.rows.filter((r: Row) => include(r)) } : prepared
}

/** Plataformas conectadas al historial (las que declaran `history`). */
export const historyEnabled = (config: PlatformConfig) => !!config.history
