import { stripTags } from '../util/format'
import type { Row } from '../xlsx'
import { packUnitsOf, type PreparedRows } from './prepare'
import type { PlatformConfig } from './types'

// Listado de stock (BaseApp.getStockListTable + copyStockToClipboard).

export interface StockRow {
  fecha: string
  sku: string
  unidades: number
  transporte: string
  plataforma: string
  pais: string
  observaciones: string
}

let uniqueCounter = 0

export function buildStockList(prepared: PreparedRows, config: PlatformConfig, fecha: string): StockRow[] {
  const c = config.columns
  const { rows, ctx } = prepared

  // Una fila por línea del export, y qué filas son del mismo pedido
  const orderIndexes = new Map<unknown, number[]>()
  const lines: (StockRow | undefined)[] = rows.map((row: Row, index) => {
    const order = row[c.order]
    orderIndexes.set(order, [...(orderIndexes.get(order) ?? []), index])
    return {
      fecha,
      sku: row[c.sku] ?? '',
      unidades: Number.parseInt(row[c.quantity]) * packUnitsOf(ctx, row[c.oldSku]),
      transporte: typeof config.stock.transport === 'function' ? config.stock.transport(row) : config.stock.transport,
      plataforma: typeof config.stock.platform === 'function' ? config.stock.platform(row) : config.stock.platform,
      pais: row[c.country] ?? '',
      observaciones: row['Observaciones'] ?? '',
    }
  })

  // Pedidos con varias líneas: se juntan en la primera ("SKU1 x 2 + SKU2") con 1 unidad y "Mismo pedido"
  for (const indexes of orderIndexes.values()) {
    if (indexes.length < 2) continue
    const [first, ...rest] = indexes
    const finalRow = lines[first!]!
    const trail = rest.reduce((acc, i) => {
      const line = lines[i]!
      return acc + ` + ${line.sku}${line.unidades > 1 ? ` x ${line.unidades}` : ''}`
    }, finalRow.unidades > 1 ? ` x ${finalRow.unidades}` : '')
    for (const i of rest) lines[i] = undefined
    finalRow.sku += trail
    finalRow.unidades = 1
    finalRow.observaciones = 'Mismo pedido'
  }

  // Se suman las unidades del mismo SKU y país (salvo pedidos de más de 1 unidad y los JW-T60)
  const result: StockRow[] = []
  const bySku = new Map<string, number>()
  for (const line of lines) {
    if (!line) continue
    let key = `${line.sku}_${line.pais}`
    if (key.includes('JW-T60')) key += `_${++uniqueCounter}`
    if (line.unidades > 1) {
      line.observaciones = 'Mismo pedido'
      result.push(line)
      continue
    }
    const idx = bySku.get(key)
    if (idx === undefined) {
      bySku.set(key, result.length)
      result.push(line)
    } else {
      result[idx]!.unidades += line.unidades
    }
  }

  return result
}

/** Texto para pegar en el Excel de stock: FECHA, REF, DESCRIPCIÓN (?), UNIDADES, TRANSPORTE, PLATAFORMA, PAÍS, OBSERVACIONES. */
export function stockToTsv(stock: StockRow[]): string {
  const clean = (v: unknown) => (typeof v === 'string' && v.includes('<') ? stripTags(v) : v)
  return stock
    .map((s) =>
      [s.fecha, s.sku, '?', s.unidades, s.transporte, s.plataforma, s.pais, s.observaciones].map(clean).join('\t'),
    )
    .join('\n')
}
