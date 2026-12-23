import * as XLSX from 'xlsx'
import { TARIFF_LAYOUT, type ZonePrices } from '../calculator'
import type { CompanyProfile } from '../profile'

// Tarifa de SEUR con las columnas del PDF. SEUR no numera las zonas: cada columna lleva un título ("Area BCN",
// "Corto España Peninsular"…), varias columnas pueden ser la misma tarifa, y los títulos cambian de un año a otro.
// Así que el Excel que se sube copia la tabla del PDF tal cual, y una relación título → zona (guardada con los
// datos, en el perfil) dice a qué zona va cada columna. app/data/seur.xlsx tiene este mismo formato. Por dentro la
// tarifa es por zonas (lo que usa la calculadora); el formato por zonas no se sube ni se descarga.

/** Una columna del PDF de SEUR y la zona de seur.xlsx a la que va. `zone: null` = columna que no se usa. */
export interface SeurColumn {
  title: string
  zone: number | null
}

// ⚠️ DATOS DE BASE (LEGACY): solo el punto de partida. En cuanto la empresa guarda sus datos en Ajustes → Datos (R2), manda la
// relación del perfil guardado (seurColumnsOf) y cambiar algo aquí ya no tiene efecto.
/** Relación del PDF de 2026. Mismo orden que el PDF (dos tablas de cinco columnas). */
export const DEFAULT_SEUR_COLUMNS: SeurColumn[] = [
  { title: 'Area BCN', zone: 1 },
  { title: 'Corto España Penínsular', zone: 2 },
  { title: 'Largo España Penínsular', zone: 3 },
  { title: 'Largo España Pen Portugal', zone: 4 },
  { title: 'Medio Baleares', zone: 5 },
  { title: 'Medio España Penínsular', zone: 2 },
  { title: 'Pen con Canarias Menores', zone: 6 },
  { title: 'Península Ceuta', zone: 7 },
  { title: 'Península con Canarias Mayores', zone: 6 },
  { title: 'Península Meilla', zone: 7 },
]

export const SEUR_ZONES = TARIFF_LAYOUT.SEUR.zones

/** Relación título → zona de un perfil. Los perfiles guardados antes de que existiera no la tienen. */
export function seurColumnsOf(profile: CompanyProfile): SeurColumn[] {
  return profile.seurColumns ?? DEFAULT_SEUR_COLUMNS
}

/** Para comparar títulos: sin tildes, sin mayúsculas, sin espacios de más. */
export function normTitle(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** "3,4 €", "1.327,51 €", 3.4 → número. NaN si no se entiende. */
function parsePrice(v: unknown): number {
  if (typeof v === 'number') return v
  if (v === null || v === undefined) return Number.NaN
  let s = String(v).replace(/€/g, '').replace(/\s/g, '')
  if (s === '') return Number.NaN
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.')
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN
}

/** €/kg de la última fila: un número, o el texto del PDF ("36,64 € 0,44 €/kg Desde 60 kg"). */
function parsePerKg(v: unknown): number {
  if (typeof v === 'number') return v
  const m = String(v ?? '').match(/([\d.,]+)\s*€\s*\/\s*kg/i)
  return m ? parsePrice(m[1]) : parsePrice(v)
}

/** Tramo de una fila: "Hasta 3 kg" → "3"; "Hasta 99.999,999 kg" o "€/kg" → "max"; 3 → "3". null = no es una fila de precios. */
function bracketOf(v: unknown): string | null {
  if (typeof v === 'number') return String(v)
  const s = normTitle(String(v ?? ''))
  if (s === '') return null
  if (/€\s*\/\s*kg/.test(s) || s === 'max') return 'max'
  const m = s.match(/^hasta\s+([\d.,]+)\s*kg/)
  if (!m) return /^\d+$/.test(s) ? s : null
  const n = parsePrice(m[1])
  if (Number.isNaN(n)) return null
  return n >= 99999 ? 'max' : String(n)
}

export interface SeurIssue {
  level: 'error' | 'warning'
  message: string
}

export interface SeurTitleResult {
  /** null si hay errores. */
  prices: ZonePrices | null
  issues: SeurIssue[]
  /** Títulos del Excel que no están en la relación (tal como vienen). */
  unknown: string[]
  /** Títulos leídos, en orden. */
  titles: string[]
}

const firstSheet = (data: ArrayBuffer | Uint8Array): unknown[][] => {
  const wb = XLSX.read(data, { type: 'array' })
  const ws = wb.Sheets[wb.SheetNames[0] ?? '']
  return ws ? XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null }) : []
}

const isKilosHeader = (row: unknown[]) => normTitle(String(row[0] ?? '')) === 'kilos'

/** ¿Es una tarifa con los títulos del PDF? (Si no, puede ser el formato antiguo por zonas, columnas 1 a 7, que ya no se acepta.) */
export function isSeurTitleWorkbook(data: ArrayBuffer | Uint8Array): boolean {
  const header = firstSheet(data).find(isKilosHeader)
  if (!header) return false
  const titles = header.slice(1).filter((v) => v !== null && String(v).trim() !== '')
  return titles.some((t) => !/^\d+$/.test(String(t).trim()))
}

/**
 * Lee la tarifa de SEUR copiada del PDF. Cada fila que empieza por "Kilos" abre una tabla con sus títulos (el PDF trae
 * dos, una debajo de otra, pero también vale una sola con todas las columnas). Las filas de precios empiezan por
 * "Hasta N kg"; la última ("Hasta 99.999,999 kg" o "€/kg") da el €/kg. El resto de filas (título, reembolso…) se ignoran.
 */
