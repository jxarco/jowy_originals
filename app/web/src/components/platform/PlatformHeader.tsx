import { getPlatform, type PlatformConfig } from '@jowy/shared'
import { FileSpreadsheet, X } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { FILE_GROUP_LABELS, type FileGroup, type PlatformStore } from '@/lib/workspace'

// Cabecera de plataforma: a la izquierda título, transportista, países y nº de pedidos;
// a la derecha, los ficheros cargados por grupo (se pueden desmarcar o quitar).

export function PlatformHeader({
  config,
  store,
  orderCount,
}: {
  config: PlatformConfig
  store: PlatformStore
  orderCount: number | null
}) {
  const platform = getPlatform(config.id)
  const { files } = store.state
  const groups = (Object.keys(FILE_GROUP_LABELS) as FileGroup[]).filter((g) => files[g].length > 0)

  const meta = (
    <div className="flex flex-wrap items-center gap-2">
      {platform.carrier && <Badge variant="secondary">{platform.carrier}</Badge>}
      {platform.countries.map((c) => (
        <Badge key={c} variant="outline">
          {c}
        </Badge>
      ))}
      <span className="text-sm text-muted-foreground">
        {orderCount === null
          ? 'Sin pedidos cargados'
          : `${orderCount} pedido${orderCount === 1 ? '' : 's'} cargado${orderCount === 1 ? '' : 's'}`}
      </span>
    </div>
  )

  const right =
    groups.length > 0 ? (
      <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
        {groups.map((g) => (
          <div key={g} className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">{FILE_GROUP_LABELS[g]}</p>
            {files[g].map((f) => (
              <div key={f.name} className="group flex items-center gap-2 text-sm">
                <Checkbox
                  checked={f.enabled}
                  onCheckedChange={() => store.toggleFile(g, f.name)}
                  aria-label={`Usar ${f.name}`}
                />
                <FileSpreadsheet className="size-3.5 shrink-0 text-muted-foreground" />
                <span className={f.enabled ? 'truncate' : 'truncate text-muted-foreground line-through'} title={f.name}>
                  {f.name}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">{f.rows.length} filas</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="ml-auto size-6 shrink-0"
                  aria-label={`Quitar ${f.name}`}
                  title="Quitar"
                  onClick={() => store.removeFile(g, f.name)}
                >
                  <X className="size-3.5" />
                </Button>
              </div>
            ))}
          </div>
        ))}
      </div>
    ) : null

  return <PageHeader title={platform.title} meta={meta} right={right} />
}
