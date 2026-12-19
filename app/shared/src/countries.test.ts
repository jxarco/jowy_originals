import { describe, expect, it } from 'vitest'
import { countryCode, normalizeCountry } from './countries'

describe('normalizeCountry', () => {
  it('reconoce los alias', () => {
    expect(normalizeCountry('Spain')).toBe('ESPAÑA')
    expect(normalizeCountry('PT')).toBe('PORTUGAL')
    expect(normalizeCountry('France')).toBe('FRANCIA')
    expect(normalizeCountry('Italia')).toBe('ITALIA')
  })
  it('deja igual lo que no reconoce', () => {
    expect(normalizeCountry('ESPAÑA')).toBe('ESPAÑA')
    expect(normalizeCountry('Alemania')).toBe('Alemania')
  })
})

describe('countryCode', () => {
  it('devuelve el código ISO', () => {
    expect(countryCode('ESPAÑA')).toBe('ES')
    expect(countryCode('FRANCIA')).toBe('FR')
  })
})
