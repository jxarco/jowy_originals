import {
  type ColumnDef,
  type ColumnFiltersState,
  type FilterFn,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getSortedRowModel,
  type RowSelectionState,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from '@tanstack/react-table'
import { X } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { DataTableColumnHeader } from './column-header'
import { DataTableFacetedFilter } from './faceted-filter'
import { DataTableViewOptions } from './view-options'

// Tabla de datos con las mismas opciones que LX.Table de la app actual, para portar cada pantalla casi 1:1:
//   filter        → buscador de texto sobre una columna
//   facets        → filtros por valores (customFilters)
//   hiddenColumns → columnas ocultas al empezar
//   selectable    → casillas por fila
//   centered      → alineación centrada (todas o algunas columnas)
//   copyColumns   → "Copiar columna" en el menú de la cabecera (columnActions)
// Ordenar y filtrar solo cambia lo que se ve: los ficheros exportados salen siempre de los datos originales.

type Row = unknown[]

export interface DataTableProps {
  header: string[]
  rows: Row[]
  /** Columna sobre la que busca el campo de texto. */
  filter?: string
  /** Columnas con filtro por valores. Sin `options`, se sacan de los datos. */
  facets?: { column: string; options?: string[] }[]
  hiddenColumns?: string[]
  selectable?: boolean
  centered?: boolean | string[]
  copyColumns?: boolean
  empty?: string
  /** Pinta una celda a medida (badges, imágenes…). Si devuelve undefined, va el texto. Filtrar y ordenar usan el valor. */
  cell?: (title: string, value: unknown, row: Row) => ReactNode | undefined
  /** Botones al final de cada fila. */
  rowActions?: (row: Row) => ReactNode
  /** Filas seleccionadas (con `selectable`). */
  onSelectionChange?: (rows: Row[]) => void
  /** Al cambiar este número se quita la selección (p. ej. después de marcar los seleccionados). */
  clearSelection?: number
}

const text = (v: unknown) => (v == null ? '' : String(v))

const includesText: FilterFn<Row> = (row, columnId, value: string) =>
  text(row.getValue(columnId)).toLowerCase().includes(String(value).toLowerCase())

const inValues: FilterFn<Row> = (row, columnId, values: string[]) => values.includes(text(row.getValue(columnId)))

export function DataTable({
  header,
  rows,
  filter,
  facets = [],
  hiddenColumns = [],
  selectable = false,
  centered = false,
  copyColumns = false,
  empty = 'Sin datos.',
  cell: renderCell,
  rowActions,
  onSelectionChange,
  clearSelection,
}: DataTableProps) {
  const [sorting, setSorting] = useState<SortingState>([])
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({})
  useEffect(() => {
    if (clearSelection) setRowSelection({})
  }, [clearSelection])
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>(() =>
    Object.fromEntries(header.flatMap((h, i) => (hiddenColumns.includes(h) ? [[`c${i}`, false]] : []))),
  )

  // Ids por posición: hay cabeceras repetidas (p. ej. "Cliente" o "IVA" en el ALB)
  const idOf = (title: string) => {
    const i = header.indexOf(title)
    return i < 0 ? undefined : `c${i}`
  }
  const isCentered = (title: string) => centered === true || (Array.isArray(centered) && centered.includes(title))
  // La tabla se crea después de las columnas: el botón de copiar la lee por referencia al hacer clic
  const tableRef = useRef<ReturnType<typeof useReactTable<Row>> | null>(null)

  // Claves estables para no recrear las columnas en cada render
  const facetKey = facets.map((f) => f.column).join('|')
  const centeredKey = Array.isArray(centered) ? centered.join('|') : String(centered)

  const columns = useMemo<ColumnDef<Row>[]>(() => {
    const facetColumns = facetKey.split('|')
    const centeredAll = centeredKey === 'true'
    const centeredList = centeredKey.split('|')
    const centerHeader = (title: string) => centeredAll || centeredList.includes(title)

    const copy = (id: string, title: string) => async () => {
      const values = (tableRef.current?.getFilteredRowModel().rows ?? []).map((r) => text(r.getValue(id)))
      try {
        await navigator.clipboard.writeText(values.join('\n'))
        toast.success(`Columna "${title}" copiada al portapapeles.`)
      } catch {
        toast.error('No se pudo copiar la columna.')
      }
    }

    const dataColumns: ColumnDef<Row>[] = header.map((title, i) => ({
      id: `c${i}`,
      accessorFn: (row) => row[i],
      meta: { title },
      filterFn: facetColumns.includes(title) ? inValues : includesText,
      sortingFn: 'alphanumeric',
      // Columna sin título (p. ej. una estrella de favorito): sin cabecera, sin ordenar y siempre visible
      enableSorting: title !== '',
      enableHiding: title !== '',
      header: ({ column }) => title === '' ? null : (
        <DataTableColumnHeader
          column={column}
          title={title}
          onCopy={copyColumns ? copy(`c${i}`, title) : undefined}
          className={cn(centerHeader(title) && 'justify-center')}
        />
      ),
      cell: ({ getValue }) => text(getValue()),
    }))

    if (!selectable) return dataColumns
    return [
      {
        id: '_select',
        enableSorting: false,
        enableHiding: false,
        header: ({ table }) => (
          <Checkbox
            aria-label="Seleccionar todo"
            checked={table.getIsAllPageRowsSelected()}
            indeterminate={table.getIsSomePageRowsSelected() && !table.getIsAllPageRowsSelected()}
            onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
          />
        ),
        cell: ({ row }) => (
          <Checkbox aria-label="Seleccionar fila" checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(!!v)} />
        ),
      },
      ...dataColumns,
    ]
  }, [header, selectable, copyColumns, centeredKey, facetKey])

  const table = useReactTable({
    data: rows,
    columns,
    state: { sorting, columnFilters, rowSelection, columnVisibility },
    enableRowSelection: selectable,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onRowSelectionChange: setRowSelection,
    onColumnVisibilityChange: setColumnVisibility,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  })
  tableRef.current = table

  const onSelection = useRef(onSelectionChange)
  onSelection.current = onSelectionChange
  useEffect(() => {
    onSelection.current?.(
      Object.keys(rowSelection)
        .filter((k) => rowSelection[k])
        .map((k) => rows[Number(k)])
        .filter((r): r is Row => r !== undefined),
    )
  }, [rowSelection, rows])

  const filterId = filter ? idOf(filter) : undefined
  const filterColumn = filterId ? table.getColumn(filterId) : undefined
  const isFiltered = columnFilters.length > 0
  const visibleRows = table.getRowModel().rows
  const selectedCount = table.getFilteredSelectedRowModel().rows.length

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {filterColumn && (
          <Input
            placeholder={`Filtrar ${filter}…`}
            value={(filterColumn.getFilterValue() as string) ?? ''}
            onChange={(e) => filterColumn.setFilterValue(e.target.value || undefined)}
            className="h-8 w-56"
          />
        )}
        {facets.map((f) => {
          const id = idOf(f.column)
          const column = id ? table.getColumn(id) : undefined
          if (!column) return null
          const options = f.options ?? [...new Set(rows.map((r) => text(r[header.indexOf(f.column)])))].sort()
          return <DataTableFacetedFilter key={f.column} column={column} title={f.column} options={options} />
        })}
        {isFiltered && (
          <Button variant="ghost" size="sm" className="h-8" onClick={() => table.resetColumnFilters()}>
            Quitar filtros <X />
          </Button>
        )}
        <DataTableViewOptions table={table} />
      </div>

      <div className="rounded-lg border">
        <div className="max-h-[65vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-background shadow-[inset_0_-1px_0] shadow-border">
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id} className="hover:bg-transparent">
                  {hg.headers.map((h) => (
                    <TableHead key={h.id} className={cn('whitespace-nowrap', h.column.id === '_select' && 'w-10')}>
                      {h.isPlaceholder ? null : flexRender(h.column.columnDef.header, h.getContext())}
                    </TableHead>
                  ))}
                  {rowActions && <TableHead className="w-0" />}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {visibleRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={table.getVisibleLeafColumns().length + (rowActions ? 1 : 0)} className="h-24 text-center text-muted-foreground">
                    {rows.length === 0 ? empty : 'Ninguna fila coincide con los filtros.'}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((row) => (
                  <TableRow key={row.id} data-state={row.getIsSelected() ? 'selected' : undefined}>
                    {row.getVisibleCells().map((cell) => {
                      const title = (cell.column.columnDef.meta as { title?: string } | undefined)?.title
                      const value = text(cell.getValue())
                      return (
                        <TableCell
                          key={cell.id}
                          className={cn('max-w-[20rem] truncate', title && isCentered(title) && 'text-center')}
                          title={value}
                        >
                          {(title !== undefined ? renderCell?.(title, cell.getValue(), row.original) : undefined) ??
                            flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      )
                    })}
                    {rowActions && (
                      <TableCell className="w-0 py-1 whitespace-nowrap">
                        <div className="flex justify-end gap-1">{rowActions(row.original)}</div>
                      </TableCell>
                    )}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <div className="flex gap-3 border-t px-3 py-2 text-xs text-muted-foreground">
          <span>
            {visibleRows.length === rows.length ? `${rows.length} filas` : `${visibleRows.length} de ${rows.length} filas`}
          </span>
          {selectable && selectedCount > 0 && <span>{selectedCount} seleccionadas</span>}
        </div>
      </div>
    </div>
  )
}
