import { describe, expect, it, vi } from 'vitest'
import type { MasterData } from '../master'
import { defaultProfile } from '../profile'
import { invoicePayload, WooClient } from './client'
import { type WooOrder, webOrderLines, webOrderLineTsv, webTransport, wooInvoice } from './orders'
import { shipmentKey, shipmentOrderIds, shipmentOrderNumber, shipmentRefBase, splitShipments, trackingMessage } from './shipments'
import { WOO_STORES, wooOrderUrl } from './stores'

// Pedidos y listados inventados (sin datos personales).

const master: MasterData = {
  products: {},
  skuMap: { 'WEB-PACK': { skus: ['JW-DF20'], prices: [1], quantity: 1 } },
  acMessages: {},
  profile: defaultProfile(),
}

function order(o: Partial<WooOrder> & { number: string }): WooOrder {
  return {
    id: Number(o.number),
    status: 'processing',
    date_created: '2026-12-18T10:30:00',
    payment_method_title: 'Tarjeta',
    shipping: { country: 'ES' },
    shipping_lines: [{ method_id: 'flat_rate' }],
    line_items: [{ name: 'Producto', sku: 'HG-AD12', quantity: 1, image: { src: 'https://x/img.jpg' } }],
    ...o,
  }
}

describe('Web: Pedidos', () => {
  it('una fila por producto, con país, transferencia y SKU interno', () => {
    const lines = webOrderLines(
      [
        order({
          number: '5001',
          status: 'on-hold',
          shipping: { country: 'PT' },
          line_items: [
            { sku: 'WEB-PACK', quantity: 4 },
            { sku: 'BB-TOALLA', quantity: 1 },
          ],
        }),
      ],
      master,
    )
    expect(lines.map((l) => [l.sku, l.quantity, l.transport, l.country, l.notes, l.date])).toEqual([
      ['JW-DF20', 4, 'CBL', 'PORTUGAL', '5001 TRANSFERENCIA', '18/12/2026'],
      ['BB-TOALLA', 1, 'SEUR', 'PORTUGAL', '5001 TRANSFERENCIA', '18/12/2026'],
    ])
    expect(webOrderLineTsv(lines[0]!)).toBe('18/12/2026\tJW-DF20\t\t4\tCBL\tWEB\tPORTUGAL\t5001 TRANSFERENCIA')
  })

  it('transporte de la web: las mismas reglas que las plataformas', () => {
    const o = order({ number: '1' })
    const cases = [['JW-DF20', 3], ['JW-DF20', 4], ['JW-DF30', 1], ['JW-DF30', 2], ['HG-AD12', 1], ['HG-AD24', 1], ['HG-BPB02', 1], ['JW-RT15A', 1]] as const
    expect(cases.map(([sku, q]) => webTransport(master, o, sku, q))).toEqual(['SEUR', 'CBL', 'SEUR', 'CBL', 'SEUR', 'CBL', 'CBL', 'CBL'])
    // Y siguen lo que se cambie en Ajustes → Datos
    const edited = { ...master, profile: { ...master.profile, cblRules: [{ prefix: 'HG-AD', max: 0 }] } }
    expect(webTransport(edited, o, 'HG-AD12', 1)).toBe('CBL')
    expect(webTransport(master, order({ number: '1', shipping_lines: [{ method_id: 'local_pickup' }] }), 'HG-AD12', 1)).toBe(
      'PENDIENTE DE RECOGIDA',
    )
    expect(webTransport(master, order({ number: '1', shipping_lines: [] }), 'HG-AD12', 1)).toBe('ERROR_TRANSPORTE')
  })

  it('factura de WP Overnight', () => {
    expect(wooInvoice(order({ number: '1', meta_data: [] }))).toBeNull()
    const inv = wooInvoice(
      order({
        number: '1',
        meta_data: [
          { key: '_wcpdf_invoice_number', value: '2-000123' },
          { key: '_wcpdf_invoice_date', value: 1797000000 },
          { key: '_wcpdf_invoice_date_formatted', value: '2026-12-18T09:00:00' },
          { key: '_wcpdf_invoice_number_data', value: { number: '123' } },
        ],
      }),
    )
    expect(inv).toEqual({ number: 123, numberFormatted: '2-000123', date: '18/12/2026' })
  })
})

