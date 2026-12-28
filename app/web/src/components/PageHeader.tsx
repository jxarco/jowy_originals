import { CircleHelp } from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { helpLinkForPath } from '@/manual'

/**
 * Cabecera de página: título grande y debajo el contexto; a la derecha, lo que la página quiera (p. ej. ficheros).
 * `center` (p. ej. pestañas) y `actions` (botones): con sitio de sobra, `center` va en medio de la cabecera y
 * `actions` debajo a la derecha; con poco, los dos van en una fila debajo. Se mide por el ancho del contenido
 * (container query), no de la ventana, porque el panel derecho y el menú lo cambian.
 */
export function PageHeader({
  title,
  icon: Icon,
  titleExtra,
  meta,
  right,
  center,
  actions,
  stacked = false,
}: {
  title: string
  /** Icono delante del título (el de la herramienta o la marca). */
  icon?: ComponentType<{ className?: string }>
  /** Junto al título (p. ej. los países). */
  titleExtra?: ReactNode
  meta?: ReactNode
  right?: ReactNode
  center?: ReactNode
  actions?: ReactNode
  /** Con sitio de sobra, `center` encima de `actions` a la derecha, en vez de en medio (solo sin `right`). */
  stacked?: boolean
}) {
  // Botón de ayuda: abre la guía del manual de esta herramienta, si la tiene
  const help = helpLinkForPath(useLocation().pathname)
  const guide = help?.guide
  // Sin pestañas ni botones no hace falta la columna central: `right` se queda con el sitio que necesite
  const three = Boolean(center || actions) && !stacked
  return (
    <div className="@container">
      <div className={cn('grid gap-4 @2xl:grid-cols-[1fr_auto]', three && '@5xl:grid-cols-[1fr_auto_1fr]')}>
        <div className={cn('min-w-0 space-y-2 @2xl:col-start-1 @2xl:row-start-1', three && '@5xl:row-span-2')}>
          <div className="flex items-center gap-3">
            {Icon && <Icon className="size-7 shrink-0" />}
            <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
            {titleExtra}
            {guide && (
              <Button
                variant="ghost"
                size="icon-sm"
                nativeButton={false}
                render={<Link to={help!.to} />}
                title={`Manual: ${guide.title}`}
                aria-label={`Manual: ${guide.title}`}
              >
                <CircleHelp className="text-muted-foreground" />
              </Button>
            )}
          </div>
          {meta}
        </div>
        {right && (
          <div className={cn('min-w-0 @2xl:col-start-2 @2xl:row-start-1 @2xl:justify-self-end', three && '@5xl:col-start-3')}>
            {right}
          </div>
        )}
        {/* Fila de pestañas + botones; con sitio de sobra se deshace (contents) y cada uno va a su celda */}
        {(center || actions) && (
          <div
            className={cn(
              'flex flex-wrap items-center gap-2 @2xl:col-span-2',
              stacked
                ? '@5xl:col-span-1 @5xl:col-start-2 @5xl:row-start-1 @5xl:flex-col @5xl:flex-nowrap @5xl:items-end'
                : '@5xl:contents',
            )}
          >
            {center && <div className={cn('min-w-0', !stacked && '@5xl:col-start-2 @5xl:row-start-1 @5xl:self-center')}>{center}</div>}
            {actions && (
              <div className="ml-auto min-w-0 @5xl:col-span-2 @5xl:col-start-2 @5xl:row-start-2 @5xl:justify-self-end">
                {actions}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
