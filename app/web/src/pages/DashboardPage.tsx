import {
  addDays,
  breakdown,
  type DateRange,
  type Dimension,
  filterLines,
  kpis,
  type Metric,
  previousRange,
  ranking,
  skuFamily,
  timeSeries,
} from '@jowy/shared'
import { CalendarRange, Database, FileDown, FlaskConical, LayoutDashboard, Map as MapIcon, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { BreakdownBars, KpiCards, Section, TrendChart } from '@/components/dashboard/charts'
import { ProductSheet } from '@/components/dashboard/ProductSheet'
import { fmtMetric, fmtPct, seriesConfig } from '@/components/dashboard/format'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Choice } from '@/components/web/Choice'
import {
  CHANNEL_GROUP_LABEL,
  CHANNELS,
  type ChannelGroup,
  channelGroup,
  channelLabel,
  dashboardSource,
  HISTORY_START,
  today,
  useSaleLines,
} from '@/lib/dashboard'
import { useMaster } from '@/lib/master'
import { cn } from '@/lib/utils'

// Dashboard de ventas (MEJORAS §2). Lee el historial de pedidos de D1 (lib/dashboard.ts).

type RangeId = '7d' | '30d' | '90d' | 'month' | 'prevMonth' | 'year'

const RANGES: { value: RangeId; label: string }[] = [
  { value: '7d', label: 'Últimos 7 días' },
  { value: '30d', label: 'Últimos 30 días' },
  { value: '90d', label: 'Últimos 90 días' },
  { value: 'month', label: 'Este mes' },
  { value: 'prevMonth', label: 'Mes anterior' },
  { value: 'year', label: 'Desde el 1/1/2026' },
]

function rangeOf(id: RangeId, now: string): DateRange {
  switch (id) {
    case '7d':
      return { from: addDays(now, -6), to: now }
    case '30d':
      return { from: addDays(now, -29), to: now }
    case '90d':
      return { from: addDays(now, -89), to: now }
    case 'month':
      return { from: `${now.slice(0, 7)}-01`, to: now }
    case 'prevMonth': {
      const to = addDays(`${now.slice(0, 7)}-01`, -1)
      return { from: `${to.slice(0, 7)}-01`, to }
    }
    case 'year':
      return { from: HISTORY_START, to: now }
  }
}

// Evolución: su propio rango (como en dashboard-01), siempre por días
type TrendRangeId = '7d' | '30d' | '90d'
const TREND_RANGES: { value: TrendRangeId; label: string }[] = [
  { value: '7d', label: 'Últimos 7 días' },
  { value: '30d', label: 'Último mes' },
  { value: '90d', label: 'Últimos 3 meses' },
]

const GROUPS: ChannelGroup[] = ['web', 'marketplace', 'mirakl']

const CHANNEL_OPTIONS = [
  { value: 'all', label: 'Todos los canales' },
  ...GROUPS.map((g) => ({ value: `group:${g}`, label: CHANNEL_GROUP_LABEL[g] })),
  ...CHANNELS.map((c) => ({ value: c.id, label: c.label })),
]

function channelsOf(value: string): string[] {
  if (value === 'all') return []
  if (value.startsWith('group:')) return CHANNELS.filter((c) => c.group === value.slice(6)).map((c) => c.id)
  return [value]
}

const DIMENSIONS: { value: Dimension; label: string }[] = [
  { value: 'channel', label: 'Canal' },
  { value: 'country', label: 'País' },
  { value: 'carrier', label: 'Transportista' },
]

