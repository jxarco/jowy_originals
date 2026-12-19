import type { MasterData } from '@jowy/shared'
import { loadMasterData, useMasterData } from '@/lib/master-data'

// Productos, mapa de SKUs y mensajes. Salen de los datos maestros (master-data.ts): los ficheros de app/data/ o la
// última versión guardada.

export function loadMaster(): Promise<MasterData> {
  return loadMasterData().then((s) => {
    if (!s.master) throw new Error(s.error ?? 'No se pudieron cargar los datos maestros')
    return s.master
  })
}

export type MasterState = { status: 'loading' } | { status: 'ready'; master: MasterData } | { status: 'error'; error: string }

// Mismo objeto mientras no cambien los datos (las páginas lo usan en useMemo)
const ready = new WeakMap<MasterData, MasterState>()
const LOADING: MasterState = { status: 'loading' }

export function useMaster(): MasterState {
  const s = useMasterData()
  if (s.master) {
    let r = ready.get(s.master)
    if (!r) ready.set(s.master, (r = { status: 'ready', master: s.master }))
    return r
  }
  if (s.status === 'error') return { status: 'error', error: s.error ?? 'Error' }
  return LOADING
}
