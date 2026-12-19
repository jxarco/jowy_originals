import { WooClient, WOO_STORES, type WooStoreId } from '@jowy/shared'
import { useSyncExternalStore } from 'react'

// Conexión con cada tienda WooCommerce. Las claves las pone el usuario y se guardan solo en su navegador
// (localStorage, mismas claves `<tienda>_wooc_ck/cs` que la app actual). En desarrollo se rellenan con
// web/.env.development.local, que está fuera de git y no entra en el build.

export type WooConnection =
  | { status: 'idle' }
  | { status: 'connecting' }
  | { status: 'connected'; client: WooClient }
  | { status: 'error'; error: string }

const state: Record<WooStoreId, WooConnection> = {
  jowy: { status: 'idle' },
  hxg: { status: 'idle' },
  bathby: { status: 'idle' },
}
const listeners = new Set<() => void>()

function set(id: WooStoreId, c: WooConnection) {
  state[id] = c
  for (const l of listeners) l()
}

const DEV_KEYS: Record<WooStoreId, { ck?: string; cs?: string }> = import.meta.env.DEV
  ? {
      jowy: { ck: import.meta.env.VITE_WOO_JOWY_CK, cs: import.meta.env.VITE_WOO_JOWY_CS },
      hxg: { ck: import.meta.env.VITE_WOO_HXG_CK, cs: import.meta.env.VITE_WOO_HXG_CS },
      bathby: { ck: import.meta.env.VITE_WOO_BATHBY_CK, cs: import.meta.env.VITE_WOO_BATHBY_CS },
    }
  : { jowy: {}, hxg: {}, bathby: {} }

/** Claves guardadas (o las de desarrollo), para rellenar el formulario. */
export function savedKeys(id: WooStoreId): { ck: string; cs: string } {
  return {
    ck: localStorage.getItem(`${id}_wooc_ck`) || DEV_KEYS[id].ck || '',
    cs: localStorage.getItem(`${id}_wooc_cs`) || DEV_KEYS[id].cs || '',
  }
}

export async function connectWoo(id: WooStoreId, ck: string, cs: string): Promise<boolean> {
  set(id, { status: 'connecting' })
  const client = new WooClient(WOO_STORES[id].store, ck.trim(), cs.trim())
  try {
    await client.ping()
  } catch (e) {
    set(id, { status: 'error', error: e instanceof Error ? e.message : String(e) })
    return false
  }
  localStorage.setItem(`${id}_wooc_ck`, ck.trim())
  localStorage.setItem(`${id}_wooc_cs`, cs.trim())
  set(id, { status: 'connected', client })
  return true
}

export function disconnectWoo(id: WooStoreId) {
  set(id, { status: 'idle' })
}

/** Olvida las claves guardadas en este navegador. */
export function forgetWooKeys(id: WooStoreId) {
  localStorage.removeItem(`${id}_wooc_ck`)
  localStorage.removeItem(`${id}_wooc_cs`)
  set(id, { status: 'idle' })
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useWoo(id: WooStoreId): WooConnection {
  return useSyncExternalStore(subscribe, () => state[id])
}
