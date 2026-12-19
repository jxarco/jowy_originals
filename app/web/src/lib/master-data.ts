import {
  CALC_CARRIERS,
  contentOf,
  type Dataset,
  type DatasetContent,
  type DatasetVersion,
  datasetFromFiles,
  type Issue,
  makeDataset,
  type MasterData,
  type Tariffs,
  toMasterData,
  toTariffs,
  validateDataset,
} from '@jowy/shared'
import { useSyncExternalStore } from 'react'
import { idbGet, idbSet } from '@/lib/idb'
// Ficheros de app/data/ (los de la app nueva; la app actual tiene los suyos en data/). seur.xlsx va con las columnas del PDF.
import cblUrl from '../../../data/cbl.xlsx?url'
import productsUrl from '../../../data/products.xlsx?url'
import salvatUrl from '../../../data/salvat.xlsx?url'
import seurUrl from '../../../data/seur.xlsx?url'

// Datos maestros (productos, mapa de SKUs, mensajes, tarifas y perfil de empresa): de dónde salen y su estado.
//
// La app los pide a una "fuente". Hoy es `local`: la base son los xlsx de app/data/ y las
// versiones guardadas se quedan en este navegador (IndexedDB). Con Cloudflare será `worker`: las mismas llamadas
// contra el Worker, que guarda cada versión en R2. El resto de la app no cambia.
//
// Si la fuente falla (sin red, Worker caído), se usa la última copia buena guardada en el navegador y se avisa.

export interface MasterSource {
  kind: 'local' | 'worker'
  /** Id de la versión actual, para no descargar nada si no ha cambiado. */
  currentVersion(): Promise<string>
  load(): Promise<Dataset>
  save(content: DatasetContent, note: string | null): Promise<Dataset>
  history(): Promise<DatasetVersion[]>
  get(id: string): Promise<Dataset | null>
  /** Vuelve a una versión anterior (guarda una versión nueva con su contenido: nada se pierde). */
  restore(id: string): Promise<Dataset>
}

// ── Ficheros del repo ────────────────────────────────────────────────────────────────────────────────

export interface RepoData {
  dataset: Dataset
  /** products.xlsx original: los ficheros corregidos se escriben encima de él (conserva lo que la app no lee). */
  productsBytes: Uint8Array
}

async function fetchBytes(url: string, name: string): Promise<Uint8Array> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`No se pudo descargar ${name} (${r.status})`)
  return new Uint8Array(await r.arrayBuffer())
}

let repoPromise: Promise<RepoData> | null = null

export function loadRepoData(): Promise<RepoData> {
  repoPromise ??= Promise.all([
    fetchBytes(productsUrl, 'products.xlsx'),
    fetchBytes(cblUrl, 'cbl.xlsx'),
    fetchBytes(seurUrl, 'seur.xlsx'),
    fetchBytes(salvatUrl, 'salvat.xlsx'),
  ]).then(([products, CBL, SEUR, SALVAT]) => ({
    productsBytes: products,
    dataset: datasetFromFiles({ products, tariffs: { CBL, SEUR, SALVAT } }, { createdAt: new Date(0).toISOString(), author: null, note: 'Ficheros de app/data/ del repo' }),
  }))
  repoPromise.catch(() => (repoPromise = null))
  return repoPromise
}

// ── Fuente local (este navegador) ────────────────────────────────────────────────────────────────────

const K_VERSIONS = 'master.versions' // DatasetVersion[] (más nueva primero)
const K_CURRENT = 'master.current' // id de la versión actual, o undefined = la del repo
const K_BASE = 'master.base' // id del repo cuando se guardó la última versión local
const kData = (id: string) => `master.v.${id}`
const MAX_VERSIONS = 30

/** Quién guarda. Con Access será su email. */
export const LOCAL_AUTHOR = 'Este navegador'

