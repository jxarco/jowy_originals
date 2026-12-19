import { describe, expect, it } from 'vitest'
import type { MasterData } from './master'
import { transportForItem } from './transport'

const master: MasterData = { products: {}, skuMap: {}, acMessages: {} }

describe('transportForItem', () => {
  it('por defecto, el transporte por defecto', () => {
    expect(transportForItem(master, 'BY-BCS02', 5, 'CTT')).toBe('CTT')
  })
  it('CBL a partir del máximo de su prefijo', () => {
    expect(transportForItem(master, 'JW-DF20', 3, 'CTT')).toBe('CTT')
    expect(transportForItem(master, 'JW-DF20', 4, 'CTT')).toBe('CBL')
    expect(transportForItem(master, 'JW-DF4X', 2)).toBe('CBL')
  })
  it('CBL siempre para los de ALWAYS_CBL', () => {
    expect(transportForItem(master, 'HG-AD24', 1)).toBe('CBL')
  })
})
