import * as XLSX from 'xlsx'
import { type CalcCarrier, TARIFF_LAYOUT, type ZonePrices } from '../calculator'
import { type DatasetContent, recordsFromProductsWorkbook } from './dataset'
import { diffEntities } from './diff'

// Volver a escribir los xlsx de data/ con los cambios. products.xlsx tiene más de lo que lee la app (hojas
// "Hoja 3" y "PRECIOS", la columna sku_fact, notas sueltas…), así que no se regenera: se parte del fichero original y
// solo se tocan las celdas de lo que ha cambiado. Lo demás queda igual.

type Value = string | number | boolean | null

function headerIndex(ws: XLSX.WorkSheet): Map<string, number> {
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1')
  const out = new Map<string, number>()
  for (let c = range.s.c; c <= range.e.c; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r: range.s.r, c })]
    if (cell?.v !== undefined && cell.v !== null && String(cell.v).trim() !== '') out.set(String(cell.v).trim(), c)
  }
  return out
}

function setCell(ws: XLSX.WorkSheet, r: number, c: number, v: Value) {
  const addr = XLSX.utils.encode_cell({ r, c })
  if (v === null || v === '') delete ws[addr]
  else ws[addr] = typeof v === 'number' ? { t: 'n', v } : typeof v === 'boolean' ? { t: 'n', v: v ? 1 : 0 } : { t: 's', v }
}

function clearRow(ws: XLSX.WorkSheet, r: number) {
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1')
  for (let c = range.s.c; c <= range.e.c; c++) delete ws[XLSX.utils.encode_cell({ r, c })]
}

/** Filas de cada clave (columna `keyCol`), en orden. */
function rowIndex(ws: XLSX.WorkSheet, keyCol: number): Map<string, number[]> {
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1')
  const out = new Map<string, number[]>()
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const v = ws[XLSX.utils.encode_cell({ r, c: keyCol })]?.v
    if (v === undefined || v === null || String(v).trim() === '') continue
    const k = String(v).trim()
    out.set(k, [...(out.get(k) ?? []), r])
  }
  return out
}

function extendRef(ws: XLSX.WorkSheet, lastRow: number) {
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1')
  if (lastRow > range.e.r) range.e.r = lastRow
  ws['!ref'] = XLSX.utils.encode_range(range)
}

interface SheetSpec<T> {
  index: number
  key: string
  /** Si la clave se repite, cuál vale (como al leer). */
  first: boolean
  /** Columna → valor, solo de las columnas que la app conoce. */
  cells: (t: T) => Record<string, Value>
}

function patchSheet<T extends object>(
  wb: XLSX.WorkBook,
  spec: SheetSpec<T>,
  before: readonly T[],
  after: readonly T[],
  key: (t: T) => string,
) {
  const changes = diffEntities(before, after, key)
  if (!changes.length) return
  const ws = wb.Sheets[wb.SheetNames[spec.index]!]!
  const cols = headerIndex(ws)
  const keyCol = cols.get(spec.key)
  if (keyCol === undefined) throw new Error(`La hoja ${wb.SheetNames[spec.index]} no tiene la columna ${spec.key}`)
  const rows = rowIndex(ws, keyCol)
  let next = XLSX.utils.decode_range(ws['!ref'] ?? 'A1').e.r + 1

  const write = (r: number, t: T) => {
    for (const [name, v] of Object.entries(spec.cells(t))) {
      let c = cols.get(name)
      if (c === undefined) {
        // Columna nueva al final de la cabecera
        c = Math.max(-1, ...cols.values()) + 1
        cols.set(name, c)
        setCell(ws, 0, c, name)
      }
      setCell(ws, r, c, v)
    }
  }

  for (const ch of changes) {
    const all = rows.get(ch.key.trim()) ?? []
    // La fila que vale al leer (la primera o la última si se repite)
    const r = spec.first ? all[0] : all[all.length - 1]
    if (ch.kind === 'removed') {
      // Todas: si no, al leer volvería a salir una repetida
      for (const x of all) clearRow(ws, x)
    } else if (r !== undefined) write(r, ch.after!)
    else {
      write(next, ch.after!)
      extendRef(ws, next)
      next++
    }
  }
}

/** products.xlsx con los productos, el mapa de SKUs y los mensajes de `next`, sobre el fichero original. */
export function patchProductsWorkbook(original: ArrayBuffer | Uint8Array, next: Pick<DatasetContent, 'products' | 'skuMap' | 'messages'>): Uint8Array {
  const base = recordsFromProductsWorkbook(original)
  const wb = XLSX.read(original, { type: 'array' })

  patchSheet(
    wb,
    {
      index: 0,
      key: 'CÓDIGO',
      first: false,
      cells: (p) => ({
        'CÓDIGO': p.sku,
        'DESCRIPCIÓN': p.description,
        'GROSOR': p.thickness,
        'ANCHO': p.width,
        'LARGO': p.length,
        'PESO': p.weight,
        'UDS./BULTO': p.unitsPerPackage,
        'EXCLUIR': p.exclude ? 1 : null,
      }),
    },
    base.products,
    next.products,
    (p) => p.sku,
  )

  patchSheet(
    wb,
    {
      index: 1,
      key: 'platform_sku',
      first: false,
      cells: (r) => ({
        platform_sku: r.platformSku,
        excel_sku: r.skus.length ? r.skus.join(',') : null,
        quantity: r.quantity === 1 ? null : r.quantity,
        price_distr: r.prices ? r.prices.join(',') : null,
      }),
    },
    base.skuMap,
    next.skuMap,
    (r) => r.platformSku,
  )

  patchSheet(
    wb,
    {
      index: 2,
      key: 'title',
      first: true,
      cells: (m) => ({ title: m.title, message: m.message, type: m.type, image: m.image }),
    },
    base.messages,
    next.messages,
    (m) => m.title,
  )

  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as Uint8Array
}

/** Fichero de tarifas de un transportista con el mismo formato que los de data/ (cbl.xlsx, seur.xlsx, salvat.xlsx, ctt.xlsx). */
export function writeTariffWorkbook(carrier: CalcCarrier, prices: ZonePrices): Uint8Array {
  const { zones, kgColumn, zoneColumn } = TARIFF_LAYOUT[carrier]
  const brackets = Object.keys(prices[1] ?? {})
  const header = [kgColumn, ...Array.from({ length: zones }, (_, i) => zoneColumn(i + 1))]
  const rows = brackets.map((b) => [Number.isNaN(Number(b)) ? b : Number(b), ...Array.from({ length: zones }, (_, i) => prices[i + 1]?.[b] ?? null)])
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Hoja1')
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as Uint8Array
}
