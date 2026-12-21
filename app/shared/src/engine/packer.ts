import { formatFileDate } from '../util/dates'
import { type AoA, type Row, readFirstSheetRows, writeSingleSheet } from '../xlsx'
import type { OutputFile } from './files'

// Packer SEUR (src/apps/seur_packer.js): junta las etiquetas SEUR de varias plataformas en un solo fichero,
// ordenado por SKU. Es el paso "un fichero de etiquetas por transportista" del flujo unificado.

/** Columnas del fichero, en este orden (las de las etiquetas SEUR de Shein y Mirakl). */
export const SEUR_PACKER_COLUMNS = [
  'Número del pedido',
  'Bultos',
  'SKU del vendedor',
  'Código Postal',
  'País',
  'Provincia',
  'Ciudad',
  'Dirección',
  'Nombre de usuario completo',
  'Número de Teléfono',
  'Correo electrónico de usuario',
] as const

const SKU = 'SKU del vendedor'

/**
 * Datos de un fichero de etiquetas (cabecera + filas) como filas {columna: texto}, igual que si se exportara y se
 * volviera a cargar en el Packer de la app actual (que lee todo como texto).
 */
export function labelsToRows(data: AoA): Row[] {
  return readFirstSheetRows(writeSingleSheet(data))
}

/**
 * Filas de etiquetas (de uno o varios ficheros, en el orden en que se cargan) → fichero combinado: cabecera y
 * filas ordenadas por SKU (las del mismo SKU, en el orden de carga). Lo que falta sale como "?", como en la app actual.
 */
export function packSeurLabels(rows: Row[]): AoA {
  return [[...SEUR_PACKER_COLUMNS], ...sortSeurLabels(rows).map((row) => SEUR_PACKER_COLUMNS.map((c) => row[c] ?? '?'))]
}

/** Las filas en el orden del fichero: por SKU y, con el mismo SKU, en el orden de carga. */
export function sortSeurLabels<T extends Row>(rows: T[]): T[] {
  return [...rows].sort((a, b) => String(a[SKU] ?? '?').localeCompare(String(b[SKU] ?? '?')))
}

/** Si unas filas leídas de un xlsx son de un fichero de etiquetas SEUR (por sus columnas). */
export function isSeurLabelsFile(rows: Row[]): boolean {
  const keys = new Set(rows.flatMap((r) => Object.keys(r)))
  return ['Número del pedido', 'Bultos', SKU, 'Código Postal'].every((k) => keys.has(k))
}

export function packerFile(data: AoA, today: Date): OutputFile {
  return { filename: `ETIQUETAS_SEUR_TODOS_${formatFileDate(today)}.xlsx`, bytes: writeSingleSheet(data) }
}
