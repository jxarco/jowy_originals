import { countryCode, GOLDEN_VERIFIED, getPlatform, type PlatformConfig } from '@jowy/shared'
import { TriangleAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { FilesManager } from '@/components/FilesManager'
import { PageHeader } from '@/components/PageHeader'
import { findTool } from '@/lib/tools'
import { Badge } from '@/components/ui/badge'
import { HistoryDot } from './HistoryDot'
import type { PlatformStore } from '@/lib/workspace'

// Cabecera de plataforma: a la izquierda título con los países (ES, PT...) y debajo transportista y nº de pedidos; a la derecha, los
// ficheros cargados (FilesManager).

export function PlatformHeader({
  config,
  store,
  orderCount,
  center,
  actions,
  addButton,
}: {
  config: PlatformConfig
  store: PlatformStore
  orderCount: number | null
  /** Pestañas y botones de la plataforma (ver PageHeader). */
  center?: ReactNode
  actions?: ReactNode
  /** Botón pequeño de añadir ficheros, junto a la carpeta. */
  addButton?: ReactNode
}) {
  const platform = getPlatform(config.id)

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

  return (
    <PageHeader
      title={platform.title}
      icon={findTool(`/plataformas/${config.id}`)?.icon}
      titleExtra={
        <div className="flex flex-wrap items-center gap-1.5">
          {config.history && <HistoryDot channel={config.id} />}
          {platform.countries.map((c) => (
            <Badge key={c} variant="outline" title={c}>
              {countryCode(c)}
            </Badge>
          ))}
          {!GOLDEN_VERIFIED.includes(config.id) && (
            <Badge
              variant="outline"
              className="border-amber-500/50 text-amber-600 dark:text-amber-400"
              title="Portada igual que en la app actual, pero sin comprobar todavía con exports reales. Revisa los ficheros antes de subirlos."
            >
              <TriangleAlert />
              Sin probar con exports reales
            </Badge>
          )}
        </div>
      }
      meta={meta}
      right={<FilesManager store={store} addButton={addButton} />}
      center={center}
      actions={actions}
    />
  )
}
