import { AGENT_CODES, CLIENT_CODES, TRANSPORT_COST_PCT } from '../accounting/codes'
import { CALC_CARRIERS, type CalcCarrier, parseTariffWorkbook, type Tariffs, type ZonePrices } from '../calculator'
import type { ClientCodeTable } from '../clientCodes'
import type { Country } from '../countries'
import type { AcMessage, MasterData, Product, SkuMapEntry } from '../master'
import type { PlatformId } from '../platforms'
import { ALWAYS_CBL, CBL_RULES } from '../transport'
import { readWorkbook, sheetRows } from '../xlsx'
import { DEFAULT_SEUR_COLUMNS, parseSeurWorkbook, type SeurColumn } from './seur'

// Datos maestros en un formato único (JSON), con versión. Es lo que se guardará en R2: un solo fichero que la app
// descarga una vez. Se construye desde los xlsx de data/ y se convierte a lo que usa el resto de la app (MasterData,
// Tariffs), con el mismo resultado que leer los xlsx directamente (lo comprueba un test).

/** Producto tal como está en la hoja PRODUCTOS (medidas en cm, como en el Excel). */
export interface ProductRecord {
  sku: string
  description: string | null
  /** cm */
  width: number
  /** cm (grosor de una unidad) */
  thickness: number
  /** cm */
  length: number
  /** kg */
  weight: number
  unitsPerPackage: number
  exclude: boolean
}

/** Fila de la hoja SKU MAP. */
export interface SkuMapRecord {
  platformSku: string
  /** SKUs internos. Vacío = sin mapear (la fila existe pero no cambia nada). Más de uno = pack. */
  skus: string[]
  /** Parte del precio de cada SKU (suman 1). null = a partes iguales (lo que hace la app si la celda está vacía). */
  prices: number[] | null
  /** Unidades del pack (p. ej. "pack de 2"). */
  quantity: number
}

/** Fila de la hoja MENSAJES. */
export interface MessageRecord {
  title: string
  message: string
  /** null = "info" */
  type: string | null
  image: string | null
}

/** Regla de CBL: a partir de `max` unidades de un SKU que empieza por `prefix`, va por CBL. */
export interface CblRule {
  prefix: string
  max: number
}

/** Lo que hoy está metido en el código y es de la empresa (MEJORAS §5). */
export interface CompanyProfile {
  clientCodes: ClientCodeTable
  agentCodes: Partial<Record<PlatformId, string>>
  transportPct: Partial<Record<PlatformId, Partial<Record<Country, number>>>>
  cblRules: CblRule[]
  alwaysCbl: string[]
  /** Columnas del PDF de SEUR → zona (seur.ts). Falta en los perfiles guardados antes de existir: usar seurColumnsOf. */
  seurColumns?: SeurColumn[]
}

export interface DatasetVersion {
  /** Huella del contenido: dos versiones con los mismos datos tienen el mismo id. */
  id: string
  /** ISO */
  createdAt: string
  /** Quién la guardó (email de Access cuando exista). null = datos del repo. */
  author: string | null
  note: string | null
}

export interface Dataset {
  version: DatasetVersion
  products: ProductRecord[]
  skuMap: SkuMapRecord[]
  messages: MessageRecord[]
  tariffs: Record<CalcCarrier, ZonePrices>
  profile: CompanyProfile
}

export type DatasetContent = Omit<Dataset, 'version'>

/** Perfil con los valores que hoy están en el código (accounting/codes.ts y transport.ts). */
export function defaultProfile(): CompanyProfile {
  return structuredClone({
    clientCodes: CLIENT_CODES,
    agentCodes: AGENT_CODES,
    transportPct: TRANSPORT_COST_PCT,
    cblRules: CBL_RULES.map((r) => ({ ...r })),
    alwaysCbl: [...ALWAYS_CBL],
    seurColumns: DEFAULT_SEUR_COLUMNS,
  })
}

const num = (v: unknown, fallback: number) => {
  const n = Number.parseFloat(String(v ?? ''))
  return Number.isNaN(n) ? fallback : n
}
const str = (v: unknown) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v))

