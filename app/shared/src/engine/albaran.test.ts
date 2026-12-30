import { describe, expect, it } from 'vitest'
import type { MasterData } from '../master'
import { shein } from '../platforms/shein'
import { type CompanyProfile, defaultProfile } from '../profile'
import type { Row } from '../xlsx'
import { blockedCountries, buildAlbaran } from './albaran'
import { albaranesZip, albFile, ivaFile, lalFile } from './files'

// Que los albaranes salen con los códigos y % del perfil de empresa (los importes, en los golden).

const c = shein.columns
const row: Row = { [c.sku]: 'JW-T1', [c.oldSku]: 'JW-T1', [c.country]: 'ESPAÑA', [c.order]: 'P1', [c.quantity]: '1', [c.price]: '121' }

function result(edit: (p: CompanyProfile) => void = () => {}, year = 2026) {
  const profile = defaultProfile()
  edit(profile)
  const master: MasterData = { products: {}, skuMap: {}, acMessages: {}, profile }
  return buildAlbaran({ rows: [row], ctx: { master, packUnits: {} }, warnings: [] }, shein, { date: new Date(year, 5, 15), albNumber: 1 })
}

function run(edit: (p: CompanyProfile) => void = () => {}) {
  const r = result(edit)
  const cell = (aoa: unknown[][], i: number, title: string) => aoa[i]![(aoa[0] as string[]).indexOf(title)]
  const alb = r.alb['ESPAÑA']!
  const lal = r.lal['ESPAÑA']!
  return { agent: cell(alb, 1, 'Agente'), client: cell(alb, 1, 'Cliente'), net: cell(lal, 1, 'Total'), transport: cell(lal, 2, 'Total'), iva: r.iva }
}

describe('buildAlbaran con el perfil de empresa', () => {
  it('valores iniciales', () => {
    expect(run()).toMatchObject({ agent: '21', client: '131', net: 69.7, transport: 30.3 })
  })

  it('usa los códigos y el % editados, y el IVA no cambia', () => {
    const edited = run((p) => {
      p.agentCodes.shein = '99'
      p.clientCodes.shein!['ESPAÑA']![2026] = '777'
      p.transportPct.shein!['ESPAÑA'] = 0.2
    })
    expect(edited).toMatchObject({ agent: '99', client: '777', net: 80, transport: 20 })
    expect(edited.iva).toEqual(run().iva)
  })
})

describe('albarán con datos que faltan en el perfil', () => {
  it.each<[string, (p: CompanyProfile) => void, number]>([
    ['el código de cliente de 2026', (p) => delete p.clientCodes.shein!['ESPAÑA'], 2026],
    ['el código de cliente de 2024', () => {}, 2024], // los códigos empiezan en 2025
    ['el código de agente', (p) => delete p.agentCodes.shein, 2026],
    ['el % de transporte', (p) => delete p.transportPct.shein!['ESPAÑA'], 2026],
  ])('falta %s: no deja sacar LAL, ALB ni el ZIP, pero sí el IVA', async (what, edit, year) => {
    const r = result(edit, year)
    expect(r.missing['ESPAÑA']).toEqual([what])
    expect(blockedCountries(r)).toEqual(['ESPAÑA'])
    expect(() => lalFile(r, 'ESPAÑA')).toThrow(what)
    expect(() => albFile(r, 'ESPAÑA')).toThrow(what)
    await expect(albaranesZip(r)).rejects.toThrow(what)
    expect(ivaFile(shein, r).bytes.byteLength).toBeGreaterThan(0)
  })

  it('si falta en un país sin ventas, no bloquea los demás', async () => {
    const r = result((p) => delete p.clientCodes.shein!.PORTUGAL)
    expect(Object.keys(r.missing)).toEqual(['PORTUGAL'])
    expect(blockedCountries(r)).toEqual([])
    expect((await albaranesZip(r)).bytes.byteLength).toBeGreaterThan(0)
  })

  it('un % de transporte de 0 vale, y con todo puesto no falta nada', () => {
    expect(result((p) => (p.transportPct.shein!['ESPAÑA'] = 0)).missing).toEqual({})
    expect(result().missing).toEqual({})
  })
})

describe('LAL de un pack de varios productos', () => {
  const pack = (prices: number[]) => {
    const skus = prices.map((_, i) => `JW-P${i}`)
    // Sin transporte, para ver solo el reparto entre los productos
    const profile = defaultProfile()
    profile.transportPct.shein!['ESPAÑA'] = 0
    const master: MasterData = { products: {}, skuMap: { 'JW-T1': { skus, prices, quantity: 1 } }, acMessages: {}, profile }
    const { lal } = buildAlbaran({ rows: [row], ctx: { master, packUnits: {} }, warnings: [] }, shein, { date: new Date(2026, 5, 15), albNumber: 1 })
    const [header, ...lines] = lal['ESPAÑA']!
    const products = lines.filter((l) => String(l[header!.indexOf('Artículo')]).startsWith('JW-P'))
    return products.map((l) => l[header!.indexOf('Total')] as number)
  }

  it.each([2, 3, 6, 7, 9, 10, 11])('%d productos a partes iguales', (n) => {
    const totals = pack(Array(n).fill(1 / n))
    expect(totals).toHaveLength(n)
    for (const t of totals) expect(t).toBeCloseTo(100 / n, 2) // 121 € con IVA = 100 €
  })

  it('33 % + 33 % + 33 % (lo que deja guardar Datos) reparte los 100 € enteros', () => {
    expect(pack([0.33, 0.33, 0.33])).toEqual([33.33, 33.33, 33.33])
  })

  it('si no suma 100 % o falta una parte, sigue sin salir', () => {
    expect(() => pack([0.5, 0.4])).toThrow('reparto de precio del pack JW-T1')
    expect(() => pack([0.5, Number.NaN])).toThrow('reparto de precio del pack JW-T1')
  })
})

describe('líneas de transporte del LAL', () => {
  const lal = (sku: string, edit: (p: CompanyProfile) => void = () => {}) => {
    const profile = defaultProfile()
    edit(profile)
    const master: MasterData = { products: {}, skuMap: {}, acMessages: {}, profile }
    const rows = [{ ...row, [c.sku]: sku, [c.oldSku]: sku }]
    const r = buildAlbaran({ rows, ctx: { master, packUnits: {} }, warnings: [] }, shein, { date: new Date(2026, 5, 15), albNumber: 1 })
    const [head, ...body] = r.lal['ESPAÑA']! as unknown[][]
    const at = (t: string) => head!.indexOf(t)
    return { warnings: r.warnings, lines: body.map((l) => [l[at('Artículo')], l[at('Descripción')], l[at('Total')]]) }
  }

  it('mascotas (PT-) va a P03 y el LAL cuadra con la base (B34)', () => {
    expect(lal('PT-X1')).toEqual({ warnings: [], lines: [['PT-X1', '', 69.7], ['P03', 'Transporte Pets', 30.3]] })
  })

  it('usa las líneas del perfil, y las de siempre si se guardó antes de existir', () => {
    expect(lal('UK-X1', (p) => p.transportLines!.unshift({ brand: 'UK', code: 'P05', name: 'Transporte UK' })).lines[1]).toEqual(['P05', 'Transporte UK', 30.3])
    expect(lal('PT-X1', (p) => delete p.transportLines).lines[1]).toEqual(['P03', 'Transporte Pets', 30.3])
  })

  it('una marca sin línea avisa', () => {
    expect(lal('UK-X1').warnings).toEqual([expect.stringContaining('Los artículos UK- no tienen línea de transporte: el suyo se suma a P04')])
  })
})
