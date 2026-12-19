// Formato de valores en los formularios y en el diff de datos maestros.

/** "1,5" o "1.5" → 1.5. Vacío o no numérico → NaN. */
export function parseDecimal(s: string): number {
  const t = s.trim().replace(',', '.')
  return t === '' ? Number.NaN : Number(t)
}

const dec = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 6, useGrouping: false })
export const showDecimal = (n: number | null | undefined) => (n === null || n === undefined || Number.isNaN(n) ? '' : dec.format(n))

export const FIELD_LABEL: Record<string, string> = {
  sku: 'SKU',
  description: 'descripción',
  width: 'ancho (cm)',
  thickness: 'grosor (cm)',
  length: 'largo (cm)',
  weight: 'peso (kg)',
  unitsPerPackage: 'uds./bulto',
  exclude: 'excluir',
  platformSku: 'SKU de plataforma',
  skus: 'SKUs internos',
  prices: 'reparto de precio',
  quantity: 'unidades',
  title: 'título',
  message: 'texto',
  type: 'tipo',
  image: 'imagen',
}

const num = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 4 })

export function fmtValue(v: unknown): string {
  if (v === null || v === undefined || v === '') return '—'
  if (typeof v === 'boolean') return v ? 'sí' : 'no'
  if (typeof v === 'number') return num.format(v)
  if (Array.isArray(v)) return v.length ? v.map(fmtValue).join(' + ') : '—'
  const s = String(v)
  return s.length > 60 ? `${s.slice(0, 57)}…` : s
}

