import { combineUnits } from '../engine/combine'
import { COL, type PlatformConfig } from '../engine/types'

// Shein (src/apps/shein_app.js). El export trae una fila por unidad: se juntan por pedido y SKU, sumando sus precios.

const QUANTITY = '_quantity'
const PRICE = 'precio de los productos básicos'

const bultos = (_: unknown, row: Record<string, any>, ctx: { master: any }) => {
  const sku = row[COL.SKU]
  if (ctx.master.skuMap[sku]?.skus?.length > 1) return 1 // pack de varios productos: 1 bulto
  const qnt = Number.parseInt(row[QUANTITY])
  const udsPerPackage = ctx.master.products[sku]?.['UDS./BULTO']
  if (udsPerPackage === undefined) return 1
  return Math.ceil(qnt / udsPerPackage)
}

export const shein: PlatformConfig = {
  id: 'shein',
  name: 'SHEIN',
  countries: ['ESPAÑA', 'PORTUGAL'],
  read: { raw: false, startRow: 0 },
  columns: {
    sku: COL.SKU,
    oldSku: COL.OLD_SKU,
    order: COL.ORDER,
    country: 'país / región',
    zip: COL.ZIP,
    phone: COL.PHONE,
    price: PRICE,
    priceKind: 'lineGross',
    orderDate: 'Fecha y hora de creación de pedido',
    quantity: QUANTITY,
    // sin email: el email por defecto no se aplica en Shein (B2)
  },
  preparePedidos: (rows) => combineUnits(rows, { order: COL.ORDER, sku: COL.SKU, price: PRICE }),
  onRow: (row) => {
    const street1 = row['dirección de usuario 1'] ?? ''
    const street2 = row['dirección de usuario 2'] ?? ''
    row['dirección de usuario'] = `${street1} ${street2}`.trim()
  },
  orders: [
    [COL.ORDER],
    [COL.ART_ID],
    [COL.OLD_SKU],
    [COL.SKU],
    [QUANTITY, 'Cantidad', (v, row) => Number.parseInt(v) * row[COL.PACK_UNITS]],
    [COL.ART_NAME],
    [COL.CLIENT_NAME],
    [COL.ZIP],
    ['país / región', COL.COUNTRY],
    ['Provincia'],
    [COL.CITY],
    ['dirección de usuario', COL.STREET],
    [COL.PHONE],
    [COL.EMAIL],
  ],
  stock: { transport: 'SEUR', platform: 'SHEIN' },
  // Las filas se juntan por pedido y SKU (preparePedidos): el SKU de plataforma identifica la línea del pedido
  history: { lineKey: (row) => row[COL.OLD_SKU] },
  // Sin fichero de referencia todavía: no verificado con golden
  tracking: {
    carrier: 'SEUR',
    trackingColumn: 'Tracking Number',
    clientName: COL.CLIENT_NAME,
    match: { name: 'CLIENTE DESTINATARIO', value: 'LOCALIZADOR' },
    errorUid: (row) => `${row[COL.ORDER]}_${row[COL.ART_ID]}`,
    hiddenColumns: ['Delete'],
    columns: [
      [COL.ORDER, 'Order Number'],
      [COL.ART_ID, 'Item ID'],
      ['Tracking Number'],
      ['Logistics Provider', null, () => 'SEUR'],
      ['Delete', null, () => ''],
    ],
  },
  labels: {
    carrier: 'SEUR',
    columns: [
      [COL.ORDER],
      ['Bultos', null, bultos],
      [COL.SKU],
      [COL.ZIP],
      ['país / región', COL.COUNTRY],
      ['Provincia'],
      ['Ciudad'],
      ['dirección de usuario', COL.STREET],
      [COL.CLIENT_NAME],
      [COL.PHONE],
      [COL.EMAIL],
      // Temporal: cantidad para agrupar (no sale en el fichero)
      [QUANTITY, null, (v, row) => Number.parseInt(v) * row[COL.PACK_UNITS]],
    ],
  },
}
