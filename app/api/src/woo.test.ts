import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from './index'
import type { Env } from './types'
import { setWooFetch } from './woo'

const ASSETS = { fetch: async () => new Response('web') } as unknown as Fetcher
const env: Env = { ASSETS, DB: {} as D1Database, DATA: {} as R2Bucket, COMPANY_ID: 'inout', DEV_USER_EMAIL: 'ana@example.com', WOO_BATHBY_CK: 'ck_b', WOO_BATHBY_CS: 'cs_b' }
const app = createApp()
const get = (path: string, e: Env = env) => app.request(`http://localhost/api${path}`, {}, e)

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'X-WP-Total': '1', 'X-WP-TotalPages': '1' } })

afterEach(() => setWooFetch((url, init) => fetch(url, init)))

describe('/api/woo', () => {
  it('dice qué tiendas tienen claves, sin enseñarlas', async () => {
    const r = await get('/woo/stores')
    expect(await r.json()).toEqual({ jowy: false, hxg: false, bathby: true })
  })

  it('tienda sin claves: 503; tienda desconocida: 404', async () => {
    expect((await get('/woo/jowy/ping')).status).toBe(503)
    expect((await get('/woo/amazon/ping')).status).toBe(404)
  })

  it('pedidos por id: llama a la tienda con las claves del Worker', async () => {
    const fetchFn = vi.fn(async () => json([{ id: 4529 }]))
    setWooFetch(fetchFn)
    const r = await get('/woo/bathby/orders?ids=4529,12')
    expect(await r.json()).toEqual([{ id: 4529 }])
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    const u = new URL(url)
    expect(u.origin).toBe('https://bathby.com')
    expect(u.searchParams.get('include[0]')).toBe('4529')
    expect(u.searchParams.get('consumer_key')).toBe('ck_b')
    expect(init.method).toBe('GET')
  })

  it('pedidos por fecha y estado', async () => {
    const fetchFn = vi.fn(async () => json([]))
    setWooFetch(fetchFn)
    await get('/woo/bathby/orders?after=2026-12-01T00:00:00.000Z&status=processing,on-hold')
    const u = new URL((fetchFn.mock.calls[0] as unknown as [string])[0])
    expect(u.searchParams.get('after')).toBe('2026-12-01T00:00:00.000Z')
    expect(u.searchParams.get('status')).toBe('processing,on-hold')
  })

  it('rechaza filtros raros', async () => {
    setWooFetch(vi.fn(async () => json([])))
    expect((await get('/woo/bathby/orders?ids=1,abc')).status).toBe(400)
    expect((await get('/woo/bathby/orders?after=ayer')).status).toBe(400)
    expect((await get('/woo/bathby/orders?status=a%26b')).status).toBe(400)
  })

  it('error de WooCommerce: 502 con su mensaje (nunca 401, que sería sesión caducada)', async () => {
    setWooFetch(vi.fn(async () => json({ message: 'Clave no válida' }, 401)))
    const r = await get('/woo/bathby/ping')
    expect(r.status).toBe(502)
    expect(await r.json()).toEqual({ error: 'WooCommerce 401: Clave no válida', wooStatus: 401 })
  })

  it('sin sesión no se llega a WooCommerce', async () => {
    const fetchFn = vi.fn(async () => json([]))
    setWooFetch(fetchFn)
    const r = await app.request('https://tools.example/api/woo/bathby/orders?ids=1', {}, { ...env, ACCESS_TEAM_DOMAIN: 'e.cloudflareaccess.com', ACCESS_AUD: 'a' })
    expect(r.status).toBe(401)
    expect(fetchFn).not.toHaveBeenCalled()
  })

  describe('cambio de estado', () => {
    const post = (body: unknown, e: Env = env) =>
      app.request('http://localhost/api/woo/bathby/orders/status', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, e)

    it('cambia el estado y lo deja en el registro con quién lo hizo', async () => {
      const fetchFn = vi.fn(async () => json({ id: 59422, status: 'enviado' }))
      setWooFetch(fetchFn)
      const log = vi.spyOn(console, 'log').mockImplementation(() => {})
      const r = await post({ ids: [59422], status: 'enviado' })
      expect(await r.json()).toEqual({ updated: [{ id: 59422, status: 'enviado' }], failed: [] })
      const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
      expect(new URL(url).pathname).toBe('/wp-json/wc/v3/orders/59422')
      expect(init.method).toBe('PUT')
      expect(JSON.parse(String(log.mock.calls[0]![0]))).toMatchObject({ woo: 'status', user: 'ana@example.com', store: 'bathby', status: 'enviado', updated: [59422] })
      log.mockRestore()
    })

    it('un pedido suelto puede pasar a cualquier estado de la app (Guardar estado)', async () => {
      const fetchFn = vi.fn(async () => json({ id: 59422, status: 'cancelled' }))
      setWooFetch(fetchFn)
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const r = await post({ ids: [59422], status: 'cancelled' })
      expect(await r.json()).toEqual({ updated: [{ id: 59422, status: 'cancelled' }], failed: [] })
      vi.restoreAllMocks()
    })

    it('rechaza estados que la app no usa e ids raros, sin llamar a WooCommerce', async () => {
      const fetchFn = vi.fn(async () => json({}))
      setWooFetch(fetchFn)
      expect((await post({ ids: [1, 2], status: 'cancelled' })).status).toBe(400)
      expect((await post({ ids: [1], status: 'inventado' })).status).toBe(400)
      expect((await post({ ids: [1], status: 'toString' })).status).toBe(400)
      expect((await post({ ids: ['1'], status: 'enviado' })).status).toBe(400)
      expect((await post({ ids: [], status: 'enviado' })).status).toBe(400)
      expect(fetchFn).not.toHaveBeenCalled()
    })

    it('con WOO_WRITE_ALLOW solo deja escribir en esos pedidos', async () => {
      const fetchFn = vi.fn(async () => json({ id: 59422, status: 'enviado' }))
      setWooFetch(fetchFn)
      vi.spyOn(console, 'log').mockImplementation(() => {})
      const e = { ...env, WOO_WRITE_ALLOW: 'bathby:59422' }
      expect((await post({ ids: [59422, 100], status: 'enviado' }, e)).status).toBe(403)
      expect(fetchFn).not.toHaveBeenCalled()
      expect((await post({ ids: [59422], status: 'enviado' }, e)).status).toBe(200)
      vi.restoreAllMocks()
    })
  })

  describe('nota de seguimiento', () => {
    const post = (path: string, body: unknown, e: Env = env) =>
      app.request(`http://localhost/api/woo/bathby/orders/${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, e)

    it('el Worker monta el mensaje con la plantilla de la marca y lo deja en el registro', async () => {
      const fetchFn = vi.fn(async () => json({ id: 31 }))
      setWooFetch(fetchFn)
      const log = vi.spyOn(console, 'log').mockImplementation(() => {})
      const r = await post('59422/tracking-note', { tracking: '0A12MD34', transport: 'SEUR' })
      expect(await r.json()).toEqual({ noteId: 31 })
      const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
      expect(new URL(url).pathname).toBe('/wp-json/wc/v3/orders/59422/notes')
      const sent = JSON.parse(String(init.body)) as { note: string; customer_note: boolean }
      expect(sent.customer_note).toBe(true)
      expect(sent.note).toContain('enviado a trav&eacute;s de SEUR')
      expect(sent.note).toContain('0A12MD34')
      expect(sent.note).toContain('bathby.com')
      expect(JSON.parse(String(log.mock.calls[0]![0]))).toMatchObject({ woo: 'tracking-note', user: 'ana@example.com', order: 59422, noteId: 31 })
      log.mockRestore()
    })

    it('no acepta texto propio, seguimientos raros ni transportes desconocidos', async () => {
      const fetchFn = vi.fn(async () => json({ id: 1 }))
      setWooFetch(fetchFn)
      expect((await post('59422/tracking-note', { tracking: '<script>', transport: 'SEUR' })).status).toBe(400)
      expect((await post('59422/tracking-note', { tracking: 'X1', transport: 'DHL' })).status).toBe(400)
      expect((await post('abc/tracking-note', { tracking: 'X1', transport: 'SEUR' })).status).toBe(400)
      expect(fetchFn).not.toHaveBeenCalled()
    })

    it('respeta WOO_WRITE_ALLOW', async () => {
      const fetchFn = vi.fn(async () => json({ id: 1 }))
      setWooFetch(fetchFn)
      expect((await post('100/tracking-note', { tracking: 'X1', transport: 'SEUR' }, { ...env, WOO_WRITE_ALLOW: 'bathby:59422' })).status).toBe(403)
      expect(fetchFn).not.toHaveBeenCalled()
    })
  })

  describe('factura', () => {
    const post = (body: unknown, e: Env = env, id = '59422') =>
      app.request(`http://localhost/api/woo/bathby/orders/${id}/invoice`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, e)
    const now = () => Math.floor(Date.now() / 1000)
    const invoiced = {
      meta_data: [
        { key: '_wcpdf_invoice_number', value: '4-000050' },
        { key: '_wcpdf_invoice_date', value: 1 },
        { key: '_wcpdf_invoice_date_formatted', value: '2026-12-01T10:00:00.000Z' },
        { key: '_wcpdf_invoice_number_data', value: { number: 50 } },
      ],
    }

    it('lee el pedido, factura con el prefijo de la tienda y lo deja en el registro', async () => {
      const ts = now()
      const fetchFn = vi.fn(async (_url: string, init?: RequestInit) => json(init?.method === 'PUT' ? { id: 59422, ...invoiced } : { id: 59422, meta_data: [] }))
      setWooFetch(fetchFn)
      const log = vi.spyOn(console, 'log').mockImplementation(() => {})
      const r = await post({ number: 123, timestamp: ts })
      expect(r.status).toBe(200)
      expect(await r.json()).toMatchObject({ id: 59422 })
      const [getUrl, getInit] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
      expect(getInit.method).toBe('GET')
      expect(new URL(getUrl).pathname).toBe('/wp-json/wc/v3/orders/59422')
      const [putUrl, putInit] = fetchFn.mock.calls[1] as unknown as [string, RequestInit]
      expect(putInit.method).toBe('PUT')
      expect(new URL(putUrl).pathname).toBe('/wp-json/wc/v3/orders/59422')
      const sent = JSON.parse(String(putInit.body)) as { wpo_wcpdf_invoice_number: string; meta_data: { key: string; value: unknown }[] }
      expect(sent.wpo_wcpdf_invoice_number).toBe('4-000123')
      expect(sent.meta_data.find((m) => m.key === '_wcpdf_invoice_date')?.value).toBe(ts)
      expect(JSON.parse(String(log.mock.calls[0]![0]))).toMatchObject({ woo: 'invoice', user: 'ana@example.com', order: 59422, number: 123, prefix: '4-' })
      log.mockRestore()
    })

    it('no vuelve a facturar un pedido que ya tiene factura', async () => {
      const fetchFn = vi.fn(async () => json({ id: 59422, ...invoiced }))
      setWooFetch(fetchFn)
      const r = await post({ number: 123, timestamp: now() })
      expect(r.status).toBe(409)
      expect(((await r.json()) as { error: string }).error).toContain('4-000050')
      expect(fetchFn).toHaveBeenCalledTimes(1)
    })

    it('rechaza números y fechas raros, y respeta WOO_WRITE_ALLOW', async () => {
      const fetchFn = vi.fn(async () => json({ id: 1, meta_data: [] }))
      setWooFetch(fetchFn)
      expect((await post({ number: 0, timestamp: now() })).status).toBe(400)
      expect((await post({ number: '12', timestamp: now() })).status).toBe(400)
      expect((await post({ number: 1.5, timestamp: now() })).status).toBe(400)
      expect((await post({ number: 12, timestamp: now() - 400 * 86_400 })).status).toBe(400)
      expect((await post({ number: 12, timestamp: now() + 40 * 86_400 })).status).toBe(400)
      expect((await post({ number: 12, timestamp: now() }, env, 'abc')).status).toBe(400)
      expect((await post({ number: 12, timestamp: now() }, { ...env, WOO_WRITE_ALLOW: 'bathby:59422' }, '100')).status).toBe(403)
      expect(fetchFn).not.toHaveBeenCalled()
    })
  })
})
