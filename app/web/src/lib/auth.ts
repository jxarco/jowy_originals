import { useSyncExternalStore } from 'react'

// Sesión: quién ha entrado. El login no es de la app: lo hace Cloudflare Access delante de la web (entrar con Google o,
// de reserva, con un código por email) y solo deja pasar los emails de su lista. La app solo pregunta quién es y
// ofrece cerrar sesión.
//
// Fuentes, como en los datos maestros:
//  - `local` (hoy, y en desarrollo): sin Cloudflare. Un usuario de prueba, sin sesión que cerrar.
//  - `access` (con VITE_AUTH=access en el build de Cloudflare): pregunta a Access en /cdn-cgi/access/get-identity.
//
// El autor de los cambios de datos no sale de aquí: lo pone el Worker con el email de Access (README §8.9).

export interface SessionUser {
  email: string
  name: string | null
  /** Cómo entró: 'google', 'onetimepin' (código por email)… null en local. */
  method: string | null
}

export interface AuthSource {
  kind: 'local' | 'access'
  /** Quién ha entrado; null = sin sesión (caducada o no hay). */
  identity(): Promise<SessionUser | null>
  /** Dónde ir para cerrar sesión; null = no hay sesión que cerrar. */
  logoutUrl: string | null
}

export const LOCAL_USER: SessionUser = { email: 'local', name: 'Usuario local', method: null }

export const localAuth: AuthSource = {
  kind: 'local',
  identity: async () => LOCAL_USER,
  logoutUrl: null,
}

export const accessAuth: AuthSource = {
  kind: 'access',
  async identity() {
    try {
      // Sin sesión, Access redirige a su login: `manual` hace que eso no cuente como respuesta buena
      const r = await fetch('/cdn-cgi/access/get-identity', { credentials: 'same-origin', cache: 'no-store', redirect: 'manual' })
      if (!r.ok || !r.headers.get('content-type')?.includes('json')) return null
      const j = (await r.json()) as { email?: string; name?: string; idp?: { type?: string } }
      if (!j.email) return null
      return { email: j.email, name: j.name?.trim() || null, method: j.idp?.type ?? null }
    } catch {
      return null
    }
  },
  logoutUrl: '/cdn-cgi/access/logout',
}

/** La fuente activa. */
export const authSource: AuthSource = import.meta.env.VITE_AUTH === 'access' ? accessAuth : localAuth

export type SessionState =
  | { status: 'loading' }
  | { status: 'ready'; user: SessionUser }
  /** Había que estar dentro y no: la sesión de Access ha caducado (o se cerró en otra pestaña). */
  | { status: 'expired' }

let state: SessionState = { status: 'loading' }
let lastCheck = 0
const listeners = new Set<() => void>()

function publish(next: SessionState) {
  state = next
  for (const l of listeners) l()
}

async function check() {
  lastCheck = Date.now()
  const user = await authSource.identity()
  publish(user ? { status: 'ready', user } : { status: 'expired' })
}

/**
 * Para las llamadas al servidor (Worker): si responde que no hay sesión (401/403 o la redirección de Access), se llama
 * a esto y sale el aviso de "sesión caducada" en lugar de un error.
 */
export function reportSessionExpired() {
  if (authSource.kind === 'access') publish({ status: 'expired' })
}

/** Respuesta del servidor que significa "no hay sesión". */
export const isSessionResponse = (r: Response) => r.type === 'opaqueredirect' || r.status === 401 || r.status === 403

// Al volver a la pestaña tras un rato, se comprueba que la sesión sigue (así el aviso sale antes de perder trabajo)
const RECHECK_MS = 5 * 60_000
if (typeof document !== 'undefined') {
  void check()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && authSource.kind === 'access' && state.status === 'ready' && Date.now() - lastCheck > RECHECK_MS) {
      void check()
    }
  })
}

// En desarrollo, para ver el aviso sin Cloudflare: __jowyExpireSession() en la consola
if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, { __jowyExpireSession: () => publish({ status: 'expired' }) })
}

export function useSession(): SessionState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

/** Cerrar sesión: a la salida de Access (que vuelve a pedir entrar). */
export function logout() {
  if (authSource.logoutUrl) window.location.href = authSource.logoutUrl
}

/** "Google", "Código por email"… para enseñar cómo entró. */
export function methodLabel(method: string | null): string | null {
  if (!method) return null
  if (method === 'google' || method === 'google-apps') return 'Google'
  if (method === 'onetimepin') return 'Código por email'
  return method
}

/** Iniciales para el avatar: del nombre, o del email. */
export function initials(user: SessionUser): string {
  const base = user.name ?? user.email.split('@')[0]!
  const parts = base.split(/[\s._-]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts.at(-1)![0] : '')).toUpperCase()
}
