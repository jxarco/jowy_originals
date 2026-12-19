import { getPlatform, type PlatformConfig } from '@jowy/shared'
import { FileSpreadsheet, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { LoadedFiles, PlatformState } from '@/lib/workspace'

// Debajo del título: transportista, países, cuántos pedidos hay cargados y qué ficheros se están usando.

type Group = 'orders' | 'tracking' | 'albaran'
const LABELS: Record<Group, string> = { orders: 'Pedidos', tracking: 'Seguimiento', albaran: 'IVA/Albarán' }

export function PlatformHeader({
  config,
  state,
  orderCount,
  onRemove,
}: {
  config: PlatformConfig
  state: PlatformState
  orderCount: number | null
  onRemove: (group: Group) => void
}) {
  const platform = getPlatform(config.id)
  const groups = (['orders', 'tracking', 'albaran'] as const).filter((g) => state[g]) as Group[]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {platform.carrier && <Badge variant="secondary">{platform.carrier}</Badge>}
        {platform.countries.map((c) => (
          <Badge key={c} variant="outline">
            {c}
          </Badge>
        ))}
        <span className="text-sm text-muted-foreground">
          {orderCount === null ? 'Sin pedidos cargados' : `${orderCount} pedido${orderCount === 1 ? '' : 's'} cargado${orderCount === 1 ? '' : 's'}`}
        </span>
      </div>

      {groups.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => {
            const files = state[g] as LoadedFiles
            return (
              <div key={g} className="flex items-center gap-2 rounded-md border bg-muted/30 py-1 pr-1 pl-2 text-xs">
                <FileSpreadsheet className="size-3.5 text-muted-foreground" />
                <span className="text-muted-foreground">{LABELS[g]}:</span>
                <span className="font-medium">{files.names.join(', ')}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-5"
                  aria-label={`Quitar ${LABELS[g]}`}
                  title={`Quitar ${LABELS[g]}`}
                  onClick={() => onRemove(g)}
                >
                  <X className="size-3" />
                </Button>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