/** Lee las 3 hojas de products.xlsx con las mismas reglas que parseProductsWorkbook. */
export function recordsFromProductsWorkbook(data: ArrayBuffer | Uint8Array): Pick<DatasetContent, 'products' | 'skuMap' | 'messages'> {
  const workbook = readWorkbook(data)

  const products: ProductRecord[] = []
  const seen = new Map<string, number>()
  for (const p of sheetRows(workbook, 0, false)) {
    // Las filas sin GROSOR se ignoran (como en la app actual)
    if (!p['GROSOR']) continue
    const sku = String(p['CÓDIGO'])
    const record: ProductRecord = {
      sku,
      description: str(p['DESCRIPCIÓN']),
      width: num(p['ANCHO'], 0),
      thickness: num(p['GROSOR'], 0),
      length: num(p['LARGO'], 0),
      weight: num(p['PESO'], 0),
      unitsPerPackage: num(p['UDS./BULTO'], 1),
      exclude: !!num(p['EXCLUIR'], 0),
    }
    // Repetido: en la app actual gana el último (en el sitio del primero)
    const at = seen.get(sku)
    if (at === undefined) {
      seen.set(sku, products.length)
      products.push(record)
    } else products[at] = record
  }

  const skuMap: SkuMapRecord[] = []
  const seenMap = new Map<string, number>()
  for (const p of sheetRows(workbook, 1, true)) {
    if (!p['platform_sku']) continue
    const platformSku = String(p['platform_sku']).trim()
    const skus = p['excel_sku'] ? String(p['excel_sku']).trim().split(',').map((s) => s.trim()) : []
    const distr = p['price_distr']
    const record: SkuMapRecord = {
      platformSku,
      skus,
      prices: distr ? String(distr).trim().split(',').map((s) => Number.parseFloat(s.trim())) : null,
      quantity: Number.parseInt(p['quantity'] ?? 1),
    }
    const at = seenMap.get(platformSku)
    if (at === undefined) {
      seenMap.set(platformSku, skuMap.length)
      skuMap.push(record)
    } else skuMap[at] = record // gana el último, como en la app actual
  }

  const messages: MessageRecord[] = []
  const titles = new Set<string>()
  for (const p of sheetRows(workbook, 2, false)) {
    if (!p['title'] || !p['message']) continue
    // Repetido: gana el primero (como en la app actual)
    if (titles.has(p['title'])) continue
    titles.add(p['title'])
    messages.push({ title: p['title'], message: p['message'], type: str(p['type']), image: str(p['image']) })
  }

  return { products, skuMap, messages }
}

/** Huella corta del contenido (FNV-1a de 64 bits sobre el JSON, en hex). */
export function contentHash(content: DatasetContent): string {
  const s = JSON.stringify(content)
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619)
    h2 = Math.imul(h2 ^ c, 2246822519)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}

export function makeDataset(content: DatasetContent, meta: Omit<DatasetVersion, 'id'>): Dataset {
  return { version: { ...meta, id: contentHash(content) }, ...structuredClone(content) }
}

export function contentOf(ds: Dataset): DatasetContent {
  const { version: _version, ...content } = ds
  return content
}

export interface SourceFiles {
  products: ArrayBuffer | Uint8Array
  tariffs: Record<CalcCarrier, ArrayBuffer | Uint8Array>
}

/** Dataset a partir de los xlsx de app/data/ y el perfil del código. SEUR va con las columnas del PDF. */
export function datasetFromFiles(files: SourceFiles, meta: Omit<DatasetVersion, 'id'>): Dataset {
  const profile = defaultProfile()
  const tariffs = Object.fromEntries(
    CALC_CARRIERS.map((c) => [c, c === 'SEUR' ? parseSeurWorkbook(files.tariffs.SEUR, profile.seurColumns!) : parseTariffWorkbook(c, files.tariffs[c])]),
  ) as Record<CalcCarrier, ZonePrices>
  return makeDataset({ ...recordsFromProductsWorkbook(files.products), tariffs, profile }, meta)
}

// ── Lo que usa el resto de la app ────────────────────────────────────────────────────────────────────

export function productFromRecord(r: ProductRecord): Product {
  const p: Record<string, unknown> = { 'CÓDIGO': r.sku }
  if (r.description !== null) p['DESCRIPCIÓN'] = r.description
  p['GROSOR'] = r.thickness / 100
  p['ANCHO'] = r.width / 100
  p['LARGO'] = r.length / 100
  p['PESO'] = r.weight
  p['UDS./BULTO'] = r.unitsPerPackage
  p['EXCLUIR'] = r.exclude
  return p as Product
}

/** MasterData igual que el de parseProductsWorkbook sobre el mismo fichero. */
export function toMasterData(ds: Pick<DatasetContent, 'products' | 'skuMap' | 'messages'>): MasterData {
  const products: Record<string, Product> = {}
  for (const r of ds.products) products[r.sku] = productFromRecord(r)
  const skuMap: Record<string, SkuMapEntry> = {}
  for (const r of ds.skuMap) {
    const skus = r.skus.length ? [...r.skus] : undefined
    skuMap[r.platformSku] = {
      skus,
      prices: r.prices ? [...r.prices] : skus?.length ? skus.map(() => 1.0 / skus.length) : undefined,
      quantity: r.quantity,
    }
  }
  const acMessages: Record<string, AcMessage> = {}
  for (const m of ds.messages) {
    const msg: AcMessage = { title: m.title, message: m.message, type: m.type ?? 'info' }
    msg.image = m.image ?? undefined
    acMessages[m.title] = msg
  }
  return { products, skuMap, acMessages }
}

export function toTariffs(ds: Pick<DatasetContent, 'tariffs'>): Tariffs {
  return structuredClone(ds.tariffs) as Tariffs
}
