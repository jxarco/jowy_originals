import type { HistoryLine } from '@jowy/shared/src/history/import'
import { describe, expect, it } from 'vitest'
import { createApp } from './index'
import { brokenD1, testD1 } from './test/d1'
import type { Env } from './types'

const ASSETS = { fetch: async () => new Response('web') } as unknown as Fetcher
const HASH = 'a'.repeat(64)

function setup(company = 'inout') {
  const { d1, sql } = testD1()
  const env: Env = { ASSETS, DB: d1, COMPANY_ID: company, DEV_USER_EMAIL: 'ana@example.com' }
  return { env, sql }
}

const app = createApp()
const post = (env: Env, body: unknown) =>
  app.request('http://localhost/api/imports', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, env)

const line = (over: Partial<HistoryLine> = {}): HistoryLine => ({
  orderId: 'P1',
  lineKey: '1',
  orderDate: '2026-12-01',
  country: 'ES',
  province: '08',
  platformSku: 'PLAT-1',
  sku: 'JW-D20',
  quantity: 1,
  amountNet: 10,
  amountGross: 12.1,
  ...over,
})
const orders = (lines: HistoryLine[], extra: Record<string, unknown> = {}) => ({ channel: 'shein', kind: 'orders', lines, ...extra })
const rows = (sql: ReturnType<typeof setup>['sql']) => sql.prepare('SELECT * FROM order_lines ORDER BY order_id, line_key').all() as Record<string, unknown>[]

describe('POST /api/imports', () => {
  it('guarda líneas nuevas y cuenta cuántas', async () => {
    const { env, sql } = setup()
    const r = await post(env, orders([line(), line({ lineKey: '2' })]))
    expect(r.status).toBe(200)
    expect(await r.json()).toMatchObject({ total: 2, new: 2, updated: 0 })
    expect(rows(sql)).toHaveLength(2)
    const imp = sql.prepare('SELECT * FROM imports').get() as Record<string, unknown>
    expect(imp).toMatchObject({ company_id: 'inout', channel: 'shein', kind: 'orders', created_by: 'ana@example.com', lines_total: 2, lines_new: 2 })
  })

  it('volver a cargar el mismo pedido lo actualiza, nunca lo duplica', async () => {
    const { env, sql } = setup()
    await post(env, orders([line()]))
    const r = await post(env, orders([line({ quantity: 3 }), line({ lineKey: '2' })]))
    expect(await r.json()).toMatchObject({ total: 2, new: 1, updated: 1 })
    const all = rows(sql)
    expect(all).toHaveLength(2)
    expect(all[0]).toMatchObject({ quantity: 3, first_import_id: 1, last_import_id: 2 })
  })

  it('el estado solo avanza: recargar pedidos no "desenvía" lo enviado', async () => {
    const { env, sql } = setup()
    await post(env, { channel: 'shein', kind: 'labels', lines: [line({ status: 'shipped', shippedAt: '2026-12-02', carrier: 'SEUR' })] })
    await post(env, orders([line({ amountNet: null, amountGross: null })]))
    expect(rows(sql)[0]).toMatchObject({ status: 'shipped', shipped_at: '2026-12-02', carrier: 'SEUR', amount_net: 10, amount_gross: 12.1 })
    await post(env, { channel: 'shein', kind: 'tracking', lines: [line({ tracking: 'TRK1' })] })
    expect(rows(sql)[0]).toMatchObject({ status: 'shipped', tracking: 'TRK1' })
    await post(env, orders([line({ status: 'cancelled' })]))
    await post(env, orders([line()]))
    expect(rows(sql)[0]).toMatchObject({ status: 'cancelled' })
  })

  it('el mismo fichero no se guarda dos veces (409 con quién y cuándo)', async () => {
    const { env, sql } = setup()
    const file = { hash: HASH, name: 'shein.xlsx' }
    expect((await post(env, orders([line()], { file }))).status).toBe(200)
    const r = await post(env, orders([line()], { file }))
    expect(r.status).toBe(409)
    expect(await r.json()).toMatchObject({ duplicate: { importId: 1, by: 'ana@example.com' } })
    expect(sql.prepare('SELECT COUNT(*) AS n FROM imports').get()).toEqual({ n: 1 })
    // El mismo fichero en otro paso (etiquetas) sí se guarda
    expect((await post(env, { channel: 'shein', kind: 'labels', file, lines: [line({ status: 'shipped' })] })).status).toBe(200)
  })

  it('cada empresa tiene sus pedidos', async () => {
    const { env, sql } = setup()
    await post(env, orders([line()]))
    await post({ ...env, COMPANY_ID: 'otra' }, orders([line()]))
    expect(rows(sql).map((r) => r.company_id)).toEqual(['inout', 'otra'])
  })

  it('un lote no válido es un 400 y no guarda nada', async () => {
    const { env, sql } = setup()
    const r = await post(env, orders([line({ clientName: 'Ana' } as Partial<HistoryLine>)]))
    expect(r.status).toBe(400)
    expect(sql.prepare('SELECT COUNT(*) AS n FROM imports').get()).toEqual({ n: 0 })
  })

  it('si falla una línea no entra ninguna, ni el lote', async () => {
    const { env, sql } = setup()
    sql.exec("CREATE TRIGGER no_p2 BEFORE INSERT ON order_lines WHEN NEW.order_id = 'P2' BEGIN SELECT RAISE(ABORT, 'x'); END")
    const r = await post(env, orders([line(), line({ orderId: 'P2' })]))
    expect(r.status).toBe(503)
    expect(rows(sql)).toHaveLength(0)
    expect(sql.prepare('SELECT COUNT(*) AS n FROM imports').get()).toEqual({ n: 0 })
  })

  it('sin D1 responde 503 para reintentar luego', async () => {
    const { env } = setup()
    const r = await post({ ...env, DB: brokenD1 }, orders([line()]))
    expect(r.status).toBe(503)
    expect(await r.json()).toMatchObject({ retry: true })
  })
})

