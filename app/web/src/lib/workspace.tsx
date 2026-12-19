import type { Row } from '@jowy/shared'
import { createContext, type ReactNode, useCallback, useContext, useState } from 'react'

// Estado de cada plataforma (ficheros cargados, pestaña, nº de albarán...). Vive mientras la pestaña del navegador
// esté abierta: al cambiar de herramienta y volver, todo sigue como estaba (igual que en la app actual).

export interface LoadedFiles {
  rows: Row[]
  names: string[]
}

export interface PlatformState {
  tab: string
  /** Export de pedidos (Pedidos, Listado Stock, etiquetas y, por defecto, IVA/Albarán). */
  orders?: LoadedFiles
  /** Listado de trackings del transportista. */
  tracking?: LoadedFiles
  /** Trackings escritos a mano (fila → tracking). */
  trackingFixes: Record<number, string>
  /** Ficheros distintos para IVA/Albarán. Si no hay, se usan los pedidos. */
  albaran?: LoadedFiles
  albNumber: string
  /** Fecha del albarán (ms). */
  albDate: number
}

const initialState = (): PlatformState => ({ tab: 'pedidos', trackingFixes: {}, albNumber: '', albDate: Date.now() })

type Patch = Partial<PlatformState> | ((s: PlatformState) => Partial<PlatformState>)

interface Store {
  get: (id: string) => PlatformState
  update: (id: string, patch: Patch) => void
}

const StoreContext = createContext<Store | null>(null)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [states, setStates] = useState<Record<string, PlatformState>>({})

  const get = useCallback((id: string) => states[id] ?? initialState(), [states])
  const update = useCallback((id: string, patch: Patch) => {
    setStates((all) => {
      const current = all[id] ?? initialState()
      const changes = typeof patch === 'function' ? patch(current) : patch
      return { ...all, [id]: { ...current, ...changes } }
    })
  }, [])

  return <StoreContext.Provider value={{ get, update }}>{children}</StoreContext.Provider>
}

export function usePlatformState(id: string): [PlatformState, (patch: Patch) => void] {
  const store = useContext(StoreContext)
  if (!store) throw new Error('usePlatformState fuera de WorkspaceProvider')
  return [store.get(id), (patch) => store.update(id, patch)]
}
