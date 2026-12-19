import type { Bucket, Kpis, Metric, SeriesPoint } from '@jowy/shared'
import { change } from '@jowy/shared'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import type { ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart'
import { cn } from '@/lib/utils'
import { fmtBucket, fmtEur, fmtEur2, fmtInt, fmtMetric, fmtPct, seriesConfig } from './format'

// ── Cifras clave ───────────────────────────────────────────────────────────────────────────────────────

const KPI_DEFS: { key: keyof Kpis; label: string; fmt: (n: number) => string }[] = [
  { key: 'revenue', label: 'Facturación', fmt: fmtEur },
  { key: 'units', label: 'Unidades', fmt: fmtInt },
  { key: 'orders', label: 'Pedidos', fmt: fmtInt },
  { key: 'avgTicket', label: 'Ticket medio', fmt: fmtEur2 },
  { key: 'customers', label: 'Clientes distintos', fmt: fmtInt },
]

export function Delta({ current, previous }: { current: number; previous: number }) {
  const c = change(current, previous)
  if (c === null) return <span className="text-xs text-muted-foreground">sin periodo anterior</span>
  const Icon = c > 0.005 ? ArrowUpRight : c < -0.005 ? ArrowDownRight : Minus
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-xs font-medium',
        c > 0.005 ? 'text-[#006c10] dark:text-[#53c556]' : c < -0.005 ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      <Icon className="size-3.5" />
      {fmtPct(c)}
      <span className="font-normal text-muted-foreground">&nbsp;vs. anterior</span>
    </span>
  )
}

export function KpiCards({ current, previous }: { current: Kpis; previous: Kpis }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {KPI_DEFS.map((k) => (
        <Card key={k.key} size="sm">
          <CardHeader>
            <CardDescription>{k.label}</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{k.fmt(current[k.key])}</CardTitle>
          </CardHeader>
          <CardContent>
            <Delta current={current[k.key]} previous={previous[k.key]} />
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ── Evolución ──────────────────────────────────────────────────────────────────────────────────────────

export function TrendChart({
  points,
  config,
  bucket,
  metric,
  stacked,
  className,
}: {
  points: SeriesPoint[]
  config: ChartConfig
  bucket: Bucket
  metric: Metric
  stacked: boolean
  className?: string
}) {
  const keys = Object.keys(config)
  return (
    <ChartContainer config={config} className={cn('aspect-auto h-72 w-full', className)}>
      <AreaChart data={points} margin={{ left: 4, right: 12, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
          tickFormatter={(d: string) => fmtBucket(d, bucket)}
        />
        <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={(n: number) => fmtMetric(metric, n)} />
        <ChartTooltip
          cursor
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const d = payload?.[0]?.payload?.date as string | undefined
                return d ? `${bucket === 'week' ? 'Semana del ' : ''}${fmtBucket(d, bucket)}` : ''
              }}
              valueFormatter={(v) => fmtMetric(metric, Number(v))}
            />
          }
        />
        {keys.map((k) => (
          <Area
            key={k}
            dataKey={k}
            type="monotone"
            stackId={stacked ? 'a' : undefined}
            stroke={`var(--color-${k})`}
            strokeWidth={2}
            fill={`var(--color-${k})`}
            fillOpacity={0.15}
            activeDot={{ r: 4 }}
          />
        ))}
        {keys.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
      </AreaChart>
    </ChartContainer>
  )
}

// ── Reparto (barras horizontales, una serie) ───────────────────────────────────────────────────────────

export function BreakdownBars({ data, metric, max = 8 }: { data: { key: string; label: string; value: number }[]; metric: Metric; max?: number }) {
  const shown = data.length > max ? [...data.slice(0, max - 1), { key: 'otros', label: 'Otros', value: data.slice(max - 1).reduce((s, d) => s + d.value, 0) }] : data
  const config = seriesConfig([{ key: 'value', label: metric === 'revenue' ? 'Facturación' : 'Unidades' }])
  return (
    <ChartContainer config={config} className="aspect-auto w-full" style={{ height: Math.max(120, shown.length * 34 + 16) }}>
      <BarChart data={shown} layout="vertical" margin={{ left: 0, right: 64 }} barCategoryGap={6}>
        <XAxis type="number" hide />
        <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={110} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel={false} valueFormatter={(v) => fmtMetric(metric, Number(v))} />} />
        <Bar dataKey="value" fill="var(--color-value)" radius={4}>
          <LabelList dataKey="value" position="right" className="fill-foreground text-xs tabular-nums" formatter={(v: unknown) => fmtMetric(metric, Number(v))} />
        </Bar>
      </BarChart>
    </ChartContainer>
  )
}

// ── Tarjeta de sección y "Próximamente" ────────────────────────────────────────────────────────────────

export function Section({ title, description, action, children, className }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}
