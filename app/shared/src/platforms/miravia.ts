import { combineUnits } from '../engine/combine'
import { COL, type PlatformConfig } from '../engine/types'
import type { LineStatus } from '../history/import'
import type { Row } from '../xlsx'

// Miravia (src/apps/miravia_app.js). Sin etiquetas ni seguimiento: los envíos los gestiona Miravia (Correos Exprés).
// Como Shein, el export trae una fila por unidad y se juntan por pedido y SKU, sumando sus precios.
// Golden: solo IVA/Albarán (el export de prueba no trae pedidos pendientes, así que Pedidos y Stock salen vacíos).

const ORDER = 'Número de pedido'
const SKU = COL.SKU
const QUANTITY = '_quantity'
const PRICE = 'Precio con descuento'
const UNITS = { order: ORDER, sku: SKU, price: PRICE }
const STREET = 'Dirección de envío'
const COUNTRY = 'País de envío_1' // el export trae dos columnas "País de envío"

// En el mismo export vienen pedidos de AliExpress: se distinguen por la longitud del nº de pedido (B29)
const orderLength = (row: Row) => {
  const order = row[ORDER]
  return typeof order === 'string' ? order.length : undefined
}

// Estado del export → estado del historial (lo que no se conoce, recibido)
const STATUS: Record<string, LineStatus> = { shipped: 'shipped', delivered: 'shipped', canceled: 'cancelled', cancelled: 'cancelled', returned: 'returned' }

export const miravia: PlatformConfig = {
  id: 'miravia',
  name: 'Miravia',
  countries: ['ESPAÑA', 'PORTUGAL', 'FRANCIA', 'ITALIA'],
  read: { raw: false, startRow: 0 },
  columns: {
    sku: SKU,
    oldSku: COL.OLD_SKU,
    order: ORDER,
    country: COUNTRY,
    zip: 'Código postal',
    phone: '', // la app actual no tiene columna de teléfono
    price: PRICE,
    priceKind: 'lineGross',
    orderDate: 'Fecha de creación',
    quantity: QUANTITY,
  },
  // Pedidos: solo los "pending" (los demás ya están en marcha)
  preparePedidos: (rows) =>
    combineUnits(
      rows.filter((r) => r['Estado'] === 'pending'),
      UNITS,
    ),
  // IVA/Albarán: solo los enviados o entregados. Lo de la columna sin nombre (el tracking) no filtra nada (B28).
  prepareAlbaran: (rows) =>
    combineUnits(
      rows.filter((r) => (r['Estado'] === 'shipped' || r['Estado'] === 'delivered') && r[''] !== ''),
      UNITS,
    ),
  onRow: (row) => {
    const street1 = row['Dirección de envío'] ?? ''
    const street2 = row['Dirección de envío 2'] ?? ''
    row[STREET] = `${street1} ${street2}`.trim()
  },
  orders: [
    [ORDER, COL.ORDER],
    ['ID del producto del pedido', COL.ART_ID],
    [COL.OLD_SKU],
    [SKU],
    [QUANTITY, 'Cantidad', (v, row) => Number.parseInt(v) * row[COL.PACK_UNITS]],
    [COL.ART_NAME],
    ['Nombre del comprador', COL.CLIENT_NAME],
    ['Código postal'],
    [COUNTRY],
    ['Dirección de envío 3', COL.CITY],
    [STREET, COL.STREET],
  ],
  stock: {
    transport: 'CORREOS EXPRÉS',
    // En el mismo export vienen pedidos de AliExpress: se distinguen por la longitud del nº de pedido (B29)
    platform: (row) => {
      const length = orderLength(row)
      if (length === 16) return 'ALIEXPRESS'
      if (length === 13) return 'MIRAVIA'
      return 'NO DETECTADO'
    },
  },
  // Historial: todas las filas (los envíos los hace Miravia, así que el estado sale del propio export).
  // Se junta por pedido y SKU, como en Pedidos: la línea es el SKU de plataforma (como Shein).
  history: {
    lineKey: (row) => row[COL.OLD_SKU],
    rows: (rows) => combineUnits(rows, UNITS),
    status: (row) => STATUS[row['Estado']] ?? 'received',
    channel: (row) => {
      const length = orderLength(row)
      if (length === 16) return 'aliexpress'
      if (length === 13) return 'miravia'
      return null
    },
  },
}
