import { describe, expect, it } from 'vitest'
import { detectFromAoA, detectedPlatforms } from '../detect'
import { buildAlbaran } from '../engine/albaran'
import { labelsFile, trackingFile } from '../engine/files'
import { buildLabels } from '../engine/labels'
import { prepareRows } from '../engine/prepare'
import { buildStockList } from '../engine/stock'
import { buildTracking } from '../engine/tracking'
import { COL } from '../engine/types'
import { loadMaster } from '../golden/helpers'
import { historyLines } from '../history/lines'
import type { Row } from '../xlsx'
import { PLATFORM_CONFIGS } from './index'
import { carrefour, decathlon, leroyMerlin } from './mirakl'

// Sin exports reales de Mirakl todavía: export inventado (nombres y direcciones falsos) para comprobar que
// todo el flujo funciona y que se aplican las reglas de la app actual. No sustituye a un test golden.

const PACK_OF_2 = '1360036800402921-1716205988966-0' // en products.xlsx: pack de 2 × HG-CD020

/** Etiquetas generadas (falla el test si no salen). */
function labelsData(result: ReturnType<typeof buildLabels>) {
  if (!result.ok) throw new Error(JSON.stringify(result))
  return result.data
}

function row(o: { order: string; sku: string; qty: number; price: number; estado?: string; pais?: string; nombre: string; line?: number; envio?: number; total?: number }): Row {
  return {
    'Número de pedido': o.order,
    'N.º de asiento de pedido': `${o.order}-${o.line ?? 1}`,
    'Estado': o.estado ?? 'Esperando envío',
    'Fecha de creación': '15/12/2026 10:00',
    'SKU del producto': `P-${o.sku}`,
    'Detalles': 'Producto de prueba',
    'SKU de la oferta': o.sku,
    'SKU de Tienda': o.sku,
    'Cantidad': o.qty,
    'Importe': o.price,
    'Precio del envío': o.envio ?? 0,
    'Importe total del pedido con IVA (gastos de envío incluidos)': o.total ?? o.price + (o.envio ?? 0),
    'Precio por unidad': o.price,
    'Dirección de entrega: nombre de pila': o.nombre,
    'Dirección de entrega: apellido': 'Prueba',
    'Dirección de entrega: calle 1': 'Calle Falsa 123',
    'Dirección de entrega: calle 2': '2º 1ª',
    'Dirección de entrega: código postal': o.pais === 'Portugal' ? '1000-001' : '08001',
    'Dirección de entrega: ciudad': o.pais === 'Portugal' ? 'Lisboa' : 'Barcelona',
    'Dirección de entrega: país': o.pais ?? 'España',
    'Dirección de entrega: teléfono': '600000000',
  }
}

const EXPORT: Row[] = [
  row({ order: 'A1', sku: 'HG-AD12', qty: 1, price: 40, nombre: 'Ana' }),
  row({ order: 'A2', sku: 'HG-AD12', qty: 1, price: 40, nombre: 'Berta', estado: 'Enviado' }),
  row({ order: 'A3', sku: PACK_OF_2, qty: 1, price: 30, nombre: 'Carla', pais: 'Portugal' }),
  row({ order: 'A4', sku: 'HG-AD24', qty: 1, price: 90, nombre: 'Dani' }), // siempre por CBL
]

