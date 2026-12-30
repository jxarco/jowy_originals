import {
  CALC_CARRIERS,
  contentOf,
  type Dataset,
  type DatasetContent,
  type DatasetVersion,
  datasetFromFiles,
  type Issue,
  lacksTariffs,
  makeDataset,
  type MasterData,
  type Tariffs,
  toMasterData,
  toTariffs,
  validateDataset,
  withBaseTariffs,
} from '@jowy/shared'
import { useSyncExternalStore } from 'react'
import { isSessionResponse, reportSessionExpired } from '@/lib/auth'
import { idbDel, idbGet, idbSet } from '@/lib/idb'
// Ficheros de app/data/ (los de la app nueva; la app actual tiene los suyos en data/). seur.xlsx va con las columnas del PDF.
// ⚠️ DATOS DE BASE (LEGACY): estos xlsx son solo el punto de partida. En cuanto la empresa guarda sus datos en Datos,
// en Cloudflare manda la versión de R2 (productos, mapa de SKUs, mensajes, tarifas y perfil) y cambiar un xlsx de aquí
// ya no actualiza nada. Solo se vuelven a usar si el servidor no responde y el navegador no tiene ninguna copia.
import cblUrl from '../../../data/cbl.xlsx?url'
import cttUrl from '../../../data/ctt.xlsx?url'
import productsUrl from '../../../data/products.xlsx?url'
import salvatUrl from '../../../data/salvat.xlsx?url'
import seurUrl from '../../../data/seur.xlsx?url'

// Datos maestros (productos, mapa de SKUs, mensajes, tarifas y perfil de empresa): de dónde salen y su estado.
//
// La app los pide a una "fuente". En local es `local`: la base son los xlsx de app/data/ y las versiones guardadas
// se quedan en este navegador (IndexedDB). En Cloudflare es `worker`: las mismas llamadas contra el Worker, que
// guarda cada versión en R2 para todos (README §8.9). El resto de la app no cambia.
//
// Si la fuente falla (sin red, Worker caído) o tarda demasiado, se usa la última copia buena del navegador y, sin
// ella, los datos de base. Las herramientas lo avisan (components/data/MasterNotice.tsx).

const RESTORE_NOTE = 'Vuelta a la versión del '

/** Si ese guardado es una vuelta atrás: una copia de otro. */
export const isRestore = (v: DatasetVersion) => !!v.note?.startsWith(RESTORE_NOTE)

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
  /** Borra un guardado para siempre; si es el actual, pasa a serlo el anterior. `latest` = el más nuevo que se veía. */
  remove(v: DatasetVersion, latest: DatasetVersion): Promise<void>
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
    fetchBytes(cttUrl, 'ctt.xlsx'),
  ]).then(([products, CBL, SEUR, SALVAT, CTT]) => ({
    productsBytes: products,
    dataset: datasetFromFiles({ products, tariffs: { CBL, SEUR, SALVAT, CTT } }, { createdAt: new Date(0).toISOString(), author: null, note: 'Datos iniciales de la app' }),
  }))
  repoPromise.catch(() => (repoPromise = null))
  return repoPromise
}

