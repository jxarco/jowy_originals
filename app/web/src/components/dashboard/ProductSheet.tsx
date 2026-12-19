import { type DateRange, type MasterData, productDetail, type SaleLine, timeSeries } from '@jowy/shared'
import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { CHANNELS, channelLabel } from '@/lib/dashboard'
import { BreakdownBars, TrendChart } from './charts'
import { seriesConfig } from './format'
import { fmtEur, fmtEur2, fmtInt } from './format'

/** Ficha de producto: sus ventas en el rango, dónde se vende, a qué precio y en qué packs sale. */
export function ProductSheet({
  sku,
  lines,
  range,
  master,
  onClose,
}: {
  sku: string | null
  /** Líneas ya filtradas (rango, canal, país). */
  lines: readonly SaleLine[]
  range: DateRange
  master: MasterData | null
  onClose: () => void
}) {
  const detail = useMemo(() => (sku ? productDetail(lines, sku) : null), [lines, sku])
  const weekly = useMemo(() => (sku ? timeSeries(lines.filter((l) => l.sku === sku), range, 'week', 'units') : null), [lines, sku, range])
  // Packs y SKUs de plataforma que acaban en este producto (dato real de products.xlsx)
  const packs = useMemo(
    () => (sku && master ? Object.entries(master.skuMap).filter(([, e]) => e.skus?.includes(sku)).map(([platformSku, e]) => ({ platformSku, ...e })) : []),
    [master, sku],
  )
  const description = sku ? master?.products[sku]?.['DESCRIPCIÓN'] : undefined

  return (
    <Sheet open={!!sku} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{sku}</SheetTitle>
          <SheetDescription>{description ?? 'Ventas del producto en el periodo elegido.'}</SheetDescription>
        </SheetHeader>
        {detail && weekly && (
          <div className="space-y-6 px-4 pb-6">
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                ['Unidades', fmtInt(detail.kpis.units)],
                ['Pedidos', fmtInt(detail.kpis.orders)],
                ['Facturación', fmtEur(detail.kpis.revenue)],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border p-3">
                  <div className="text-xs text-muted-foreground">{label}</div>
                  <div className="text-lg font-semibold tabular-nums">{value}</div>
                </div>
              ))}
            </div>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Unidades por semana</h3>
              <TrendChart points={weekly.points} config={seriesConfig([{ key: 'total', label: 'Unidades' }])} bucket="week" metric="units" stacked={false} className="h-40" />
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Dónde se vende</h3>
              <BreakdownBars data={detail.byChannel.map((d) => ({ ...d, label: channelLabel(d.key) }))} metric="units" max={CHANNELS.length} />
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Por país</h3>
              <BreakdownBars data={detail.byCountry.map((d) => ({ ...d, label: d.key }))} metric="units" />
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">Precio medio por unidad</h3>
              <ul className="divide-y rounded-lg border text-sm">
                {detail.avgPrice.map((p) => (
                  <li key={p.key} className="flex justify-between px-3 py-1.5">
                    <span>{channelLabel(p.key)}</span>
                    <span className="tabular-nums">{fmtEur2(p.value)}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="space-y-2">
              <h3 className="text-sm font-medium">SKUs de plataforma que lo incluyen</h3>
              {packs.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {packs.map((p) => (
                    <Badge key={p.platformSku} variant="outline" title={p.skus && p.skus.length > 1 ? `Pack: ${p.skus.join(' + ')}` : undefined}>
                      {p.platformSku}
                      {p.skus && p.skus.length > 1 && <span className="text-muted-foreground"> · pack</span>}
                      {p.quantity > 1 && <span className="text-muted-foreground"> · x{p.quantity}</span>}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Ninguno en el mapa de SKUs.</p>
              )}
            </section>
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
