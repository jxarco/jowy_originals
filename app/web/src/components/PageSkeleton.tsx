import { Skeleton } from '@/components/ui/skeleton'

/** Página entera mientras se cargan los datos maestros: título, contexto y contenido. */
export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <span role="status" className="sr-only">
        Cargando…
      </span>
      <div className="space-y-2">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-5 w-80 max-w-full" />
      </div>
      <Skeleton className="h-64" />
    </div>
  )
}
