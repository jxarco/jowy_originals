import { describe, expect, it } from 'vitest'
import { requireUser } from './auth'
import { createApp } from './index'
import type { Env } from './types'

const ASSETS = { fetch: async () => new Response('web') } as unknown as Fetcher
const DB = {} as D1Database
const configured: Env = { ASSETS, DB, DATA: {} as R2Bucket, COMPANY_ID: 'inout', ACCESS_TEAM_DOMAIN: 'equipo.cloudflareaccess.com', ACCESS_AUD: 'aud' }

// Claves que no conocen ningún kid: cualquier token se rechaza (la verificación en sí se prueba en access.test.ts)
const app = createApp(requireUser(() => async () => null))

describe('api', () => {
  it('health responde sin sesión', async () => {
    const r = await app.request('https://tools.example/api/health', {}, configured)
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ ok: true })
  })

  it('sin Access configurado no deja pasar a nadie (503)', async () => {
    const r = await app.request('https://tools.example/api/me', {}, { ASSETS, DB, COMPANY_ID: 'inout' })
    expect(r.status).toBe(503)
  })

  it('sin token es un 401', async () => {
    const r = await app.request('https://tools.example/api/me', {}, configured)
    expect(r.status).toBe(401)
  })

  it('con un token que no vale es un 401', async () => {
    const r = await app.request('https://tools.example/api/me', { headers: { 'Cf-Access-Jwt-Assertion': 'a.b.c' } }, configured)
    expect(r.status).toBe(401)
  })

  it('el usuario de prueba solo vale en localhost', async () => {
    const env: Env = { ...configured, DEV_USER_EMAIL: 'Prueba@Example.com' }
    const local = await app.request('http://localhost:8787/api/me', {}, env)
    expect(await local.json()).toEqual({ email: 'prueba@example.com' })
    const remote = await app.request('https://tools.example/api/me', {}, env)
    expect(remote.status).toBe(401)
  })

  it('una ruta que no existe es un 404 en JSON (con sesión)', async () => {
    const r = await app.request('http://localhost/api/nada', {}, { ...configured, DEV_USER_EMAIL: 'p@example.com' })
    expect(r.status).toBe(404)
    expect(r.headers.get('content-type')).toContain('json')
  })
})
