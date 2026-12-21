import { createMiddleware } from 'hono/factory'
import { AccessError, remoteKeys, tokenFromRequest, verifyAccessJwt, type KeyStore } from './access'
import type { HonoEnv } from './types'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Exige sesión de Access y deja en `c.var.user` quién es. Por defecto cierra: sin Access configurado, nadie pasa.
 * Respuestas: 401 = sin sesión o no válida (la web enseña "sesión caducada"); 503 = falta configuración o Access no
 * responde.
 */
export function requireUser(keysFor: (teamDomain: string) => KeyStore = (t) => remoteKeys(t)) {
  return createMiddleware<HonoEnv>(async (c, next) => {
    const env = c.env

    // Modo de prueba: solo con DEV_USER_EMAIL (app/.dev.vars, nunca en Cloudflare) y llamando a localhost
    if (env.DEV_USER_EMAIL && LOCAL_HOSTS.has(new URL(c.req.url).hostname)) {
      c.set('user', { email: env.DEV_USER_EMAIL.toLowerCase() })
      return next()
    }

    if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) return c.json({ error: 'Falta configurar Access en el Worker' }, 503)

    const token = tokenFromRequest(c.req.raw)
    if (!token) return c.json({ error: 'Sin sesión' }, 401)

    try {
      const user = await verifyAccessJwt(token, { teamDomain: env.ACCESS_TEAM_DOMAIN, aud: env.ACCESS_AUD }, keysFor(env.ACCESS_TEAM_DOMAIN))
      c.set('user', user)
    } catch (err) {
      if (err instanceof AccessError) return c.json({ error: err.message }, 401)
      console.error(err)
      return c.json({ error: 'No se ha podido comprobar la sesión' }, 503)
    }
    return next()
  })
}
