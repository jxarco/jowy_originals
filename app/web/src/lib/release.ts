import { CURRENT_RELEASE } from '@/changelog'
import { seenRelease } from '@/lib/prefs'

// Novedades sin leer: la versión actual no es la última que se vio en este navegador.

export const useUnseenRelease = () => seenRelease.use() !== CURRENT_RELEASE.version

export function markReleaseSeen() {
  seenRelease.set(CURRENT_RELEASE.version)
}
