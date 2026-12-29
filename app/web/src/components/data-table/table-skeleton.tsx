import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

/** Lo que se ve mientras llega una DataTable: la misma caja, con las columnas que tendrá y filas en gris. */
export function TableSkeleton({
  header,
  label,
  rows = 8,
  filters = 0,
}: {
  /** Columnas visibles de la tabla que se espera. */
  header: string[]
  /** Qué se está esperando: "Cargando pedidos de Jowy…". */
  label: string
  rows?: number
  /** Controles que tendrá la fila de filtros. */
  filters?: number
}) {
  return (
    <div className="space-y-2">
      <div className="flex min-h-8 flex-wrap items-center gap-2">
        {Array.from({ length: filters }, (_, i) => (
          <Skeleton key={i} className={i === 0 ? 'h-8 w-56' : 'h-8 w-24'} />
        ))}
        <p role="status" className="text-sm text-muted-foreground">
          {label}
        </p>
      </div>
      <div className="overflow-hidden rounded-lg border" aria-hidden>
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {header.map((h) => (
                <TableHead key={h} className="whitespace-nowrap">
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: rows }, (_, r) => (
              <TableRow key={r} className="hover:bg-transparent">
                {header.map((h, c) => (
                  <TableCell key={h}>
                    {/* Anchos distintos para que parezcan datos y no una cuadrícula */}
                    <Skeleton className="my-1.5 h-4" style={{ width: `${50 + ((r * 3 + c * 5) % 5) * 10}%` }} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
