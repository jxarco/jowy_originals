import { AREA_LABEL, type Issue } from '@jowy/shared'
import { CircleAlert, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Errores (impiden guardar) y avisos (no) de la comprobación de datos. */
export function IssuesList({ issues, max = 8, className }: { issues: readonly Issue[]; max?: number; className?: string }) {
  const [all, setAll] = useState(false)
  if (!issues.length) return null
  const sorted = [...issues].sort((a, b) => (a.level === b.level ? 0 : a.level === 'error' ? -1 : 1))
  const shown = all ? sorted : sorted.slice(0, max)
  return (
    <div className={cn('space-y-1', className)}>
      <ul className="space-y-1 text-sm">
        {shown.map((i, n) => (
          <li key={n} className="flex items-start gap-2">
            {i.level === 'error' ? (
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            ) : (
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            )}
            <span>
              <span className="text-muted-foreground">{AREA_LABEL[i.area]} · </span>
              <span className="font-medium">{i.key}</span>: {i.message}
            </span>
          </li>
        ))}
      </ul>
      {sorted.length > max && (
        <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setAll((a) => !a)}>
          {all ? 'Ver menos' : `Ver los ${sorted.length}`}
        </Button>
      )}
    </div>
  )
}
