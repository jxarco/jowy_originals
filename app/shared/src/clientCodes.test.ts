import { describe, expect, it } from 'vitest'
import { type ClientCodeTable, getClientCode } from './clientCodes'

// Códigos inventados: los reales se portarán aparte
const table: ClientCodeTable = {
  shein: { ESPAÑA: { 2025: '100', 2026: '200' } },
  temu: { ESPAÑA: { 2026: '300' } },
}

describe('getClientCode', () => {
  it('usa el código del año pedido', () => {
    expect(getClientCode(table, 'shein', 'ESPAÑA', 2025)).toBe('100')
    expect(getClientCode(table, 'shein', 'ESPAÑA', 2026)).toBe('200')
  })
  it('si el año no tiene código, usa el último anterior (2027 → 2026)', () => {
    expect(getClientCode(table, 'shein', 'ESPAÑA', 2027)).toBe('200')
    expect(getClientCode(table, 'temu', 'ESPAÑA', 2028)).toBe('300')
  })
  it('no usa años posteriores', () => {
    expect(getClientCode(table, 'temu', 'ESPAÑA', 2025)).toBeUndefined()
  })
  it('undefined si no hay códigos para esa plataforma o país', () => {
    expect(getClientCode(table, 'temu', 'PORTUGAL', 2026)).toBeUndefined()
    expect(getClientCode(table, 'worten', 'ESPAÑA', 2026)).toBeUndefined()
  })
})
