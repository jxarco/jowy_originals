import { describe, expect, it } from 'vitest'
import { app } from './index'
import type { Env } from './types'

const env = { ASSETS: { fetch: async () => new Response('web') } } as unknown as Env

describe('api', () => {
  it('health responde ok', async () => {
    const r = await app.request('/api/health', {}, env)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
  })

  it('una ruta que no existe es un 404 en JSON', async () => {
    const r = await app.request('/api/nada', {}, env)
    expect(r.status).toBe(404)
    expect(r.headers.get('content-type')).toContain('json')
  })
})