/** Completa una versión guardada antes de añadir un transportista con su tarifa de base (hasta que se vuelva a guardar). */
async function complete(ds: Dataset): Promise<Dataset> {
  if (!lacksTariffs(ds)) return ds
  return withBaseTariffs(ds, await loadRepoData().then((r) => r.dataset, () => null))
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
    const ds = await idbGet<Dataset>(kData(id))
    return ds ? complete(ds) : null
  },
  async restore(id) {
    const ds = await this.get(id)
    if (!ds) throw new Error('Esa versión ya no está guardada en este navegador.')
    return this.save(contentOf(ds), `${RESTORE_NOTE}${new Date(ds.version.createdAt).toLocaleString('es-ES')}`)
  },
  async remove(v) {
    const rest = ((await idbGet<DatasetVersion[]>(K_VERSIONS)) ?? []).filter((x) => x.id !== v.id)
    if ((await idbGet<string>(K_CURRENT)) === v.id) await idbSet(K_CURRENT, rest[0]?.id)
    await idbSet(K_VERSIONS, rest)
    await idbDel(kData(v.id))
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

// ── Fuente del servidor (Worker + R2, README §8.9) ───────────────────────────────────────────────────

/** Otra persona ha guardado una versión después de la que se estaba editando. */
export class MasterConflictError extends Error {}

/** Lo que se espera a que el servidor empiece a responder, y a que termine de llegar la respuesta. */
const REPLY_TIMEOUT = 10_000
const BODY_TIMEOUT = 30_000

async function masterApi<T>(path: string, payload?: unknown, method = 'POST'): Promise<{ status: number; body: T | null }> {
  let r: Response
  // Solo al leer: cortar un guardado a medias dejaría la duda de si se ha guardado
  const abort = new AbortController()
  const limit = (ms: number) => (payload === undefined ? setTimeout(() => abort.abort(), ms) : undefined)
  let timer = limit(REPLY_TIMEOUT)
  try {
    r = await fetch(`/api/master${path}`, {
      signal: abort.signal,
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'manual',
      ...(payload !== undefined && { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
    })
  } catch {
    throw new Error(abort.signal.aborted ? 'El servidor de datos no responde' : 'Sin conexión con el servidor de datos')
  } finally {
    clearTimeout(timer)
  }
  if (isSessionResponse(r)) {
    reportSessionExpired()
    throw new Error('La sesión ha caducado')
  }
  timer = limit(BODY_TIMEOUT)
  const body = (await r.json().catch(() => null)) as T | null
  clearTimeout(timer)
  // Una respuesta a medias no puede pasar por "no hay nada guardado"
  if (r.ok && body === null) throw new Error('La respuesta del servidor de datos no ha llegado entera')
  if (!r.ok && r.status !== 404 && r.status !== 409) throw new Error((body as { error?: string } | null)?.error ?? `El servidor de datos respondió ${r.status}`)
  return { status: r.status, body }
}

/** La versión actual, o `{ id: null }` si el servidor dice expresamente que no hay ninguna guardada. */
async function fetchCurrent(): Promise<DatasetVersion | { id: null }> {
  const { status, body } = await masterApi<DatasetVersion | { id: null }>('/current')
  if (status !== 200 || !body || body.id === undefined) throw new Error('El servidor de datos no ha dicho cuál es la versión actual')
  return body
}

const workerVersions = new Map<string, Dataset>()

async function fetchVersion(id: string): Promise<Dataset | null> {
  const known = workerVersions.get(id)
  if (known) return known
  // La copia del navegador ya es esa versión: no se descarga
  const cached = await idbGet<Dataset>(K_CACHE).catch(() => undefined)
  if (cached?.version.id === id && cached.version.author !== null) return cached
  const { status, body } = await masterApi<Dataset>(`/versions/${id}`)
  if (status === 404 || !body) return null
  workerVersions.set(id, body)
  return body
}

async function postVersion(content: DatasetContent, note: string | null, base: string | null): Promise<Dataset> {
  const { status, body } = await masterApi<Dataset>('', { content, note, base })
  if (status === 409) throw new MasterConflictError('Otra persona ha guardado cambios antes. Se han cargado sus datos con tus cambios encima: revísalos y guarda otra vez.')
  if (!body) throw new Error('El servidor de datos no ha devuelto la versión guardada')
  workerVersions.set(body.version.id, body)
  return body
}

export const workerSource: MasterSource = {
  kind: 'worker',
  async currentVersion() {
    const body = await fetchCurrent()
    return body.id ?? (await loadRepoData()).dataset.version.id
  },
  async load() {
    const body = await fetchCurrent()
    // Todavía no hay nada en el servidor: los ficheros de app/data/ (la primera vez que se guarde, se suben)
    if (!body.id) return (await loadRepoData()).dataset
    const ds = await fetchVersion(body.id)
    if (!ds) throw new Error('Falta en el servidor la versión actual de los datos')
    // Fecha, autor y nota del último guardado (si se volvió a un contenido anterior, el fichero lleva los de entonces)
    return { ...ds, version: body }
  },
  async save(content, note) {
    const editing = currentDataset()
    let base = editing && editing.version.author !== null ? editing.version.id : null
    if (base === null) {
      // Primera vez: la versión de partida (ficheros de app/data/) queda como primera versión del servidor
      const repo = await loadRepoData()
      base = (await postVersion(contentOf(repo.dataset), 'Datos iniciales de la app', null)).version.id
    }
    return postVersion(content, note, base)
  },
  async history() {
    const { body } = await masterApi<DatasetVersion[]>('/index')
    return body?.length ? body : [(await loadRepoData()).dataset.version]
  },
  async get(id) {
    const ds = await fetchVersion(id)
    if (ds) return complete(ds)
    const repo = (await loadRepoData()).dataset
    return id === repo.version.id ? repo : null
  },
  async restore(id) {
    const ds = await this.get(id)
    if (!ds) throw new Error('Esa versión no está en el servidor.')
    return this.save(contentOf(ds), `${RESTORE_NOTE}${new Date(ds.version.createdAt).toLocaleString('es-ES')}`)
  },
  async remove(v, latest) {
    const { status, body } = await masterApi<{ error?: string }>(`/versions/${v.id}`, { createdAt: v.createdAt, latest: latest.createdAt }, 'DELETE')
    if (status !== 200) throw new MasterConflictError(body?.error ?? 'No se ha borrado nada.')
    workerVersions.delete(v.id)
  },
}

// ── Estado compartido ────────────────────────────────────────────────────────────────────────────────

export interface MasterDataState {
  status: 'loading' | 'ready' | 'error'
  dataset: Dataset | null
  master: MasterData | null
  tariffs: Tariffs | null
  issues: Issue[]
  /**
   * La fuente no responde y se usa otra cosa: `copy` = lo que había la última vez que este navegador conectó (si la
   * empresa no había guardado nada, los datos de base); `base` = los datos de base (app/data/ y los valores del
   * código) sin saber si son los buenos, porque este navegador nunca ha conectado. `false` = datos de la fuente.
   */
  offline: false | 'copy' | 'base'
  /** Hay una versión local más antigua que los ficheros del repo. */
  repoChanged: boolean
  error: string | null
}

const K_CACHE = 'master.cache'

let state: MasterDataState = { status: 'loading', dataset: null, master: null, tariffs: null, issues: [], offline: false, repoChanged: false, error: null }
const listeners = new Set<() => void>()
let loading: Promise<MasterDataState> | null = null

/** La fuente activa: el servidor en el build de Cloudflare (VITE_MASTER=worker), este navegador en local. */
export const masterSource: MasterSource = import.meta.env.VITE_MASTER === 'worker' ? workerSource : localSource

function publish(next: Partial<MasterDataState>) {
  state = { ...state, ...next }
  for (const l of listeners) l()
}

function readyState(ds: Dataset, extra: Partial<MasterDataState> = {}): Partial<MasterDataState> {
  return { status: 'ready', dataset: ds, master: toMasterData(ds), tariffs: toTariffs(ds), issues: validateDataset(contentOf(ds)), error: null, ...extra }
}

async function fetchState(): Promise<MasterDataState> {
  try {
    const ds = await complete(await masterSource.load())
    publish(readyState(ds, { offline: false, repoChanged: masterSource.kind === 'local' && (await localSource.repoChanged()) }))
    idbSet(K_CACHE, ds).catch(() => {})
  } catch (e) {
    // Sin fuente: lo que ya estaba cargado o la copia del navegador, si son datos guardados por la empresa
    const cached = await idbGet<Dataset>(K_CACHE).catch(() => undefined)
    const copy = [state.dataset, cached].find((d) => d && d.version.author !== null)
    // Sin datos guardados por la empresa: los ficheros de app/data/, también sin poder guardar. La copia solo se
    // escribe cuando el servidor contesta: si la hay, es que la última vez no había nada guardado y estos eran los buenos
    const known = !!cached || (!!state.dataset && state.offline !== 'base')
    const base = copy ? undefined : await loadRepoData().then((r) => r.dataset, () => cached)
    if (copy) publish(readyState(await complete(copy), { offline: 'copy' }))
    else if (base) publish(readyState(base, { offline: known ? 'copy' : 'base' }))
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