describe('Seguimiento: listado de envíos', () => {
  const rows = [
    { REFERENCIA: '2001/5001', NOMCONS: 'A' },
    { REFERENCIA: '3002/7001', NOMCONS: 'B' },
    { REFERENCIA: '4003', NOMCONS: 'C' },
    { REFERENCIA: '9004/1', NOMCONS: 'D' },
    { REFERENCIA: '2005/abc', NOMCONS: 'E' },
    { NOMCONS: 'F' },
  ]

  it('reparte por marca con la primera cifra', () => {
    const { groups, missingRef } = splitShipments(rows)
    expect(groups.jowy.map((r) => r.NOMCONS)).toEqual(['A', 'E'])
    expect(groups.hxg.map((r) => r.NOMCONS)).toEqual(['B'])
    expect(groups.bathby.map((r) => r.NOMCONS)).toEqual(['C'])
    expect(groups.otros.map((r) => r.NOMCONS)).toEqual(['D', 'F'])
    expect(missingRef).toBe(1)
  })

  it('nº de pedido y referencia', () => {
    expect(shipmentOrderNumber(rows[0]!)).toBe('5001')
    expect(shipmentOrderNumber(rows[2]!)).toBeNull()
    expect(shipmentRefBase(rows[0]!)).toBe('2001')
    // "abc" no se manda a WooCommerce (la app actual mandaba NaN)
    expect(shipmentOrderIds(rows)).toEqual([5001, 7001, 1])
  })

  it('clave para buscar pedidos repetidos entre listados', () => {
    // Mismo pedido de la misma tienda, aunque cambie el resto de la referencia o la situación
    expect(shipmentKey({ REFERENCIA: '2001/5001', CLAVE: 'En reparto' })).toBe(shipmentKey({ REFERENCIA: '2999/5001', CLAVE: 'Entregada' }))
    // Mismo número en otra tienda: es otro pedido
    expect(shipmentKey({ REFERENCIA: '3001/5001' })).not.toBe(shipmentKey({ REFERENCIA: '2001/5001' }))
    expect(shipmentKey({ REFERENCIA: '4003', NENVIO: 12 })).toBe('envio 12')
    expect(shipmentKey({ NOMCONS: 'F' })).toBeNull()
  })

  it('mensaje de seguimiento con la URL del transportista', () => {
    const msg = trackingMessage('hxg', '0A00MD00', 'SEUR')
    expect(msg).toContain('enviado a trav&eacute;s de SEUR')
    expect(msg).toContain('0A00MD00')
    expect(msg).toContain('href="https://www.seur.com/miseur/mis-envios"')
    expect(msg).toContain('homexgym.com</a>')
  })

  it('enlace a wp-admin', () => {
    expect(wooOrderUrl(WOO_STORES.bathby, 77)).toBe('https://www.bathby.com/wp-admin/post.php?post=77&action=edit')
  })
})

