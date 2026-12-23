// Límites por bulto de cada transportista y los recargos por pasarse (README §11). Solo los que tenemos por escrito:
// un transportista sin entrada se calcula sin límites. CTT: oferta del 28/9/2026, págs. 13 y 14.

/** Un bulto. Medidas en cm; `weight` = kg de báscula. */
export interface PackageSize {
  sides: [number, number, number]
  weight: number
  /**
   * Las medidas son las de verdad (1 unidad, o planchas apiladas). Si no, `sides` son las de una unidad (el bulto mide
   * al menos eso) y `stacked` las de apilar todas, que solo sirven para avisar: la caja real no se sabe.
   */
  stacked?: [number, number, number]
}

/** Recargo a partir de `over` (sin incluirlo): fijo o, si se indica, por cada `per` de exceso. Se aplica el último que toque. */
interface Step {
  over: number
  price: number
  per?: number
}

export interface PackageLimits {
  /** kg por bulto */
  weight: Step[]
  /** Suma de los tres lados (cm) */
  sum: Step[]
  /** Lado más largo (cm) */
  side: Step[]
  /** Bulto irregular: el lado mayor y el segundo superan estas medidas (cm) */
  irregular: { first: number; second: number; price: number }
  /** A partir de cuántos bultos se cobra cada uno de más */
  packages: { included: number; price: number }
  /** Por encima de esto, el transportista puede rechazarlo */
  max: { weight: number; sum: number; side: number; packages: number }
}

export const PACKAGE_LIMITS = {
  CTT: {
    weight: [
      { over: 30, price: 6.1 },
      { over: 70, price: 24.66 },
      { over: 300, price: 0.6, per: 1 },
    ],
    sum: [
      { over: 240, price: 6.1 },
      { over: 300, price: 6.15, per: 10 },
    ],
    side: [
      { over: 150, price: 2.48 },
      { over: 200, price: 4.97 },
      { over: 240, price: 6.15, per: 10 },
    ],
    irregular: { first: 120, second: 80, price: 4.32 },
    packages: { included: 5, price: 1.24 },
    max: { weight: 300, sum: 300, side: 240, packages: 20 },
  },
} as const satisfies Record<string, PackageLimits>

export interface Surcharge {
  label: string
  /** Bultos a los que se aplica */
  count: number
  /** € en total */
  price: number
}

// Sin los decimales de más de multiplicar metros por 100 (150.00000000000003 cm no supera 150)
const clean = (n: number) => Math.round(n * 1000) / 1000

function stepPrice(steps: readonly Step[], value: number): number {
  const step = steps.filter((s) => value > s.over).at(-1)
  if (!step) return 0
  return step.per ? Math.ceil(clean((value - step.over) / step.per)) * step.price : step.price
}

function measures(sides: readonly number[]) {
  const [a, b, c] = [...sides].map(clean).sort((x, y) => y - x) as [number, number, number]
  return { side: a, second: b, sum: clean(a + b + c) }
}

function sizePrices(limits: PackageLimits, sides: readonly number[]) {
  const m = measures(sides)
  const { first, second, price } = limits.irregular
  return { sum: stepPrice(limits.sum, m.sum), side: stepPrice(limits.side, m.side), irregular: m.side > first && m.second > second ? price : 0 }
}

/** Recargos de un envío (se suman entre sí) y avisos de lo que no se puede asegurar. */
export function packageSurcharges(limits: PackageLimits, carrier: string, packages: readonly PackageSize[]): { surcharges: Surcharge[]; warnings: string[] } {
  const total = new Map<string, Surcharge>()
  const add = (label: string, price: number) => {
    if (!price) return
    const s = total.get(label) ?? { label, count: 0, price: 0 }
    total.set(label, { label, count: s.count + 1, price: clean(s.price + price) })
  }
  let maybe = false
  let refused = packages.length > limits.max.packages
  for (const p of packages) {
    const weight = clean(p.weight)
    const size = sizePrices(limits, p.sides)
    add(`Más de ${limits.weight[0]!.over} kg por bulto`, stepPrice(limits.weight, weight))
    add(`Lados que suman más de ${limits.sum[0]!.over} cm`, size.sum)
    add(`Un lado de más de ${limits.side[0]!.over} cm`, size.side)
    add('Bulto irregular', size.irregular)
    const m = measures(p.sides)
    if (weight > limits.max.weight || m.sum > limits.max.sum || m.side > limits.max.side) refused = true
    if (p.stacked) {
      const s = sizePrices(limits, p.stacked)
      if (s.sum > size.sum || s.side > size.side || s.irregular > size.irregular) maybe = true
    }
  }
  const extra = packages.length - limits.packages.included
  if (extra > 0) total.set('packages', { label: `Más de ${limits.packages.included} bultos`, count: extra, price: clean(extra * limits.packages.price) })

  const warnings: string[] = []
  if (refused) warnings.push(`${carrier} puede no aceptar este envío: supera sus máximos.`)
  if (maybe) warnings.push(`Puede superar las medidas de ${carrier}: depende de lo que mida la caja. Ese recargo no está sumado.`)
  return { surcharges: [...total.values()], warnings }
}
