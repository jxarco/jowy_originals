import type { AoA, Row } from '../xlsx'
import type { PreparedRows } from './prepare'
import type { ColumnDef, PlatformConfig } from './types'

// Fichero de etiquetas del transportista (BaseApp.getSEURLabelsData).
// La última columna de la definición es la cantidad: se usa para agrupar y no sale en el fichero.

export interface MissingField {
  rowIndex: number
  column: string
  order: unknown
}

export type LabelsResult = { ok: true; data: AoA } | { ok: false; missing: MissingField[] } | { ok: false; error: string }

export interface LabelsOptions {
  /** Exportar aunque falten datos (botón "Ignorar"). */
  ignoreErrors?: boolean
  /** Añadir el SKU delante del nº de pedido (por defecto, lo que diga la plataforma). */
  addSkuInOrderNumber?: boolean
}

function evalColumn(col: ColumnDef, row: Row, prepared: PreparedRows) {
  const [source, , fn] = col
  return fn ? fn(row[source], row, prepared.ctx) : row[source]
}

/** Filas que entran en las etiquetas, con su posición en prepared.rows. */
function labelRows(prepared: PreparedRows, config: PlatformConfig): { row: Row; rowIndex: number }[] {
  const include = config.labels?.include
  return prepared.rows.map((row, rowIndex) => ({ row, rowIndex })).filter(({ row }) => !include || include(row))
}

/** Campos vacíos que impiden generar las etiquetas (el diálogo "❌ Solucionar errores"). */
export function findMissingLabelFields(prepared: PreparedRows, config: PlatformConfig): MissingField[] {
  const columns = config.labels?.columns ?? []
  const missing: MissingField[] = []
  labelRows(prepared, config).forEach(({ row, rowIndex }) => {
    for (const col of columns) {
      const source = col[0]
      if (source.includes('+')) {
        const first = source.split('+')[0]!
        if (!row[first]) missing.push({ rowIndex, column: first, order: row[config.columns.order] })
      } else if (evalColumn(col, row, prepared) === undefined) {
        missing.push({ rowIndex, column: source, order: row[config.columns.order] })
      }
    }
  })
  return missing
}

export function buildLabels(prepared: PreparedRows, config: PlatformConfig, options: LabelsOptions = {}): LabelsResult {
  const columns = config.labels?.columns
  if (!columns) return { ok: false, error: 'Esta plataforma no genera etiquetas.' }
  const ignoreErrors = options.ignoreErrors ?? false
  const orderCol = config.columns.order

  if (!ignoreErrors) {
    const missing = findMissingLabelFields(prepared, config)
    if (missing.length) return { ok: false, missing }
  }

  const rows = labelRows(prepared, config).map((r) => r.row)
  if (!rows.length) return { ok: false, error: 'No existen datos.' }

  let header: string[] = columns.map((c) => c[1] ?? c[0])
  const orderIndexes = new Map<unknown, number[]>()

  let out: (any[] | undefined)[] = rows.map((row, index) => {
    const line: any[] = []
    for (const col of columns) {
      const source = col[0]
      if (source === orderCol) {
        const order = row[source]
        orderIndexes.set(order, [...(orderIndexes.get(order) ?? []), index])
      }
      if (source.includes('+')) {
        const [a, b] = source.split('+') as [string, string]
        line.push(`${row[a] ?? ''}${row[b] ? ` ${row[b]}` : ''}`)
      } else {
        line.push(evalColumn(col, row, prepared))
      }
    }
    return line
  })

  // Pedidos con varias líneas: una sola etiqueta "SKU1 x 2 + SKU2", 1 bulto y 1 unidad
  const skuIdx = header.indexOf('SKU del vendedor')
  for (const indexes of orderIndexes.values()) {
    if (indexes.length < 2) continue
    const [first, ...rest] = indexes
    const finalRow = out[first!]!
    const finalQuantity = finalRow.at(-1)
    const trail = rest.reduce((acc, i) => {
      const q = out[i]!.at(-1)
      return acc + ` + ${out[i]![skuIdx]}${q > 1 ? ` x ${q}` : ''}`
    }, finalQuantity > 1 ? ` x ${finalQuantity}` : '')
    for (const i of rest) out[i] = undefined
    finalRow[skuIdx] += trail
    finalRow[1] = 1
    finalRow[finalRow.length - 1] = 1
  }

  // Fuera la columna temporal de cantidad (añadiendo " x N" al SKU si hay más de una)
  header = header.slice(0, -1)
  let data = out
    .filter((r): r is any[] => r !== undefined)
    .map((r) => {
      const q = r.at(-1)
      if (q > 1) r[skuIdx] += ` x ${q}`
      return r.slice(0, -1)
    })

  if (options.addSkuInOrderNumber ?? config.labels?.addSkuInOrderNumber ?? true) {
    data = data.map((r) => {
      const sku = String(r[skuIdx]).replaceAll('+', '-').replaceAll(' ', '')
      r[0] = `${sku}-${r[0]}`
      return r
    })
  }

  return { ok: true, data: [header, ...data] }
}
