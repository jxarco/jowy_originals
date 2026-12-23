import { describe, expect, it } from 'vitest'
import { orderSignature } from './detect'
import { golden, hasGoldenDir, loadMaster, readBytes } from './golden/helpers'
import { PLATFORM_IDS, type PlatformId } from './platforms'
import { PLATFORM_CONFIGS } from './platforms/index'
import { classifyFile, isWebName, ordersPlatform, platformFromName, trackingPlatforms } from './route'
import { readPlatformRows } from './detect'
import { writeSingleSheet } from './xlsx'

describe('platformFromName', () => {
  it.each([
    ['Carre 22-12.xlsx', 'carrefour'],
    ['Decat 22-12.xlsx', 'decathlon'],
    ['Leroy 22-12.xlsx', 'leroy-merlin'],
    ['LM 22-12.xlsx', 'leroy-merlin'],
    ['pedidos_PlanetaHuerto.xlsx', 'planeta-huerto'],
    ['Sprinter 22-12.xlsx', 'sprinter'],
    ['WORTEN(2).xlsx', 'worten'],
    ['Media Markt 21-09.xlsx', 'mediamarkt'],
    ['Mediamarkt 21-09.xlsx', 'mediamarkt'],
    ['Tik-Tok envíos.xlsx', 'tiktok'],
  ])('%s → %s', (name, platform) => {
    expect(platformFromName(name, PLATFORM_IDS)).toBe(platform)
  })

  it.each(['orders-20261222.xlsx', 'Carre y Leroy.xlsx', 'film.xlsx', 'comm 3.xlsx'])('%s: no se sabe', (name) => {
    expect(platformFromName(name, PLATFORM_IDS)).toBeNull()
  })

  it('solo elige entre las posibles: un Mirakl llamado "Temu" no va a Temu', () => {
    expect(platformFromName('Temu.xlsx', ['carrefour', 'worten'])).toBeNull()
  })

  it('reconoce los listados de la web', () => {
    expect(isWebName('SEUR web 22-12.xlsx')).toBe(true)
    expect(isWebName('website_seur.xlsx')).toBe(false)
  })
})

describe('ordersPlatform', () => {
  it('manda el contenido si solo encaja una', () => {
    expect(ordersPlatform('orders.xlsx', ['shein']).id).toBe('shein')
  })
  it('entre varias, el nombre', () => {
    expect(ordersPlatform('Carre.xlsx', ['decathlon', 'carrefour']).id).toBe('carrefour')
    expect(ordersPlatform('orders.xlsx', ['decathlon', 'carrefour'])).toEqual({ id: null, options: ['decathlon', 'carrefour'] })
  })
  it('si el nombre contradice al contenido, se pregunta', () => {
    expect(ordersPlatform('Carre.xlsx', ['decathlon'])).toEqual({ id: null, options: ['decathlon', 'carrefour'] })
  })
})

describe('classifyFile', () => {
  it('Mirakl: sale con todas sus plataformas', () => {
    // Los exports reales traen las columnas de todos
    const columns = new Set([...orderSignature(PLATFORM_CONFIGS.decathlon!), ...orderSignature(PLATFORM_CONFIGS.worten!)])
    const kind = classifyFile(writeSingleSheet([[...columns], ['x']]))
    expect(kind.kind === 'orders' && kind.platforms).toEqual(expect.arrayContaining(['worten', 'carrefour', 'decathlon']))
  })
  it('listado de envíos de la web', () => {
    expect(classifyFile(writeSingleSheet([['DIA', 'NENVIO', 'REFERENCIA'], ['1', '2', '2/33']]))).toEqual({ kind: 'shipments' })
  })
  it('etiquetas SEUR', () => {
    const labels = writeSingleSheet([['Número del pedido', 'Bultos', 'SKU del vendedor', 'Código Postal'], ['1', '1', 'A', '08001']])
    expect(classifyFile(labels)).toEqual({ kind: 'labels' })
  })
  it('un fichero cualquiera', () => {
    expect(classifyFile(writeSingleSheet([['a'], ['1']]))).toEqual({ kind: 'unknown' })
  })
})

// Un día real entero, soltado de golpe
const DAY = '22_12_2026'
const ORDERS: [file: string, platform: PlatformId][] = [
  ['Carre 22-12.xlsx', 'carrefour'],
  ['Decat 22-12.xlsx', 'decathlon'],
  ['Leroy 22-12.xlsx', 'leroy-merlin'],
  ['Planeta 22-12.xlsx', 'planeta-huerto'],
  ['Shein 22-12 Dirección de pedido de exportación.xlsx', 'shein'],
  ['Sprinter 22-12.xlsx', 'sprinter'],
  ['Temu 22-12order_export-BE5B288D2B1175A11F27E9280DD3D3DA5D2946.xlsx', 'temu'],
  ['Worten 22-12.xlsx', 'worten'],
]

describe.skipIf(!hasGoldenDir())('un día real', () => {
  it.each(ORDERS)('%s → %s', (file, platform) => {
    const kind = classifyFile(readBytes(golden(`${DAY}/pedidos/${file}`)))
    if (kind.kind !== 'orders') throw new Error(kind.kind)
    expect(ordersPlatform(file, kind.platforms).id).toBe(platform)
  })

  it('el listado de SEUR sirve a todas sus plataformas con pedidos, y el de CTT solo a Temu', () => {
    const master = loadMaster()
    const loaded = new Map(
      ORDERS.map(([f, id]) => [id, readPlatformRows(readBytes(golden(`${DAY}/pedidos/${f}`)), PLATFORM_CONFIGS[id]!, 'orders')]),
    )
    const route = (file: string) => {
      const bytes = readBytes(golden(`${DAY}/trackings/${file}`))
      const kind = classifyFile(bytes)
      if (kind.kind !== 'tracking') throw new Error(kind.kind)
      const rows = readPlatformRows(bytes, PLATFORM_CONFIGS[kind.platforms[0]!]!, 'tracking')
      return trackingPlatforms(rows, kind.platforms, (id) => loaded.get(id) ?? [], master).sort()
    }
    expect(route('seur_trackings.xlsx')).toEqual(ORDERS.map(([, id]) => id).filter((id) => id !== 'temu').sort())
    expect(route('ctt_trackings_2.xlsx')).toEqual(['temu'])
  })
})
