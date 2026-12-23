import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { calculateShipping, cityZone, mainOption, parseTariffWorkbook, type ShippingInput, type Tariffs, tariffZoneLabel, destinationZoneLabel } from './calculator'
import { REPO_ROOT } from './golden/helpers'
import { compactBox, PACKAGE_LIMITS, packageSurcharges, type PackageSize, unitsThatFit } from './limits'

const CTT = parseTariffWorkbook('CTT', readFileSync(path.join(REPO_ROOT, 'app/data/ctt.xlsx')))
const tariffs = { CBL: {}, SEUR: {}, SALVAT: {}, CTT } as Tariffs

/** Un envío pequeño del peso indicado (sin volumen que moleste). */
const quote = (weight: number, over: Partial<ShippingInput> = {}) =>
  calculateShipping(tariffs, 'CTT', { dims: { width: 0.1, height: 0.1, depth: 0.1, weight }, units: 1, postalCode: '28001', country: 'España', ...over })!

describe('CTT: tarifa y zonas', () => {
  it('precios del PDF (págs. 6 y 4)', () => {
    const table = (from: number) => ['1', '2', '3', '4', '5', '10', 'max'].map((kg) => [0, 1, 2, 3, 4].map((z) => CTT[from + z]![kg]))
    expect(table(1)).toEqual([
      [2.44, 2.54, 2.67, 2.69, 3.0],
      [2.5, 2.76, 2.99, 3.08, 3.67],
      [2.51, 2.81, 3.18, 3.38, 4.99],
      [2.54, 2.86, 3.35, 3.69, 5.7],
      [2.56, 2.93, 3.55, 4.04, 6.03],
      [2.7, 3.32, 4.66, 5.7, 9.38],
      [0.19, 0.24, 0.29, 0.37, 0.6],
    ])
    expect(table(6)).toEqual([
      [2.49, 2.59, 2.72, 2.74, 3.25],
      [2.55, 2.82, 3.05, 3.14, 3.98],
      [2.56, 2.87, 3.24, 3.45, 5.41],
      [2.59, 2.92, 3.42, 3.77, 6.18],
      [2.61, 2.99, 3.62, 4.12, 6.54],
      [2.75, 3.39, 4.75, 5.82, 10.17],
      [0.2, 0.26, 0.31, 0.42, 0.87],
    ])
    expect([1, 5, 6, 10].map((z) => tariffZoneLabel('CTT', z))).toEqual(['48 h Provincial', '48 h Portugal', '24 h Provincial', '24 h Portugal'])
    expect([destinationZoneLabel('CTT', [8]), destinationZoneLabel('CBL', [6, 10])]).toEqual(['Peninsular', 'zona 6 + 10'])
  })

  it('zona de cada provincia', () => {
    const zones = (z: number) => Array.from({ length: 52 }, (_, i) => String(i + 1).padStart(2, '0')).filter((p) => cityZone(`${p}001`, 'España', 'CTT')!.zones[0] === z)
    expect(zones(1)).toEqual(['08'])
    expect(zones(2)).toEqual(['17', '25', '43'])
    expect(zones(4)).toEqual(['04', '06', '10', '11', '14', '15', '18', '21', '23', '27', '29', '32', '33', '36', '41'])
    expect(zones(3)).toHaveLength(52 - 1 - 3 - 15 - 5)
    for (const cp of ['07001', '35001', '38001', '51001', '52001', 'AD100']) {
      expect(cityZone(cp, 'España', 'CTT')!.zones).toEqual([])
      expect(mainOption(quote(1, { postalCode: cp }))).toBeNull()
    }
    expect(cityZone('1000', 'Portugal', 'CTT')!.zones).toEqual([5])
    expect(cityZone('9000', 'Portugal', 'CTT')!.zones).toEqual([])
  })
})

