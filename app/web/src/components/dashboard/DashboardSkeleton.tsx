import { LayoutDashboard } from 'lucide-react'
import { PageHeader } from '@/components/PageHeader'
import { HistoryDot } from '@/components/platform/HistoryDot'
import { Skeleton } from '@/components/ui/skeleton'

// Fuera de DashboardPage (y sin Recharts) para poder enseñarlo mientras se descarga esa página

export function DashboardHeader() {
  return (
    <PageHeader
      title="Dashboard"
      icon={LayoutDashboard}
      titleExtra={<HistoryDot sales />}
      meta={<p className="text-muted-foreground">Ventas de las tiendas web y las plataformas: qué se vende, dónde y cuándo.</p>}
    />
  )
}

/** Indicadores y gráfico, mientras llegan las ventas. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <Skeleton className="h-80" />
    </div>
  )
}

/** La página entera, mientras se descarga. */
export function DashboardFallback() {
  return (
    <div className="space-y-6">
      <DashboardHeader />
      <Skeleton className="h-8" />
      <DashboardSkeleton />
    </div>
  )
}
