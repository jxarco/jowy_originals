import { describe, expect, it } from 'vitest'
import { buildAlbaran } from '../engine/albaran'
import { prepareRows } from '../engine/prepare'
import { golden, hasGoldenDir, loadMaster, readBytes } from '../golden/helpers'
import type { PlatformConfig } from '../engine/types'
import { carrefour, decathlon, leroyMerlin, mediamarkt, planetaHuerto, sprinter, worten } from '../platforms/mirakl'
import { miravia } from '../platforms/miravia'
import { shein } from '../platforms/shein'
import { temu } from '../platforms/temu'
import { tiktok } from '../platforms/tiktok'
import { defaultProfile } from '../profile'
import { readFirstSheetRows } from '../xlsx'
import { checkImport } from './import'
import { chunkLines, historyLines, toIsoDate } from './lines'

describe('toIsoDate', () => {
  it.each([
    ['10 julio 2026 16:34', '2026-07-10'],
    ['1 de enero de 2026', '2026-01-01'],
    ['2026-12-01 10:00:00', '2026-12-01'],
    ['2026-12-01T10:00:00Z', '2026-12-01'],
    ['05/03/2026', '2026-03-05'],
    ['05-03-2026 12:00', '2026-03-05'],
  ])('%s → %s', (input, out) => expect(toIsoDate(input)).toBe(out))

  it('abreviados (Temu) y mes/día (TikTok)', () => {
    expect(toIsoDate('3 nov 2026, 10:12 pm CET(UTC+1)')).toBe('2026-11-03')
    expect(toIsoDate('10/14/2026 4:09:54 PM', 'mdy')).toBe('2026-10-14')
    expect(toIsoDate('10/05/2026', 'mdy')).toBe('2026-10-05')
    expect(toIsoDate('10/05/2026')).toBe('2026-05-10')
    expect(toIsoDate('10/14/2026')).toBeNull()
  })

  it('meses en inglés (Miravia)', () => {
    expect(toIsoDate('23 Jul 2026 21:55')).toBe('2026-07-23')
    expect(toIsoDate('2 May 2026 09:00')).toBe('2026-05-02')
    expect(toIsoDate('31 Dec 2026')).toBe('2026-12-31')
  })

  it('lo que no es fecha es null', () => {
    expect(toIsoDate('31/02/2026')).toBeNull()
    expect(toIsoDate('mañana')).toBeNull()
    expect(toIsoDate(undefined)).toBeNull()
  })
})

describe('historyLines', () => {
  const master = { products: {}, skuMap: {}, messages: [], profile: defaultProfile() } as unknown as Parameters<typeof prepareRows>[2]
  const row = (over: Record<string, unknown> = {}) => ({
    'Número del pedido': 'GSH1',
    'SKU del vendedor': 'PLAT-1',
    'país / región': 'España',
    'Código Postal': '08001',
    'precio de los productos básicos': '24.20',
    'Fecha y hora de creación de pedido': '10 julio 2026 16:34',
    'Nombre de usuario completo': 'Ana Pérez',
    'Número de Teléfono': '600000000',
    ...over,
  })

  it('junta las unidades por pedido y SKU y no copia datos personales', () => {
    const prepared = prepareRows([row(), row(), row({ 'SKU del vendedor': 'PLAT-2' })], shein, master, 'pedidos')
    const { lines, skipped } = historyLines(prepared, shein)
    expect(skipped).toEqual([])
    expect(lines).toHaveLength(2)
    expect(lines.find((l) => l.lineKey === 'PLAT-1')).toEqual({
      orderId: 'GSH1',
      lineKey: 'PLAT-1',
      orderDate: '2026-07-10',
      country: 'ES',
      province: '08',
      platformSku: 'PLAT-1',
      sku: 'PLAT-1',
      quantity: 2,
      amountNet: 40,
      amountGross: 48.4,
    })
    expect(JSON.stringify(lines)).not.toContain('Ana')
    expect(checkImport({ channel: 'shein', kind: 'orders', lines }).ok).toBe(true)
  })

  it('las etiquetas marcan enviado, con fecha y transportista', () => {
    const prepared = prepareRows([row()], shein, master, 'pedidos')
    const [l] = historyLines(prepared, shein, { status: 'shipped', shippedAt: '2026-12-21', carrier: 'SEUR' }).lines
    expect(l).toMatchObject({ status: 'shipped', shippedAt: '2026-12-21', carrier: 'SEUR' })
  })

  it('aparta las filas que no se pueden guardar y avisa', () => {
    const prepared = prepareRows(
      [row(), row({ 'Número del pedido': 'GSH2', 'Fecha y hora de creación de pedido': '¿?' }), row({ 'Número del pedido': 'GSH3', 'país / región': 'Marte' })],
      shein,
      master,
      'pedidos',
    )
    const { lines, skipped } = historyLines(prepared, shein)
    expect(lines.map((l) => l.orderId)).toEqual(['GSH1'])
    expect(skipped).toHaveLength(2)
  })

  it('parte en lotes', () => {
    const prepared = prepareRows([row()], shein, master, 'pedidos')
    const [l] = historyLines(prepared, shein).lines
    expect(chunkLines(Array(2500).fill(l)).map((c) => c.length)).toEqual([1000, 1000, 500])
  })
})

