import type { PreparedRows } from './prepare'
import type { ColumnDef } from './types'

// Tabla para mostrar (getOrdersListTable): cabeceras y filas a partir de definiciones de columna.

export interface TableData {
  header: string[]
  rows: unknown[][]
}

export function buildTable(prepared: PreparedRows, columns: ColumnDef[]): TableData {
  return {
    header: columns.map((c) => c[1] ?? c[0]),
    rows: prepared.rows.map((row) =>
      columns.map(([source, , fn]) => {
        if (source.includes('+')) {
          const [a, b] = source.split('+') as [string, string]
          return `${row[a]}${row[b] ? ` ${row[b]}` : ''}`
        }
        const value = row[source] ?? '?'
        return fn ? fn(value, row, prepared.ctx) : value
      }),
    ),
  }
}
