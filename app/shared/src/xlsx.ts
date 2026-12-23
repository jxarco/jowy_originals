import * as XLSX from 'xlsx'

// Lectura y escritura de xlsx con SheetJS. Replica core.readExcelFile / fixSheetRef / exportXLSXData de la app actual.

export type Row = Record<string, any>
export type Cell = string | number | boolean | null | undefined
export type AoA = Cell[][]

export interface ReadOptions {
  /** Valores sin formatear (números como números). Por defecto false: todo como texto, igual que se ve en Excel. */
  raw?: boolean
  /** Fila de cabecera (0 = la primera). */
  startRow?: number
}

/** Recalcula el rango de la hoja a partir de las celdas reales y fija la fila de inicio (como fixSheetRef). */
export function fixSheetRef(sheet: XLSX.WorkSheet, startRow: number): XLSX.WorkSheet {
  let minC = Infinity
  let maxR = 0
  let maxC = 0
  for (const key of Object.keys(sheet)) {
    if (key[0] === '!') continue
    const { r, c } = XLSX.utils.decode_cell(key)
    if (c < minC) minC = c
    if (r > maxR) maxR = r
    if (c > maxC) maxC = c
  }
  if (minC === Infinity) return sheet
  sheet['!ref'] = XLSX.utils.encode_range({ s: { r: startRow, c: minC }, e: { r: maxR, c: maxC } })
  return sheet
}

/** Filas de la primera hoja como objetos {cabecera: valor}. */
export function readFirstSheetRows(data: ArrayBuffer | Uint8Array, options: ReadOptions = {}): Row[] {
  const workbook = XLSX.read(data, { type: 'array' })
  const name = workbook.SheetNames[0]
  if (!name) return []
  const sheet = fixSheetRef(workbook.Sheets[name]!, options.startRow ?? 0)
  return XLSX.utils.sheet_to_json<Row>(sheet, { raw: options.raw ?? false })
}

export function readWorkbook(data: ArrayBuffer | Uint8Array): XLSX.WorkBook {
  return XLSX.read(data, { type: 'array' })
}

export function sheetRows(workbook: XLSX.WorkBook, index: number, raw: boolean): Row[] {
  const name = workbook.SheetNames[index]
  if (!name) return []
  return XLSX.utils.sheet_to_json<Row>(workbook.Sheets[name]!, { raw })
}

/** Libro con una hoja por cada tabla. Devuelve los bytes del xlsx. */
export function writeWorkbook(sheets: { name: string; data: AoA }[]): Uint8Array {
  const workbook = XLSX.utils.book_new()
  for (const s of sheets) {
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(s.data), s.name)
  }
  return XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as Uint8Array
}

/** Un xlsx de una sola hoja ("Sheet1"), como exportXLSXData y los ficheros del ZIP de albaranes. */
export function writeSingleSheet(data: AoA): Uint8Array {
  return writeWorkbook([{ name: 'Sheet1', data }])
}
