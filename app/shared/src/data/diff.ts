import { CALC_CARRIERS, type CalcCarrier } from '../calculator'
import { type CompanyProfile, defaultEmailOf, LABEL_PLATFORMS, transportLinesOf } from '../profile'
import type { DatasetContent, MessageRecord, ProductRecord, SkuMapRecord } from './dataset'
import { seurColumnsOf } from './seur'

// Diferencias entre dos versiones de los datos maestros: qué se añade, qué se quita y qué cambia, campo a campo.

export interface FieldChange {
  field: string
  before: unknown
  after: unknown
}

export interface EntityChange<T> {
  key: string
  kind: 'added' | 'removed' | 'changed'
  before: T | null
  after: T | null
  /** Solo en 'changed'. */
  fields: FieldChange[]
}

export interface TariffChange {
  carrier: CalcCarrier
  zone: string
  bracket: string
  before: number | null
  after: number | null
}

export interface DatasetDiff {
  products: EntityChange<ProductRecord>[]
  skuMap: EntityChange<SkuMapRecord>[]
  messages: EntityChange<MessageRecord>[]
  tariffs: TariffChange[]
  /** Rutas del perfil que cambian ("clientCodes.shein.ESPAÑA.2027"). */
  profile: FieldChange[]
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export function diffEntities<T extends object>(before: readonly T[], after: readonly T[], key: (t: T) => string): EntityChange<T>[] {
  const a = new Map(before.map((t) => [key(t), t]))
  const b = new Map(after.map((t) => [key(t), t]))
  const out: EntityChange<T>[] = []
  for (const [k, t] of a) {
    const n = b.get(k)
    if (!n) out.push({ key: k, kind: 'removed', before: t, after: null, fields: [] })
    else if (!same(t, n)) {
      const fields = Object.keys({ ...t, ...n })
        .filter((f) => !same((t as Record<string, unknown>)[f], (n as Record<string, unknown>)[f]))
        .map((f) => ({ field: f, before: (t as Record<string, unknown>)[f], after: (n as Record<string, unknown>)[f] }))
      out.push({ key: k, kind: 'changed', before: t, after: n, fields })
    }
  }
  for (const [k, t] of b) if (!a.has(k)) out.push({ key: k, kind: 'added', before: null, after: t, fields: [] })
  return out
}

function flatten(value: unknown, prefix = '', out: Record<string, unknown> = {}): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) flatten(v, prefix ? `${prefix}.${k}` : k, out)
  } else out[prefix] = value
  return out
}

/** Perfil campo a campo. Las columnas de SEUR van una por título ("SEUR: Area BCN" → "zona 1"). */
function flattenProfile(profile: CompanyProfile): Record<string, unknown> {
  const { seurColumns: _s, defaultEmail: _e, transportLines: _t, ...rest } = profile
  const out = flatten(rest)
  for (const c of seurColumnsOf(profile)) out[`Columna SEUR "${c.title}"`] = c.zone === null ? 'no se usa' : `zona ${c.zone}`
  transportLinesOf(profile).forEach((l, i, all) => {
    out[`Línea de transporte ${l.brand}-`] = `${l.code} ${l.name}${i === all.length - 1 ? ' (absorbe el redondeo)' : ''}`
  })
  const email = defaultEmailOf(profile)
  out['Email por defecto'] = email.address
  for (const p of LABEL_PLATFORMS) out[`Email por defecto en ${p.title}`] = email.platforms.includes(p.id) ? 'sí' : 'no'
  return out
}

export function diffDatasets(before: DatasetContent, after: DatasetContent): DatasetDiff {
  const tariffs: TariffChange[] = []
  for (const carrier of CALC_CARRIERS) {
    const a = before.tariffs[carrier] ?? {}
    const b = after.tariffs[carrier] ?? {}
    for (const zone of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const za = a[Number(zone)] ?? {}
      const zb = b[Number(zone)] ?? {}
      for (const bracket of new Set([...Object.keys(za), ...Object.keys(zb)])) {
        const x = za[bracket] ?? null
        const y = zb[bracket] ?? null
        if (x !== y) tariffs.push({ carrier, zone, bracket, before: x, after: y })
      }
    }
  }
  const pa = flattenProfile(before.profile)
  const pb = flattenProfile(after.profile)
  const profile = [...new Set([...Object.keys(pa), ...Object.keys(pb)])]
    .filter((k) => !same(pa[k], pb[k]))
    .map((k) => ({ field: k, before: pa[k], after: pb[k] }))

  return {
    products: diffEntities(before.products, after.products, (p) => p.sku),
    skuMap: diffEntities(before.skuMap, after.skuMap, (r) => r.platformSku),
    messages: diffEntities(before.messages, after.messages, (m) => m.title),
    tariffs,
    profile,
  }
}

export function diffCount(d: DatasetDiff): number {
  return d.products.length + d.skuMap.length + d.messages.length + (d.tariffs.length ? new Set(d.tariffs.map((t) => t.carrier)).size : 0) + (d.profile.length ? 1 : 0)
}

export const isEmptyDiff = (d: DatasetDiff) => diffCount(d) === 0
