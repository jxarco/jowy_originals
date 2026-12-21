import { COUNTRY_IVA, type Country } from '../countries'
import { PLATFORM_IDS } from '../platforms'
import { round } from '../util/format'
import { WOO_STORE_IDS } from '../woo/stores'

// Historial de pedidos (D1): el lote que la web manda a la API cada vez que pasa un pedido por la app (README §20).
// Lo comparten la web (para montarlo) y la API (para comprobarlo). Siempre ANÓNIMO: ni nombres, ni direcciones,
// ni teléfonos, ni emails. Por eso la comprobación rechaza cualquier campo que no esté en la lista.

/** Por dónde entra el pedido: una plataforma (su id), una tienda web (`web-<tienda>`) o `aliexpress` (viene en el export de Miravia). */
export const HISTORY_CHANNELS = [...PLATFORM_IDS, 'aliexpress', ...WOO_STORE_IDS.map((s) => `web-${s}` as const)] as const
export type HistoryChannel = (typeof HISTORY_CHANNELS)[number]

/** Qué paso del proceso manda el lote. Cada uno completa la misma línea (nunca la duplica). */
export const IMPORT_KINDS = ['orders', 'labels', 'tracking'] as const
export type ImportKind = (typeof IMPORT_KINDS)[number]

/** Estado de la línea. Solo avanza: recibido → enviado; cancelado y devuelto son finales. */
export const LINE_STATUSES = ['received', 'shipped', 'cancelled', 'returned'] as const
export type LineStatus = (typeof LINE_STATUSES)[number]

/** País en D1: código ISO de 2 letras (la app usa los nombres de los exports, ESPAÑA…). */
export const COUNTRY_CODES: Record<Country, string> = { ESPAÑA: 'ES', PORTUGAL: 'PT', FRANCIA: 'FR', ITALIA: 'IT' }
const CODES = new Set(Object.values(COUNTRY_CODES))

export interface HistoryLine {
  /** Nº de pedido de la plataforma o tienda. */
  orderId: string
  /** Identifica la línea dentro del pedido (id de línea de la plataforma o, si no hay, uno estable que calcula la web). */
  lineKey: string
  /** Fecha del pedido, AAAA-MM-DD. */
  orderDate: string
  /** ES, PT, FR, IT. */
  country: string
  /** 2 primeros dígitos del CP (provincia en España). null si no hay. */
  province: string | null
  /** SKU tal como viene de la plataforma. */
  platformSku: string
  /** SKU interno (o varios, separados por comas, si es un pack). null si no está en el mapa. */
  sku: string | null
  quantity: number
  /** Importe de la línea SIN IVA, como el del albarán (`netAmount`). */
  amountNet: number | null
  /** Importe de la línea tal como viene (PVP × cantidad, con IVA). */
  amountGross: number | null
  /** Por defecto 'received'. */
  status?: LineStatus
  /** Envío (lote de etiquetas): fecha AAAA-MM-DD y transportista. */
  shippedAt?: string | null
  carrier?: string | null
  tracking?: string | null
}

export interface ImportPayload {
  channel: HistoryChannel
  kind: ImportKind
  /** Fichero del que sale el lote: si ya se cargó uno idéntico (misma huella), no se vuelve a guardar. */
  file?: { hash: string; name: string } | null
  lines: HistoryLine[]
}

/** Máximo de líneas por petición (la web parte los lotes grandes). */
export const MAX_IMPORT_LINES = 1000

/** Importe sin IVA de una línea: igual que "PRECIO SIN IVA" del albarán (engine/albaran.ts). */
export function netAmount(quantity: number, unitPrice: number, country: Country): number {
  return round((quantity * unitPrice) / COUNTRY_IVA[country])
}

/** Provincia: los 2 primeros dígitos del CP. null si el CP no empieza por dos dígitos. */
export function provinceFromZip(zip: string | null | undefined): string | null {
  const m = /^\s*(\d{2})/.exec(zip ?? '')
  return m ? m[1]! : null
}

// --- Comprobación --------------------------------------------------------------------------------------------------

