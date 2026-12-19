import { addDays, ALWAYS_CBL, CBL_RULES, type DateRange, filterLines, type MasterData, type Product, type SaleLine } from '@jowy/shared'
import { ArrowLeft, Calculator, FlaskConical, History, ImageIcon, Package, PiggyBank } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ProductSales } from '@/components/dashboard/ProductSheet'
import { fmtEur2 } from '@/components/dashboard/format'
import { FavStar } from '@/components/FavStar'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { dashboardSource, HISTORY_START, today } from '@/lib/dashboard'
import { useMaster } from '@/lib/master'
import { platformSkusOf, quickQuotes, REFERENCE_DESTINATION, transportPath } from '@/lib/products'
import { useSkuPrefs } from '@/lib/sku-prefs'
import { useTariffs } from '@/lib/tariffs'
import { cn } from '@/lib/utils'

// Ficha de producto: lo que hay en data/ (medidas, mapa de SKUs, tarifas) y sus ventas (de ejemplo hasta D1).

const num = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 })

export function ProductPage() {
  const sku = decodeURIComponent(useParams().sku ?? '')
  const state = useMaster()
  const back = (
    <Button variant="ghost" size="sm" nativeButton={false} render={<Link to="/productos" />}>
      <ArrowLeft />
      Catálogo
    </Button>
  )

  if (state.status === 'loading') return <Skeleton className="h-96" />
  if (state.status === 'error') return <p className="text-destructive">{state.error}</p>
  const product = state.master.products[sku]
  if (!product) {
    return (
      <div className="space-y-4">
        {back}
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <Package />
            </EmptyMedia>
            <EmptyTitle>No existe el producto {sku}</EmptyTitle>
            <EmptyDescription>No está en data/products.xlsx.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }
  return <ProductView master={state.master} product={product} back={back} />
}

function ProductView({ master, product, back }: { master: MasterData; product: Product; back: React.ReactNode }) {
  const sku = product['CÓDIGO']
  const prefs = useSkuPrefs()
  const isFav = prefs.favorites.includes(sku)

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        title={sku}
        icon={Package}
        titleExtra={<FavStar sku={sku} on={isFav} className="size-8" />}
        meta={<p className="text-muted-foreground">{product['DESCRIPCIÓN'] ?? 'Sin descripción'}</p>}
        right={
          <Button nativeButton={false} render={<Link to={transportPath(sku)} />}>
            <Calculator />
            Calcular transporte
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <DataCard product={product} />
        <TransportCard master={master} product={product} />
      </div>

      <PlatformsCard master={master} sku={sku} />

      <SalesCard sku={sku} />

      {/* Lo que traerá D1: el sitio queda reservado */}
      <div className="grid gap-4 md:grid-cols-3">
        {[
          { icon: History, title: 'Historial de pedidos', text: 'Últimos pedidos con este SKU: plataforma, fecha, transportista y seguimiento.' },
          { icon: ImageIcon, title: 'Imagen', text: 'La foto del producto, sacada de WooCommerce.' },
          { icon: PiggyBank, title: 'Margen', text: 'Si se añade el coste del producto: margen por plataforma después de comisión y envío.' },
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
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right tabular-nums">{children}</dd>
    </div>
  )
}

function DataCard({ product: p }: { product: Product }) {
  const volume = p.ANCHO * p.GROSOR * p.LARGO
  return (
    <Card>
      <CardHeader>
        <CardTitle>Datos</CardTitle>
        <CardDescription>De data/products.xlsx, por unidad.</CardDescription>
        {p.EXCLUIR && (
          <CardAction>
            <Badge variant="outline">Excluido</Badge>
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <dl className="divide-y text-sm">
          <Row label="Medidas (ancho × grosor × largo)">
            {num.format(p.ANCHO * 100)} × {num.format(p.GROSOR * 100)} × {num.format(p.LARGO * 100)} cm
          </Row>
          <Row label="Peso">{num.format(p.PESO)} kg</Row>
          <Row label="Unidades por bulto">{num.format(p['UDS./BULTO'])}</Row>
          <Row label="Volumen">{num.format(volume)} m³</Row>
          <Row label="Peso volumétrico CBL (×220)">{num.format(volume * 220)} kg</Row>
          <Row label="Peso volumétrico SEUR (×200)">{num.format(volume * 200)} kg</Row>
        </dl>
      </CardContent>
    </Card>
  )
}

/** Cómo lo envía la app según las reglas de transporte (CBL_RULES / ALWAYS_CBL). */
function transportRule(sku: string): string {
  if (ALWAYS_CBL.includes(sku)) return 'Siempre por CBL.'
  const rule = CBL_RULES.find((r) => sku.startsWith(r.prefix))
  if (rule) return `SEUR hasta ${rule.max} ${rule.max === 1 ? 'unidad' : 'unidades'}; a partir de ${rule.max + 1}, CBL.`
  return 'Por SEUR.'
}

function TransportCard({ product }: { master: MasterData; product: Product }) {
  const sku = product['CÓDIGO']
  const tariffs = useTariffs()
  const quotes = tariffs.status === 'ready' ? quickQuotes(tariffs.tariffs, product) : null
  const prices = quotes?.map((q) => q.price).filter((p): p is number => p !== null) ?? []
  const min = prices.length ? Math.min(...prices) : null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Transporte</CardTitle>
        <CardDescription>
          1 unidad a {REFERENCE_DESTINATION.city} ({REFERENCE_DESTINATION.postalCode}), con combustible.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!quotes ? (
          tariffs.status === 'error' ? <p className="text-destructive">{tariffs.error}</p> : <Skeleton className="h-16" />
        ) : (
          <dl className="divide-y">
            {quotes.map((q) => (
              <Row key={q.carrier} label={q.carrier}>
                <span className={cn(q.price !== null && q.price === min && prices.length > 1 && 'font-semibold text-[#006c10] dark:text-[#53c556]')}>
                  {q.price === null ? 'Sin tarifa' : fmtEur2(q.price)}
                  {q.price !== null && q.price === min && prices.length > 1 && ' · más barato'}
                </span>
              </Row>
            ))}
          </dl>
        )}
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground">En los pedidos:</span> {transportRule(sku)}
        </p>
        <Button variant="outline" size="sm" className="w-full" nativeButton={false} render={<Link to={transportPath(sku)} />}>
          <Calculator />
          Otro destino o más unidades
        </Button>
      </CardContent>
    </Card>
  )
}

function PlatformsCard({ master, sku }: { master: MasterData; sku: string }) {
  const rows = useMemo(() => platformSkusOf(master, sku), [master, sku])
  return (
    <Card>
      <CardHeader>
        <CardTitle>En plataformas</CardTitle>
        <CardDescription>SKUs de plataforma que acaban en este producto (mapa de SKUs){rows.length > 0 && ` · ${rows.length}`}.</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length ? (
          <div className="max-h-80 overflow-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>SKU de plataforma</TableHead>
                <TableHead>Contenido</TableHead>
                <TableHead className="text-right">Unidades</TableHead>
                <TableHead className="text-right">Parte del precio</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                const isPack = (r.skus?.length ?? 0) > 1
                return (
                  <TableRow key={r.platformSku}>
                    <TableCell className="font-mono text-xs">
                      {r.platformSku}
                    </TableCell>
                    <TableCell>
                      {isPack ? `Pack: ${r.skus!.join(' + ')}` : 'Este producto'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{r.quantity}</TableCell>
                    <TableCell className="text-right tabular-nums">{isPack && r.share !== undefined ? `${Math.round(r.share * 100)} %` : '100 %'}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Ninguno: en las plataformas se usa el mismo SKU.</p>
        )}
      </CardContent>
    </Card>
  )
}

type SalesRangeId = '30d' | '90d' | 'all'

const SALES_RANGES: { value: SalesRangeId; label: string }[] = [
  { value: '30d', label: 'Último mes' },
  { value: '90d', label: 'Últimos 3 meses' },
  { value: 'all', label: 'Desde el 1/1/2026' },
]

function SalesCard({ sku }: { sku: string }) {
  const now = today()
  const [rangeId, setRangeId] = useState<SalesRangeId>('90d')
  const [all, setAll] = useState<SaleLine[] | null>(null)

  useEffect(() => {
    let alive = true
    dashboardSource.load({ from: HISTORY_START, to: now }).then((l) => alive && setAll(l))
    return () => {
      alive = false
    }
  }, [now])

  const range: DateRange = useMemo(
    () => ({ from: rangeId === 'all' ? HISTORY_START : addDays(now, rangeId === '30d' ? -29 : -89), to: now }),
    [rangeId, now],
  )
  const lines = useMemo(() => (all ? filterLines(all, range).filter((l) => l.sku === sku) : []), [all, range, sku])

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ventas</CardTitle>
        <CardDescription>
          {dashboardSource.kind === 'demo' ? (
            <span className="inline-flex items-center gap-1.5">
              <FlaskConical className="size-3.5 text-amber-600 dark:text-amber-400" />
              Datos de ejemplo, sin conectar a D1: las cifras son inventadas.
            </span>
          ) : (
            'Tiendas web y plataformas.'
          )}
        </CardDescription>
        <CardAction>
          <Tabs value={rangeId} onValueChange={(v) => setRangeId(v as SalesRangeId)}>
            <TabsList>
              {SALES_RANGES.map((r) => (
                <TabsTrigger key={r.value} value={r.value}>
                  {r.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <CardContent>{all ? <ProductSales sku={sku} lines={lines} range={range} wide /> : <Skeleton className="h-64" />}</CardContent>
    </Card>
  )
}
