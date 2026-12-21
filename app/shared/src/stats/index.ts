// Estadísticas de ventas para el Dashboard. Funciones puras sobre líneas de venta ya anónimas.
// Hoy las alimentan datos de ejemplo; cuando exista D1, el Worker devolverá estas mismas líneas
// (o hará estas agregaciones en SQL con el mismo resultado).

/** Una línea de pedido tal como se guardará en D1: sin nombres, direcciones ni contacto del cliente. */
export interface SaleLine {
  /** Canal: tienda web (`web:jowy`, `web:hxg`, `web:bathby`) o id de plataforma (`shein`, `carrefour`…). */
  channel: string
  orderId: string
  /** Fecha del pedido, YYYY-MM-DD. */
  date: string
  /** SKU interno (packs ya desglosados). */
  sku: string
  units: number
  /** Importe de la línea en euros. Falta decidir si con o sin IVA y envío (MEJORAS §7). */
  revenue: number
  country: string
  /** Provincia: 2 primeros dígitos del CP. */
  province: string | null
  carrier: string | null
  /** Clave anónima del cliente (hash), solo para contar clientes distintos. */
  customerKey: string | null
  status: 'ok' | 'cancelled' | 'refunded'
}

export interface DateRange {
  /** YYYY-MM-DD, incluido. */
  from: string
  /** YYYY-MM-DD, incluido. */
  to: string
}

export interface SalesFilters extends DateRange {
  /** Vacío = todos. */
  channels?: readonly string[]
  country?: string | null
  family?: string | null
}

export type Metric = 'units' | 'revenue'
export type Bucket = 'day' | 'week' | 'month'

const DAY = 86_400_000

const toTime = (d: string) => Date.parse(`${d}T00:00:00Z`)
const toDate = (t: number) => new Date(t).toISOString().slice(0, 10)

export function addDays(date: string, days: number): string {
  return toDate(toTime(date) + days * DAY)
}

export function daysBetween(range: DateRange): number {
  return Math.round((toTime(range.to) - toTime(range.from)) / DAY) + 1
}

/** El periodo de la misma duración justo antes. */
export function previousRange(range: DateRange): DateRange {
  const n = daysBetween(range)
  return { from: addDays(range.from, -n), to: addDays(range.from, -1) }
}

/** Familia del SKU: marca y tipo, sin la medida (JW-DF20 → JW-DF, HG-AD24 → HG-AD). */
export function skuFamily(sku: string): string {
  return /^[A-Z]+-[A-Z]+/.exec(sku)?.[0] ?? sku
}

/** Líneas válidas (no canceladas ni reembolsadas) que cumplen los filtros. */
export function filterLines(lines: readonly SaleLine[], f: SalesFilters): SaleLine[] {
  const channels = f.channels?.length ? new Set(f.channels) : null
  return lines.filter(
    (l) =>
      l.status === 'ok' &&
      l.date >= f.from &&
      l.date <= f.to &&
      (!channels || channels.has(l.channel)) &&
      (!f.country || l.country === f.country) &&
      (!f.family || skuFamily(l.sku) === f.family),
  )
}

export interface Kpis {
  units: number
  orders: number
  revenue: number
  /** Importe medio por pedido. */
  avgTicket: number
  customers: number
}

const orderKey = (l: SaleLine) => `${l.channel}|${l.orderId}`

export function kpis(lines: readonly SaleLine[]): Kpis {
  const orders = new Set<string>()
  const customers = new Set<string>()
  let units = 0
  let revenue = 0
  for (const l of lines) {
    units += l.units
    revenue += l.revenue
    orders.add(orderKey(l))
    if (l.customerKey) customers.add(l.customerKey)
  }
  return { units, orders: orders.size, revenue, avgTicket: orders.size ? revenue / orders.size : 0, customers: customers.size }
}

/** Variación en tanto por uno respecto al periodo anterior; null si antes no había nada. */
export function change(current: number, previous: number): number | null {
  return previous ? (current - previous) / previous : null
}

/** Inicio del tramo al que pertenece la fecha (semanas de lunes a domingo). */
export function bucketStart(date: string, bucket: Bucket): string {
  if (bucket === 'day') return date
  if (bucket === 'month') return `${date.slice(0, 7)}-01`
  const weekday = (new Date(toTime(date)).getUTCDay() + 6) % 7
  return addDays(date, -weekday)
}

