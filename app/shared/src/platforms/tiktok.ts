import { countryCode, normalizeCountry } from '../countries'
import { COL, type PlatformConfig } from '../engine/types'
import { transportForItem } from '../transport'

// TikTok (src/apps/tiktok_app.js). Etiquetas de CTT; los pedidos que van por CBL no entran en las etiquetas.

const SKU = 'Seller SKU'
const OLD_SKU = `${SKU}_OLD`
const ORDER = 'Order ID'
const CLIENT_NAME = 'Recipient'
const COUNTRY = 'Country'
const ZIP = 'Zipcode'
const PHONE = 'Phone #'
const STREET = 'Street Name'
const CITY = 'City'
const QUANTITY = 'Quantity'
const EMAIL = 'Email'
const TRANSPORT = 'Transport'

const units = (v: unknown, row: Record<string, any>, ctx: { packUnits: Record<string, number> }) =>
  Number.parseInt(v as string) * (ctx.packUnits[row[OLD_SKU]] ?? 1)

const isDescriptionRow = (row: Record<string, any>) => {
  const order = String(row[ORDER] ?? '').trim()
  return order !== '' && !/\d/.test(order)
}

const fixed = (value: string) => () => value

export const tiktok: PlatformConfig = {
  id: 'tiktok',
  name: 'TikTok',
  countries: ['ESPAÑA'],
  read: { raw: false, startRow: 0 },
  columns: {
    sku: SKU,
    oldSku: OLD_SKU,
    order: ORDER,
    country: COUNTRY,
    zip: ZIP,
    phone: PHONE,
    price: 'SKU Unit Original Price',
    orderDate: 'Created Time',
    quantity: QUANTITY,
    email: EMAIL,
  },
  // La primera fila de cada export son descripciones de las columnas ("Platform unique order ID."). Llegan juntas las
  // filas de todos los ficheros, así que se reconoce por el nº de pedido, que en esa fila es un texto sin cifras.
  preparePedidos: (rows) => rows.filter((r) => !isDescriptionRow(r)),
  onRow: (row, ctx) => {
    const street1 = row[STREET] ?? ''
    const street2 = row['House Name or Number'] ?? ''
    row[STREET] = `${street1} ${street2.length ? `(${street2})` : ''}`.trim()
    const qnt = Number.parseInt(row[QUANTITY]) * row[COL.PACK_UNITS]
    row[TRANSPORT] = transportForItem(ctx.master, row[SKU], qnt, 'CTT')
  },
  orders: [
    [ORDER, COL.ORDER],
    ['SKU ID', COL.ART_ID],
    [OLD_SKU, COL.OLD_SKU],
    [SKU, COL.SKU],
    ['Product Name', COL.ART_NAME],
    [QUANTITY, 'Cantidad', units],
    [CLIENT_NAME, COL.CLIENT_NAME],
    [ZIP, COL.ZIP],
    [COUNTRY, COL.COUNTRY],
    ['Province', 'Provincia'],
    [CITY, COL.CITY],
    [STREET, COL.STREET],
    [PHONE, COL.PHONE],
    [EMAIL, COL.EMAIL],
  ],
  stock: { transport: (row) => row[TRANSPORT], platform: 'TIKTOK' },
  // Historial: "SKU ID" es el id de TikTok de esa variante (no cambia aunque se renombre el Seller SKU).
  // Las fechas vienen en formato americano: "10/14/2026 4:09:54 PM"
  history: { lineKey: (row) => row['SKU ID'], dateOrder: 'mdy' },
  tracking: {
    carrier: 'CTT',
    trackingColumn: 'ID de seguimiento',
    clientName: CLIENT_NAME,
    match: { name: 'Destinatario', value: 'Nº de envío', caseInsensitive: true },
    errorUid: (row) => `${row[ORDER]}`,
    include: (row) => row[TRANSPORT] !== 'CBL',
    copy: true,
    hiddenColumns: ['Nombre del almacén', 'Destino', 'Cantidad', 'Variantes', 'ID de SKU', 'Nombre de producto', 'ID de recibo'],
    columns: [
      [ORDER, 'ID de pedido'],
      ['Nombre del almacén', null, fixed('')],
      ['Destino', null, fixed('')],
      ['ID de SKU', null, fixed('')],
      ['Nombre de producto', null, fixed('')],
      ['Variantes', null, fixed('')],
      ['Cantidad', null, fixed('')],
      ['Nombre del transportista', null, fixed('CTT Express')],
      ['ID de seguimiento'],
      ['ID de recibo', null, fixed('')],
    ],
  },
  labels: {
    carrier: 'CTT',
    addSkuInOrderNumber: false,
    include: (row) => row[TRANSPORT] !== 'CBL',
    columns: [
      ['Tipo de producto  *', null, fixed('C48')],
      [SKU, 'Referencia Cliente '],
      [
        'Número bultos  *',
        null,
        (_, row, ctx) => {
          const sku = row[SKU]
          if ((ctx.master.skuMap[sku]?.skus?.length ?? 0) > 1) return 1
          const qnt = Number.parseInt(row[QUANTITY])
          const udsPerPackage = ctx.master.products[sku]?.['UDS./BULTO']
          if (udsPerPackage === undefined) return 1
          return Math.ceil(qnt / udsPerPackage)
        },
      ],
      ['Weight(kg)', 'Peso declarado (kg) *'],
      ['Nombre Remitente *', null, fixed('INOUT ORIENT ATTRACTION S.L.')],
      ['Código del país del remitente  *', null, fixed('ES')],
      ['Código postal del Remitente *', null, fixed('08185')],
      ['Dirección Remitente  *', null, fixed('Carrer de la caseta, 10E')],
      ['Población del remitente  *', null, fixed('Barcelona')],
      ['Email Remitente', null, fixed('')],
      ['Teléfono Remitente  *', null, fixed('659829195')],
      [CLIENT_NAME, 'Nombre Destinatario *'],
      [COUNTRY, 'País Destino (ISO-2) *', (v) => countryCode(normalizeCountry(v))],
      [ZIP, 'CP Destino *'],
      [STREET, 'Dirección Postal Destino  *'],
      [CITY, 'Población de destino  *'],
      [EMAIL, 'Email Destinatario  *'],
      [PHONE, 'Teléfono Destinatario  *'],
      ['Importe Reembolso', null, fixed('')],
      ['Importe Valor Asegurado', null, fixed('')],
      ['Escaneo Albarán', null, fixed('NO')],
      ['Retorno', null, fixed('NO')],
      // Temporal: cantidad para agrupar (no sale en el fichero)
      [QUANTITY, null, units],
    ],
  },
}