describe('WooClient', () => {
  const json = (data: unknown, pages = 1) =>
    new Response(JSON.stringify(data), { status: 200, headers: { 'X-WP-Total': '0', 'X-WP-TotalPages': String(pages) } })

  it('pagina y solo hace GET', async () => {
    const fetchFn = vi.fn(async (url: string) => {
      const page = new URL(url).searchParams.get('page')
      return json([{ number: `p${page}` }], 2)
    })
    const c = new WooClient('https://tienda.test/', 'ck_x', 'cs_x', fetchFn)
    const orders = await c.ordersByFilter({ status: ['processing', 'on-hold'] })
    expect(orders.map((o) => o.number)).toEqual(['p1', 'p2'])
    for (const [url, init] of fetchFn.mock.calls as unknown as [string, RequestInit][]) {
      expect(init.method).toBe('GET')
      const u = new URL(url)
      expect(u.pathname).toBe('/wp-json/wc/v3/orders')
      expect(u.searchParams.get('status')).toBe('processing,on-hold')
    }
  })

  it('pedidos por id con include[i]', async () => {
    const fetchFn = vi.fn(async () => json([]))
    await new WooClient('https://tienda.test', 'a', 'b', fetchFn).ordersByIds([5, 9])
    const u = new URL((fetchFn.mock.calls[0] as unknown as [string])[0])
    expect(u.searchParams.get('include[0]')).toBe('5')
    expect(u.searchParams.get('include[1]')).toBe('9')
  })

  it('solo escribe el cambio de estado, la nota al cliente y la factura', () => {
    const proto = Object.getOwnPropertyNames(WooClient.prototype)
    expect(proto.sort()).toEqual(['addCustomerNote', 'constructor', 'get', 'getAllPages', 'order', 'ordersByFilter', 'ordersByIds', 'ping', 'request', 'setInvoice', 'setStatus'])
  })

  it('cambio de estado: uno con PUT, varios con batch de 100 en 100, y separa los fallidos', async () => {
    const calls: [string, RequestInit][] = []
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push([url, init!])
      if (init!.method === 'PUT') return json({ id: 7, status: 'enviado' })
      const body = JSON.parse(String(init!.body)) as { update: { id: number }[] }
      return json({ update: body.update.map((u) => (u.id === 3 ? { id: 3, error: { message: 'No existe' } } : { id: u.id, status: 'completed' })) })
    })
    const c = new WooClient('https://t.test', 'a', 'b', fetchFn)
    expect(await c.setStatus([7], 'enviado')).toEqual({ updated: [{ id: 7, status: 'enviado' }], failed: [] })
    expect(new URL(calls[0]![0]).pathname).toBe('/wp-json/wc/v3/orders/7')
    expect(calls[0]![1]).toMatchObject({ method: 'PUT', body: '{"status":"enviado"}' })

    const ids = Array.from({ length: 150 }, (_, i) => i + 1)
    const r = await c.setStatus(ids, 'completed')
    expect(calls.slice(1).map(([u, i]) => [new URL(u).pathname, i.method])).toEqual([
      ['/wp-json/wc/v3/orders/batch', 'POST'],
      ['/wp-json/wc/v3/orders/batch', 'POST'],
    ])
    expect(r.updated).toHaveLength(149)
    expect(r.failed).toEqual([{ id: 3, error: 'No existe' }])
  })

  it('todas las peticiones llevan agente de usuario (Wordfence bloquea los POST sin él)', async () => {
    const fetchFn = vi.fn(async () => json({ id: 1 }))
    const c = new WooClient('https://t.test', 'a', 'b', fetchFn)
    await c.ping()
    await c.addCustomerNote(1, 'x')
    await c.setStatus([1], 'enviado')
    for (const [, init] of fetchFn.mock.calls as unknown as [string, RequestInit][]) {
      expect((init.headers as Record<string, string>)['User-Agent']).toMatch(/^InoutTools\//)
    }
  })

  it('nota al cliente', async () => {
    const fetchFn = vi.fn(async () => json({ id: 31 }))
    expect(await new WooClient('https://t.test', 'a', 'b', fetchFn).addCustomerNote(59422, '<p>hola</p>')).toBe(31)
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit]
    expect(new URL(url).pathname).toBe('/wp-json/wc/v3/orders/59422/notes')
    expect(init).toMatchObject({ method: 'POST', body: '{"note":"<p>hola</p>","customer_note":true}' })
  })

  it('no deja poner otros estados', async () => {
    const fetchFn = vi.fn(async () => json({}))
    await expect(new WooClient('https://t.test', 'a', 'b', fetchFn).setStatus([1, 2], 'cancelled')).rejects.toThrow('no permitido')
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('error con el mensaje de WooCommerce', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify({ message: 'Clave no válida' }), { status: 401 }))
    await expect(new WooClient('https://t.test', 'a', 'b', fetchFn).ping()).rejects.toThrow('WooCommerce 401: Clave no válida')
  })
})

describe('invoicePayload', () => {
  it('monta el número y los metadatos como updateInvoice de la app actual', () => {
    const ts = Math.floor(Date.UTC(2026, 11, 21, 15, 5) / 1000)
    const p = invoicePayload(59422, { number: 123, timestamp: ts, prefix: '4-' })
    expect(p.wpo_wcpdf_invoice_number).toBe('4-000123')
    expect(p.meta_data).toEqual([
      {
        key: '_wcpdf_invoice_number_data',
        value: { number: 123, formatted_number: '4-000123', prefix: '4-', suffix: '', document_type: 'invoice', order_id: 59422, padding: 6 },
      },
      { key: '_wcpdf_invoice_number', value: '4-000123' },
      { key: '_wcpdf_invoice_date', value: ts },
      { key: '_wcpdf_invoice_date_formatted', value: '2026-12-21T15:05:00.000Z' },
      { key: '_wcpdf_invoice_display_date', value: 'document_date' },
      { key: '_wcpdf_invoice_creation_trigger', value: 'document_data' },
    ])
  })

  it('lo que escribe se lee luego como factura', () => {
    const p = invoicePayload(1, { number: 7, timestamp: 1_800_000_000, prefix: '2-' })
    expect(wooInvoice({ meta_data: p.meta_data } as unknown as WooOrder)).toMatchObject({ number: 7, numberFormatted: '2-000007' })
  })
})
