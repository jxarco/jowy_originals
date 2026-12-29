import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { type CalcCarrier, type CalcCountry, type Tariffs, calculateShipping, cityZone, packagingOptions, parseTariffWorkbook, shownPrice } from './calculator'
import { DEFAULT_SEUR_COLUMNS, parseSeurWorkbook } from './data/seur'
import { REPO_ROOT, loadMaster } from './golden/helpers'

const tariffs: Tariffs = {
  CBL: parseTariffWorkbook('CBL', readFileSync(path.join(REPO_ROOT, 'app/data/cbl.xlsx'))),
  SEUR: parseSeurWorkbook(readFileSync(path.join(REPO_ROOT, 'app/data/seur.xlsx')), DEFAULT_SEUR_COLUMNS),
  SALVAT: parseTariffWorkbook('SALVAT', readFileSync(path.join(REPO_ROOT, 'app/data/salvat.xlsx'))),
  CTT: parseTariffWorkbook('CTT', readFileSync(path.join(REPO_ROOT, 'app/data/ctt.xlsx'))),
}

interface FixtureCase {
  product: string
  custom?: [number, number, number, number]
  units: number
  cp: string
  country: CalcCountry
  carrier: CalcCarrier
  result: { type: string; unitsPerPackage: number[]; height: number; totalVolume: number; kgs: number; zones: number[]; city: string; price: number; finalPrice: number }[] | null
}

// Generado ejecutando la calculadora de la app actual (build/app.js) con estos mismos casos.
const fixture: { cases: FixtureCase[] } = JSON.parse(readFileSync(path.join(__dirname, 'golden/calculator.fixture.json'), 'utf8'))

describe('calculadora: paridad con la app actual', () => {
  const master = loadMaster()
  const close = (a: number, b: number) => Math.abs(a - b) < 1e-5
  // SEUR por encima de 30 kg: la app actual no usa los tramos de 40 y 60 kg. Aquí se comprueba todo menos el precio
  const oldSeur = (carrier: CalcCarrier, kgs: number) => carrier === 'SEUR' && kgs > 30

  it(`${fixture.cases.length} casos`, () => {
    const failures: string[] = []
    for (const c of fixture.cases) {
      const p = master.products[c.product]
      // Medidas a mano: [ancho, alto, largo, peso]. Producto: las del catálogo.
      const dims = c.custom
        ? { width: c.custom[0], height: c.custom[1], depth: c.custom[2], weight: c.custom[3] }
        : { width: p!.ANCHO, height: p!.GROSOR, depth: p!.LARGO, weight: p!.PESO }
      const got = calculateShipping(tariffs, c.carrier, { dims, units: c.units, postalCode: c.cp, country: c.country })
      const id = `${c.product} x${c.units} ${c.country} ${c.cp} ${c.carrier}`
      if (c.result === null || got === null) {
        if (c.result !== got) failures.push(`${id}: esperado ${JSON.stringify(c.result)}, sale ${JSON.stringify(got)}`)
        continue
      }
      if (got.length !== c.result.length) {
        failures.push(`${id}: ${got.length} opciones en vez de ${c.result.length}`)
        continue
      }
      c.result.forEach((e, i) => {
        const g = got[i]!
        const ok =
          g.packaging.type === e.type &&
          JSON.stringify(g.packaging.unitsPerPackage) === JSON.stringify(e.unitsPerPackage) &&
          close(g.height, e.height) &&
          close(g.totalVolume, e.totalVolume) &&
          close(g.chargeableKgs, e.kgs) &&
          JSON.stringify(g.zones) === JSON.stringify(e.zones) &&
          g.city === e.city &&
          (oldSeur(c.carrier, e.kgs) || (close(g.price, e.price) && close(g.finalPrice, e.finalPrice)))
        if (!ok) failures.push(`${id} [${i}]: esperado ${JSON.stringify(e)}, sale ${JSON.stringify(g)}`)
      })
    }
    expect(failures.slice(0, 5)).toEqual([])
  })
})

