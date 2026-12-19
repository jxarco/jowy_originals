import { countryCode, getPlatform, type PlatformConfig } from '@jowy/shared'
import { FileSpreadsheet, FolderOpen, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { SidePanelContent, useSidePanel } from '@/lib/side-panel'
import { FILE_GROUP_LABELS, type FileGroup, type PlatformStore } from '@/lib/workspace'

// Cabecera de plataforma: a la izquierda título con los países (ES, PT...) y debajo transportista y nº de pedidos; a la derecha, un resumen
// de los ficheros por grupo (solo cuenta los marcados) y la carpeta que abre el panel con la lista completa.

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('es-ES')} ${n === 1 ? one : many}`

export function PlatformHeader({
  config,
  store,
  orderCount,
  center,
  actions,
}: {
  config: PlatformConfig
  store: PlatformStore
  orderCount: number | null
  /** Pestañas y botones de la plataforma (ver PageHeader). */
  center?: ReactNode
  actions?: ReactNode
}) {
  const platform = getPlatform(config.id)
  const panel = useSidePanel()
  const { files } = store.state
  const groups = (Object.keys(FILE_GROUP_LABELS) as FileGroup[]).filter((g) => files[g].length > 0)

  const meta = (
    <div className="flex flex-wrap items-center gap-2">
      {platform.carrier && <Badge variant="secondary">{platform.carrier}</Badge>}
      <span className="text-sm text-muted-foreground">
        {orderCount === null
          ? 'Sin pedidos cargados'
          : `${orderCount} pedido${orderCount === 1 ? '' : 's'} cargado${orderCount === 1 ? '' : 's'}`}
      </span>
    </div>
  )

  const right =
    groups.length > 0 ? (
      <div className="flex items-center justify-end gap-3">
        <div className="space-y-0.5 text-right text-sm">
          {groups.map((g) => {
            const used = files[g].filter((f) => f.enabled)
            const rows = used.reduce((n, f) => n + f.rows.length, 0)
            return (
              <p key={g} className="whitespace-nowrap">
                <span className="font-medium">{FILE_GROUP_LABELS[g]}</span>
                <span className="text-muted-foreground">
                  {' · '}
                  {plural(used.length, 'archivo', 'archivos')}
                  {used.length < files[g].length && ` de ${files[g].length}`}
                  {' · '}
                  {plural(rows, 'fila', 'filas')}
                </span>
              </p>
            )
          })}
        </div>
        <Button
          variant={panel.open ? 'secondary' : 'outline'}
          size="icon"
          aria-label="Ver ficheros"
          aria-pressed={panel.open}
          title="Ver ficheros"
          onClick={() => panel.setOpen(!panel.open)}
        >
          <FolderOpen />
        </Button>
      </div>
    ) : null

  return (
    <>
      <PageHeader
        title={platform.title}
        titleExtra={
          <div className="flex flex-wrap gap-1.5">
            {platform.countries.map((c) => (
              <Badge key={c} variant="outline" title={c}>
                {countryCode(c)}
              </Badge>
            ))}
          </div>
        }
        meta={meta}
        right={right}
        center={center}
        actions={actions}
      />
      <SidePanelContent>
        <FilesPanel store={store} onClose={() => panel.setOpen(false)} />
      </SidePanelContent>
    </>
  )
}

/** Lista completa de ficheros cargados, por grupo: se pueden desmarcar (no se usan) o quitar. */
function FilesPanel({ store, onClose }: { store: PlatformStore; onClose: () => void }) {
  const { files } = store.state
  const groups = (Object.keys(FILE_GROUP_LABELS) as FileGroup[]).filter((g) => files[g].length > 0)

  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <FolderOpen className="size-4 text-muted-foreground" />
        <p className="text-sm font-medium">Ficheros</p>
        <Button variant="ghost" size="icon" className="ml-auto size-7" aria-label="Cerrar" title="Cerrar" onClick={onClose}>
          <X />
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
        {groups.length === 0 && <p className="px-1 text-sm text-muted-foreground">No hay ficheros cargados.</p>}
        {groups.map((g) => (
          <div key={g} className="space-y-1">
            <p className="px-1 text-xs font-medium text-muted-foreground">
              {FILE_GROUP_LABELS[g]} ({files[g].length})
            </p>
            {files[g].map((f) => (
              <div key={f.name} className="flex items-center gap-2 rounded-md px-1 py-0.5 text-sm hover:bg-muted/50">
                <Checkbox
                  checked={f.enabled}
                  onCheckedChange={() => store.toggleFile(g, f.name)}
                  aria-label={`Usar ${f.name}`}
                />
                <FileSpreadsheet className="size-3.5 shrink-0 text-muted-foreground" />
                <span
                  className={f.enabled ? 'min-w-0 truncate' : 'min-w-0 truncate text-muted-foreground line-through'}
                  title={f.name}
                >
                  {f.name}
                </span>
                <span className="ml-auto shrink-0 text-xs text-muted-foreground">{f.rows.length}</span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-6 shrink-0"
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
    </>
  )
}
