import type { Country } from '../countries'
import { COL, type ColumnDef, type EngineContext, type PlatformConfig } from '../engine/types'
import type { PlatformId } from '../platforms'
import { transportForItem } from '../transport'
import type { Row } from '../xlsx'

// Marketplaces Mirakl: src/apps/mirakl_app.js (MiraklTemplateApp: Carrefour, Leroy Merlin, Sprinter, Planeta Huerto,
// Worten, MediaMarkt) y src/apps/decathlon_app.js, que es la misma app con cuatro diferencias (ver `decathlon` abajo).
// Etiquetas y seguimiento de SEUR; los pedidos que van por CBL no entran en ninguno de los dos.
// Verificado con golden (exports reales del 21/12/2026), salvo el seguimiento.

const ORDER = 'Número de pedido'
const ORDER_LINE = 'N.º de asiento de pedido'
const ART_ID = 'SKU del producto'
const ART_NAME = 'Detalles'
const CLIENT_NAME = 'Dirección de entrega: nombre'
const COUNTRY = 'Dirección de entrega: país'
const ZIP = 'Dirección de entrega: código postal'
const PHONE = 'Dirección de entrega: teléfono'
const STREET = 'Dirección de entrega: calle'
const CITY = 'Dirección de entrega: ciudad'
const ORDER_DATE = 'Fecha de creación'
const QUANTITY = 'Cantidad'
const EMAIL = 'Dirección de entrega: correo electrónico'
const SHIPPING = 'Precio del envío'
const TRANSPORT = 'Transport'

const empty = () => ''
const fixed = (value: string) => () => value

interface MiraklOptions {
  id: PlatformId
  /** Título de la app actual (se usa en los nombres de fichero, sin espacios). */
  title: string
  /** carrier-code que espera el marketplace en el fichero de seguimiento. */
  carrierCode: string
  countries: readonly Country[]
  /** Columna con el SKU de la oferta. */
  sku: string
  /** Columna del precio. */
  price: string
  /** El precio es el total de la línea, sin el envío, que se le suma. Decathlon: no (precio por unidad). */
  priceIsLineTotal: boolean
  /** Las etiquetas llevan la ciudad (Decathlon) o la dejan vacía (resto). */
  cityInLabels: boolean
  /** Rellenar el email por defecto si falta (el resto sí; Decathlon no lo declara). */
  defaultEmail: boolean
  /** Texto de la columna Plataforma del listado de stock. */
  stockName: string
}

