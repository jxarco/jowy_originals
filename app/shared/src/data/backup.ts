import JSZip from 'jszip'
import { CALC_CARRIERS, parseTariffWorkbook } from '../calculator'
import type { OutputFile } from '../engine/files'
import type { CompanyProfile } from '../profile'
import { readWorkbook, sheetRows } from '../xlsx'
import { type DatasetContent, recordsFromProductsWorkbook } from './dataset'
import { type DatasetDiff, diffDatasets } from './diff'
import { TARIFF_FILE } from './files'
import { type DatasetOverrides, isEmptyOverrides } from './overrides'
import { parseSeurWorkbook, seurColumnsOf, writeSeurTitleWorkbook } from './seur'
import { patchProductsWorkbook, writeTariffWorkbook } from './workbook'

// Copia de seguridad de los datos de la empresa (README §23): un ZIP con todo, en Excel y un JSON para el perfil. Se
// vuelve a subir entera: lo leído pasa al borrador, se revisa y se guarda como cualquier otro cambio.

const PRODUCTS_FILE = 'products.xlsx'
const PROFILE_FILE = 'perfil.json'

/** Todos los ficheros que lleva una copia. */
export const BACKUP_FILES = [PRODUCTS_FILE, ...CALC_CARRIERS.map((c) => TARIFF_FILE[c]), PROFILE_FILE]

/** Los ficheros de la copia, siempre todos. products.xlsx se escribe sobre `repoProducts` (workbook.ts). */
export function backupFiles(repoProducts: ArrayBuffer | Uint8Array, content: DatasetContent): OutputFile[] {
  return [
    { filename: PRODUCTS_FILE, bytes: patchProductsWorkbook(repoProducts, content) },
    ...CALC_CARRIERS.map((c) => ({
      filename: TARIFF_FILE[c],
      bytes: c === 'SEUR' ? writeSeurTitleWorkbook(content.tariffs.SEUR, seurColumnsOf(content.profile)) : writeTariffWorkbook(c, content.tariffs[c]),
    })),
    { filename: PROFILE_FILE, bytes: new TextEncoder().encode(JSON.stringify(content.profile, null, 2)) },
  ]
}

export interface BackupResult {
  /** Los datos actuales con lo que trae la copia encima. */
  content: DatasetContent
  /** Ficheros que la copia no lleva: esa parte se queda como está. */
  missing: string[]
}

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** Lee una copia. Si algo no se entiende, da error y no devuelve nada a medias. */
export async function readBackup(data: ArrayBuffer | Uint8Array, current: DatasetContent): Promise<BackupResult> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(data)
  } catch {
    throw new Error('El fichero no es un ZIP o está dañado.')
  }
  // Por nombre, estén o no dentro de una carpeta (al volver a comprimir, el Mac añade la suya y otra con metadatos)
  const files = new Map<string, JSZip.JSZipObject>()
  for (const f of Object.values(zip.files)) {
    const name = f.name.split('/').pop()!.toLowerCase()
    if (f.dir || f.name.startsWith('__MACOSX/') || !BACKUP_FILES.includes(name)) continue
    if (files.has(name)) throw new Error(`El ZIP trae ${name} dos veces.`)
    files.set(name, f)
  }
  if (!files.size) throw new Error('El ZIP no es una copia de los datos: no trae ninguno de sus ficheros.')

  const read = async <T>(name: string, parse: (bytes: Uint8Array) => T): Promise<T | undefined> => {
    const f = files.get(name)
    if (!f) return undefined
    try {
      return parse(await f.async('uint8array'))
    } catch (e) {
      throw new Error(`${name}: ${reason(e)}`)
    }
  }

  // El perfil primero: dice a qué zona va cada columna de la tarifa de SEUR
  const profile = (await read(PROFILE_FILE, parseProfile)) ?? current.profile
  const tariffs = { ...current.tariffs }
  for (const c of CALC_CARRIERS) {
    const prices = await read(TARIFF_FILE[c], (b) => (c === 'SEUR' ? parseSeurWorkbook(b, seurColumnsOf(profile)) : parseTariffWorkbook(c, b)))
    if (prices) tariffs[c] = prices
  }
  const lists = await read(PRODUCTS_FILE, parseProducts)
  return { content: { ...current, ...lists, tariffs, profile }, missing: BACKUP_FILES.filter((n) => !files.has(n)) }
}

