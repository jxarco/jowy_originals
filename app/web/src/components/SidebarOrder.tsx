import { GripVertical } from 'lucide-react'
import { useRef, useState } from 'react'
import { sidebarOrder } from '@/lib/prefs'
import { orderedToolGroups } from '@/lib/tools'
import { cn } from '@/lib/utils'

/** Alto de cada fila más el hueco entre filas (h-10 + gap-1), para saber sobre cuál se está arrastrando. */
const STEP = 44

const move = (ids: string[], from: number, to: number) => {
  const next = [...ids]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/** Orden de las categorías del menú: se arrastran por el asa (o con las flechas) y el menú cambia al soltar. */
export function SidebarOrder() {
  const groups = orderedToolGroups(sidebarOrder.use())
  const ids = groups.map((g) => g.id)
  const [drag, setDrag] = useState<{ from: number; dy: number } | null>(null)
  const startY = useRef(0)

  const clamp = (i: number) => Math.max(0, Math.min(ids.length - 1, i))
  const target = (from: number, dy: number) => clamp(from + Math.round(dy / STEP))
  const to = drag ? target(drag.from, drag.dy) : -1

  /** Cuánto se aparta cada fila mientras se arrastra otra. */
  const offset = (i: number) => {
    if (!drag) return 0
    if (i === drag.from) return drag.dy
    if (i > drag.from && i <= to) return -STEP
    if (i < drag.from && i >= to) return STEP
    return 0
  }

  return (
    <ul className="flex flex-col gap-1">
      {groups.map((g, i) => (
        <li
          key={g.id}
          style={{ transform: `translateY(${offset(i)}px)` }}
          className={cn(
            'flex h-10 items-center gap-2 rounded-lg border bg-background px-2 text-sm',
            drag && i !== drag.from && 'transition-transform',
            drag?.from === i && 'relative z-10 shadow-md',
          )}
        >
          <button
            type="button"
            aria-label={`Mover ${g.label} (flechas arriba y abajo)`}
            className="cursor-grab touch-none rounded p-1 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              startY.current = e.clientY
              setDrag({ from: i, dy: 0 })
            }}
            onPointerMove={(e) => drag && setDrag({ ...drag, dy: e.clientY - startY.current })}
            onPointerUp={(e) => {
              if (!drag) return
              const end = target(drag.from, e.clientY - startY.current)
              setDrag(null)
              if (end !== drag.from) sidebarOrder.set(move(ids, drag.from, end))
            }}
            onPointerCancel={() => setDrag(null)}
            onKeyDown={(e) => {
              const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
              if (!step) return
              e.preventDefault()
              if (clamp(i + step) !== i) sidebarOrder.set(move(ids, i, i + step))
            }}
          >
            <GripVertical className="size-4" />
          </button>
          {g.label}
        </li>
      ))}
    </ul>
  )
}
