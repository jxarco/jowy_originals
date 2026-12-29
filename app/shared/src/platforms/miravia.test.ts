import { describe, expect, it } from 'vitest'
import { detectFromAoA, detectedPlatforms } from '../detect'
import { buildAlbaran } from '../engine/albaran'
import { prepareRows } from '../engine/prepare'
import { buildStockList } from '../engine/stock'
import { loadMaster } from '../golden/helpers'
import { historyLines } from '../history/lines'
import type { Row } from '../xlsx'
import { PLATFORM_CONFIGS } from './index'
import { miravia } from './miravia'

// Sin exports reales de Miravia todavía: export inventado (nombres y direcciones falsos). No sustituye a un test golden.

function unit(o: { order: string; sku: string; estado: string; price?: string; pais?: string }): Row {
  return {
    'Número de pedido': o.order,
    'ID del producto del pedido': `${o.order}-${o.sku}`,
    'Estado': o.estado,
    'Fecha de creación': '15/12/2026 10:00',
    'SKU del vendedor': o.sku,
    'Nombre del producto': 'Producto de prueba',
    'Precio con descuento': o.price ?? '20,00 €',
    'Nombre del comprador': 'Ana Prueba',
    'Dirección de envío': 'Calle Falsa 123',
    'Dirección de envío 2': '2º 1ª',
    'Dirección de envío 3': 'Barcelona',
    'Código postal': '08001',
    'País de envío': 'Spain',
    'País de envío_1': o.pais ?? 'España',
  }
}

const MIRAVIA_ORDER = '1234567890123' // 13 cifras
const ALIEXPRESS_ORDER = '1234567890123456' // 16 cifras

const EXPORT: Row[] = [
  unit({ order: MIRAVIA_ORDER, sku: 'HG-AD12', estado: 'pending' }),
  unit({ order: MIRAVIA_ORDER, sku: 'HG-AD12', estado: 'pending' }), // 2ª unidad del mismo SKU
  unit({ order: ALIEXPRESS_ORDER, sku: 'HG-AD24', estado: 'pending', pais: 'Portugal' }),
  unit({ order: '999', sku: 'HG-AD12', estado: 'pending' }),
  unit({ order: '1111111111111', sku: 'HG-AD12', estado: 'shipped' }),
  unit({ order: '2222222222222', sku: 'HG-AD12', estado: 'delivered' }),
  unit({ order: '3333333333333', sku: 'HG-AD12', estado: 'canceled' }),
]

describe('Miravia (export inventado)', () => {
  const master = loadMaster()

  it('sin etiquetas ni seguimiento', () => {
    expect(PLATFORM_CONFIGS.miravia).toBe(miravia)
    expect(miravia.labels).toBeUndefined()
    expect(miravia.tracking).toBeUndefined()
  })

  it('pedidos: solo "pending", una fila por pedido y SKU con la cantidad, calle junta', () => {
    const { rows } = prepareRows(EXPORT, miravia, master, 'pedidos')
    expect(rows).toHaveLength(3)
    const first = rows.find((r) => r['Número de pedido'] === MIRAVIA_ORDER)!
    expect(first['_quantity']).toBe(2)
    expect(first['Dirección de envío']).toBe('Calle Falsa 123 2º 1ª')
    expect(first['País de envío_1']).toBe('ESPAÑA')
    expect(first['Precio con descuento']).toBe(40) // la suma de las dos unidades
  })

  it('stock: Correos Exprés y plataforma por la longitud del nº de pedido', () => {
    const stock = buildStockList(prepareRows(EXPORT, miravia, master, 'pedidos'), miravia, '19/12/2026')
    expect(stock.every((s) => s.transporte === 'CORREOS EXPRÉS')).toBe(true)
    expect(stock.map((s) => s.plataforma).sort()).toEqual(['ALIEXPRESS', 'MIRAVIA', 'NO DETECTADO'])
    expect(stock.find((s) => s.plataforma === 'MIRAVIA')?.unidades).toBe(2)
  })

  it('IVA/Albarán: solo enviados y entregados', () => {
    const prepared = prepareRows(EXPORT, miravia, master, 'albaran')
    expect(prepared.rows.map((r) => r['Número de pedido']).sort()).toEqual(['1111111111111', '2222222222222'])
    const result = buildAlbaran(prepared, miravia, { date: new Date(2026, 11, 19), albNumber: 1 })
    expect(result.iva['ESPAÑA']!.length).toBe(3) // cabecera + 2 pedidos
  })

  it('IVA/Albarán e historial: unidades del mismo SKU a precios distintos se suman', () => {
    const rows = [
      unit({ order: MIRAVIA_ORDER, sku: 'HG-AD12', estado: 'shipped', price: '9,95 €' }),
      unit({ order: MIRAVIA_ORDER, sku: 'HG-AD12', estado: 'shipped', price: '69,99 €' }),
    ]
    const prepared = prepareRows(rows, miravia, master, 'albaran')
    const { iva, income } = buildAlbaran(prepared, miravia, { date: new Date(2026, 11, 19), albNumber: 1 })
    expect(iva['ESPAÑA']![1]!.slice(3)).toEqual([2, 66.07, 13.87, 79.94])
    expect(income['ESPAÑA']!.gross).toBe(79.94)
    expect(historyLines(prepared, miravia).lines[0]).toMatchObject({ quantity: 2, amountNet: 66.07, amountGross: 79.94 })
  })

  it('detección por cabeceras', () => {
    const header = Object.keys(unit({ order: 'X', sku: 'X', estado: 'pending' }))
    expect(detectedPlatforms(detectFromAoA([header], Object.values(PLATFORM_CONFIGS)))).toEqual(['miravia'])
  })
})
