import { countryCode, normalizeCountry } from '../countries'
import { COL, type PlatformConfig } from '../engine/types'
import { transportForItem } from '../transport'

// Temu (src/apps/temu_app.js). Etiquetas de CTT. La cabecera del export está en la fila 6 (startRow 5).
// Lo que supera las reglas de CBL se marca como GLS, pero entra igualmente en las etiquetas de CTT (ver B7).

const SKU = 'sku de contribución'
const OLD_SKU = `${SKU}_OLD`
const ORDER = 'ID del pedido'
const ART_ID = 'ID del artículo del pedido'
const CLIENT_NAME = 'nombre del destinatario'
const COUNTRY = 'país de envío'
const ZIP = 'código postal del envío (se debe enviar al siguiente código postal).'
const PHONE = 'número de teléfono del destinatario'
const STREET = 'dirección de envío'
const CITY = 'ciudad de envío'
const QUANTITY = 'cantidad comprada'
const EMAIL = 'email virtual'
const TRANSPORT = 'Transport'

const units = (v: unknown, row: Record<string, any>, ctx: { packUnits: Record<string, number> }) =>
  Number.parseInt(v as string) * (ctx.packUnits[row[OLD_SKU]] ?? 1)

const fixed = (value: string) => () => value

export const temu: PlatformConfig = {
  id: 'temu',
  name: 'Temu',
  countries: ['ESPAÑA'],
  read: { raw: false, startRow: 5 },
  columns: {
    sku: SKU,
    oldSku: OLD_SKU,
    order: ORDER,
    country: COUNTRY,
    zip: ZIP,
    phone: PHONE,
    price: 'Precio minorista (impuestos no incluídos)',
    orderDate: 'fecha de compra',
    quantity: QUANTITY,
    email: EMAIL,
    // B21: es el total de la línea sin IVA (no el precio por unidad con IVA)
    priceKind: 'lineNet',
  },
  onRow: (row, ctx) => {
    const street1 = row['dirección de envío 1'] ?? ''
    const street2 = row['dirección de envío 2'] ?? ''
    row[STREET] = `${street1} ${street2.length ? `(${street2})` : ''}`.trim()
    const qnt = Number.parseInt(row[QUANTITY]) * row[COL.PACK_UNITS]
    row[TRANSPORT] = transportForItem(ctx.master, row[SKU], qnt, 'CTT', 'GLS')
  },
  orders: [
    [ORDER, COL.ORDER],
    [ART_ID, COL.ART_ID],
    [OLD_SKU, COL.OLD_SKU],
    [SKU, COL.SKU],
    ['nombre del producto', COL.ART_NAME],
    [QUANTITY, 'Cantidad', units],
    [CLIENT_NAME, COL.CLIENT_NAME],
    [ZIP, COL.ZIP],
    [COUNTRY, COL.COUNTRY],
    ['estado del envío', 'Provincia'],
    [CITY, COL.CITY],
    [STREET, COL.STREET],
    [PHONE, COL.PHONE],
    [EMAIL, COL.EMAIL],
  ],
  stock: { transport: (row) => row[TRANSPORT], platform: 'TEMU' },
  // Historial: Temu trae un id por línea de pedido. Fechas como "3 nov 2026, 10:12 pm CET(UTC+1)"
  history: { lineKey: (row) => row[ART_ID] },
  // Sin fichero de referencia todavía: no verificado con golden
  tracking: {
    carrier: 'CTT',
    trackingColumn: 'número de seguimiento',
    clientName: CLIENT_NAME,
    match: { name: 'Destinatario', value: 'Nº de envío', caseInsensitive: true },
    errorUid: (row) => `${row[ORDER]}_${row[ART_ID]}`,
    include: (row) => row[TRANSPORT] !== 'CBL',
    columns: [
      [ORDER, 'id del pedido'],
      [ART_ID, 'id del artículo del pedido'],
      [QUANTITY, 'cantidad'],
      ['Enviar desde', null, fixed('Dirección envio(Cami de la Caseta 10E, SERRA, BARCELONA 08185, Spain)')],
      ['repartidor', null, fixed('CTT Express')],
      ['número de seguimiento'],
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
      ['Peso declarado (kg) *', null, fixed('1')],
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
