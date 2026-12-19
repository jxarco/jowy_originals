import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

/** Tabla simple de solo lectura. (Filtros, ordenación y selección llegarán con TanStack Table.) */
export function DataTable({ header, rows, empty = 'Sin datos.' }: { header: string[]; rows: unknown[][]; empty?: string }) {
  return (
    <div className="rounded-lg border">
      <div className="max-h-[65vh] overflow-auto">
        <Table>
          <TableHeader className="sticky top-0 z-10 bg-background">
            <TableRow>
              {header.map((h, i) => (
                <TableHead key={i} className="whitespace-nowrap">
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={header.length} className="h-24 text-center text-muted-foreground">
                  {empty}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row, r) => (
                <TableRow key={r}>
                  {row.map((cell, c) => (
                    <TableCell key={c} className="max-w-[18rem] truncate" title={cell == null ? '' : String(cell)}>
                      {cell == null ? '' : String(cell)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      <div className="border-t px-3 py-2 text-xs text-muted-foreground">{rows.length} filas</div>
    </div>
  )
}