const LINE_KEYS = new Set([
  'orderId', 'lineKey', 'orderDate', 'country', 'province', 'platformSku', 'sku', 'quantity', 'amountNet', 'amountGross',
  'status', 'shippedAt', 'carrier', 'tracking',
])
const DATE = /^\d{4}-\d{2}-\d{2}$/
const HASH = /^[0-9a-f]{64}$/

export type ImportCheck = { ok: true; value: ImportPayload } | { ok: false; errors: string[] }

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const isText = (v: unknown, max = 100): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= max
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** Comprueba un lote. Rechaza campos desconocidos: así nunca se cuela un dato personal por error. */
export function checkImport(input: unknown): ImportCheck {
  const errors: string[] = []
  if (!isObj(input)) return { ok: false, errors: ['El lote no es un objeto'] }

  if (!(HISTORY_CHANNELS as readonly unknown[]).includes(input.channel)) errors.push(`Canal desconocido: ${String(input.channel)}`)
  if (!(IMPORT_KINDS as readonly unknown[]).includes(input.kind)) errors.push(`Tipo de lote desconocido: ${String(input.kind)}`)
  if (input.file != null && !(isObj(input.file) && HASH.test(String(input.file.hash)) && isText(input.file.name, 200))) {
    errors.push('Fichero no válido (huella SHA-256 y nombre)')
  }
  for (const k of Object.keys(input)) if (!['channel', 'kind', 'file', 'lines'].includes(k)) errors.push(`Campo no admitido: ${k}`)

  const lines = input.lines
  if (!Array.isArray(lines) || lines.length === 0) errors.push('El lote no tiene líneas')
  else if (lines.length > MAX_IMPORT_LINES) errors.push(`Demasiadas líneas (máximo ${MAX_IMPORT_LINES})`)
  else {
    const seen = new Set<string>()
    lines.forEach((l: unknown, i) => {
      const at = `Línea ${i + 1}`
      if (!isObj(l)) return void errors.push(`${at}: no es un objeto`)
      for (const k of Object.keys(l)) if (!LINE_KEYS.has(k)) errors.push(`${at}: campo no admitido (${k})`)
      if (!isText(l.orderId)) errors.push(`${at}: falta el nº de pedido`)
      if (!isText(l.lineKey, 200)) errors.push(`${at}: falta la clave de línea`)
      if (!(typeof l.orderDate === 'string' && DATE.test(l.orderDate))) errors.push(`${at}: fecha no válida`)
      if (!CODES.has(l.country as string)) errors.push(`${at}: país no válido`)
      if (l.province != null && !/^\d{2}$/.test(String(l.province))) errors.push(`${at}: provincia no válida`)
      if (!isText(l.platformSku)) errors.push(`${at}: falta el SKU`)
      if (l.sku != null && !isText(l.sku, 300)) errors.push(`${at}: SKU interno no válido`)
      if (!(Number.isInteger(l.quantity) && (l.quantity as number) > 0)) errors.push(`${at}: cantidad no válida`)
      for (const k of ['amountNet', 'amountGross'] as const) if (l[k] != null && !isNum(l[k])) errors.push(`${at}: ${k} no es un número`)
      if (l.status != null && !(LINE_STATUSES as readonly unknown[]).includes(l.status)) errors.push(`${at}: estado no válido`)
      if (l.shippedAt != null && !(typeof l.shippedAt === 'string' && DATE.test(l.shippedAt))) errors.push(`${at}: fecha de envío no válida`)
      if (l.carrier != null && !isText(l.carrier, 30)) errors.push(`${at}: transportista no válido`)
      if (l.tracking != null && !isText(l.tracking)) errors.push(`${at}: tracking no válido`)
      const key = `${String(l.orderId)}\u0000${String(l.lineKey)}`
      if (seen.has(key)) errors.push(`${at}: línea repetida en el lote (${String(l.orderId)})`)
      seen.add(key)
    })
  }

  return errors.length ? { ok: false, errors: errors.slice(0, 20) } : { ok: true, value: input as unknown as ImportPayload }
}
