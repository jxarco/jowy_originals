import { Hono } from 'hono'
import type { HonoEnv } from './types'

// API de la app (README §17). Es el mismo Worker que sirve la web: Cloudflare solo lo ejecuta para /api/*
// (run_worker_first en wrangler.jsonc); el resto son ficheros estáticos y no gastan peticiones del Worker.

export const app = new Hono<HonoEnv>()

// Para comprobar que la API responde (y desde la web, si está disponible). No toca D1 ni nada de pago.
app.get('/api/health', (c) => c.json({ ok: true }))

// Lo que no existe en la API es un 404 en JSON, nunca la web (index.html)
app.all('/api/*', (c) => c.json({ error: 'No existe' }, 404))

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: 'Error interno' }, 500)
})

export default app
