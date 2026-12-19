import { addDays, PLATFORMS, type DateRange, type SaleLine, WOO_STORES } from '@jowy/shared'
import { loadMaster } from '@/lib/master'

// De dónde saca el Dashboard sus datos. Hoy, datos de ejemplo generados aquí. Cuando exista D1, una fuente
// `d1` que pida las mismas líneas a la API: la página no cambia.

export interface DashboardSource {
  kind: 'demo' | 'd1'
  /** Líneas de venta del rango (todas, también canceladas: los filtros se aplican luego). */
  load(range: DateRange): Promise<SaleLine[]>
}

/** Desde cuándo hay histórico (decidido: 1/1/2026, ver MEJORAS §2.2). */
export const HISTORY_START = '2026-01-01'

export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ── Canales ──────────────────────────────────────────────────────────────────────────────────────────

export type ChannelGroup = 'web' | 'marketplace' | 'mirakl'

export interface Channel {
  id: string
  label: string
  group: ChannelGroup
}

export const CHANNEL_GROUP_LABEL: Record<ChannelGroup, string> = {
  web: 'Tiendas web',
  marketplace: 'Plataformas',
  mirakl: 'Mirakl',
}

export const CHANNELS: Channel[] = [
  ...Object.values(WOO_STORES).map((s) => ({ id: `web:${s.id}`, label: `Web ${s.name}`, group: 'web' as const })),
  ...PLATFORMS.map((p) => ({ id: p.id, label: p.title, group: p.group })),
]

const CHANNEL_BY_ID = new Map(CHANNELS.map((c) => [c.id, c]))

export const channelLabel = (id: string) => CHANNEL_BY_ID.get(id)?.label ?? id
export const channelGroup = (id: string): ChannelGroup => CHANNEL_BY_ID.get(id)?.group ?? 'marketplace'

// ── Datos de ejemplo ─────────────────────────────────────────────────────────────────────────────────
// Inventados pero con forma realista: SKUs reales de products.xlsx, canales y países de verdad, temporada
// semanal y algo de crecimiento. Siempre los mismos (semilla fija), para que no bailen al recargar.

/** Pedidos medios al día por canal (inventado). */
const DEMO_ORDERS_PER_DAY: Record<string, number> = {
  'web:jowy': 6,
  'web:hxg': 4,
  'web:bathby': 1.5,
  'shein': 5,
  'tiktok': 3,
  'temu': 2,
  'miravia': 1,
  'decathlon': 2,
  'carrefour': 1.5,
  'leroy-merlin': 1,
  'sprinter': 0.7,
  'planeta-huerto': 0.5,
  'worten': 0.7,
  'mediamarkt': 0.6,
}

/** Provincias con más peso (2 dígitos del CP); el resto, repartido. */
const BIG_PROVINCES = ['28', '08', '46', '41', '29', '03', '30', '48', '15', '50']

const FALLBACK_SKUS = ['JW-DF20', 'JW-DF25', 'JW-DT20', 'JW-DS25', 'JW-RT10', 'HG-AD12', 'HG-AD24', 'HG-CD250', 'BB-TOALLA']

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

export function generateDemoLines(allSkus: readonly string[], to: string): SaleLine[] {
  const rand = mulberry32(20260101)
  // Barajados (siempre igual) para que los que más venden no sean los primeros del Excel
  const skus = [...allSkus].sort((a, b) => hash(a) - hash(b))
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)]
  // Unos pocos SKUs venden mucho y la mayoría poco (como en la realidad)
  const zipf = () => skus[Math.min(skus.length - 1, Math.floor(skus.length * rand() ** 1.8))]
  const price = (sku: string) => 15 + (hash(sku) % 110)
  const countriesOf = new Map<string, readonly string[]>(PLATFORMS.map((p) => [p.id, p.countries]))

  const lines: SaleLine[] = []
  let orderSeq = 1000
  const total = Math.round((Date.parse(to) - Date.parse(HISTORY_START)) / 86_400_000)
  for (let day = 0, date = HISTORY_START; date <= to; day++, date = addDays(date, 1)) {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
    const season = (weekday === 0 || weekday === 6 ? 0.7 : 1.1) * (1 + 0.5 * (day / Math.max(total, 1))) * (date.slice(5, 7) === '11' ? 1.6 : 1)
    for (const [channel, perDay] of Object.entries(DEMO_ORDERS_PER_DAY)) {
      const n = Math.round(perDay * season * (0.5 + rand()))
      for (let o = 0; o < n; o++) {
        const orderId = String(orderSeq++)
        const countries = countriesOf.get(channel) ?? ['ESPAÑA', 'PORTUGAL']
        const country = rand() < 0.82 ? countries[0] : pick(countries)
        const province = country === 'ESPAÑA' ? (rand() < 0.65 ? pick(BIG_PROVINCES) : String(1 + Math.floor(rand() * 52)).padStart(2, '0')) : null
        const r = rand()
        const status = r < 0.03 ? 'cancelled' : r < 0.04 ? 'refunded' : 'ok'
        const customerKey = `${channel}:${Math.floor(rand() * 2500)}`
        const nLines = rand() < 0.85 ? 1 : 2
        for (let i = 0; i < nLines; i++) {
          const sku = zipf()
          const units = rand() < 0.8 ? 1 : rand() < 0.7 ? 2 : 3
          const platformCarrier = PLATFORMS.find((p) => p.id === channel)?.carrier
          const carrier = platformCarrier ?? (sku.startsWith('JW-RT') || sku.startsWith('HG-AD') ? 'CBL' : 'SEUR')
          const revenue = Math.round(price(sku) * units * (0.9 + rand() * 0.2) * 100) / 100
          lines.push({ channel, orderId, date, sku, units, revenue, country, province, carrier, customerKey, status })
        }
      }
    }
  }
  return lines
}

let demoCache: Promise<SaleLine[]> | null = null

export const demoSource: DashboardSource = {
  kind: 'demo',
  load(range) {
    demoCache ??= loadMaster()
      .then((m) => Object.keys(m.products).filter((sku) => /^[A-Z]+-[A-Z]+\d/.test(sku)))
      .catch(() => [] as string[])
      .then((skus) => generateDemoLines(skus.length >= 5 ? skus : FALLBACK_SKUS, today()))
    return demoCache.then((all) => all.filter((l) => l.date >= range.from && l.date <= range.to))
  },
}

/** La fuente activa. Cuando haya D1: `import.meta.env.VITE_API_URL ? d1Source : demoSource`. */
export const dashboardSource: DashboardSource = demoSource
