import { describe, expect, it } from 'vitest'
import type { MasterData } from '../master'
import { type HistoryRow, saleLinesFromHistory } from './history'

const row = (over: Partial<HistoryRow> = {}): HistoryRow => ({
  channel: 'shein',
  orderId: 'P1',
  orderDate: '2026-12-01',
  country: 'ES',
  province: '08',
  platformSku: 'PLAT-1',
  sku: 'JW-DF20',
  quantity: 2,
  amountNet: 20,
  amountGross: 24.2,
  status: 'shipped',
  carrier: 'SEUR',
  ...over,
})

const master = {
  products: {},
  acMessages: {},
  skuMap: {
    'PACK-2': { skus: ['JW-DF20'], prices: [1], quantity: 2 },
    'PACK-MIX': { skus: ['JW-DF20', 'JW-DT20'], prices: [0.75, 0.25], quantity: 1 },
  },
} as unknown as MasterData

describe('saleLinesFromHistory', () => {
  it('pasa la línea tal cual, con el país por nombre y el importe sin IVA', () => {
    expect(saleLinesFromHistory([row()], master)).toEqual([
      { channel: 'shein', orderId: 'P1', date: '2026-12-01', sku: 'JW-DF20', units: 2, revenue: 20, country: 'ESPAÑA', province: '08', carrier: 'SEUR', customerKey: null, status: 'ok' },
    ])
  })

  it('multiplica las unidades de los packs de un producto', () => {
    const [l] = saleLinesFromHistory([row({ platformSku: 'PACK-2', quantity: 3 })], master)
    expect(l).toMatchObject({ sku: 'JW-DF20', units: 6, revenue: 20 })
  })

  it('desglosa los packs de varios productos repartiendo el importe', () => {
    const lines = saleLinesFromHistory([row({ platformSku: 'PACK-MIX', sku: 'PACK-MIX', quantity: 1 })], master)
    expect(lines.map((l) => [l.sku, l.units, l.revenue])).toEqual([
      ['JW-DF20', 1, 15],
      ['JW-DT20', 1, 5],
    ])
  })

  it('cancelado y devuelto no cuentan como venta; sin SKU interno sale el de la plataforma', () => {
    const lines = saleLinesFromHistory([row({ status: 'cancelled' }), row({ status: 'returned' }), row({ sku: null, status: 'received', amountNet: null })], null)
    expect(lines.map((l) => [l.status, l.sku, l.revenue])).toEqual([
      ['cancelled', 'JW-DF20', 20],
      ['refunded', 'JW-DF20', 20],
      ['ok', 'PLAT-1', 0],
    ])
  })
})
