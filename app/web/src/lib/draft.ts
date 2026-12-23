import {
  applyOverrides,
  backupFiles,
  backupIsExact,
  changedDataFiles,
  contentOf,
  type Dataset,
  type DatasetContent,
  type DatasetDiff,
  type DatasetOverrides,
  diffCount,
  diffDatasets,
  hasErrors,
  type Issue,
  type CompanyProfile,
  type MasterData,
  normTitle,
  overridesBetween,
  readBackup,
  type SeurColumn,
  seurColumnsOf,
  isEmptyOverrides,
  type MessageRecord,
  type ProductRecord,
  pruneOverrides,
  type SkuMapRecord,
  toMasterData,
  validateDataset,
  zipFiles,
} from '@jowy/shared'
import { useMemo, useSyncExternalStore } from 'react'
import { downloadFile } from '@/lib/files'
import { currentDataset, loadRepoData, MasterConflictError, masterSource, reloadMasterData, setCurrentDataset, useMasterData } from '@/lib/master-data'

// Borrador de cambios en los datos maestros: lo que se ha editado y aún no se ha guardado. Se guarda en este
// navegador (no se pierde al recargar) como "cambios por clave" encima de la versión actual (ver overrides.ts).

const KEY = 'jowy.dataDraft'

function read(): DatasetOverrides {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as DatasetOverrides | null) ?? {}
  } catch {
    return {}
  }
}

let overrides: DatasetOverrides = read()
const listeners = new Set<() => void>()

function commit(next: DatasetOverrides, base: DatasetContent | null) {
  overrides = base ? pruneOverrides(base, next) : next
  if (isEmptyOverrides(overrides)) localStorage.removeItem(KEY)
  else localStorage.setItem(KEY, JSON.stringify(overrides))
  for (const l of listeners) l()
}

const base = () => {
  const ds = currentDataset()
  return ds ? contentOf(ds) : null
}

type ListArea = 'products' | 'skuMap' | 'messages'

function setEntry<T>(area: ListArea, key: string, value: T | null) {
  commit({ ...overrides, [area]: { ...(overrides[area] as Record<string, T | null> | undefined), [key]: value } }, base())
}

/** Cambiar o añadir un producto. Con `oldSku` distinto, es un cambio de SKU: se quita el viejo. */
export function draftProduct(p: ProductRecord, oldSku?: string) {
  if (oldSku && oldSku !== p.sku) {
    commit({ ...overrides, products: { ...overrides.products, [oldSku]: null, [p.sku]: p } }, base())
  } else setEntry('products', p.sku, p)
}
export const draftRemoveProduct = (sku: string) => setEntry<ProductRecord>('products', sku, null)

export function draftSkuMap(r: SkuMapRecord, oldKey?: string) {
  if (oldKey && oldKey !== r.platformSku) {
    commit({ ...overrides, skuMap: { ...overrides.skuMap, [oldKey]: null, [r.platformSku]: r } }, base())
  } else setEntry('skuMap', r.platformSku, r)
}
export const draftRemoveSkuMap = (key: string) => setEntry<SkuMapRecord>('skuMap', key, null)

export function draftMessage(m: MessageRecord, oldTitle?: string) {
  if (oldTitle && oldTitle !== m.title) {
    commit({ ...overrides, messages: { ...overrides.messages, [oldTitle]: null, [m.title]: m } }, base())
  } else setEntry('messages', m.title, m)
}
export const draftRemoveMessage = (title: string) => setEntry<MessageRecord>('messages', title, null)

export function draftTariffs(carrier: keyof NonNullable<DatasetOverrides['tariffs']>, prices: NonNullable<DatasetOverrides['tariffs']>[typeof carrier]) {
  commit({ ...overrides, tariffs: { ...overrides.tariffs, [carrier]: prices } }, base())
}

export function draftProfile(profile: NonNullable<DatasetOverrides['profile']>) {
  commit({ ...overrides, profile }, base())
}

/** Pone (o cambia) la zona de un título en la relación del perfil. */
export function setSeurColumn(profile: CompanyProfile, title: string, zone: number | null) {
  const columns = seurColumnsOf(profile)
  const key = normTitle(title)
  const exists = columns.some((c) => normTitle(c.title) === key)
  const next: SeurColumn[] = exists ? columns.map((c) => (normTitle(c.title) === key ? { ...c, zone } : c)) : [...columns, { title, zone }]
  draftProfile({ ...structuredClone(profile), seurColumns: next })
}

/** Descartar un cambio suelto (área + clave) o todo un área. */
export function discardChange(area: keyof DatasetOverrides, key?: string) {
  const next = { ...overrides }
  if (key === undefined || area === 'profile') delete next[area]
  else {
    const sub = { ...(next[area] as Record<string, unknown> | undefined) }
    delete sub[key]
    ;(next as Record<string, unknown>)[area] = Object.keys(sub).length ? sub : undefined
  }
  commit(next, base())
}

// ── Abrir el cajón de cambios desde otra pantalla ────────────────────────────────────────────────────

let onReview: ((note: string) => void) | null = null

/** El cajón de cambios se apunta aquí para que otra pantalla lo pueda abrir con una nota ya puesta. */
export function setReviewHandler(fn: ((note: string) => void) | null) {
  onReview = fn
}

export function discardAll() {
  commit({}, base())
}

