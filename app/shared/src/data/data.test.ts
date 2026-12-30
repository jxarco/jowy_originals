import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { CALC_CARRIERS, parseTariffWorkbook } from '../calculator'
import { parseProductsWorkbook, unknownSkus } from '../master'
import type { CompanyProfile } from '../profile'
import {
  applyOverrides,
  DEFAULT_SEUR_COLUMNS,
  parseSeurWorkbook,
  contentOf,
  datasetFromFiles,
  diffCount,
  diffDatasets,
  hasErrors,
  patchProductsWorkbook,
  pruneOverrides,
  recordsFromProductsWorkbook,
  toMasterData,
  toTariffs,
  validateDataset,
  validateProduct,
  validateSkuMapEntry,
  writeTariffWorkbook,
  lacksTariffs,
  withBaseTariffs,
} from './index'

// Ficheros de data/ (versionados, sin datos personales)
const file = (name: string) => readFileSync(fileURLToPath(new URL(`../../../data/${name}`, import.meta.url)))
const products = file('products.xlsx')
const tariffs = { CBL: file('cbl.xlsx'), SEUR: file('seur.xlsx'), SALVAT: file('salvat.xlsx'), CTT: file('ctt.xlsx') }
const ds = datasetFromFiles({ products, tariffs }, { createdAt: '2026-12-19T00:00:00.000Z', author: null, note: null })

