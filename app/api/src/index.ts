import { Hono } from 'hono'
import { requireUser } from './auth'
import { history, Unavailable } from './history'
import type { HonoEnv } from './types'

// API de la app (README §17). Es el mismo Worker que sirve la web: Cloudflare solo lo ejecuta para /api/*
// (run_worker_first en wrangler.jsonc); el resto son ficheros estáticos y no gastan peticiones del Worker.

export function createApp(auth = requireUser()) {
  const app = new Hono<HonoEnv>()

  // Para comprobar que la API responde. Sin sesión: no devuelve nada de nadie ni toca D1.
  app.get('/api/health', (c) => c.json({ ok: true }))

  // Todo lo demás exige sesión de Access (README §17.2)
  app.use('/api/*', auth)

  /** Quién soy, según el Worker (el email sale del token de Access, nunca de lo que diga el navegador). */
  app.get('/api/me', (c) => c.json({ email: c.var.user.email }))

  app.route('/api', history)

  // Lo que no existe en la API es un 404 en JSON, nunca la web (index.html)
  app.all('/api/*', (c) => c.json({ error: 'No existe' }, 404))

  app.onError((err, c) => {
    if (err instanceof Unavailable) return c.json({ error: 'Historial no disponible ahora mismo', retry: true }, 503)
    console.error(err)
    return c.json({ error: 'Error interno' }, 500)
  })

  return app
}

export const app = createApp()

export default app
