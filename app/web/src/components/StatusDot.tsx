import type { ReactNode } from 'react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

// Punto de estado junto al título: verde = conectado, rojo = sin conexión, gris = comprobando o sin servidor.
// Al pulsarlo se vuelve a comprobar. Lo usan el historial (HistoryDot, D1) y los datos maestros (DataDot, R2).

export type DotTone = 'ok' | 'error' | 'idle'

const TONE: Record<DotTone, string> = { ok: 'bg-emerald-500', error: 'bg-red-500', idle: 'bg-muted-foreground/50' }

export function StatusDot({
  tone,
  title,
  ping = tone === 'ok',
  onCheck,
  children,
}: {
  tone: DotTone
  title: string
  /** Onda al aparecer (por defecto, en verde). */
  ping?: boolean
  onCheck: () => void
  /** Detalle del tooltip, debajo del título. */
  children?: ReactNode
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={title}
            onClick={onCheck}
            className="flex size-5 cursor-pointer items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        }
      >
        <span className="relative flex size-2.5">
          {ping && (
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-40 [animation-iteration-count:2]" />
          )}
          <span className={cn('relative inline-flex size-2.5 rounded-full', TONE[tone])} />
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom" align="start">
        <div className="flex max-w-64 flex-col gap-1 py-0.5">
          <p className="font-medium">{title}</p>
          {children}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}