describe('CTT: precio', () => {
  it('por tramos hasta 10 kg y, por encima, kg adicional con decimales', () => {
    const net = (kg: number) => quote(kg).map((o) => Number(o.price.toFixed(4)))
    expect(net(3)).toEqual([3.18, 3.24])
    expect(net(5.2)).toEqual([4.66, 4.75])
    expect(net(10)).toEqual([4.66, 4.75])
    expect(net(15.5)).toEqual([6.255, 6.455])
    expect(quote(3)[0]!.finalPrice).toBeCloseTo(3.18 * 1.09, 8)
  })

  it('cobra por volumen (167 kg/m³) si pesa menos', () => {
    const [o] = quote(1, { dims: { width: 0.5, height: 0.5, depth: 0.5, weight: 1 } })
    expect(o).toMatchObject({ byVolume: true, volFactor: 167 })
    expect(o!.chargeableKgs).toBeCloseTo(20.875, 6)
  })

  it('la de por defecto es la de 48 h', () => {
    expect(quote(3).map((o) => o.service)).toEqual(['48 h', '24 h'])
    expect(mainOption(quote(3))!.service).toBe('48 h')
  })

  it('sin tarifa guardada no revienta', () => {
    expect(mainOption(calculateShipping({ ...tariffs, CTT: undefined as never }, 'CTT', { dims: { width: 1, height: 1, depth: 1, weight: 1 }, units: 1, postalCode: '28001', country: 'España' }))).toBeNull()
  })

  it('reparte en bultos según las uds. por bulto', () => {
    const split = (units: number, unitsPerPackage?: number) => quote(1, { units, unitsPerPackage })[0]!.packaging.unitsPerPackage
    expect(split(12, 5)).toEqual([5, 5, 2])
    expect(split(3)).toEqual([3])
    expect(split(1, 0.5)).toEqual([0.5, 0.5])
    expect(split(2, 10)).toEqual([2])
    // Las planchas, como las sacas de los demás
    expect(quote(4, { dims: { width: 1.06, height: 0.02, depth: 1.06, weight: 4 }, units: 12, unitsPerPackage: 5 })[0]!.packaging.unitsPerPackage).toEqual([10, 2])
  })

  it('si juntas no caben, reparte en más bultos y lo avisa', () => {
    const big = { width: 0.5, height: 1.4, depth: 0.5, weight: 2.8 }
    const [o] = quote(1, { dims: big, units: 2, unitsPerPackage: 6 })
    expect(o!.packaging.unitsPerPackage).toEqual([1, 1])
    expect(o!.packageSizes).toEqual([[0.5, 1.4, 0.5]])
    expect(o!.surcharges).toEqual([])
    expect(o!.warnings).toEqual([expect.stringMatching(/Bultos estimados/)])
    expect(o!.finalPrice).toBeCloseTo(38.87, 2)
    // Una sola, o varias que caben: nada que estimar
    expect(quote(1, { dims: big, units: 1, unitsPerPackage: 6 })[0]!.warnings).toEqual([])
    expect(quote(1, { units: 6, unitsPerPackage: 6 })[0]!.warnings).toEqual([])
  })

  it('los recargos se suman sin combustible', () => {
    const [o] = quote(35)
    expect(o!.surcharges).toEqual([{ label: 'Más de 30 kg por bulto', count: 1, price: 6.1 }])
    expect(o!.finalPrice).toBeCloseTo((4.66 + 25 * 0.29) * 1.09 + 6.1, 8)
  })
})

describe('CTT: límites por bulto', () => {
  const of = (...packages: PackageSize[]) => packageSurcharges(PACKAGE_LIMITS.CTT, 'CTT', packages)
  const price = (sides: [number, number, number], weight = 1) => of({ sides, weight }).surcharges.map((s) => s.price)

  it('peso', () => {
    expect([30, 30.1, 70, 71, 300].map((w) => price([10, 10, 10], w))).toEqual([[], [6.1], [6.1], [24.66], [24.66]])
    expect(of({ sides: [10, 10, 10], weight: 301 }).warnings).toHaveLength(1)
  })

  it('medidas: justo en el límite no se cobra, y los de distinto tipo se acumulan', () => {
    expect(price([1.5 * 100, 50, 40])).toEqual([])
    expect(price([106.00000000000001, 106, 28])).toEqual([])
    expect(price([151, 10, 10])).toEqual([2.48])
    expect(price([210, 10, 10])).toEqual([4.97])
    expect(price([241, 10, 10])).toEqual([6.1, 6.15])
    expect(price([100, 100, 111])).toEqual([12.3]) // 311 cm: 2 × 10 cm de exceso
    expect(price([130, 90, 10])).toEqual([4.32])
    expect(price([160, 90, 20])).toEqual([6.1, 2.48, 4.32])
  })

  it('junta las unidades de la forma más compacta', () => {
    const box = (unit: [number, number, number], n: number) => compactBox(PACKAGE_LIMITS.CTT, unit, n)
    expect(box([50, 140, 50], 1)).toEqual({ sides: [50, 140, 50], price: 0 })
    expect(box([50, 140, 50], 2).price).toBeCloseTo(6.1 + 4.32, 8)
    expect([...box([10, 10, 10], 8).sides]).toEqual([20, 20, 20])
    // Hueco de más si hace falta: 7 van en la caja de 8
    expect([...box([10, 10, 10], 7).sides]).toEqual([20, 20, 20])
  })

  it('unidades por bulto: las que caben sin recargo, sin pasar de las del catálogo', () => {
    const fit = (unit: [number, number, number], units: number, max: number) => unitsThatFit(PACKAGE_LIMITS.CTT, unit, units, max)
    expect(fit([50, 140, 50], 2, 6)).toBe(1)
    expect(fit([10, 10, 10], 30, 12)).toBe(12)
    // Una suelta ya se pasa: separarlas repetiría el recargo
    expect(fit([150, 1, 200], 5, 5)).toBe(5)
    // 4 pagan solo el lado largo; con la quinta se pasaría también la suma
    expect(fit([30, 7, 180], 5, 5)).toBe(4)
  })

  it('a partir del sexto bulto', () => {
    const many = (n: number) => of(...Array.from({ length: n }, (): PackageSize => ({ sides: [10, 10, 10], weight: 1 })))
    expect(many(5).surcharges).toEqual([])
    expect(many(8).surcharges).toEqual([{ label: 'Más de 5 bultos', count: 3, price: 3.72 }])
    expect(many(21).warnings).toHaveLength(1)
  })
})
