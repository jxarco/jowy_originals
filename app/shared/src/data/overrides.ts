import type { CalcCarrier, ZonePrices } from '../calculator'
import type { CompanyProfile } from '../profile'
import type { DatasetContent, MessageRecord, ProductRecord, SkuMapRecord } from './dataset'

// Borrador de cambios: lo que se ha tocado, por clave, encima de la versión actual. null = quitar.
// Guardarlo así (y no una copia entera) permite descartar un cambio suelto y seguir sirviendo si la versión
// de debajo cambia (p. ej. otra persona guarda antes).

export interface DatasetOverrides {
  products?: Record<string, ProductRecord | null>
  skuMap?: Record<string, SkuMapRecord | null>
  messages?: Record<string, MessageRecord | null>
  tariffs?: Partial<Record<CalcCarrier, ZonePrices>>
  profile?: CompanyProfile
}

function applyList<T>(list: readonly T[], ov: Record<string, T | null> | undefined, key: (t: T) => string): T[] {
  if (!ov) return [...list]
  const out: T[] = []
  const done = new Set<string>()
  for (const t of list) {
    const k = key(t)
    if (k in ov) {
      done.add(k)
      const v = ov[k]
      if (v) out.push(v)
    } else out.push(t)
  }
  // Nuevos, al final
  for (const [k, v] of Object.entries(ov)) if (!done.has(k) && v) out.push(v)
  return out
}

export function applyOverrides(content: DatasetContent, ov: DatasetOverrides): DatasetContent {
  return {
    products: applyList(content.products, ov.products, (p) => p.sku),
    skuMap: applyList(content.skuMap, ov.skuMap, (r) => r.platformSku),
    messages: applyList(content.messages, ov.messages, (m) => m.title),
    tariffs: { ...content.tariffs, ...ov.tariffs },
    profile: ov.profile ?? content.profile,
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Quita del borrador lo que ya coincide con la versión actual (p. ej. tras deshacer a mano). */
export function pruneOverrides(content: DatasetContent, ov: DatasetOverrides): DatasetOverrides {
  const prune = <T>(list: readonly T[], o: Record<string, T | null> | undefined, key: (t: T) => string) => {
    if (!o) return undefined
    const byKey = new Map(list.map((t) => [key(t), t]))
    const out = Object.fromEntries(Object.entries(o).filter(([k, v]) => (v === null ? byKey.has(k) : !same(byKey.get(k), v))))
    return Object.keys(out).length ? out : undefined
  }
  const tariffs = ov.tariffs
    ? Object.fromEntries(Object.entries(ov.tariffs).filter(([c, z]) => !same(content.tariffs[c as CalcCarrier], z)))
    : undefined
  const out: DatasetOverrides = {
    products: prune(content.products, ov.products, (p) => p.sku),
    skuMap: prune(content.skuMap, ov.skuMap, (r) => r.platformSku),
    messages: prune(content.messages, ov.messages, (m) => m.title),
    tariffs: tariffs && Object.keys(tariffs).length ? tariffs : undefined,
    profile: ov.profile && !same(ov.profile, content.profile) ? ov.profile : undefined,
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as DatasetOverrides
}

export const isEmptyOverrides = (ov: DatasetOverrides) => Object.values(ov).every((v) => v === undefined)
