import { describe, expect, it } from 'vitest'
import { checkImport, HISTORY_CHANNELS, MAX_IMPORT_LINES, netAmount, provinceFromZip, type HistoryLine } from './import'

const line = (over: Partial<HistoryLine> & Record<string, unknown> = {}): HistoryLine => ({
  orderId: 'GSH123',
  lineKey: '1',
  orderDate: '2026-12-01',
  country: 'ES',
  province: '08',
  platformSku: 'SKU-PLAT',
  sku: 'JW-D20',
  quantity: 2,
  amountNet: 33.06,
  amountGross: 40,
  ...over,
})
const payload = (lines: unknown[] = [line()], over: Record<string, unknown> = {}) => ({ channel: 'shein', kind: 'orders', lines, ...over })

describe('checkImport', () => {
  it('acepta un lote bueno', () => {
    expect(checkImport(payload()).ok).toBe(true)
    expect(checkImport(payload([line({ status: 'shipped', shippedAt: '2026-12-02', carrier: 'SEUR', tracking: 'X1' })])).ok).toBe(true)
  })

  it('tiene canales de plataformas y tiendas web', () => {
    expect(HISTORY_CHANNELS).toContain('leroy-merlin')
    expect(HISTORY_CHANNELS).toContain('web-bathby')
    expect(checkImport(payload(undefined, { channel: 'web-jowy' })).ok).toBe(true)
  })

  it('rechaza datos personales (cualquier campo que no esté en la lista)', () => {
    const r = checkImport(payload([line({ clientName: 'Ana' })]))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toContain('clientName')
    expect(checkImport(payload(undefined, { email: 'a@b.c' })).ok).toBe(false)
  })

  it.each([
    ['canal', payload(undefined, { channel: 'amazon' })],
    ['tipo', payload(undefined, { kind: 'albaran' })],
    ['sin líneas', payload([])],
    ['fecha', payload([line({ orderDate: '01/12/2026' })])],
    ['país', payload([line({ country: 'ESPAÑA' })])],
    ['provincia', payload([line({ province: '8' })])],
    ['cantidad', payload([line({ quantity: 0 })])],
    ['importe', payload([line({ amountNet: Number.NaN })])],
    ['estado', payload([line({ status: 'perdido' as never })])],
    ['huella', payload(undefined, { file: { hash: 'abc', name: 'x.xlsx' } })],
    ['línea repetida', payload([line(), line()])],
  ])('rechaza: %s', (_, p) => {
    expect(checkImport(p).ok).toBe(false)
  })

  it('limita las líneas por lote', () => {
    const many = Array.from({ length: MAX_IMPORT_LINES + 1 }, (_, i) => line({ lineKey: String(i) }))
    expect(checkImport(payload(many)).ok).toBe(false)
  })
})

describe('netAmount', () => {
  it('es cantidad × PVP / IVA del país, redondeado como el albarán', () => {
    expect(netAmount(2, 20, 'ESPAÑA')).toBe(33.06)
    expect(netAmount(1, 24.6, 'PORTUGAL')).toBe(20)
    expect(netAmount(3, 9.99, 'FRANCIA')).toBe(24.98)
  })
})

describe('provinceFromZip', () => {
  it('saca los 2 primeros dígitos', () => {
    expect(provinceFromZip('08001')).toBe('08')
    expect(provinceFromZip(' 4700-123')).toBe('47')
    expect(provinceFromZip('AB1')).toBeNull()
    expect(provinceFromZip(null)).toBeNull()
  })
})
