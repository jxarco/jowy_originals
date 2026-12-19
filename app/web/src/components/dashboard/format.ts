import type { Metric } from '@jowy/shared'
import type { ChartConfig } from '@/components/ui/chart'

const eur0 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const eur2 = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const int = new Intl.NumberFormat('es-ES')
const pct = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' })

export const fmtEur = (n: number) => eur0.format(n)
export const fmtEur2 = (n: number) => eur2.format(n)
export const fmtInt = (n: number) => int.format(Math.round(n))
export const fmtPct = (n: number) => pct.format(n)

const shortDate = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const monthName = new Intl.DateTimeFormat('es-ES', { month: 'short', year: '2-digit', timeZone: 'UTC' })

/** Etiqueta del tramo en el eje: día y semana "3 mar", mes "mar 26". */
export function fmtBucket(date: string, bucket: 'day' | 'week' | 'month'): string {
  const d = new Date(`${date}T00:00:00Z`)
  return bucket === 'month' ? monthName.format(d) : shortDate.format(d)
}

// Colores de serie: los 3 primeros de la paleta categórica validada (skill dataviz), con su versión oscura.
// Siempre en el mismo orden y pegados a la entidad (tiendas web, plataformas, Mirakl), nunca al puesto.
const SERIES = [
  { light: '#257de0', dark: '#338ced' },
  { light: '#f47230', dark: '#e76624' },
  { light: '#00b894', dark: '#00a888' },
]

export function seriesConfig(keys: readonly { key: string; label: string }[]): ChartConfig {
  return Object.fromEntries(keys.map((k, i) => [k.key, { label: k.label, theme: SERIES[i % SERIES.length] }]))
}

export const fmtMetric = (metric: Metric, n: number) => (metric === 'revenue' ? fmtEur(n) : fmtInt(n))