describe('Mirakl (export inventado)', () => {
  const master = loadMaster()

  it('las 7 plataformas están dadas de alta', () => {
    for (const id of ['decathlon', 'carrefour', 'leroy-merlin', 'sprinter', 'planeta-huerto', 'worten', 'mediamarkt'] as const) {
      expect(PLATFORM_CONFIGS[id]?.id).toBe(id)
    }
  })

  it('pedidos: solo "Esperando envío", nombre y calle juntos, importe de la línea sin dividir', () => {
    const { rows } = prepareRows(EXPORT, carrefour, master, 'pedidos')
    expect(rows.map((r) => r['Número de pedido']).sort()).toEqual(['A1', 'A3', 'A4'])
    const a3 = rows.find((r) => r['Número de pedido'] === 'A3')!
    expect(a3['Dirección de entrega: nombre']).toBe('Carla Prueba')
    expect(a3['Dirección de entrega: calle']).toBe('Calle Falsa 123 2º 1ª')
    expect(a3['SKU de la oferta']).toBe('HG-CD020')
    expect(a3[COL.PACK_UNITS]).toBe(2)
    expect(a3['Importe']).toBe(30)
    expect(a3['Dirección de entrega: correo electrónico']).toBeTruthy() // email por defecto
  })

  it('Decathlon: precio por unidad sin dividir y sin email por defecto', () => {
    const { rows } = prepareRows(EXPORT, decathlon, master, 'pedidos')
    const a3 = rows.find((r) => r['Número de pedido'] === 'A3')!
    expect(a3['Precio por unidad']).toBe(30)
    expect(a3['Dirección de entrega: correo electrónico']).toBeUndefined()
  })

  it('stock: transporte por fila y nombre de la plataforma en mayúsculas', () => {
    const stock = buildStockList(prepareRows(EXPORT, leroyMerlin, master, 'pedidos'), leroyMerlin, '19/12/2026')
    expect(stock.every((s) => s.plataforma === 'LEROY MERLIN')).toBe(true)
    expect(stock.find((s) => s.sku === 'HG-AD24')?.transporte).toBe('CBL')
    expect(stock.find((s) => s.sku === 'HG-CD020')?.unidades).toBe(2)
  })

  it('etiquetas SEUR: sin los pedidos de CBL; ciudad vacía salvo en Decathlon', () => {
    const today = new Date(2026, 11, 19)
    const prepared = prepareRows(EXPORT, carrefour, master, 'pedidos')
    const labels = { data: labelsData(buildLabels(prepared, carrefour, { ignoreErrors: true })) }
    const header = labels.data[0] as string[]
    const body = labels.data.slice(1)
    expect(body).toHaveLength(2) // A1 y A3; A4 va por CBL
    expect(body.every((r) => r[header.indexOf(COL.CITY)] === '')).toBe(true)
    expect(labelsFile(leroyMerlin, labels.data, today).filename).toBe('ETIQUETAS_SEUR_LeroyMerlin_19_12_2026.xlsx')

    const dLabels = { data: labelsData(buildLabels(prepareRows(EXPORT, decathlon, master, 'pedidos'), decathlon, { ignoreErrors: true })) }
    const dHeader = dLabels.data[0] as string[]
    expect(dLabels.data.slice(1).map((r) => r[dHeader.indexOf(COL.CITY)]).sort()).toEqual(['Barcelona', 'Lisboa'])
  })

  it('seguimiento: cruce por nombre en mayúsculas y carrier-code de cada marketplace', () => {
    const prepared = prepareRows(EXPORT, carrefour, master, 'pedidos')
    const result = buildTracking(prepared, carrefour, [{ 'CLIENTE DESTINATARIO': 'ANA PRUEBA', 'LOCALIZADOR': 'SEUR123' }])
    const header = result.data[0] as string[]
    const a1 = result.data.find((r) => r[header.indexOf('order-id')] === 'A1')!
    expect(a1[header.indexOf('tracking-number')]).toBe('SEUR123')
    expect(a1[header.indexOf('carrier-code')]).toBe('Seur')
    expect(result.data).toHaveLength(3) // cabecera + A1 + A3 (A4 por CBL)
    expect(result.errors.map((e) => e.uid)).toEqual(['A3-1'])
    expect(trackingFile(leroyMerlin, result.data, new Date(2026, 11, 19)).filename).toBe('NUMERODEGUIA_SEUR_LeroyMerlin_19_12_2026.xlsx')
  })

  it('IVA/Albarán: también filtra "Esperando envío" (B27) y suma cantidad × precio por país', () => {
    const prepared = prepareRows(EXPORT, carrefour, master, 'albaran')
    const result = buildAlbaran(prepared, carrefour, { date: new Date(2026, 11, 19), albNumber: 1 })
    expect(prepared.rows.some((r) => r['Número de pedido'] === 'A2')).toBe(false)
    expect(result.iva['ESPAÑA']!.length).toBeGreaterThan(1)
    expect(result.iva['PORTUGAL']!.length).toBeGreaterThan(1)
  })

  const albaran = (rows: Row[], config = carrefour) =>
    buildAlbaran(prepareRows(rows, config, master, 'albaran'), config, { date: new Date(2026, 11, 19), albNumber: 1 })

  it('IVA: un pedido de varias líneas se declara una vez, con el envío en su línea', () => {
    // El total del pedido (40,98) viene repetido en las dos filas
    const o = { order: 'M1', sku: 'HG-AD12', qty: 1, price: 17.99, nombre: 'Eva', total: 40.98 }
    const rows = [row({ ...o, envio: 5 }), row({ ...o, line: 2 })]
    const result = albaran(rows)
    expect(result.income['ESPAÑA']!.gross).toBe(40.98)
    expect(result.iva['ESPAÑA']!.slice(1).map((r) => r.at(-1))).toEqual([22.99, 17.99])
    const { lines } = historyLines(prepareRows(rows, carrefour, master, 'pedidos'), carrefour)
    expect(lines.map((l) => l.amountGross)).toEqual([22.99, 17.99])
  })

  it('IVA: un pack se declara por lo que se ha pagado, con sus unidades', () => {
    const iva = albaran([row({ order: 'P1', sku: 'JW-T60B16', qty: 1, price: 100, nombre: 'Fina' })]).iva['ESPAÑA']!
    expect(iva[1]!.slice(2)).toEqual(['JW-T60B', 16, 82.64, 17.36, 100])
    // 3 packs de 2
    const three = albaran([row({ order: 'P2', sku: PACK_OF_2, qty: 3, price: 90, nombre: 'Gina' })])
    expect(three.iva['ESPAÑA']![1]!.slice(3)).toEqual([6, 74.38, 15.62, 90])
  })

  it('detección: los 6 Mirakl comparten export; Decathlon se distingue', () => {
    const miraklHeader = Object.keys(row({ order: 'X', sku: 'X', qty: 1, price: 1, nombre: 'X' })).filter((k) => k !== 'SKU de Tienda' && k !== 'Precio por unidad')
    const decathlonHeader = Object.keys(row({ order: 'X', sku: 'X', qty: 1, price: 1, nombre: 'X' })).filter(
      (k) => k !== 'SKU de la oferta' && k !== 'Importe',
    )
    const configs = Object.values(PLATFORM_CONFIGS)
    expect(detectedPlatforms(detectFromAoA([miraklHeader], configs)).sort()).toEqual(
      ['carrefour', 'leroy-merlin', 'mediamarkt', 'planeta-huerto', 'sprinter', 'worten'],
    )
    expect(detectedPlatforms(detectFromAoA([decathlonHeader], configs))).toEqual(['decathlon'])
  })
})
