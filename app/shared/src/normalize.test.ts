import { describe, expect, it } from 'vitest'
import { normalizePhone, normalizeZipCode, parsePrice } from './normalize'

describe('normalizeZipCode', () => {
  it('quita espacios y guiones', () => {
    expect(normalizeZipCode('08 185')).toBe('08185')
    expect(normalizeZipCode('1000-001')).toBe('1000001')
  })
  it('no rompe con números ni vacíos', () => {
    expect(normalizeZipCode(8185)).toBe('8185')
    expect(normalizeZipCode(undefined)).toBe('')
    expect(normalizeZipCode(null)).toBe('')
  })
})

describe('normalizePhone', () => {
  it('quita paréntesis', () => {
    expect(normalizePhone('(+34) 600000000')).toBe('+34 600000000')
  })
})

describe('parsePrice', () => {
  it('acepta coma, euro y números', () => {
    expect(parsePrice('12,50 €')).toBe(12.5)
    expect(parsePrice('12.50')).toBe(12.5)
    expect(parsePrice(7)).toBe(7)
  })
  it('devuelve NaN si no es un precio', () => {
    expect(parsePrice('')).toBeNaN()
    expect(parsePrice('abc')).toBeNaN()
    expect(parsePrice(undefined)).toBeNaN()
  })
})