describe('SEUR por encima de 30 kg (PDF de 2026)', () => {
  const seur = (postalCode: string, kgs: number, country: CalcCountry = 'España') => {
    const [o] = calculateShipping(tariffs, 'SEUR', { dims: { width: 0.1, height: 0.1, depth: 0.1, weight: kgs }, units: 1, postalCode, country })!
    return [Math.round(o!.price * 100) / 100, o!.bracket]
  }

  it('usa los tramos de 40 y 60 kg, y el €/kg solo a partir de 60', () => {
    expect(seur('08001', 30)).toEqual([13, '30'])
    expect(seur('08001', 30.5)).toEqual([16.64, '40'])
    expect(seur('08001', 35)).toEqual([16.64, '40'])
    expect(seur('08001', 40)).toEqual([16.64, '40'])
    expect(seur('08001', 50)).toEqual([36.64, '60'])
    expect(seur('08001', 60)).toEqual([36.64, '60'])
    expect(seur('08001', 80)).toEqual([45.44, 'max']) // 36,64 + 20 × 0,44
    expect(seur('28001', 80)).toEqual([45.44, 'max'])
    expect(seur('1000', 80, 'Portugal')).toEqual([52.34, 'max']) // 42,14 + 20 × 0,51
    expect(seur('07001', 80)).toEqual([55.21, 'max']) // 44,81 + 20 × 0,52
  })

  it('Canarias, Ceuta y Melilla: el €/kg empieza en 40 kg', () => {
    expect(seur('35001', 35)).toEqual([106.16, '40'])
    expect(seur('35001', 40)).toEqual([106.16, '40'])
    expect(seur('35001', 50)).toEqual([131.26, 'max']) // 106,16 + 10 × 2,51
    expect(seur('51001', 50)).toEqual([63.81, 'max']) // 53,91 + 10 × 0,99
    expect(seur('52001', 80)).toEqual([93.51, 'max']) // 53,91 + 40 × 0,99
  })
})

describe('calculadora: piezas', () => {
  it('zona por CP', () => {
    expect(cityZone('08150', 'España', 'CBL')).toEqual({ city: 'BARCELONA', zones: [1] })
    expect(cityZone('51001', 'España', 'CBL')).toEqual({ city: 'CEUTA', zones: [6, 10] })
    expect(cityZone('35001', 'España', 'CBL')).toEqual({ city: 'CANARIAS', zones: [] })
    expect(cityZone('5000', 'Portugal', 'CBL')).toEqual({ city: 'Portugal 2', zones: [9] })
    expect(cityZone('75001', 'Francia', 'SALVAT')).toEqual({ city: 'FRANCIA Z44', zones: [44] })
    expect(cityZone('99999', 'España', 'CBL')).toBeNull()
  })

  it('bultos de planchas 1,06×1,06', () => {
    expect(packagingOptions(0.02, 11)).toEqual([{ type: 'Saca', count: 1, unitsPerPackage: [11] }])
    expect(packagingOptions(0.02, 12)).toEqual([{ type: 'Saca', count: 2, unitsPerPackage: [10, 2] }])
    expect(packagingOptions(0.04, 30).map((o) => o.type)).toEqual(['Pallet', 'Saca'])
    expect(packagingOptions(0.02, 100)[0]).toEqual({ type: 'Pallet', count: 2, unitsPerPackage: [50, 50] })
  })
})

describe('IVA y devolución', () => {
  it('enseña el envío y su devolución, con IVA y sin él', () => {
    expect(shownPrice(10, {})).toBe(10)
    expect(shownPrice(10, { vat: true })).toBeCloseTo(12.1, 10)
    expect(shownPrice(10, { isReturn: true })).toBeCloseTo(13, 10)
    expect(shownPrice(10, { vat: true, isReturn: true })).toBeCloseTo(15.73, 10)
  })
})
