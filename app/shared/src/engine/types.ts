import type { Country } from '../countries'
import type { MasterData } from '../master'
import type { PlatformId } from '../platforms'
import type { Row } from '../xlsx'

// Configuración declarativa de una plataforma. Sustituye a las clases *App de la app actual:
// cada plataforma dice cómo se llaman sus columnas y qué ajustes necesita; el motor (engine/) hace el resto.

/** Nombres de columna comunes de la app actual (BaseApp.*_ATTR). */
export const COL = {
  SKU: 'SKU del vendedor',
  OLD_SKU: 'SKU del vendedor_OLD',
  COUNTRY: 'País',
  ORDER: 'Número del pedido',
  ART_ID: 'ID del artículo',
  ART_NAME: 'Nombre del producto',
  CLIENT_NAME: 'Nombre de usuario completo',
  ZIP: 'Código Postal',
  PHONE: 'Número de Teléfono',
  STREET: 'Dirección',
  CITY: 'Ciudad',
  EMAIL: 'Correo electrónico de usuario',
  PACK_UNITS: 'Pack Units',
} as const

/** Email que se pone cuando el pedido no trae (solo en las plataformas que declaran columna de email, ver B2). */
export const DEFAULT_EMAIL = 'jowycomercial@gmail.com'

/** Columnas del export de la plataforma que usa el motor. */
export interface PlatformColumns {
  sku: string
  oldSku: string
  order: string
  country: string
  zip: string
  phone: string
  price: string
  orderDate: string
  quantity: string
  /** Si no se declara, no se rellena el email por defecto (como pasa hoy en Shein). */
  email?: string
}

/**
 * Definición de una columna de salida: [columna de origen, nombre a mostrar (null = el mismo), transformación].
 * Igual que en la app actual, para poder copiar las definiciones tal cual.
 */
export type ColumnDef = [source: string, header?: string | null, fn?: (value: any, row: Row, ctx: EngineContext) => any]

export interface EngineContext {
  master: MasterData
  /** Unidades de cada SKU de plataforma (packs). */
  packUnits: Record<string, number>
}

export interface PlatformConfig {
  id: PlatformId
  /** Nombre que sale en los ficheros y en el listado de stock (p. ej. "SHEIN"). */
  name: string
  countries: readonly Country[]
  read: { raw: boolean; startRow: number }
  columns: PlatformColumns
  /** Filtra o combina filas antes de procesar los pedidos (_onParseData). */
  preparePedidos?: (rows: Row[]) => Row[]
  /** Igual para IVA/Albarán (_onParseAlbaranData). Si no se da, se usa preparePedidos. */
  prepareAlbaran?: (rows: Row[]) => Row[]
  /** Ajustes por fila tras normalizar (_onParseRowData). */
  onRow?: (row: Row, ctx: EngineContext) => void
  /** Columnas de la pestaña Pedidos. */
  orders: ColumnDef[]
  /** Transporte del listado de stock: fijo o calculado por fila. */
  stock: { transport: string | ((row: Row) => string); platform: string }
  labels?: {
    carrier: string
    columns: ColumnDef[]
    /** Añadir el SKU delante del nº de pedido en la primera columna (Shein y Mirakl sí; TikTok y Temu no). */
    addSkuInOrderNumber?: boolean
    /** Filas que entran en las etiquetas (p. ej. TikTok descarta las que van por CBL). */
    include?: (row: Row) => boolean
  }
}