/** products.xlsx, comprobando que es el de la app: otro Excel daría listas vacías, y eso sería borrarlo todo. */
function parseProducts(bytes: Uint8Array): Pick<DatasetContent, 'products' | 'skuMap' | 'messages'> {
  const wb = readWorkbook(bytes)
  const needed = [['CÓDIGO', 'GROSOR', 'ANCHO', 'LARGO', 'PESO'], ['platform_sku', 'excel_sku'], ['title', 'message']]
  needed.forEach((columns, i) => {
    const found = new Set(sheetRows(wb, i, true).flatMap((r) => Object.keys(r)))
    const lost = columns.filter((c) => !found.has(c))
    if (lost.length) throw new Error(`en la hoja ${i + 1} faltan datos en ${lost.join(', ')}.`)
  })
  return recordsFromProductsWorkbook(bytes)
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const every = (v: unknown, ok: (x: unknown) => boolean) => isObject(v) && Object.values(v).every(ok)
const isText = (v: unknown) => typeof v === 'string'
const isNumber = (v: unknown) => typeof v === 'number' && Number.isFinite(v)

function parseProfile(bytes: Uint8Array): CompanyProfile {
  let p: unknown
  try {
    // El Bloc de notas puede añadir una marca invisible al principio (BOM): TextDecoder la quita
    p = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new Error('no se puede leer (¿se ha cambiado a mano?).')
  }
  const list = (v: unknown, ok: (x: unknown) => boolean) => Array.isArray(v) && v.every(ok)
  const checks: [string, (v: unknown) => boolean][] = [
    ['clientCodes', (v) => every(v, (c) => every(c, (y) => every(y, isText)))],
    ['agentCodes', (v) => every(v, isText)],
    ['transportPct', (v) => every(v, (c) => every(c, isNumber))],
    ['cblRules', (v) => list(v, (r) => isObject(r) && isText(r.prefix) && isNumber(r.max))],
    ['alwaysCbl', (v) => list(v, isText)],
    ['seurColumns', (v) => v === undefined || list(v, (c) => isObject(c) && isText(c.title) && (c.zone === null || isNumber(c.zone)))],
    ['transportLines', (v) => v === undefined || list(v, (l) => isObject(l) && isText(l.brand) && isText(l.code) && isText(l.name))],
    ['defaultEmail', (v) => v === undefined || (isObject(v) && isText(v.address) && list(v.platforms, isText))],
  ]
  if (!isObject(p)) throw new Error('no es el perfil de empresa.')
  const profile = p
  for (const [key, ok] of checks) if (!ok(profile[key])) throw new Error(`falta "${key}" o no es válido.`)
  // Solo lo que la app conoce
  return Object.fromEntries(checks.map(([key]) => [key, profile[key]]).filter(([, v]) => v !== undefined)) as unknown as CompanyProfile
}

/** El borrador que lleva de `current` a `next`: solo lo que cambia de verdad (el orden no cuenta). */
export function overridesBetween(current: DatasetContent, next: DatasetContent): DatasetOverrides {
  const d: DatasetDiff = diffDatasets(current, next)
  const entries = <T>(changes: DatasetDiff['products'] | DatasetDiff['skuMap'] | DatasetDiff['messages']) => {
    const real = changes.filter((c) => c.kind !== 'changed' || c.fields.length)
    return real.length ? (Object.fromEntries(real.map((c) => [c.key, c.after])) as Record<string, T | null>) : undefined
  }
  const carriers = CALC_CARRIERS.filter((c) => d.tariffs.some((t) => t.carrier === c))
  const out: DatasetOverrides = {
    products: entries(d.products),
    skuMap: entries(d.skuMap),
    messages: entries(d.messages),
    tariffs: carriers.length ? Object.fromEntries(carriers.map((c) => [c, next.tariffs[c]])) : undefined,
    profile: d.profile.length ? next.profile : undefined,
  }
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as DatasetOverrides
}

/** ¿La copia se vuelve a leer igual que los datos de los que ha salido? Se comprueba al descargarla. */
export async function backupIsExact(zip: ArrayBuffer | Uint8Array, content: DatasetContent): Promise<boolean> {
  try {
    const { content: back, missing } = await readBackup(zip, content)
    return !missing.length && isEmptyOverrides(overridesBetween(content, back))
  } catch {
    return false
  }
}