describe('datos maestros', () => {
  it('da lo mismo que leer los xlsx directamente', () => {
    expect(toMasterData(ds)).toEqual(parseProductsWorkbook(products))
    for (const c of CALC_CARRIERS)
      expect(toTariffs(ds)[c]).toEqual(c === 'SEUR' ? parseSeurWorkbook(tariffs.SEUR, DEFAULT_SEUR_COLUMNS) : parseTariffWorkbook(c, tariffs[c]))
  })

  it('la versión es una huella del contenido', () => {
    const again = datasetFromFiles({ products, tariffs }, { createdAt: 'otra fecha', author: 'x', note: null })
    expect(again.version.id).toBe(ds.version.id)
    expect(ds.version.id).toMatch(/^[0-9a-f]{16}$/)
  })

  it('los datos actuales no tienen errores', () => {
    const errors = validateDataset(contentOf(ds)).filter((i) => i.level === 'error')
    expect(errors).toEqual([])
  })

  it('perfil: avisa si falta un código o un % de una plataforma en uso', () => {
    const errors = (fn: (p: CompanyProfile) => void) => {
      const content = structuredClone(contentOf(ds))
      fn(content.profile)
      return validateDataset(content).filter((i) => i.level === 'error').map((i) => `${i.key}: ${i.message}`)
    }
    expect(errors((p) => delete p.transportPct.shein!.PORTUGAL)).toEqual(['Shein PORTUGAL: Falta el % de transporte.'])
    expect(errors((p) => delete p.clientCodes.temu!['ESPAÑA'])).toEqual(['Temu ESPAÑA: Falta el código de cliente.'])
    expect(errors((p) => delete p.agentCodes.worten)).toEqual(['Worten: Falta el código de agente.'])
  })

  it('comprobación de un producto y del mapa', () => {
    const p = ds.products[0]!
    expect(validateProduct(p).filter((i) => i.level === 'error')).toEqual([])
    const bad = validateProduct({ ...p, sku: ' X', width: 0.3, weight: -1, unitsPerPackage: 0 })
    expect(bad.map((i) => [i.level, i.field])).toEqual(
      expect.arrayContaining([
        ['error', 'sku'],
        ['warning', 'width'],
        ['error', 'weight'],
        ['error', 'unitsPerPackage'],
      ]),
    )
    const skus = new Set([p.sku])
    const pack = validateSkuMapEntry({ platformSku: 'P1', skus: [p.sku, 'NO-EXISTE'], prices: [0.5, 0.4], quantity: 1 }, skus)
    expect(pack.map((i) => [i.level, i.field])).toEqual([
      ['warning', 'skus'],
      ['error', 'prices'],
    ])
  })

  it('borrador, diff y limpieza', () => {
    const content = contentOf(ds)
    const p = content.products[0]!
    const ov = {
      products: { [p.sku]: { ...p, weight: p.weight + 1 }, 'ZZ-NUEVO1': { ...p, sku: 'ZZ-NUEVO1' } },
      skuMap: { [content.skuMap[0]!.platformSku]: null },
    }
    const next = applyOverrides(content, ov)
    const d = diffDatasets(content, next)
    expect(d.products.map((c) => [c.key, c.kind])).toEqual([
      [p.sku, 'changed'],
      ['ZZ-NUEVO1', 'added'],
    ])
    expect(d.products[0]!.fields.map((f) => f.field)).toEqual(['weight'])
    expect(d.skuMap.map((c) => c.kind)).toEqual(['removed'])
    expect(diffCount(d)).toBe(3)
    // Volver a dejar el peso como estaba: el cambio desaparece del borrador
    const back = pruneOverrides(content, { ...ov, products: { ...ov.products, [p.sku]: p } })
    expect(Object.keys(back.products ?? {})).toEqual(['ZZ-NUEVO1'])
  })

  it('reescribe products.xlsx tocando solo lo cambiado', () => {
    const content = contentOf(ds)
    const p = content.products[1]!
    const m = content.skuMap[2]!
    const next = applyOverrides(content, {
      products: { [p.sku]: { ...p, weight: 7.5, description: 'Cambiado' }, 'ZZ-NUEVO1': { ...p, sku: 'ZZ-NUEVO1' } },
      skuMap: { [m.platformSku]: null, 'PLAT-1': { platformSku: 'PLAT-1', skus: [p.sku, 'ZZ-NUEVO1'], prices: [0.7, 0.3], quantity: 2 } },
      messages: { 'Nuevo mensaje': { title: 'Nuevo mensaje', message: 'Hola', type: null, image: null } },
    })
    const bytes = patchProductsWorkbook(products, next)
    // Al volver a leerlo, sale exactamente lo esperado…
    const reread = recordsFromProductsWorkbook(bytes)
    expect(diffDatasets({ ...content, ...reread }, next)).toMatchObject({ products: [], skuMap: [], messages: [] })
    // …y las hojas que la app no usa siguen igual
    const before = XLSX.read(products, { type: 'array' })
    const after = XLSX.read(bytes, { type: 'array' })
    expect(after.SheetNames).toEqual(before.SheetNames)
    for (const name of before.SheetNames.slice(3)) {
      expect(XLSX.utils.sheet_to_json(after.Sheets[name]!, { header: 1 })).toEqual(XLSX.utils.sheet_to_json(before.Sheets[name]!, { header: 1 }))
    }
  })

  it('sin cambios, el fichero da los mismos datos', () => {
    const bytes = patchProductsWorkbook(products, contentOf(ds))
    expect(parseProductsWorkbook(bytes)).toEqual(parseProductsWorkbook(products))
  })

  it('escribe las tarifas con el mismo formato', () => {
    for (const c of CALC_CARRIERS) expect(parseTariffWorkbook(c, writeTariffWorkbook(c, ds.tariffs[c]))).toEqual(ds.tariffs[c])
  })

  it('una versión guardada antes de CTT se completa con su tarifa de base', () => {
    const old = structuredClone(ds)
    delete (old.tariffs as Partial<typeof old.tariffs>).CTT
    old.tariffs.CBL[1]!.max = 0.77
    expect([lacksTariffs(old), lacksTariffs(ds)]).toEqual([true, false])
    const full = withBaseTariffs(old, ds)
    expect(full.version).toEqual(old.version)
    expect(full.tariffs.CTT).toEqual(ds.tariffs.CTT)
    expect(full.tariffs.CBL[1]!.max).toBe(0.77)
    expect(withBaseTariffs(old, null).tariffs.CTT).toEqual({})
  })

  it('tarifa de CTT sin la fila del kg adicional: error', () => {
    const content = structuredClone(contentOf(ds))
    for (const z of Object.values(content.tariffs.CTT)) delete z.max
    expect(validateDataset(content).filter((i) => i.area === 'tariffs').map((i) => i.key)).toEqual(['CTT'])
  })

  it('tarifa de CBL con "Más kg" en vez de "max": error', () => {
    const content = structuredClone(contentOf(ds))
    for (const z of Object.values(content.tariffs.CBL)) {
      z['Más kg'] = z.max!
      delete z.max
    }
    const issues = validateDataset(content).filter((i) => i.area === 'tariffs')
    expect(hasErrors(issues)).toBe(true)
    expect(issues.some((i) => i.key === 'CBL' && i.message.includes('"max"'))).toBe(true)
  })

  it('tarifa rota: error', () => {
    const content = contentOf(ds)
    const broken = structuredClone(content.tariffs.SEUR)
    broken[2]!['1'] = Number.NaN
    expect(hasErrors(validateDataset({ ...content, tariffs: { ...content.tariffs, SEUR: broken } }))).toBe(true)
  })

  it('SKUs desconocidos de un export', () => {
    const master = toMasterData(ds)
    const product = ds.products[0]!.sku
    const mapped = ds.skuMap.find((r) => r.skus.length === 1 && master.products[r.skus[0]!])!.platformSku
    const pack = ds.skuMap.find((r) => r.skus.length > 1)!.platformSku
    expect(unknownSkus(master, [product, mapped, pack, 'NO-EXISTE-1', ' ', 'NO-EXISTE-1'])).toEqual(['NO-EXISTE-1'])
  })
})
