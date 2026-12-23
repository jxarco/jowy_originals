import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { type CalcCarrier, type CalcCountry, type Tariffs, calculateShipping, cityZone, packagingOptions, parseTariffWorkbook } from './calculator'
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
          close(g.price, e.price) &&
          close(g.finalPrice, e.finalPrice)
        if (!ok) failures.push(`${id} [${i}]: esperado ${JSON.stringify(e)}, sale ${JSON.stringify(g)}`)
      })
    }
    expect(failures.slice(0, 5)).toEqual([])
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