function miraklConfig(o: MiraklOptions): PlatformConfig {
  const SKU = o.sku
  const OLD_SKU = `${SKU}_OLD`
  const units = (v: unknown, row: Row, ctx: EngineContext) => Number.parseInt(v as string) * (ctx.packUnits[row[OLD_SKU]] ?? 1)

  const orders: ColumnDef[] = [
    [ORDER, COL.ORDER],
    [ART_ID, COL.ART_ID],
    [OLD_SKU],
    [SKU, COL.SKU],
    [ART_NAME, COL.ART_NAME],
    [QUANTITY, 'Cantidad', units],
    [CLIENT_NAME, COL.CLIENT_NAME],
    [ZIP, COL.ZIP],
    [COUNTRY, COL.COUNTRY],
    ['Provincia', null, empty],
    [CITY, COL.CITY],
    [STREET, COL.STREET],
    [PHONE, COL.PHONE],
    [EMAIL, COL.EMAIL],
  ]

  return {
    id: o.id,
    name: o.title,
    countries: o.countries,
    read: { raw: true, startRow: 0 },
    columns: {
      sku: SKU,
      oldSku: OLD_SKU,
      order: ORDER,
      country: COUNTRY,
      zip: ZIP,
      phone: PHONE,
      price: o.price,
      orderDate: ORDER_DATE,
      quantity: QUANTITY,
      ...(o.priceIsLineTotal ? { priceKind: 'lineGross' as const } : {}),
      ...(o.defaultEmail ? { email: EMAIL } : {}),
    },
    // Solo los pedidos "Esperando envío". Ojo: también en IVA/Albarán (B27).
    preparePedidos: (rows) => rows.filter((r) => r['Estado'] === 'Esperando envío'),
    onRow: (row, ctx) => {
      const name1 = row['Dirección de entrega: nombre de pila'] ?? ''
      const name2 = row['Dirección de entrega: apellido'] ?? ''
      row[CLIENT_NAME] = `${name1} ${name2}`.trim()
      const street1 = row['Dirección de entrega: calle 1'] ?? ''
      const street2 = row['Dirección de entrega: calle 2'] ?? ''
      row[STREET] = `${street1} ${street2}`.trim()
      const qnt = Number.parseInt(row[QUANTITY]) * row[COL.PACK_UNITS]
      row[TRANSPORT] = transportForItem(ctx.master, row[SKU], qnt)
      // Importe de la línea + su envío. No se usa el total del pedido: viene repetido en cada línea.
      if (o.priceIsLineTotal) row[o.price] = Number.parseFloat(row[o.price]) + (Number.parseFloat(row[SHIPPING]) || 0)
    },
    orders,
    // Historial: cada línea trae su id (N.º de asiento de pedido), único en el pedido
    history: { lineKey: (row) => row[ORDER_LINE] },
    stock: { transport: (row) => row[TRANSPORT], platform: o.stockName },
    tracking: {
      carrier: 'SEUR',
      trackingColumn: 'tracking-number',
      clientName: CLIENT_NAME,
      match: { name: 'CLIENTE DESTINATARIO', value: 'LOCALIZADOR' },
      errorUid: (row) => `${row[ORDER_LINE]}`,
      include: (row) => row[TRANSPORT] !== 'CBL',
      hiddenColumns: ['carrier-standard-code'],
      columns: [
        [ORDER, 'order-id'],
        ['carrier_code', 'carrier-code', fixed(o.carrierCode)],
        ['carrier_standard_code', 'carrier-standard-code', empty],
        ['carrier_name', 'carrier-name', fixed('SEUR')],
        ['carrier_url', 'carrier-url', fixed('https://www.seur.com/livetracking?segOnlineIdentificador=%7BtrackingId%7D&segOnlineIdioma=en')],
        ['tracking_number', 'tracking-number'],
        [SKU, 'offer-sku'],
        [ORDER_LINE, 'order-line-id'],
        [QUANTITY, 'quantity'],
      ],
    },
    labels: {
      carrier: 'SEUR',
      include: (row) => row[TRANSPORT] !== 'CBL',
      columns: [
        [ORDER, COL.ORDER],
        [
          'Bultos',
          null,
          (_, row, ctx) => {
            const sku = row[SKU]
            if ((ctx.master.skuMap[sku]?.skus?.length ?? 0) > 1) return 1 // pack de varios productos: 1 bulto
            const qnt = Number.parseInt(row[QUANTITY])
            const udsPerPackage = ctx.master.products[sku]?.['UDS./BULTO']
            if (udsPerPackage === undefined) return 1
            return Math.ceil(qnt / udsPerPackage)
          },
        ],
        [SKU, COL.SKU],
        [ZIP, COL.ZIP],
        [COUNTRY, COL.COUNTRY],
        ['Provincia', null, empty],
        o.cityInLabels ? [CITY, COL.CITY] : [CITY, COL.CITY, empty],
        [STREET, COL.STREET],
        [CLIENT_NAME, COL.CLIENT_NAME],
        [PHONE, COL.PHONE],
        [EMAIL, COL.EMAIL],
        // Temporal: cantidad para agrupar (no sale en el fichero)
        [QUANTITY, null, units],
      ],
    },
  }
}

const MIRAKL_COUNTRIES = ['ESPAÑA', 'PORTUGAL', 'FRANCIA'] as const

/** MiraklTemplateApp: el precio es el total de la línea, sin ciudad en las etiquetas y con email por defecto. */
const template = (id: PlatformId, title: string, carrierCode: string) =>
  miraklConfig({
    id,
    title,
    carrierCode,
    countries: MIRAKL_COUNTRIES,
    sku: 'SKU de la oferta',
    price: 'Importe',
    priceIsLineTotal: true,
    cityInLabels: false,
    defaultEmail: true,
    stockName: title.toUpperCase(),
  })

export const carrefour = template('carrefour', 'Carrefour', 'Seur')
export const leroyMerlin = template('leroy-merlin', 'Leroy Merlin', 'ES_SEUR')
export const sprinter = template('sprinter', 'Sprinter', 'SEUR')
export const planetaHuerto = template('planeta-huerto', 'Planeta Huerto', 'Seur')
export const worten = template('worten', 'Worten', 'SEUR')
export const mediamarkt = template('mediamarkt', 'MediaMarkt', 'SEUR Spain')

/** Decathlon: SKU de tienda, precio por unidad, solo España y Portugal, con ciudad en las etiquetas. */
export const decathlon = miraklConfig({
  id: 'decathlon',
  title: 'Decathlon',
  carrierCode: 'SEUR (Spain)',
  countries: ['ESPAÑA', 'PORTUGAL'],
  sku: 'SKU de Tienda',
  price: 'Precio por unidad',
  priceIsLineTotal: false,
  cityInLabels: true,
  defaultEmail: false,
  stockName: 'DECATHLON',
})