describe('GET /api/history/status', () => {
  it('ok con D1 y 503 sin él', async () => {
    const { env } = setup()
    expect((await app.request('http://localhost/api/history/status', {}, env)).status).toBe(200)
    expect((await app.request('http://localhost/api/history/status', {}, { ...env, DB: brokenD1 })).status).toBe(503)
  })
})

describe('GET /api/imports', () => {
  it('lista los últimos lotes de la empresa', async () => {
    const { env } = setup()
    await post(env, orders([line()]))
    await post({ ...env, COMPANY_ID: 'otra' }, orders([line()]))
    const r = await app.request('http://localhost/api/imports', {}, env)
    const list = (await r.json()) as unknown[]
    expect(list).toHaveLength(1)
    expect(list[0]).toMatchObject({ channel: 'shein', kind: 'orders', total: 1, new: 1, createdBy: 'ana@example.com' })
  })
})

describe('GET /api/history/lines', () => {
  const get = (env: Env, q: string) => app.request(`http://localhost/api/history/lines${q}`, {}, env)

  it('devuelve las líneas del rango, solo de la empresa y sin datos de cliente', async () => {
    const { env } = setup()
    await post(env, orders([line(), line({ orderId: 'P2', orderDate: '2026-11-01' })]))
    await post({ ...env, COMPANY_ID: 'otra' }, orders([line({ orderId: 'P3' })]))
    const r = await get(env, '?from=2026-12-01&to=2026-12-31')
    expect(r.status).toBe(200)
    const body = (await r.json()) as { lines: Record<string, unknown>[]; truncated: boolean }
    expect(body.truncated).toBe(false)
    expect(body.lines).toEqual([
      { channel: 'shein', orderId: 'P1', orderDate: '2026-12-01', country: 'ES', province: '08', platformSku: 'PLAT-1', sku: 'JW-D20', quantity: 1, amountNet: 10, amountGross: 12.1, status: 'received', carrier: null },
    ])
  })

  it('400 con fechas mal y 503 sin D1', async () => {
    const { env } = setup()
    expect((await get(env, '?from=2026-12-31&to=2026-12-01')).status).toBe(400)
    expect((await get(env, '?from=ayer&to=2026-12-01')).status).toBe(400)
    expect((await get({ ...env, DB: brokenD1 }, '?from=2026-01-01&to=2026-12-31')).status).toBe(503)
  })
})