// Con exports reales: el importe sin IVA de cada línea es el mismo que el "PRECIO SIN IVA" del albarán
const REAL: [PlatformConfig, string[]][] = [
  [shein, ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx']],
  [tiktok, ['TIKTOK/INPUT_PEDIDOS_TIKTOK.xlsx']],
  [temu, ['TEMU/INPUT_PEDIDOS_TEMU_1.xlsx', 'TEMU/INPUT_PEDIDOS_TEMU_2.xlsx']],
  [miravia, ['MIRAVIA/INPUT_PEDIDOS_MIRAVIA.xlsx']],
  [decathlon, ['MIRAKL/Decathlon 16-09.xlsx']],
  [carrefour, ['MIRAKL/Carrefour 07-09.xlsx']],
  [leroyMerlin, ['MIRAKL/Leroy 07-09.xlsx']],
  [sprinter, ['MIRAKL/Sprinter 21-09.xlsx']],
  [planetaHuerto, ['MIRAKL/Planeta 07-09.xlsx']],
  [worten, ['MIRAKL/Worten 07-09.xlsx']],
  [mediamarkt, ['MIRAKL/Mediamarkt 21-09.xlsx']],
]
describe('historyLines de Miravia', () => {
  const master = { products: {}, skuMap: {}, messages: [], profile: defaultProfile() } as unknown as Parameters<typeof prepareRows>[2]
  const config = { ...miravia, preparePedidos: miravia.history!.rows }
  const row = (order: string, estado: string, over: Record<string, unknown> = {}) => ({
    'Número de pedido': order,
    'SKU del vendedor': 'PLAT-1',
    'País de envío_1': 'España',
    'Código postal': '08001',
    'Precio con descuento': '12.10',
    'Fecha de creación': '23 Jul 2026 21:55',
    Estado: estado,
    'Nombre del comprador': 'Ana Pérez',
    ...over,
  })

  it('guarda todas las filas, con su estado, y separa AliExpress en su canal', () => {
    const rows = [
      row('1234567890123', 'pending'),
      row('1234567890123', 'pending'),
      row('1234567890124', 'delivered'),
      row('1234567890124', 'canceled', { 'SKU del vendedor': 'PLAT-2' }),
      row('1234567890123456', 'shipped'),
      row('123', 'delivered'),
    ]
    const { lines, byChannel, skipped } = historyLines(prepareRows(rows, config, master, 'pedidos'), miravia)
    expect(lines).toHaveLength(4)
    expect(byChannel.miravia!.map((l) => [l.orderId, l.lineKey, l.quantity, l.status])).toEqual([
      ['1234567890123', 'PLAT-1', 2, 'received'],
      ['1234567890124', 'PLAT-1', 1, 'shipped'],
      ['1234567890124', 'PLAT-2', 1, 'cancelled'],
    ])
    expect(byChannel.aliexpress!.map((l) => [l.orderId, l.status, l.orderDate])).toEqual([['1234567890123456', 'shipped', '2026-07-23']])
    expect(skipped).toEqual(['123: canal no detectado'])
    expect(byChannel.miravia![0]).toMatchObject({ amountNet: 20, amountGross: 24.2 })
  })
})

describe.skipIf(!hasGoldenDir())('historyLines con exports reales', () => {
  for (const [config, files] of REAL) {
    it(`${config.name}: importe sin IVA = PRECIO SIN IVA del albarán, línea a línea`, () => {
      const master = loadMaster()
      const rows = files.flatMap((n) => readFirstSheetRows(readBytes(golden(n)), config.read))
      // history.rows: las filas que se guardan (Miravia: todas), como hace la web
      const rowsConfig = config.history?.rows ? { ...config, preparePedidos: config.history.rows } : config
      const { lines, skipped } = historyLines(prepareRows(rows, rowsConfig, master, 'pedidos'), config)
      expect(skipped).toEqual([])
      expect(lines.length).toBeGreaterThan(0)
      expect(lines.every((l) => /^2026-\d\d-\d\d$/.test(l.orderDate))).toBe(true)
      expect(checkImport({ channel: config.id, kind: 'orders', lines: lines.slice(0, 1000) })).toMatchObject({ ok: true })

      const alb = buildAlbaran(prepareRows(rows, config, master, 'albaran'), config, { date: new Date(2026, 11, 19), albNumber: 10 })
      // IVA: NÚMERO PEDIDO, FECHA PEDIDO, REF, CANTIDAD, PRECIO SIN IVA, IVA, PVP
      const ivaNet = Object.values(alb.iva).flatMap((aoa) => aoa.slice(1).map((r) => `${r[0]}|${r[4]}`))
      expect(lines.map((l) => `${l.orderId}|${l.amountNet}`).sort()).toEqual(ivaNet.sort())
    })
  }
})
