import { useSyncExternalStore } from 'react'

// Preferencias de uso (en este navegador): orden del menú, abrir donde se dejó, últimas herramientas abiertas y
// novedades leídas.

interface Pref<T> {
  get: () => T
  set: (value: T) => void
  use: () => T
}

function createPref<T>(key: string, initial: T): Pref<T> {
  let value = initial
  try {
    const saved = localStorage.getItem(key)
    if (saved !== null) value = JSON.parse(saved) as T
  } catch {
    // Valor guardado ilegible: se queda el inicial
  }
  const listeners = new Set<() => void>()
  const get = () => value
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }
  return {
    get,
    set: (next) => {
      value = next
      localStorage.setItem(key, JSON.stringify(next))
      for (const l of listeners) l()
    },
    use: () => useSyncExternalStore(subscribe, get),
  }
}

/** Orden de las categorías del menú (ids de TOOL_GROUPS). Vacío = el de siempre. */
export const sidebarOrder = createPref<string[]>('jowy.sidebarOrder', [])

/** Abrir la app donde se dejó (por defecto sí, como en la app actual). */
export const reopenLast = createPref<boolean>('jowy.reopenLast', true)

const lastPath = createPref<string>('jowy.lastPath', '/')

/** Última versión cuyas novedades se han visto (lib/release). */
export const seenRelease = createPref<string>('jowy.seenRelease', '')

/** Últimas herramientas abiertas (rutas), la más reciente primero. */
export const recentTools = createPref<string[]>('jowy.recentTools', [])
export const RECENT_MAX = 4

/** Apunta la pantalla en la que se está y, si es una herramienta, la pone la primera de las recientes. */
export function recordVisit(pathname: string, tool: string | undefined) {
  if (lastPath.get() !== pathname) lastPath.set(pathname)
  if (!tool || recentTools.get()[0] === tool) return
  recentTools.set([tool, ...recentTools.get().filter((p) => p !== tool)].slice(0, RECENT_MAX))
}

/** Al arrancar en la portada, pasa a la última pantalla. Un enlace a otra pantalla se respeta. Antes de pintar. */
export function restoreLastPath() {
  if (reopenLast.get() && window.location.pathname === '/' && lastPath.get() !== '/') {
    window.history.replaceState(null, '', lastPath.get())
  }
}
