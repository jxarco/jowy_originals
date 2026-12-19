import { describe, expect, it } from 'vitest'
import {
  breakdown,
  bucketStart,
  change,
  filterLines,
  kpis,
  previousRange,
  productDetail,
  ranking,
  type SaleLine,
  skuFamily,
  timeSeries,
} from './index'

const line = (over: Partial<SaleLine>): SaleLine => ({
  channel: 'shein',
  orderId: '1',
  date: '2026-03-02',
  sku: 'JW-DF20',
  units: 1,
  revenue: 10,
  country: 'ESPAÑA',
  province: '08',
  carrier: 'SEUR',
  customerKey: 'a',
  status: 'ok',
  ...over,
})

const lines: SaleLine[] = [
  line({}),
  line({ sku: 'HG-AD24', units: 2, revenue: 30 }), // mismo pedido
  line({ orderId: '2', date: '2026-03-04', customerKey: 'b', country: 'PORTUGAL', province: null }),
  line({ channel: 'web:jowy', orderId: '2', date: '2026-03-10', units: 3, revenue: 45, carrier: 'CBL' }), // mismo id, otro canal
  line({ orderId: '3', status: 'cancelled', units: 9 }),
]

describe('stats', () => {
  it('familia del SKU', () => {
    expect(skuFamily('JW-DF20')).toBe('JW-DF')
    expect(skuFamily('HG-AD24')).toBe('HG-AD')
    expect(skuFamily('BB-TOALLA')).toBe('BB-TOALLA')
  })

  it('periodo anterior y tramos', () => {
    expect(previousRange({ from: '2026-03-01', to: '2026-03-31' })).toEqual({ from: '2026-01-29', to: '2026-02-28' })
    expect(bucketStart('2026-03-08', 'week')).toBe('2026-03-02') // domingo → lunes
    expect(bucketStart('2026-03-08', 'month')).toBe('2026-03-01')
  })

  it('filtra y excluye cancelados', () => {
    const all = filterLines(lines, { from: '2026-03-01', to: '2026-03-31' })
    expect(all).toHaveLength(4)
    expect(filterLines(lines, { from: '2026-03-01', to: '2026-03-31', channels: ['web:jowy'] })).toHaveLength(1)
    expect(filterLines(lines, { from: '2026-03-01', to: '2026-03-31', family: 'HG-AD' })).toHaveLength(1)
    expect(filterLines(lines, { from: '2026-03-03', to: '2026-03-05', country: 'PORTUGAL' })).toHaveLength(1)
  })

  it('cifras clave: pedidos por canal + id', () => {
    const k = kpis(filterLines(lines, { from: '2026-03-01', to: '2026-03-31' }))
    expect(k).toEqual({ units: 7, orders: 3, revenue: 95, avgTicket: 95 / 3, customers: 2 })
    expect(change(12, 10)).toBeCloseTo(0.2)
    expect(change(5, 0)).toBeNull()
  })

  it('serie con tramos vacíos y por canal', () => {
    const ok = filterLines(lines, { from: '2026-03-01', to: '2026-03-31' })
    const { points } = timeSeries(ok, { from: '2026-03-01', to: '2026-03-15' }, 'week', 'units')
    expect(points.map((p) => [p.date, p.total])).toEqual([
      ['2026-02-23', 0],
      ['2026-03-02', 4],
      ['2026-03-09', 3],
    ])
    const byChannel = timeSeries(ok, { from: '2026-03-01', to: '2026-03-31' }, 'month', 'revenue', 'channel')
    expect(byChannel.keys).toEqual(['shein', 'web:jowy'])
    expect(byChannel.points).toEqual([{ date: '2026-03-01', shein: 50, 'web:jowy': 45 }])
  })

  it('ranking, reparto y ficha', () => {
    const ok = filterLines(lines, { from: '2026-03-01', to: '2026-03-31' })
    const r = ranking(ok, [line({ units: 4 })])
    expect(r.map((x) => [x.sku, x.units, x.orders, x.prevUnits])).toEqual([
      ['JW-DF20', 5, 3, 4],
      ['HG-AD24', 2, 1, 0],
    ])
    expect(breakdown(ok, 'province', 'units')).toEqual([
      { key: '08', value: 6 },
      { key: 'Sin dato', value: 1 },
    ])
    const d = productDetail(ok, 'JW-DF20')
    expect(d.kpis.units).toBe(5)
    expect(d.avgPrice).toEqual([
      { key: 'web:jowy', value: 15 },
      { key: 'shein', value: 10 },
    ])
  })
})
