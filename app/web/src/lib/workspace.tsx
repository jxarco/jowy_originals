import type { Row } from '@jowy/shared'
import { createContext, type ReactNode, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react'

// Estado de cada plataforma (ficheros cargados, pestaña, nº de albarán...). Vive mientras la pestaña del navegador
// esté abierta: al cambiar de herramienta y volver, todo sigue como estaba (igual que en la app actual).

export interface LoadedFile {
  name: string
  rows: Row[]
  /** Si se usa o no (se puede desmarcar sin quitarlo). */
  enabled: boolean
}

/** Grupos de ficheros: pedidos (Pedidos, Stock, etiquetas y, por defecto, IVA/Albarán), trackings y albarán aparte. */
export type FileGroup = 'orders' | 'tracking' | 'albaran'

export const FILE_GROUP_LABELS: Record<FileGroup, string> = {
  orders: 'Pedidos',
  tracking: 'Seguimiento',
  albaran: 'IVA/Albarán',
}

export interface PlatformState {
  tab: string
  files: Record<FileGroup, LoadedFile[]>
  /** Trackings escritos a mano (fila → tracking). */
  trackingFixes: Record<number, string>
  albNumber: string
  /** Fecha del albarán (ms). */
  albDate: number
}

const initialState = (): PlatformState => ({
  tab: 'pedidos',
  files: { orders: [], tracking: [], albaran: [] },
  trackingFixes: {},
  albNumber: '',
  albDate: Date.now(),
})

/** Etiquetas SEUR sueltas del Packer: se guardan como una plataforma más. */
export const PACKER_LOOSE = 'packer-seur'
/** Listados de envíos de las tiendas web (Gestión de pedidos), en el grupo `tracking`. */
export const WEB_SHIPMENTS = 'web-envios'

type Patch = Partial<PlatformState> | ((s: PlatformState) => Partial<PlatformState>)

interface Store {
  get: (id: string) => PlatformState
  /** Estado más reciente (para código que corre fuera del render, p. ej. al pulsar un aviso). */
  peek: (id: string) => PlatformState
  /** Ids de plataforma con algún fichero cargado. */
  inUse: string[]
  update: (id: string, patch: Patch) => void
}

const StoreContext = createContext<Store | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [states, setStates] = useState<Record<string, PlatformState>>({})

  const get = useCallback((id: string) => states[id] ?? initialState(), [states])
  const latest = useRef(states)
  useLayoutEffect(() => {
    latest.current = states
  }, [states])
  const peek = useCallback((id: string) => latest.current[id] ?? initialState(), [])
  const update = useCallback((id: string, patch: Patch) => {
    setStates((all) => {
      const current = all[id] ?? initialState()
      const changes = typeof patch === 'function' ? patch(current) : patch
      return { ...all, [id]: { ...current, ...changes } }
    })
  }, [])

  const inUse = Object.keys(states).filter((id) => Object.values(states[id]!.files).some((f) => f.length > 0))

  return <StoreContext.Provider value={{ get, peek, update, inUse }}>{children}</StoreContext.Provider>
}

export interface PlatformStore {
  state: PlatformState
  update: (patch: Patch) => void
  /** Añade ficheros a un grupo (si ya hay uno con el mismo nombre, lo sustituye). */
  addFiles: (group: FileGroup, files: { name: string; rows: Row[] }[]) => void
  toggleFile: (group: FileGroup, name: string) => void
  removeFile: (group: FileGroup, name: string) => void
}

/** Cambio de estado que añade ficheros a un grupo (si ya hay uno con el mismo nombre, lo sustituye). */
export function withAddedFiles(group: FileGroup, added: { name: string; rows: Row[] }[]) {
  return (s: PlatformState): Partial<PlatformState> => ({
    files: {
      ...s.files,
      [group]: [
        ...s.files[group].filter((f) => !added.some((a) => a.name === f.name)),
        ...added.map((a) => ({ ...a, enabled: true })),
      ],
    },
    // Si cambian los pedidos o los trackings, los trackings escritos a mano ya no valen
    ...(group === 'albaran' ? {} : { trackingFixes: {} }),
  })
}

/** Acceso al estado de todas las plataformas (para cargar ficheros en otra que no es la de la página). */
export function useWorkspace() {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useWorkspace fuera de WorkspaceProvider')
  return { peek: store.peek, update: store.update }
}

export function usePlatformState(id: string): PlatformStore {
  const store = useContext(StoreContext)
  if (!store) throw new Error('usePlatformState fuera de WorkspaceProvider')
  const update = (patch: Patch) => store.update(id, patch)

  // Si cambian los pedidos o los trackings, los trackings escritos a mano ya no valen
  const resetsFixes = (group: FileGroup) => (group === 'albaran' ? {} : { trackingFixes: {} })
  const setGroup = (group: FileGroup, fn: (files: LoadedFile[]) => LoadedFile[]) =>
    update((s) => ({ files: { ...s.files, [group]: fn(s.files[group]) }, ...resetsFixes(group) }))

  return {
    state: store.get(id),
    update,
    addFiles: (group, added) => store.update(id, withAddedFiles(group, added)),
    toggleFile: (group, name) =>
      setGroup(group, (files) => files.map((f) => (f.name === name ? { ...f, enabled: !f.enabled } : f))),
    removeFile: (group, name) => setGroup(group, (files) => files.filter((f) => f.name !== name)),
  }
}

/** Filas de los ficheros marcados, en el orden en que se cargaron. null si no hay ninguno marcado. */
export function enabledRows(files: LoadedFile[]): Row[] | null {
  const enabled = files.filter((f) => f.enabled)
  return enabled.length ? enabled.flatMap((f) => f.rows) : null
}

/** Clave de una fila para buscar repetidas; null = no se compara. */
export type RowKey = (row: Row) => string | null
const sameRow: RowKey = (row) => JSON.stringify(row)
/** Firma del contenido de un fichero: dos ficheros con la misma firma tienen exactamente las mismas filas. */
export const fileSignature = (rows: Row[]) => JSON.stringify(rows)

/**
 * Claves que están en más de un fichero. Solo para avisar: no se quita nada (p. ej. dos exports semanales que se
 * solapan un día).
 */
export function repeatedKeys(files: LoadedFile[], rowKey: RowKey = sameRow): Set<string> {
  const owners = new Map<string, Set<string>>()
  for (const f of files) {
    for (const r of f.rows) {
      const k = rowKey(r)
      if (k === null) continue
      const set = owners.get(k) ?? new Set<string>()
      set.add(f.name)
      owners.set(k, set)
    }
  }
  return new Set([...owners].filter(([, names]) => names.size > 1).map(([k]) => k))
}

/** Por fichero, cuántas de sus filas están también en otro fichero del mismo grupo. */
export function repeatedRows(files: LoadedFile[], rowKey: RowKey = sameRow): Record<string, number> {
  const keys = repeatedKeys(files, rowKey)
  const count = (rows: Row[]) => rows.filter((r) => keys.has(rowKey(r) ?? '')).length
  return Object.fromEntries(files.map((f) => [f.name, keys.size ? count(f.rows) : 0]))
}

/** Estado de cualquier plataforma, reactivo (para pantallas que juntan varias, como el Packer SEUR). */
export function usePlatformStates(): (id: string) => PlatformState {
  const store = useContext(StoreContext)
  if (!store) throw new Error('usePlatformStates fuera de WorkspaceProvider')
  return store.get
}

/** Plataformas con ficheros cargados (para marcarlas como "en uso" en el menú). */
export function usePlatformsInUse(): string[] {
  const store = useContext(StoreContext)
  return store?.inUse ?? []
}
