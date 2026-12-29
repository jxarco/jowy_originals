import { describe, expect, it } from 'vitest'
import { buildLabels } from '../engine/labels'
import { prepareRows } from '../engine/prepare'
import { buildStockList } from '../engine/stock'
import { loadMaster } from '../golden/helpers'
import type { Row } from '../xlsx'
import { tiktok } from './tiktok'

// Export inventado (nombres y direcciones falsos).

/** Primera fila de cada export de TikTok: descripciones de las columnas. */
const DESCRIPTIONS: Row = {
  'Order ID': 'Platform unique order ID.',
  'SKU ID': 'Platform SKU ID.',
  'Seller SKU': 'Seller sku input by the seller in the product system.',
  'Quantity': 'SKU sold quantity in the order.',
  'SKU Unit Original Price': '1 SKU original price.',
  'Created Time': 'Order created time.',
  'Country': '',
  'Zipcode': '',
}

const order = (id: string): Row => ({
  'Order ID': id,
  'SKU ID': `9${id}`,
  'Seller SKU': 'HG-AD12',
  'Product Name': 'Producto de prueba',
  'Quantity': '1',
  'SKU Unit Original Price': '20,00 EUR',
  'Created Time': '12/15/2026 4:09:54 PM',
  'Recipient': 'Ana Prueba',
  'Country': 'Spain',
  'Zipcode': '08001',
  'City': 'Barcelona',
  'Street Name': 'Calle Falsa 123',
  'Phone #': '600000000',
  'Weight(kg)': '1',
})

const ORDERS = ['576000000000000001', '576000000000000002', '576000000000000003']
const prepare = (rows: Row[], mode: 'pedidos' | 'albaran' = 'pedidos') => prepareRows(rows, tiktok, loadMaster(), mode)
const ids = (rows: Row[]) => rows.map((r) => r['Order ID']).sort()

describe('TikTok: fila de descripciones', () => {
  const twoFiles = [DESCRIPTIONS, order(ORDERS[0]!), order(ORDERS[1]!), DESCRIPTIONS, order(ORDERS[2]!)]

  it('se quita la de cada fichero, no solo la del primero', () => {
    expect(ids(prepare(twoFiles).rows)).toEqual(ORDERS)
    expect(ids(prepare(twoFiles, 'albaran').rows)).toEqual(ORDERS)
  })

  it('no llega al stock ni a las etiquetas', () => {
    const prepared = prepare(twoFiles)
    expect(JSON.stringify(buildStockList(prepared, tiktok, '15/12/2026'))).not.toContain('Seller sku input')
    const labels = buildLabels(prepared, tiktok)
    expect(labels.ok, JSON.stringify(labels)).toBe(true)
    if (labels.ok) expect(labels.data).toHaveLength(1 + ORDERS.length)
  })

  it('un fichero sin esa fila no pierde su primer pedido', () => {
    expect(ids(prepare([order(ORDERS[0]!), order(ORDERS[1]!)]).rows)).toEqual(ORDERS.slice(0, 2))
  })
})
