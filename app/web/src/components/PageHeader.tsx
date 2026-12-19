import type { ReactNode } from 'react'

/** Cabecera de página: título grande y debajo el contexto; a la derecha, lo que la página quiera (p. ej. ficheros). */
export function PageHeader({ title, meta, right }: { title: string; meta?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
      <div className="min-w-0 flex-1 space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {meta}
      </div>
      {right && <div className="min-w-0 md:w-[min(32rem,50%)] md:shrink-0">{right}</div>}
    </div>
  )
}
