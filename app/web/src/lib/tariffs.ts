import type { Tariffs } from '@jowy/shared'
import { loadMasterData, useMasterData } from '@/lib/master-data'

// Tarifas CBL, SEUR, SALVAT y CTT. Salen de los datos maestros (master-data.ts).

export function loadTariffs(): Promise<Tariffs> {
  return loadMasterData().then((s) => {
    if (!s.tariffs) throw new Error(s.error ?? 'No se pudieron cargar las tarifas')
    return s.tariffs
  })
}

export type TariffsState = { status: 'loading' } | { status: 'ready'; tariffs: Tariffs } | { status: 'error'; error: string }

// Mismo objeto mientras no cambien los datos (las páginas lo usan en useMemo)
const ready = new WeakMap<Tariffs, TariffsState>()
const LOADING: TariffsState = { status: 'loading' }

export function useTariffs(): TariffsState {
  const s = useMasterData()
  if (s.tariffs) {
    let r = ready.get(s.tariffs)
    if (!r) ready.set(s.tariffs, (r = { status: 'ready', tariffs: s.tariffs }))
    return r
  }
  if (s.status === 'error') return { status: 'error', error: s.error ?? 'Error' }
  return LOADING
}
