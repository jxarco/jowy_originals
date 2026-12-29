import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readPlatformRows } from '../detect'
import { buildAlbaran } from '../engine/albaran'
import { prepareRows } from '../engine/prepare'
import { COL } from '../engine/types'
import { historyLines } from '../history/lines'
import { normalizePrice } from '../normalize'
import { shein } from '../platforms/shein'
import { round } from '../util/format'
import type { Row } from '../xlsx'
import { golden, hasGoldenDir, loadMaster, readBytes } from './helpers'
import { goldenSuite } from './suite'

const PRICE = shein.columns.price
const keyOf = (r: Row) => `${r[COL.ORDER]}|${r[COL.SKU]}`

/** B1: la app actual cobra todas las unidades de un mismo pedido y SKU al precio de la primera. */
function firstPriceForAll(rows: Row[]): Row[] {
  const first = new Map<string, unknown>()
  for (const r of rows) if (!first.has(keyOf(r))) first.set(keyOf(r), r[PRICE])
  return rows.map((r) => ({ ...r, [PRICE]: first.get(keyOf(r)) }))
}

// Generados con la app actual (v1.9) el 19/12/2026, albarán nº 10. IVA y ZIP: los dos inputs juntos.
goldenSuite({
  config: shein,
  date: new Date(2026, 11, 19),
  albNumber: 10,
  stock: [
    ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/OUTPUT_STOCK_SHEIN.txt'],
    ['SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx', 'SHEIN/OUTPUT_STOCK_SHEIN_2.txt'],
  ],
  labels: [
    ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/OUTPUT_ETIQUETAS_SHEIN_1.xlsx'],
    ['SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx', 'SHEIN/OUTPUT_ETIQUETAS_SHEIN_2.xlsx'],
  ],
  albaran: {
    inputs: ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx'],
    iva: 'SHEIN/OUTPUT_IVA_SHEIN.xlsx',
    zip: 'SHEIN/OUTPUT_ALBARANES_SHEIN.zip',
  },
  asOldApp: firstPriceForAll,
  expectedNames: { labels: 'ETIQUETAS_SEUR_SHEIN_19_12_2026.xlsx', iva: 'IVA_SHEIN_SEMANA_51.xlsx' },
})

describe.skipIf(!hasGoldenDir())('Shein: lo declarado es la suma del precio de cada unidad', () => {
  const read = (file: string) => readPlatformRows(readBytes(golden(file)), shein, 'orders')
  const day = () => `22_12_2026/pedidos/${readdirSync(golden('22_12_2026/pedidos')).find((f) => f.startsWith('Shein'))}`
  const declared = (rows: Row[]) => {
    const prepared = prepareRows(rows, shein, loadMaster(), 'albaran')
    const { income } = buildAlbaran(prepared, shein, { date: new Date(2026, 11, 19), albNumber: 10 })
    const history = historyLines(prepared, shein).lines.reduce((t, l) => t + l.amountGross!, 0)
    return { albaran: round(Object.values(income).reduce((t, i) => t + i.gross, 0)), history: round(history) }
  }
  const paid = (rows: Row[]) => round(rows.reduce((t, r) => t + Number.parseFloat(String(normalizePrice(r[PRICE]))), 0))

  it.each([
    ['semana de prueba 1', () => 'SHEIN/INPUT_PEDIDOS_SHEIN.xlsx'],
    ['semana de prueba 2', () => 'SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx'],
    ['22/12', day],
  ])('%s', (_, file) => {
    const rows = read(file())
    expect(declared(rows)).toEqual({ albaran: paid(rows), history: paid(rows) })
  })

  it('respecto a la app actual solo cambia un pedido: 79,94 € en vez de 19,90 €', () => {
    const rows = ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx'].flatMap(read)
    const old = firstPriceForAll(rows)
    expect(new Set(rows.filter((r, i) => r[PRICE] !== old[i]![PRICE]).map(keyOf)).size).toBe(1)
    expect(round(declared(rows).albaran - declared(old).albaran)).toBe(60.04)
  })
})
