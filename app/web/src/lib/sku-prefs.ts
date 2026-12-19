import { useSyncExternalStore } from 'react'

// SKUs favoritos y recientes de la calculadora de transporte (en este navegador).
// La lista rápida tiene como mucho 10: primero los favoritos (en el orden en que se marcaron) y luego los recientes.

const KEY = 'jowy.transportSkus'
export const QUICK_MAX = 10

interface SkuPrefs {
  favorites: string[]
  recents: string[]
}

function read(): SkuPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SkuPrefs> | null
    return { favorites: v?.favorites ?? [], recents: v?.recents ?? [] }
  } catch {
    return { favorites: [], recents: [] }
  }
}

let prefs = read()
const listeners = new Set<() => void>()

function save(next: SkuPrefs) {
  prefs = next
  localStorage.setItem(KEY, JSON.stringify(next))
  for (const l of listeners) l()
}

export function toggleFavorite(sku: string) {
  const isFav = prefs.favorites.includes(sku)
  save({ ...prefs, favorites: isFav ? prefs.favorites.filter((s) => s !== sku) : [...prefs.favorites, sku] })
}

export function addRecent(sku: string) {
  if (!sku || prefs.recents[0] === sku) return
  save({ ...prefs, recents: [sku, ...prefs.recents.filter((s) => s !== sku)].slice(0, QUICK_MAX) })
}

/** Lista rápida: favoritos primero y recientes hasta llegar a 10, solo de SKUs que existan. */
export function quickSkus(p: SkuPrefs, exists: (sku: string) => boolean): { sku: string; favorite: boolean }[] {
  const favs = p.favorites.filter(exists)
  const recents = p.recents.filter((s) => exists(s) && !favs.includes(s))
  return [...favs.map((sku) => ({ sku, favorite: true })), ...recents.map((sku) => ({ sku, favorite: false }))].slice(0, QUICK_MAX)
}

export function useSkuPrefs(): SkuPrefs {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => prefs,
  )
}