export interface DraftState {
  overrides: DatasetOverrides
  /** Datos como quedarían al guardar. null mientras cargan. */
  next: DatasetContent | null
  diff: DatasetDiff | null
  count: number
  issues: Issue[]
  canSave: boolean
}

function touchedKeys(d: DatasetDiff): Record<Issue['area'], Set<string>> {
  return {
    products: new Set(d.products.map((c) => c.key)),
    skuMap: new Set(d.skuMap.map((c) => c.key)),
    messages: new Set(d.messages.map((c) => c.key)),
    tariffs: new Set(d.tariffs.map((t) => t.carrier)),
    profile: new Set(d.profile.length ? ['*'] : []),
  }
}

export function useDraft(): DraftState {
  const ov = useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => overrides,
  )
  const data = useMasterData()
  return useMemo(() => {
    if (!data.dataset) return { overrides: ov, next: null, diff: null, count: 0, issues: [], canSave: false }
    const current = contentOf(data.dataset)
    const next = applyOverrides(current, ov)
    const diff = diffDatasets(current, next)
    const count = diffCount(diff)
    // Solo los problemas de lo que se ha tocado: los que ya tenían los datos se ven en Ajustes → Datos
    const touched = touchedKeys(diff)
    const issues = count ? validateDataset(next).filter((i) => touched[i.area].has(i.key) || (i.area === 'tariffs' && touched.tariffs.size > 0) || (i.area === 'profile' && diff.profile.length > 0)) : []
    return { overrides: ov, next, diff, count, issues, canSave: count > 0 && !hasErrors(issues) && !data.offline }
  }, [ov, data.dataset, data.offline])
}

/** Productos y mapa como quedarían al guardar (para que el catálogo y la ficha enseñen lo editado). */
export function useDraftMaster(): { master: MasterData | null; pending: (area: 'products' | 'skuMap', key: string) => boolean } {
  const draft = useDraft()
  return useMemo(
    () => ({
      master: draft.next ? toMasterData(draft.next) : null,
      pending: (area, key) => draft.overrides[area]?.[key] !== undefined,
    }),
    [draft.next, draft.overrides],
  )
}

const today = () => new Date().toISOString().slice(0, 10)

/** En local, al guardar: los ficheros de app/data/ que cambian respecto al repo, en un ZIP (para sustituirlos). */
async function downloadDataFiles(content: DatasetContent): Promise<number> {
  const repo = await loadRepoData()
  const files = changedDataFiles(repo.productsBytes, contentOf(repo.dataset), content)
  if (files.length) downloadFile(await zipFiles(`datos_${today()}.zip`, files))
  return files.length
}

// ── Copia de seguridad (README §23.3) ────────────────────────────────────────────────────────────────

/** 2026-12-23_1148, en hora local: varias copias del mismo día no se pisan. */
function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`
}

/** Descarga un ZIP con todos los datos guardados. `exact: false` = algo no se vuelve a leer igual. */
export async function downloadBackup(content: DatasetContent): Promise<{ exact: boolean }> {
  const repo = await loadRepoData()
  const zip = await zipFiles(`copia_datos_${stamp()}.zip`, backupFiles(repo.productsBytes, content))
  downloadFile(zip)
  return { exact: await backupIsExact(zip.bytes, content) }
}

/** Lee una copia y deja en el borrador lo que cambia respecto a los datos de ahora. No guarda nada. */
export async function loadBackup(file: File): Promise<{ changes: number; missing: string[] }> {
  const pending = () => {
    if (!isEmptyOverrides(overrides)) throw new Error('Tienes cambios sin guardar. Guárdalos o descártalos antes de subir una copia.')
  }
  pending()
  const bytes = await file.arrayBuffer()
  const current = base()
  if (!current) throw new Error('Los datos todavía no se han cargado.')
  const { content, missing } = await readBackup(bytes, current)
  pending()
  const next = overridesBetween(current, content)
  const changes = diffCount(diffDatasets(current, applyOverrides(current, next)))
  if (changes) {
    commit(next, current)
    onReview?.(`Vuelta a la copia ${file.name}`)
  }
  return { changes, missing }
}

/**
 * Guarda el borrador como versión nueva. En local: en este navegador + descarga de los ficheros cambiados (para el
 * repo). Con el Worker: se envía y queda en R2 para todos (sin descarga).
 */
export async function saveDraft(next: DatasetContent, note: string | null): Promise<{ files: number }> {
  // Solo bloquean los errores nuevos (si los datos ya traían alguno, no impide guardar otros cambios)
  const current = currentDataset()
  const sig = (i: Issue) => `${i.area}|${i.key}|${i.field}|${i.message}`
  const before = new Set(current ? validateDataset(contentOf(current)).map(sig) : [])
  if (hasErrors(validateDataset(next).filter((i) => !before.has(sig(i))))) throw new Error('Hay errores en los datos: corrígelos antes de guardar.')
  let ds: Dataset
  try {
    ds = await masterSource.save(next, note)
  } catch (e) {
    // Otra persona guardó antes: se cargan sus datos y el borrador (cambios por clave) queda encima, para revisarlo
    if (e instanceof MasterConflictError) await reloadMasterData()
    throw e
  }
  setCurrentDataset(ds)
  commit({}, contentOf(ds))
  const files = masterSource.kind === 'local' ? await downloadDataFiles(next) : 0
  return { files }
}
