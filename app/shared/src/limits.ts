// Límites por bulto de cada transportista y los recargos por pasarse (README §11). Solo los que tenemos por escrito:
// un transportista sin entrada se calcula sin límites. CTT: oferta del 28/9/2026, págs. 13 y 14.

/** Medidas en cm, en cualquier orden. */
export type Sides = [number, number, number]

/** Un bulto. `weight` = kg de báscula. */
export interface PackageSize {
  /** null = no se sabe (una unidad repartida en varios bultos): no se cobran medidas. */
  sides: Sides | null
  weight: number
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

function sizePrices(limits: PackageLimits, [a, b, c]: Sides) {
  const side = clean(Math.max(a, b, c))
  const sum = clean(a + b + c)
  const second = clean(sum - side - Math.min(a, b, c))
  const { first, second: max2, price } = limits.irregular
  const prices = { sum: stepPrice(limits.sum, sum), side: stepPrice(limits.side, side), irregular: side > first && second > max2 ? price : 0 }
  return { ...prices, total: prices.sum + prices.side + prices.irregular, refused: sum > limits.max.sum || side > limits.max.side }
}

/** El bulto más compacto con `n` unidades en filas, columnas y capas: el de menos recargo y, a igualdad, el que menos mide. */
export function compactBox(limits: PackageLimits, [w, h, d]: Sides, n: number): { sides: Sides; price: number } {
  let best: { sides: Sides; price: number; sum: number } | null = null
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= Math.ceil(n / i); j++) {
      const sides: Sides = [w * i, h * j, d * Math.ceil(n / (i * j))]
      const price = sizePrices(limits, sides).total
      const sum = sides[0] + sides[1] + sides[2]
      if (!best || price < best.price || (price === best.price && sum < best.sum)) best = { sides, price, sum }
    }
  }
  return { sides: best!.sides, price: best!.price }
}

/** Más unidades por bulto no se prueban (solo pasaría con medidas a mano y muchas unidades). */
const MAX_PER_PACKAGE = 300

/**
 * Cuántas unidades van en cada bulto, como mucho `perPackage`: las que den menos recargo por medidas en todo el envío y,
 * a igualdad, las más posibles. Si una unidad suelta cabe en los límites, son las que caben juntas sin recargo.
 */
export function unitsThatFit(limits: PackageLimits, unit: Sides, units: number, perPackage: number): number {
  const price = (n: number) => (n ? compactBox(limits, unit, n).price : 0)
  let best = { n: 1, cost: Number.POSITIVE_INFINITY }
  for (let n = Math.min(Math.floor(perPackage), units, MAX_PER_PACKAGE); n >= 1 && best.cost > 0; n--) {
    const cost = clean(Math.floor(units / n) * price(n) + price(units % n))
    if (cost < best.cost) best = { n, cost }
  }
  return best.n
}

/** Recargos de un envío (se suman entre sí) y aviso si el transportista puede rechazarlo. */
export function packageSurcharges(limits: PackageLimits, carrier: string, packages: readonly PackageSize[]): { surcharges: Surcharge[]; warnings: string[] } {
  const total = new Map<string, Surcharge>()
  const add = (label: string, price: number) => {
    if (!price) return
    const s = total.get(label) ?? { label, count: 0, price: 0 }
    total.set(label, { label, count: s.count + 1, price: clean(s.price + price) })
  }
  let refused = packages.length > limits.max.packages
  for (const p of packages) {
    const weight = clean(p.weight)
    add(`Más de ${limits.weight[0]!.over} kg por bulto`, stepPrice(limits.weight, weight))
    if (weight > limits.max.weight) refused = true
    if (!p.sides) continue
    const size = sizePrices(limits, p.sides)
    add(`Lados que suman más de ${limits.sum[0]!.over} cm`, size.sum)
    add(`Un lado de más de ${limits.side[0]!.over} cm`, size.side)
    add('Bulto irregular', size.irregular)
    if (size.refused) refused = true
  }
  const extra = packages.length - limits.packages.included
  if (extra > 0) total.set('packages', { label: `Más de ${limits.packages.included} bultos`, count: extra, price: clean(extra * limits.packages.price) })

  const warnings = refused ? [`${carrier} puede no aceptar este envío: supera sus máximos.`] : []
  return { surcharges: [...total.values()], warnings }
}
