import { addDays, type CompanyProfile, type DateRange, filterLines, type MasterData, type Product } from '@jowy/shared'
import { ArrowLeft, Calculator, FlaskConical, History, ImageIcon, Package, Pencil, PiggyBank, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ProductForm } from '@/components/data/ProductForm'
import { SkuMapForm } from '@/components/data/SkuMapForm'
import { ProductSales } from '@/components/dashboard/ProductSheet'
import { fmtEur2 } from '@/components/dashboard/format'
import { FavStar } from '@/components/FavStar'
import { PageHeader } from '@/components/PageHeader'
import { HistoryDot } from '@/components/platform/HistoryDot'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { dashboardSource, HISTORY_START, today, useSaleLines } from '@/lib/dashboard'
import { useMaster } from '@/lib/master'
import { useDraft, useDraftMaster } from '@/lib/draft'
import { platformSkusOf, productPath, quickQuotes, REFERENCE_DESTINATION, transportPath } from '@/lib/products'
import { useSkuPrefs } from '@/lib/sku-prefs'
import { useTariffs } from '@/lib/tariffs'
import { cn } from '@/lib/utils'

// Ficha de producto: lo que hay en app/data/ (medidas, mapa de SKUs, tarifas) y sus ventas (de ejemplo hasta D1).

const num = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 3 })

export function ProductPage() {
  const sku = decodeURIComponent(useParams().sku ?? '')
  const state = useMaster()
  // Con los cambios sin guardar, para ver ya lo editado
  const draft = useDraftMaster()
  const back = (
    <Button variant="ghost" size="sm" nativeButton={false} render={<Link to="/productos" />}>
      <ArrowLeft />
      Catálogo
    </Button>
  )

  if (state.status === 'loading') return <Skeleton className="h-96" />
  if (state.status === 'error') return <p className="text-destructive">{state.error}</p>
  const master = draft.master ?? state.master
  const product = master.products[sku]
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
            <EmptyDescription>No está en el catálogo de productos.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    )
  }
  return <ProductView master={master} product={product} back={back} pending={draft.pending('products', sku)} />
}

function ProductView({ master, product, back, pending }: { master: MasterData; product: Product; back: React.ReactNode; pending: boolean }) {
  const sku = product['CÓDIGO']
  const prefs = useSkuPrefs()
  const isFav = prefs.favorites.includes(sku)
  const draft = useDraft()
  const [editing, setEditing] = useState(false)
  const navigate = useNavigate()
  const record = draft.next?.products.find((p) => p.sku === sku) ?? null

  return (
    <div className="space-y-6">
      {back}
      <PageHeader
        title={sku}
        icon={Package}
        titleExtra={
          <>
            <FavStar sku={sku} on={isFav} className="size-8" />
            <HistoryDot sales />
            {pending && <Badge variant="outline" className="text-amber-600 dark:text-amber-400">Cambio sin guardar</Badge>}
          </>
        }
        meta={<p className="text-muted-foreground">{product['DESCRIPCIÓN'] ?? 'Sin descripción'}</p>}
        right={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setEditing(true)} disabled={!record}>
              <Pencil />
              Editar
            </Button>
            <Button nativeButton={false} render={<Link to={transportPath(sku)} />}>
              <Calculator />
              Calcular transporte
            </Button>
          </div>
        }
      />
      <ProductForm
        open={editing}
        onOpenChange={setEditing}
        product={record}
        onSaved={(next) => next !== sku && navigate(next ? productPath(next) : '/productos')}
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
        <CardDescription>Del catálogo de productos, por unidad.</CardDescription>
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
          <Row label="Peso volumétrico CTT (×167)">{num.format(volume * 167)} kg</Row>
        </dl>
      </CardContent>
    </Card>
  )
}

/** Cómo lo envía la app según las reglas de transporte del perfil de empresa. */
function transportRule(profile: CompanyProfile, sku: string): string {
  const rule = profile.cblRules.find((r) => sku.startsWith(r.prefix))
  if (profile.alwaysCbl.includes(sku) || rule?.max === 0) return 'Siempre por CBL.'
  if (rule) return `SEUR hasta ${rule.max} ${rule.max === 1 ? 'unidad' : 'unidades'}; a partir de ${rule.max + 1}, CBL.`
  return 'Por SEUR.'
}

/** Unidades de la vista previa de la tarjeta de transporte (para más, la calculadora). */
const PREVIEW_UNITS = [1, 5, 20] as const

function TransportCard({ master, product }: { master: MasterData; product: Product }) {
  const sku = product['CÓDIGO']
  const tariffs = useTariffs()
  const [units, setUnits] = useState<number>(1)
  const quotes = tariffs.status === 'ready' ? quickQuotes(tariffs.tariffs, product, units) : null
  const prices = quotes?.map((q) => q.price).filter((p): p is number => p !== null) ?? []
  const min = prices.length ? Math.min(...prices) : null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Transporte</CardTitle>
        <CardDescription>
          {units} {units === 1 ? 'unidad' : 'unidades'} a {REFERENCE_DESTINATION.city} ({REFERENCE_DESTINATION.postalCode}), con combustible.
        </CardDescription>
        <CardAction>
          <Tabs value={String(units)} onValueChange={(v) => setUnits(Number(v))}>
            <TabsList>
              {PREVIEW_UNITS.map((n) => (
                <TabsTrigger key={n} value={String(n)}>
                  {n} ud.
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </CardAction>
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
                  {q.price !== null && units > 1 && <span className="font-normal text-muted-foreground"> ({fmtEur2(q.price / units)}/ud.)</span>}
                  {q.price !== null && q.price === min && prices.length > 1 && ' · más barato'}
                </span>
              </Row>
            ))}
          </dl>
        )}
        <p className="text-muted-foreground">
          <span className="font-medium text-foreground">En los pedidos:</span> {transportRule(master.profile, sku)}
        </p>
      </CardContent>
    </Card>
  )
}

function PlatformsCard({ master, sku }: { master: MasterData; sku: string }) {
  const rows = useMemo(() => platformSkusOf(master, sku), [master, sku])
  const draft = useDraft()
  // null = cerrado; entry null = nuevo
  const [edit, setEdit] = useState<{ platformSku: string | null } | null>(null)
  const entry = edit?.platformSku ? (draft.next?.skuMap.find((r) => r.platformSku === edit.platformSku) ?? null) : null
  return (
    <Card>
      <CardHeader>
        <CardTitle>En plataformas</CardTitle>
        <CardDescription>SKUs de plataforma que acaban en este producto (mapa de SKUs){rows.length > 0 && ` · ${rows.length}`}.</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={() => setEdit({ platformSku: null })}>
            <Plus /> Añadir
          </Button>
        </CardAction>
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
                <TableHead className="w-10" />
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
                    <TableCell className="p-1">
                      <Button variant="ghost" size="icon-sm" aria-label={`Editar ${r.platformSku}`} onClick={() => setEdit({ platformSku: r.platformSku })}>
                        <Pencil />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Ninguno: en las plataformas se usa el mismo SKU.</p>
        )}
        <SkuMapForm open={!!edit} onOpenChange={(o) => !o && setEdit(null)} entry={entry} initial={{ sku }} />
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
  const { lines: all, error } = useSaleLines(now)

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
              Datos de ejemplo: las cifras son inventadas.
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
      <CardContent>
        {error ? (
          <p className="text-sm text-destructive">No se han podido leer las ventas: {error}</p>
        ) : all ? (
          <ProductSales sku={sku} lines={lines} range={range} wide />
        ) : (
          <Skeleton className="h-64" />
        )}
      </CardContent>
    </Card>
  )
}
