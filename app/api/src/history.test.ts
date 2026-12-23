import type { HistoryLine } from '@jowy/shared/src/history/import'
import { describe, expect, it, vi } from 'vitest'
import { createApp } from './index'
import { brokenD1, testD1 } from './test/d1'
import type { Env } from './types'

const ASSETS = { fetch: async () => new Response('web') } as unknown as Fetcher
const HASH = 'a'.repeat(64)

function setup(company = 'inout') {
  const { d1, sql } = testD1()
  const env: Env = { ASSETS, DB: d1, DATA: {} as R2Bucket, COMPANY_ID: company, DEV_USER_EMAIL: 'ana@example.com' }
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
    const { imports, more } = (await r.json()) as { imports: unknown[]; more: boolean }
    expect(more).toBe(false)
    expect(imports).toHaveLength(1)
    expect(imports[0]).toMatchObject({ channel: 'shein', kind: 'orders', total: 1, new: 1, createdBy: 'ana@example.com', undoneAt: null })
  })

  it('pagina y filtra por canal, paso y "solo míos"', async () => {
    const { env } = setup()
    for (let i = 1; i <= 3; i++) await post(env, orders([line({ orderId: `S${i}` })]))
    await post(env, { channel: 'temu', kind: 'labels', lines: [line({ orderId: 'T1' })] })
    await post({ ...env, DEV_USER_EMAIL: 'otro@example.com' }, orders([line({ orderId: 'S9' })]))
    const list = async (q: string) => (await (await app.request(`http://localhost/api/imports${q}`, {}, env)).json()) as { imports: { id: number }[]; more: boolean }
    const page1 = await list('?limit=2')
    expect(page1.imports.map((i) => i.id)).toEqual([5, 4])
    expect(page1.more).toBe(true)
    expect((await list('?limit=2&before=4')).imports.map((i) => i.id)).toEqual([3, 2])
    expect((await list('?channel=temu')).imports.map((i) => i.id)).toEqual([4])
    expect((await list('?kind=labels')).imports.map((i) => i.id)).toEqual([4])
    expect((await list('?mine=1')).imports.map((i) => i.id)).toEqual([4, 3, 2, 1])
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

describe('deshacer lotes', () => {
  const undo = (env: Env, id: number) => app.request(`http://localhost/api/imports/${id}/undo`, { method: 'POST' }, env)
  const detail = async (env: Env, id: number) => (await app.request(`http://localhost/api/imports/${id}`, {}, env)).json() as Promise<Record<string, unknown>>

  it('borra las líneas que creó y devuelve a como estaban las que modificó', async () => {
    const { env, sql } = setup()
    await post(env, orders([line()]))
    await post(env, orders([line({ quantity: 5, amountNet: 50 }), line({ lineKey: '2' })]))
    const d = await detail(env, 2)
    expect(d).toMatchObject({ created: 1, restored: 1, blockedBy: [] })
    expect((d.lines as unknown[]).length).toBe(2)

    vi.spyOn(console, 'log').mockImplementation(() => {})
    const r = await undo(env, 2)
    expect(await r.json()).toMatchObject({ deleted: 1, restored: 1, undoneBy: 'ana@example.com' })
    vi.restoreAllMocks()
    const all = rows(sql)
    expect(all).toHaveLength(1)
    expect(all[0]).toMatchObject({ line_key: '1', quantity: 1, amount_net: 10, last_import_id: 1 })
    expect(sql.prepare('SELECT COUNT(*) AS n FROM import_changes').get()).toEqual({ n: 0 })
    const imp = sql.prepare('SELECT undone_at, undone_by FROM imports WHERE id = 2').get() as Record<string, unknown>
    expect(imp.undone_by).toBe('ana@example.com')
    expect(imp.undone_at).not.toBeNull()
  })

  it('devuelve el estado de envío: deshacer etiquetas deja el pedido como recibido', async () => {
    const { env, sql } = setup()
    await post(env, orders([line()]))
    await post(env, { channel: 'shein', kind: 'labels', lines: [line({ status: 'shipped', shippedAt: '2026-12-02', carrier: 'SEUR' })] })
    expect(rows(sql)[0]).toMatchObject({ status: 'shipped', carrier: 'SEUR' })
    vi.spyOn(console, 'log').mockImplementation(() => {})
    expect((await undo(env, 2)).status).toBe(200)
    vi.restoreAllMocks()
    expect(rows(sql)[0]).toMatchObject({ status: 'received', shipped_at: null, carrier: null, last_import_id: 1 })
  })

  it('no deja deshacer si un lote posterior tocó sus líneas: hay que ir en orden', async () => {
    const { env, sql } = setup()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    await post(env, orders([line()]))
    await post(env, { channel: 'shein', kind: 'labels', lines: [line({ status: 'shipped' })] })
    const r = await undo(env, 1)
    expect(r.status).toBe(409)
    expect(((await r.json()) as { blockedBy: { id: number }[] }).blockedBy.map((b) => b.id)).toEqual([2])
    expect(rows(sql)).toHaveLength(1)
    // Deshaciendo primero el posterior, ya se puede
    expect((await undo(env, 2)).status).toBe(200)
    expect((await undo(env, 1)).status).toBe(200)
    expect(rows(sql)).toHaveLength(0)
    vi.restoreAllMocks()
  })

  it('un lote deshecho no se deshace dos veces, y su fichero se puede volver a guardar', async () => {
    const { env } = setup()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const file = { hash: HASH, name: 'shein.xlsx' }
    await post(env, orders([line()], { file }))
    expect((await undo(env, 1)).status).toBe(200)
    expect((await undo(env, 1)).status).toBe(409)
    expect((await post(env, orders([line()], { file }))).status).toBe(200)
    vi.restoreAllMocks()
  })

  it('no ve lotes de otra empresa; 404 si no existe', async () => {
    const { env } = setup()
    await post({ ...env, COMPANY_ID: 'otra' }, orders([line()]))
    expect((await undo(env, 1)).status).toBe(404)
    expect((await app.request('http://localhost/api/imports/99', {}, env)).status).toBe(404)
    expect((await undo(env, 0)).status).toBe(400)
  })

  it('una línea repetida en el mismo lote ni se guarda (así el "antes" es siempre el de verdad)', async () => {
    const { env } = setup()
    expect((await post(env, orders([line({ quantity: 2 }), line({ quantity: 3 })]))).status).toBe(400)
  })

  it('elimina del todo un lote deshecho sin tocar los demás, nunca uno activo ni de otra empresa', async () => {
    const { env, sql } = setup()
    vi.spyOn(console, 'log').mockImplementation(() => {})
    const remove = (e: Env, id: number) => app.request(`http://localhost/api/imports/${id}`, { method: 'DELETE' }, e)
    const ids = async (q: string) =>
      ((await (await app.request(`http://localhost/api/imports${q}`, {}, env)).json()) as { imports: { id: number }[] }).imports.map((i) => i.id)
    await post(env, orders([line()]))
    await post(env, orders([line({ quantity: 5 }), line({ lineKey: '2' })]))
    expect((await remove(env, 2)).status).toBe(409)
    expect((await undo(env, 2)).status).toBe(200)
    expect(await ids('?undone=1')).toEqual([2])
    expect(await ids('?undone=0')).toEqual([1])
    const before = rows(sql)

    expect((await remove({ ...env, COMPANY_ID: 'otra' }, 2)).status).toBe(404)
    expect((await remove(env, 2)).status).toBe(200)
    expect((await remove(env, 2)).status).toBe(404)
    expect((await remove(env, 0)).status).toBe(400)
    expect(await ids('')).toEqual([1])
    expect(rows(sql)).toEqual(before)
    vi.restoreAllMocks()
  })

})
