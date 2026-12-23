import { describe, expect, it } from 'vitest'
import type { MasterData } from './master'
import { defaultProfile } from './profile'
import { transportForItem } from './transport'

const master: MasterData = { products: {}, skuMap: {}, acMessages: {}, profile: defaultProfile() }

describe('transportForItem', () => {
  it('por defecto, el transporte por defecto', () => {
    expect(transportForItem(master, 'BY-BCS02', 5, 'CTT')).toBe('CTT')
  })
  it('CBL a partir del máximo de su prefijo', () => {
    expect(transportForItem(master, 'JW-DF20', 3, 'CTT')).toBe('CTT')
    expect(transportForItem(master, 'JW-DF20', 4, 'CTT')).toBe('CBL')
    expect(transportForItem(master, 'JW-DF4X', 2)).toBe('CBL')
  })
  it('usa las reglas del perfil, no las del código', () => {
    const profile = { ...defaultProfile(), cblRules: [{ prefix: 'BY-', max: 1 }], alwaysCbl: ['JW-X'] }
    const edited = { ...master, profile }
    expect(transportForItem(edited, 'BY-BCS02', 2)).toBe('CBL')
    expect(transportForItem(edited, 'JW-X', 1)).toBe('CBL')
    expect(transportForItem(edited, 'JW-DF20', 50)).toBe('SEUR')
    expect(transportForItem(edited, 'HG-AD24', 1)).toBe('SEUR')
  })
  it('CBL siempre para los de ALWAYS_CBL', () => {
    expect(transportForItem(master, 'HG-AD24', 1)).toBe('CBL')
  })
})