export function DashboardPage() {
  const now = today()
  const [rangeId, setRangeId] = useState<RangeId>('30d')
  const [channel, setChannel] = useState('all')
  const [country, setCountry] = useState('all')
  const [family, setFamily] = useState('all')
  const [metric, setMetric] = useState<Metric>('revenue')
  const [trendRangeId, setTrendRangeId] = useState<TrendRangeId>('7d')
  const [split, setSplit] = useState<'total' | 'group'>('group')
  const [dimension, setDimension] = useState<Dimension>('channel')
  const [showAll, setShowAll] = useState(false)
  const [sku, setSku] = useState<string | null>(null)
  const masterState = useMaster()
  const master = masterState.status === 'ready' ? masterState.master : null

  const range = useMemo(() => rangeOf(rangeId, now), [rangeId, now])
  const prev = useMemo(() => previousRange(range), [range])

  // Se carga todo el histórico una vez; el rango y los filtros se aplican aquí
  const { lines: all, error } = useSaleLines(now)

  const filters = useMemo(
    () => ({ channels: channelsOf(channel), country: country === 'all' ? null : country, family: family === 'all' ? null : family }),
    [channel, country, family],
  )
  const current = useMemo(() => (all ? filterLines(all, { ...range, ...filters }) : []), [all, range, filters])
  const previous = useMemo(() => (all ? filterLines(all, { ...prev, ...filters }) : []), [all, prev, filters])

  const countries = useMemo(() => [...new Set((all ?? []).map((l) => l.country))].sort(), [all])
  const families = useMemo(() => [...new Set((all ?? []).map((l) => skuFamily(l.sku)))].sort(), [all])

  const trendRange = useMemo(() => rangeOf(trendRangeId, now), [trendRangeId, now])
  const trendLines = useMemo(() => (all ? filterLines(all, { ...trendRange, ...filters }) : []), [all, trendRange, filters])
  const trend = useMemo(() => {
    if (split === 'total') {
      const s = timeSeries(trendLines, trendRange, 'day', metric)
      return { points: s.points, config: seriesConfig([{ key: 'total', label: metric === 'revenue' ? 'Facturación' : 'Unidades' }]) }
    }
    const grouped = trendLines.map((l) => ({ ...l, channel: channelGroup(l.channel) }))
    const s = timeSeries(grouped, trendRange, 'day', metric, 'channel')
    // Las 3 series siempre en el mismo orden y color, aunque alguna no tenga datos
    for (const p of s.points) for (const g of GROUPS) p[g] ??= 0
    return { points: s.points, config: seriesConfig(GROUPS.map((g) => ({ key: g, label: CHANNEL_GROUP_LABEL[g] }))) }
  }, [trendLines, trendRange, metric, split])

  const rows = useMemo(() => {
    const r = ranking(current, previous)
    return metric === 'revenue' ? r.sort((a, b) => b.revenue - a.revenue) : r
  }, [current, previous, metric])

  const parts = useMemo(
    () => breakdown(current, dimension, metric).map((d) => ({ ...d, label: dimension === 'channel' ? channelLabel(d.key) : d.key })),
    [current, dimension, metric],
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        icon={LayoutDashboard}
        meta={<p className="text-muted-foreground">Ventas de las tiendas web y las plataformas: qué se vende, dónde y cuándo.</p>}
      />

      {/* Aviso fijo mientras no haya datos reales */}
      {dashboardSource.kind === 'demo' && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <FlaskConical className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            <span className="font-medium">Datos de ejemplo, sin conectar a D1.</span>{' '}
            <span className="text-muted-foreground">
              Las cifras son inventadas (los SKUs y canales sí son los reales). Sirven para ver cómo quedará el Dashboard cuando se guarden los pedidos.
            </span>
          </p>
        </div>
      )}
      {dashboardSource.kind === 'd1' && (
        <div className="flex items-start gap-3 rounded-lg border px-4 py-3 text-sm">
          <Database className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <p className="text-muted-foreground">
            <span className="font-medium text-foreground">Historial de pedidos (D1).</span> Solo cuentan los pedidos que han pasado por la app nueva
            (de momento Shein, TikTok, Temu, Miravia y AliExpress). Importes sin IVA, como en el albarán. D1 no guarda clientes, así que no se cuentan.
          </p>
        </div>
      )}

      {/* Filtros, en una fila encima de todo */}
      <div className="flex flex-wrap items-center gap-2">
        <Choice value={rangeId} options={RANGES} onChange={(v) => setRangeId(v as RangeId)} className="w-44" label="Periodo" />
        <Choice value={channel} options={CHANNEL_OPTIONS} onChange={setChannel} className="w-48" label="Canal" />
        <Choice value={country} options={[{ value: 'all', label: 'Todos los países' }, ...countries.map((c) => ({ value: c, label: c }))]} onChange={setCountry} className="w-40" label="País" />
        <Choice value={family} options={[{ value: 'all', label: 'Todas las familias' }, ...families.map((f) => ({ value: f, label: f }))]} onChange={setFamily} className="w-44" label="Familia de SKU" />
        <Tabs value={metric} onValueChange={(v) => setMetric(v as Metric)} className="ml-auto">
          <TabsList>
            <TabsTrigger value="revenue">Facturación</TabsTrigger>
            <TabsTrigger value="units">Unidades</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {error ? (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p>
            <span className="font-medium">No se han podido leer las ventas.</span> <span className="text-muted-foreground">{error}</span>
          </p>
        </div>
      ) : !all ? (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-24" />)}
          </div>
          <Skeleton className="h-80" />
        </div>
      ) : (
        <>
          <KpiCards current={kpis(current)} previous={kpis(previous)} hide={dashboardSource.kind === 'd1' ? ['customers'] : []} />

          <Section
            title="Evolución"
            description={`${metric === 'revenue' ? 'Facturación' : 'Unidades'} por día · ${TREND_RANGES.find((r) => r.value === trendRangeId)?.label.toLowerCase()}`}
            action={
              <div className="flex flex-wrap gap-2">
                <Tabs value={split} onValueChange={(v) => setSplit(v as 'total' | 'group')}>
                  <TabsList>
                    <TabsTrigger value="group">Por tipo de canal</TabsTrigger>
                    <TabsTrigger value="total">Total</TabsTrigger>
                  </TabsList>
                </Tabs>
                <Tabs value={trendRangeId} onValueChange={(v) => setTrendRangeId(v as TrendRangeId)}>
                  <TabsList>
                    {TREND_RANGES.map((r) => (
                      <TabsTrigger key={r.value} value={r.value}>
                        {r.label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              </div>
            }
          >
            <TrendChart points={trend.points} config={trend.config} bucket="day" metric={metric} stacked={split === 'group'} />
          </Section>

          <div className="grid gap-4 xl:grid-cols-[3fr_2fr]">
            <Section
              title="Productos"
              description="Pulsa un SKU para ver su ficha. La variación compara las unidades con el periodo anterior."
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">#</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead className="text-right">Unidades</TableHead>
                    <TableHead className="text-right">Pedidos</TableHead>
                    <TableHead className="text-right">Facturación</TableHead>
                    <TableHead className="text-right">Variación</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(showAll ? rows : rows.slice(0, 10)).map((r, i) => {
                    const c = r.prevUnits ? (r.units - r.prevUnits) / r.prevUnits : null
                    return (
                      <TableRow key={r.sku} className="cursor-pointer" onClick={() => setSku(r.sku)}>
                        <TableCell className="text-muted-foreground tabular-nums">{i + 1}</TableCell>
                        <TableCell>
                          <div className="font-medium">{r.sku}</div>
                          <div className="max-w-64 truncate text-xs text-muted-foreground">{master?.products[r.sku]?.['DESCRIPCIÓN']}</div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{fmtMetric('units', r.units)}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtMetric('units', r.orders)}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtMetric('revenue', r.revenue)}</TableCell>
                        <TableCell
                          className={cn(
                            'text-right tabular-nums',
                            c === null ? 'text-muted-foreground' : c > 0 ? 'text-[#006c10] dark:text-[#53c556]' : c < 0 ? 'text-destructive' : '',
                          )}
                        >
                          {c === null ? 'nuevo' : fmtPct(c)}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                  {!rows.length && (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                        Sin ventas con estos filtros.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
              {rows.length > 10 && (
                <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setShowAll((s) => !s)}>
                  {showAll ? 'Ver solo los 10 primeros' : `Ver los ${rows.length}`}
                </Button>
              )}
            </Section>

            <Section
              title="Reparto"
              action={
                <Tabs value={dimension} onValueChange={(v) => setDimension(v as Dimension)}>
                  <TabsList>
                    {DIMENSIONS.map((d) => (
                      <TabsTrigger key={d.value} value={d.value}>
                        {d.label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>
              }
            >
              <BreakdownBars data={parts} metric={metric} max={dimension === 'channel' ? CHANNELS.length : 10} />
            </Section>
          </div>

          {/* Lo que vendrá: el sitio queda reservado */}
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { icon: MapIcon, title: 'Mapa por provincia', text: 'Dónde se vende más, a partir de los 2 primeros dígitos del CP.' },
              { icon: CalendarRange, title: 'Comparar con el año anterior', text: 'Disponible a partir de 2027, cuando haya un año entero de histórico.' },
              { icon: FileDown, title: 'Exportar e informes', text: 'Cualquier vista a xlsx e informe semanal en PDF o por email.' },
            ].map((s) => (
              <div key={s.title} className="flex gap-3 rounded-xl border border-dashed p-4">
                <s.icon className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium">
                    {s.title}
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-normal text-muted-foreground">Próximamente</span>
                  </div>
                  <p className="text-sm text-muted-foreground">{s.text}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <ProductSheet sku={sku} lines={current} range={range} master={master} onClose={() => setSku(null)} />
    </div>
  )
}
