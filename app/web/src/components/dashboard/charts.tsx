import type { Bucket, Kpis, Metric, SeriesPoint } from '@jowy/shared'
import { change } from '@jowy/shared'
import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import type { ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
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

/** Tendencia respecto al periodo anterior: arriba, abajo o igual (±0,5 %). null = no había nada antes. */
function trendOf(current: number, previous: number) {
  const c = change(current, previous)
  if (c === null) return null
  return { c, Icon: c > 0.005 ? TrendingUp : c < -0.005 ? TrendingDown : Minus, word: c > 0.005 ? 'Al alza' : c < -0.005 ? 'A la baja' : 'Estable',
    // Verde si sube, rojo si baja (verde de la paleta validada, legible en claro y oscuro)
    tone: c > 0.005 ? 'text-[#006c10] dark:text-[#53c556]' : c < -0.005 ? 'text-destructive' : 'text-muted-foreground' }
}

// Tarjetas como las de dashboard-01 de shadcn: cifra grande, variación en un badge y el detalle debajo
export function KpiCards({ current, previous, hide = [] }: { current: Kpis; previous: Kpis; hide?: (keyof Kpis)[] }) {
  const defs = KPI_DEFS.filter((k) => !hide.includes(k.key))
  return (
    <div className={cn('grid gap-4 sm:grid-cols-2 lg:grid-cols-3', defs.length === 4 ? 'lg:grid-cols-4' : 'xl:grid-cols-5')}>
      {defs.map((k) => {
        const t = trendOf(current[k.key], previous[k.key])
        return (
          <Card key={k.key} className="@container/card">
            <CardHeader>
              <CardDescription>{k.label}</CardDescription>
              <CardTitle className="text-2xl font-semibold tabular-nums @[250px]/card:text-3xl">{k.fmt(current[k.key])}</CardTitle>
              {t && (
                <CardAction>
                  <Badge variant="outline" className={t.tone}>
                    <t.Icon />
                    {fmtPct(t.c)}
                  </Badge>
                </CardAction>
              )}
            </CardHeader>
            <CardFooter className="flex-col items-start gap-1 border-t-0 bg-transparent pt-0 text-sm">
              <div className="flex items-center gap-2 font-medium">
                {t ? <>{t.word} <t.Icon className={cn('size-4', t.tone)} /></> : 'Sin periodo anterior'}
              </div>
              <div className="text-muted-foreground">{t ? `Periodo anterior: ${k.fmt(previous[k.key])}` : 'No hay datos para comparar'}</div>
            </CardFooter>
          </Card>
        )
      })}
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