function bucketsOf(range: DateRange, bucket: Bucket): string[] {
  const out: string[] = []
  let d = bucketStart(range.from, bucket)
  while (d <= range.to) {
    out.push(d)
    if (bucket === 'day') d = addDays(d, 1)
    else if (bucket === 'week') d = addDays(d, 7)
    else {
      const y = Number(d.slice(0, 4))
      const m = Number(d.slice(5, 7))
      d = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`
    }
  }
  return out
}

export interface SeriesPoint {
  date: string
  /** Una clave por canal (o `total`), con su valor. */
  [key: string]: number | string
}

/** Serie temporal, con todos los tramos del rango aunque estén a 0. `by` separa por canal. */
export function timeSeries(
  lines: readonly SaleLine[],
  range: DateRange,
  bucket: Bucket,
  metric: Metric,
  by: 'channel' | 'total' = 'total',
): { points: SeriesPoint[]; keys: string[] } {
  const keys = by === 'total' ? ['total'] : [...new Set(lines.map((l) => l.channel))].sort()
  const points = new Map(bucketsOf(range, bucket).map((d) => [d, { date: d, ...Object.fromEntries(keys.map((k) => [k, 0])) } as SeriesPoint]))
  for (const l of lines) {
    const p = points.get(bucketStart(l.date, bucket))
    if (!p) continue
    const k = by === 'total' ? 'total' : l.channel
    p[k] = (p[k] as number) + l[metric]
  }
  return { points: [...points.values()], keys }
}

export interface RankingRow {
  sku: string
  units: number
  revenue: number
  orders: number
  /** Mismo dato del periodo anterior, para ver qué crece o cae. */
  prevUnits: number
  prevRevenue: number
}

export function ranking(lines: readonly SaleLine[], previous: readonly SaleLine[] = []): RankingRow[] {
  const rows = new Map<string, RankingRow & { orderSet: Set<string> }>()
  const row = (sku: string) => {
    let r = rows.get(sku)
    if (!r) rows.set(sku, (r = { sku, units: 0, revenue: 0, orders: 0, prevUnits: 0, prevRevenue: 0, orderSet: new Set() }))
    return r
  }
  for (const l of lines) {
    const r = row(l.sku)
    r.units += l.units
    r.revenue += l.revenue
    r.orderSet.add(orderKey(l))
  }
  for (const l of previous) {
    const r = rows.get(l.sku)
    if (!r) continue
    r.prevUnits += l.units
    r.prevRevenue += l.revenue
  }
  return [...rows.values()]
    .map(({ orderSet, ...r }) => ({ ...r, orders: orderSet.size }))
    .sort((a, b) => b.units - a.units || a.sku.localeCompare(b.sku))
}

export type Dimension = 'channel' | 'country' | 'carrier' | 'province'

/** Reparto por canal, país, transportista o provincia, de mayor a menor. */
export function breakdown(lines: readonly SaleLine[], dim: Dimension, metric: Metric): { key: string; value: number }[] {
  const totals = new Map<string, number>()
  for (const l of lines) {
    const key = l[dim] ?? 'Sin dato'
    totals.set(key, (totals.get(key) ?? 0) + l[metric])
  }
  return [...totals].map(([key, value]) => ({ key, value })).sort((a, b) => b.value - a.value || a.key.localeCompare(b.key))
}

export interface ProductDetail {
  sku: string
  kpis: Kpis
  byChannel: { key: string; value: number }[]
  byCountry: { key: string; value: number }[]
  /** Precio medio por unidad en cada canal. */
  avgPrice: { key: string; value: number }[]
}

export function productDetail(lines: readonly SaleLine[], sku: string): ProductDetail {
  const own = lines.filter((l) => l.sku === sku)
  const units = new Map<string, number>()
  const revenue = new Map<string, number>()
  for (const l of own) {
    units.set(l.channel, (units.get(l.channel) ?? 0) + l.units)
    revenue.set(l.channel, (revenue.get(l.channel) ?? 0) + l.revenue)
  }
  return {
    sku,
    kpis: kpis(own),
    byChannel: breakdown(own, 'channel', 'units'),
    byCountry: breakdown(own, 'country', 'units'),
    avgPrice: [...units]
      .map(([key, u]) => ({ key, value: u ? (revenue.get(key) ?? 0) / u : 0 }))
      .sort((a, b) => b.value - a.value),
  }
}
export * from './history'
