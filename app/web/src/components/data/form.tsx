import type { Issue } from '@jowy/shared'
import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

// Piezas comunes de los formularios de datos maestros.

export function FormField({
  label,
  hint,
  issues = [],
  field,
  className,
  children,
}: {
  label: string
  hint?: string
  /** Problemas de la comprobación; se muestran los de `field`. */
  issues?: readonly Issue[]
  field?: string
  className?: string
  children: ReactNode
}) {
  const mine = field ? issues.filter((i) => i.field === field) : []
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label>{label}</Label>
      {children}
      {mine.map((i, n) => (
        <p key={n} className={cn('text-xs', i.level === 'error' ? 'text-destructive' : 'text-amber-600 dark:text-amber-400')}>
          {i.message}
        </p>
      ))}
      {!mine.length && hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
