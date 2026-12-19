import type { Column } from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronsUpDown, Copy, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

/** Cabecera con menú: ordenar Asc/Desc, ocultar y (opcional) copiar la columna. */
export function DataTableColumnHeader<TData>({
  column,
  title,
  onCopy,
  className,
}: {
  column: Column<TData, unknown>
  title: string
  onCopy?: () => void
  className?: string
}) {
  if (!column.getCanSort() && !column.getCanHide() && !onCopy) {
    return <div className={className}>{title}</div>
  }

  const sorted = column.getIsSorted()

  return (
    <div className={cn('flex items-center', className)}>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="sm" className="-ml-2 h-8 gap-1 px-2 data-[popup-open]:bg-accent">
              <span>{title}</span>
              {sorted === 'desc' ? (
                <ArrowDown className="size-3.5" />
              ) : sorted === 'asc' ? (
                <ArrowUp className="size-3.5" />
              ) : (
                <ChevronsUpDown className="size-3.5 text-muted-foreground" />
              )}
            </Button>
          }
        />
        <DropdownMenuContent align="start">
          {column.getCanSort() && (
            <>
              <DropdownMenuItem onClick={() => column.toggleSorting(false)}>
                <ArrowUp /> Asc
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => column.toggleSorting(true)}>
                <ArrowDown /> Desc
              </DropdownMenuItem>
              {sorted && <DropdownMenuItem onClick={() => column.clearSorting()}>Sin ordenar</DropdownMenuItem>}
            </>
          )}
          {onCopy && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onCopy}>
                <Copy /> Copiar columna
              </DropdownMenuItem>
            </>
          )}
          {column.getCanHide() && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => column.toggleVisibility(false)}>
                <EyeOff /> Ocultar
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