export function parseSeurTitleWorkbook(data: ArrayBuffer | Uint8Array, columns: SeurColumn[]): SeurTitleResult {
  const rows = firstSheet(data)
  const byTitle = new Map(columns.map((c) => [normTitle(c.title), c]))
  const issues: SeurIssue[] = []
  const unknown: string[] = []
  const titles: string[] = []
  /** Precios de cada columna leída, por tramo. */
  const read: { title: string; prices: Record<string, number> }[] = []

  let block: { col: number; at: number }[] | null = null
  for (const row of rows) {
    if (isKilosHeader(row)) {
      block = []
      row.forEach((v, col) => {
        if (col === 0 || v === null || String(v).trim() === '') return
        const title = String(v).replace(/\s+/g, ' ').trim()
        titles.push(title)
        block!.push({ col, at: read.length })
        read.push({ title, prices: {} })
      })
      continue
    }
    if (!block) continue
    const bracket = bracketOf(row[0])
    if (bracket === null) continue
    for (const { col, at } of block) {
      const cell = row[col]
      const column = read[at]!
      const price = bracket === 'max' ? parsePerKg(cell) : parsePrice(cell)
      if (Number.isNaN(price)) {
        issues.push({ level: 'error', message: `"${column.title}", fila "${String(row[0]).trim()}": el precio "${cell ?? ''}" no es un número.` })
      } else column.prices[bracket] = price
    }
  }

  if (!read.length) {
    issues.push({ level: 'error', message: 'No hay ninguna fila que empiece por "Kilos" con los títulos de las columnas.' })
    return { prices: null, issues, unknown, titles }
  }

  const seen = new Set<string>()
  const prices: ZonePrices = {}
  const source: Record<number, string> = {}
  for (const column of read) {
    const key = normTitle(column.title)
    if (seen.has(key)) {
      issues.push({ level: 'error', message: `La columna "${column.title}" sale dos veces.` })
      continue
    }
    seen.add(key)
    const map = byTitle.get(key)
    if (!map) {
      unknown.push(column.title)
      continue
    }
    if (map.zone === null) continue
    const zone = map.zone
    if (!prices[zone]) {
      prices[zone] = column.prices
      source[zone] = column.title
      continue
    }
    // Otra columna de la misma zona: tiene que traer los mismos precios
    const a = prices[zone]!
    const differs = [...new Set([...Object.keys(a), ...Object.keys(column.prices)])].filter((b) => a[b] !== column.prices[b])
    if (differs.length) {
      issues.push({
        level: 'warning',
        message: `"${column.title}" y "${source[zone]}" son la zona ${zone} pero no tienen los mismos precios (${differs.length} tramos distintos). Se usa "${source[zone]}". ¿Ha cambiado SEUR las zonas?`,
      })
    }
  }

  if (unknown.length) {
    issues.push({
      level: 'error',
      message: `${unknown.length === 1 ? 'Esta columna no tiene' : 'Estas columnas no tienen'} zona: ${unknown.map((t) => `"${t}"`).join(', ')}. Elige su zona (o "no se usa").`,
    })
  }
  const missing = Array.from({ length: SEUR_ZONES }, (_, i) => i + 1).filter((z) => !prices[z])
  if (missing.length && !unknown.length) {
    issues.push({ level: 'error', message: `Falta${missing.length > 1 ? 'n las zonas' : ' la zona'} ${missing.join(', ')}: ninguna columna del Excel va ahí.` })
  }

  const ok = !issues.some((i) => i.level === 'error')
  // Zonas en orden (1..7), como en seur.xlsx
  const ordered: ZonePrices = {}
  for (let z = 1; z <= SEUR_ZONES; z++) if (prices[z]) ordered[z] = prices[z]!
  return { prices: ok ? ordered : null, issues, unknown, titles }
}

/** Tarifa de SEUR por títulos, o error con el motivo (para leer app/data/seur.xlsx). */
export function parseSeurWorkbook(data: ArrayBuffer | Uint8Array, columns: SeurColumn[]): ZonePrices {
  const r = parseSeurTitleWorkbook(data, columns)
  if (!r.prices) throw new Error(`seur.xlsx no se puede leer: ${r.issues.filter((i) => i.level === 'error').map((i) => i.message).join(' ')}`)
  return r.prices
}

const kgLabel = (b: string) => (b === 'max' ? '€/kg' : `Hasta ${b} kg`)

/** Excel de la tarifa de SEUR con las columnas del PDF (las que tienen zona), para editarlo y volver a subirlo. */
export function writeSeurTitleWorkbook(prices: ZonePrices, columns: SeurColumn[]): Uint8Array {
  const used = columns.filter((c) => c.zone !== null && prices[c.zone])
  const brackets = Object.keys(prices[1] ?? {})
  const aoa: (string | number | null)[][] = [
    ['Kilos', ...used.map((c) => c.title)],
    ...brackets.map((b) => [kgLabel(b), ...used.map((c) => prices[c.zone!]?.[b] ?? null)]),
  ]
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  // Formato de moneda, para que se lea como el PDF
  for (let r = 1; r < aoa.length; r++) {
    const fmt = brackets[r - 1] === 'max' ? '0.00 "€/kg"' : '#,##0.00 "€"'
    for (let c = 1; c <= used.length; c++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c })]
      if (cell && cell.t === 'n') cell.z = fmt
    }
  }
  ws['!cols'] = [{ wch: 14 }, ...used.map((c) => ({ wch: Math.max(12, c.title.length + 2) }))]
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'SEUR')
  return new Uint8Array(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer)
}
