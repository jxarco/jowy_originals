import { Link } from 'react-router-dom'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { checkHistory, type Connection, useHistoryStatus } from '@/lib/history'
import { cn } from '@/lib/utils'

// Punto junto al título de las plataformas conectadas al historial (README §20): verde = conectado, rojo = sin
// conexión (lo pendiente se guarda en el navegador), gris = comprobando. Al pulsarlo se vuelve a comprobar.

const LOOK: Record<Connection, { dot: string; title: string }> = {
  checking: { dot: 'bg-muted-foreground/50', title: 'Comprobando la conexión con el historial…' },
  connected: { dot: 'bg-emerald-500', title: 'Conectado al historial' },
  offline: { dot: 'bg-red-500', title: 'Sin conexión con el historial' },
  'no-session': { dot: 'bg-red-500', title: 'Sin sesión: vuelve a entrar' },
}

const time = (ms: number) => new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

/** `channel`: canal del enlace "Ver historial" (filtrado); `link: false` lo quita (en la propia página del historial). */
export function HistoryDot({ channel, link = true }: { channel?: string; link?: boolean } = {}) {
  const { connection, pending, last } = useHistoryStatus()
  const look = LOOK[connection]

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={look.title}
            onClick={() => void checkHistory()}
            className="flex size-5 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        }
      >
        <span className="relative flex size-2.5">
          {connection === 'connected' && pending === 0 && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-40 [animation-iteration-count:2]" />
          )}
          <span className={cn('relative inline-flex size-2.5 rounded-full', look.dot)} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="start">
        <div className="flex max-w-64 flex-col gap-1 py-0.5">
          <p className="font-medium">{look.title}</p>
          {connection === 'connected' && <p>Los pedidos se guardan solos al cargarlos y al exportar etiquetas.</p>}
          {connection !== 'connected' && connection !== 'checking' && (
            <p>Todo funciona igual: lo que haya que guardar se queda en este navegador y se manda solo cuando vuelva.</p>
          )}
          {pending > 0 && (
            <p className="font-medium">
              {pending} lote{pending === 1 ? '' : 's'} pendiente{pending === 1 ? '' : 's'} de guardar.
            </p>
          )}
          {last && (
            <p className="opacity-80">
              {last.duplicate
                ? `${last.label}: ya estaba guardado (${dateTime(last.duplicate.at)}, ${last.duplicate.by}).`
                : `Último guardado ${time(last.at)} · ${last.label}: ${last.total} línea${last.total === 1 ? '' : 's'} (${last.new} nueva${last.new === 1 ? '' : 's'}).`}
            </p>
          )}
          <p className="opacity-60">Pulsa el punto para volver a comprobar.</p>
          {link && (
            <Link to={channel ? `/historial?canal=${channel}` : '/historial'} className="font-medium underline underline-offset-2">
              Ver historial y deshacer
            </Link>
          )}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