export const localSource: MasterSource & { resetToRepo(): Promise<void>; repoChanged(): Promise<boolean> } = {
  kind: 'local',
  async currentVersion() {
    return (await idbGet<string>(K_CURRENT)) ?? (await loadRepoData()).dataset.version.id
  },
  async load() {
    const id = await idbGet<string>(K_CURRENT)
    if (id) {
      const ds = await idbGet<Dataset>(kData(id))
      if (ds) return ds
    }
    return (await loadRepoData()).dataset
  },
  async save(content, note) {
    const repo = await loadRepoData()
    const ds = makeDataset(content, { createdAt: new Date().toISOString(), author: LOCAL_AUTHOR, note })
    const versions = ((await idbGet<DatasetVersion[]>(K_VERSIONS)) ?? []).filter((v) => v.id !== ds.version.id)
    const next = [ds.version, ...versions]
    // Las más antiguas se borran (en R2 se guardarán todas)
    await Promise.all([idbSet(kData(ds.version.id), ds), idbSet(K_VERSIONS, next.slice(0, MAX_VERSIONS)), idbSet(K_CURRENT, ds.version.id), idbSet(K_BASE, repo.dataset.version.id)])
    return ds
  },
  async history() {
    const repo = (await loadRepoData()).dataset.version
    return [...((await idbGet<DatasetVersion[]>(K_VERSIONS)) ?? []), repo]
  },
  async get(id) {
    const repo = (await loadRepoData()).dataset
    if (id === repo.version.id) return repo
    return (await idbGet<Dataset>(kData(id))) ?? null
  },
  async restore(id) {
    const ds = await this.get(id)
    if (!ds) throw new Error('Esa versión ya no está guardada en este navegador.')
    return this.save(contentOf(ds), `Vuelta a la versión del ${new Date(ds.version.createdAt).toLocaleString('es-ES')}`)
  },
  /** Deja de usar las versiones locales: vuelve a los ficheros del repo (el historial se conserva). */
  async resetToRepo() {
    await idbSet(K_CURRENT, undefined)
  },
  /** Los ficheros del repo han cambiado desde la última versión guardada aquí. */
  async repoChanged() {
    const [current, base, repo] = await Promise.all([idbGet<string>(K_CURRENT), idbGet<string>(K_BASE), loadRepoData()])
    return !!current && !!base && base !== repo.dataset.version.id
  },
}

// ── Estado compartido ────────────────────────────────────────────────────────────────────────────────

export interface MasterDataState {
  status: 'loading' | 'ready' | 'error'
  dataset: Dataset | null
  master: MasterData | null
  tariffs: Tariffs | null
  issues: Issue[]
  /** Los datos vienen de la copia del navegador porque la fuente no responde. */
  offline: boolean
  /** Hay una versión local más antigua que los ficheros del repo. */
  repoChanged: boolean
  error: string | null
}

const K_CACHE = 'master.cache'

let state: MasterDataState = { status: 'loading', dataset: null, master: null, tariffs: null, issues: [], offline: false, repoChanged: false, error: null }
const listeners = new Set<() => void>()
let loading: Promise<MasterDataState> | null = null

/** La fuente activa. Con Cloudflare: `import.meta.env.VITE_API_URL ? workerSource : localSource`. */
export const masterSource = localSource

function publish(next: Partial<MasterDataState>) {
  state = { ...state, ...next }
  for (const l of listeners) l()
}

function readyState(ds: Dataset, extra: Partial<MasterDataState> = {}): Partial<MasterDataState> {
  return { status: 'ready', dataset: ds, master: toMasterData(ds), tariffs: toTariffs(ds), issues: validateDataset(contentOf(ds)), error: null, ...extra }
}

async function fetchState(): Promise<MasterDataState> {
  try {
    const ds = await masterSource.load()
    publish(readyState(ds, { offline: false, repoChanged: await localSource.repoChanged() }))
    idbSet(K_CACHE, ds).catch(() => {})
  } catch (e) {
    // Sin fuente: la última copia buena del navegador
    const cached = await idbGet<Dataset>(K_CACHE).catch(() => undefined)
    if (cached) publish(readyState(cached, { offline: true }))
    else publish({ status: 'error', error: e instanceof Error ? e.message : String(e) })
  }
  return state
}

export function loadMasterData(): Promise<MasterDataState> {
  loading ??= fetchState()
  return loading
}

/** Vuelve a pedir los datos (p. ej. tras guardar o en "Recargar"). */
export function reloadMasterData(): Promise<MasterDataState> {
  loading = fetchState()
  return loading
}

/** Tras guardar o restaurar: pasa a esa versión sin volver a leer. */
export function setCurrentDataset(ds: Dataset) {
  publish(readyState(ds, { offline: false, repoChanged: false }))
  loading = Promise.resolve(state)
  idbSet(K_CACHE, ds).catch(() => {})
}

/** Versión cargada ahora mismo (o null), fuera de React. */
export const currentDataset = () => state.dataset

export function useMasterData(): MasterDataState {
  if (!loading) void loadMasterData()
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export const CARRIERS = CALC_CARRIERS
