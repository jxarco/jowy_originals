import { describe, expect, it } from 'vitest'
import { tiktok } from '../platforms/tiktok'
import { defaultProfile } from '../profile'
import type { PreparedRows } from './prepare'
import { applyTrackingFixes, buildTracking, trackingToTsv } from './tracking'

// Datos inventados (sin datos reales de clientes)
const prepared: PreparedRows = {
  ctx: { master: { products: {}, skuMap: {}, acMessages: {}, profile: defaultProfile() }, packUnits: {} },
  warnings: [],
  rows: [
    { 'Order ID': '1', Recipient: 'Ana Pérez', Transport: 'CTT' },
    { 'Order ID': '2', Recipient: 'Luis Gil', Transport: 'CTT' },
    { 'Order ID': '3', Recipient: 'Eva Sanz', Transport: 'CBL' },
  ],
}

describe('buildTracking', () => {
  const result = buildTracking(prepared, tiktok, [{ Destinatario: 'ana pérez', 'Nº de envío': 'T-1' }])
  const col = (result.data[0] as string[]).indexOf('ID de seguimiento')

  it('cruza por nombre sin distinguir mayúsculas y salta los de CBL', () => {
    expect(result.data).toHaveLength(3) // cabecera + 2 (el de CBL no entra)
    expect(result.data[1]![col]).toBe('T-1')
  })

  it('avisa de los que no tienen tracking y permite escribirlo a mano', () => {
    expect(result.errors).toEqual([{ row: 1, name: 'LUIS GIL', uid: '2' }])
    expect(result.data[2]![col]).toBe('')
    const fixed = applyTrackingFixes(result, tiktok, { 1: 'T-2' })
    expect(fixed[2]![col]).toBe('T-2')
    expect(result.data[2]![col]).toBe('') // no modifica el original
  })

  it('TSV sin cabecera', () => {
    expect(trackingToTsv(result.data).split('\n')).toHaveLength(2)
  })
})
