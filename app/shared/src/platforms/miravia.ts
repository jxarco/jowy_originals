import { combineRowsByKeys } from '../engine/combine'
import { COL, type PlatformConfig } from '../engine/types'

// Miravia (src/apps/miravia_app.js). Sin etiquetas ni seguimiento: los envíos los gestiona Miravia (Correos Exprés).
// Como Shein, el export trae una fila por unidad y se juntan por pedido y SKU (B1 también aplica).
// Sin exports reales todavía: no verificado con golden.

const ORDER = 'Número de pedido'
const SKU = COL.SKU
const QUANTITY = '_quantity'
const STREET = 'Dirección de envío'
const COUNTRY = 'País de envío_1' // el export trae dos columnas "País de envío"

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
    price: 'Precio con descuento',
    orderDate: 'Fecha de creación',
    quantity: QUANTITY,
  },
  // Pedidos: solo los "pending" (los demás ya están en marcha)
  preparePedidos: (rows) =>
    combineRowsByKeys(
      rows.filter((r) => r['Estado'] === 'pending'),
      ORDER,
      SKU,
    ),
  // IVA/Albarán: solo los enviados o entregados. Lo de la columna sin nombre (el tracking) no filtra nada (B28).
  prepareAlbaran: (rows) =>
    combineRowsByKeys(
      rows.filter((r) => (r['Estado'] === 'shipped' || r['Estado'] === 'delivered') && r[''] !== ''),
      ORDER,
      SKU,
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
      const order = row[ORDER]
      const length = typeof order === 'string' ? order.length : undefined
      if (length === 16) return 'ALIEXPRESS'
      if (length === 13) return 'MIRAVIA'
      return 'NO DETECTADO'
    },
  },
}
