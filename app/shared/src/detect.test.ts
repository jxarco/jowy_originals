import { describe, expect, it } from 'vitest'
import { detectedPlatforms, detectFile, detectFromAoA, orderSignature } from './detect'
import { golden, hasGoldenDir, missingGolden, readBytes } from './golden/helpers'
import { shein } from './platforms/shein'
import { temu } from './platforms/temu'
import { tiktok } from './platforms/tiktok'

describe('detectFromAoA', () => {
  it('reconoce la cabecera en la primera fila', () => {
    const aoa = [orderSignature(shein), ['x']]
    expect(detectedPlatforms(detectFromAoA(aoa))).toEqual(['shein'])
  })

  it('busca la cabecera más abajo (Temu la tiene en la fila 6)', () => {
    const aoa = [['título'], [], [], [], [], orderSignature(temu)]
    const [d] = detectFromAoA(aoa)
    expect(d).toMatchObject({ kind: 'orders', platform: 'temu', headerRow: 5 })
  })

  it('ignora mayúsculas y espacios en las cabeceras', () => {
    const aoa = [orderSignature(tiktok).map((c) => ` ${c.toUpperCase()} `)]
    expect(detectedPlatforms(detectFromAoA(aoa))).toEqual(['tiktok'])
  })

  it('no reconoce un fichero cualquiera', () => {
    expect(detectFromAoA([['a', 'b', 'c'], [1, 2, 3]])).toEqual([])
  })

  it('reconoce el listado de CTT y lo da para TikTok y Temu', () => {
    const det = detectFromAoA([['Destinatario', 'Nº de envío', 'Otra']])
    expect(det[0]).toMatchObject({ kind: 'tracking', carrier: 'CTT' })
    expect(detectedPlatforms(det).sort()).toEqual(['temu', 'tiktok'])
  })
})

// Con los exports reales: cada uno tiene que salir de su plataforma, y solo de ella
const CASES: [file: string, platform: string][] = [
  ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'shein'],
  ['SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx', 'shein'],
  ['TIKTOK/INPUT_PEDIDOS_TIKTOK.xlsx', 'tiktok'],
  ['TEMU/INPUT_PEDIDOS_TEMU_1.xlsx', 'temu'],
  ['TEMU/INPUT_PEDIDOS_TEMU_2.xlsx', 'temu'],
  ['MIRAVIA/INPUT_PEDIDOS_MIRAVIA.xlsx', 'miravia'],
]

// Los marketplaces Mirakl comparten cabeceras: un export sale de su marketplace y de otros Mirakl (no se pueden
// distinguir), así que al cargarlo en el suyo no avisa, y en una plataforma que no es Mirakl sí.
const MIRAKL_CASES: [file: string, platform: string][] = [
  ['MIRAKL/Decathlon 16-09.xlsx', 'decathlon'],
  ['MIRAKL/Carrefour 07-09.xlsx', 'carrefour'],
  ['MIRAKL/Leroy 07-09.xlsx', 'leroy-merlin'],
  ['MIRAKL/Sprinter 21-09.xlsx', 'sprinter'],
  ['MIRAKL/Planeta 07-09.xlsx', 'planeta-huerto'],
  ['MIRAKL/Worten 07-09.xlsx', 'worten'],
  ['MIRAKL/Mediamarkt 21-09.xlsx', 'mediamarkt'],
]
const MIRAKL = new Set(MIRAKL_CASES.map(([, p]) => p))

describe.skipIf(!hasGoldenDir())('detectFile con exports reales', () => {
  it('están todos los ficheros', () => {
    expect(missingGolden(...[...CASES, ...MIRAKL_CASES].map(([f]) => f), 'TIKTOK/INPUT_SEGUIMIENTO_TIKTOK.xlsx')).toEqual([])
  })

  it.each(CASES)('%s → %s', (file, platform) => {
    const det = detectFile(readBytes(golden(file)))
    expect(det[0]?.kind).toBe('orders')
    expect(detectedPlatforms(det)).toEqual([platform])
  })

  it.each(MIRAKL_CASES)('%s → %s (y otros Mirakl)', (file, platform) => {
    const det = detectFile(readBytes(golden(file)))
    expect(det[0]?.kind).toBe('orders')
    const platforms = detectedPlatforms(det)
    expect(platforms).toContain(platform)
    expect(platforms.filter((p) => !MIRAKL.has(p))).toEqual([])
  })

  it('el listado de seguimiento de TikTok sale como CTT', () => {
    const det = detectFile(readBytes(golden('TIKTOK/INPUT_SEGUIMIENTO_TIKTOK.xlsx')))
    expect(det[0]).toMatchObject({ kind: 'tracking', carrier: 'CTT' })
  })

  it.each([
    ['22_12_2026/trackings/seur_trackings.xlsx', 'SEUR'],
    ['22_12_2026/trackings/ctt_trackings_2.xlsx', 'CTT'],
  ])('%s sale como listado de %s', (file, carrier) => {
    expect(detectFile(readBytes(golden(file)))[0]).toMatchObject({ kind: 'tracking', carrier })
  })
})
