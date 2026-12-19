import { type MasterData, parseProductsWorkbook } from '@jowy/shared'
import { useEffect, useState } from 'react'
// Mismo fichero que usa la app actual: al actualizar data/products.xlsx se actualizan las dos
import productsUrl from '../../../../data/products.xlsx?url'

let cache: Promise<MasterData> | null = null

export function loadMaster(): Promise<MasterData> {
  cache ??= fetch(productsUrl)
    .then((r) => {
      if (!r.ok) throw new Error(`No se pudo descargar products.xlsx (${r.status})`)
      return r.arrayBuffer()
    })
    .then((buf) => parseProductsWorkbook(buf))
  cache.catch(() => (cache = null))
  return cache
}

export type MasterState = { status: 'loading' } | { status: 'ready'; master: MasterData } | { status: 'error'; error: string }

export function useMaster(): MasterState {
  const [state, setState] = useState<MasterState>({ status: 'loading' })
  useEffect(() => {
    let alive = true
    loadMaster().then(
      (master) => alive && setState({ status: 'ready', master }),
      (e: unknown) => alive && setState({ status: 'error', error: e instanceof Error ? e.message : String(e) }),
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}
