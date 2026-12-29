import {
  type MasterData,
  WEB_TRANSPORTS,
  type WebOrderLine,
  webOrderLines,
  webOrderLineTsv,
  WOO_PENDING_STATUSES,
  WOO_STORE_IDS,
  WOO_STORES,
  type WooReader,
  type WooStoreId,
  wooOrderUrl,
} from '@jowy/shared'
import { CircleDollarSign, Copy, ExternalLink, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table/data-table'
import { TableSkeleton } from '@/components/data-table/table-skeleton'
import { StoreLogo } from '@/components/icons/StoreLogo'
import { WooCommerceIcon } from '@/components/icons/brand-icons'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ReadOnlyNote, WooGate, WooStatus } from '@/components/web/WooGate'
import { copyToClipboard } from '@/lib/files'
import { useMaster } from '@/lib/master'

// "Web: Pedidos" (orders_app.js): pedidos Procesando / En espera de los últimos N días, una fila por producto,
// para copiarlos al Excel de stock.

const HEADER = ['PAGO', 'PREVIEW', 'FECHA', 'REFERENCIA', 'UNIDADES', 'TRANSPORTE', 'PLATAFORMA', 'PAÍS', 'OBSERVACIONES']
const DAYS_KEY = 'jowy.webOrdersDays'

export function WebOrdersPage() {
  const [store, setStore] = useState<WooStoreId>('jowy')
  const [days, setDays] = useState(() => Number(localStorage.getItem(DAYS_KEY)) || 7)
  const [reload, setReload] = useState(0)
  const [count, setCount] = useState<number | null>(null)
  const master = useMaster()

  useEffect(() => localStorage.setItem(DAYS_KEY, String(days)), [days])

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Web (${WOO_STORES[store].name}): Pedidos pendientes`}
        icon={WooCommerceIcon}
        titleExtra={<ReadOnlyNote />}
        meta={
          <p className="text-sm text-muted-foreground">
            {count === null ? 'Pedidos pendientes' : `${count} pedidos pendientes`} (últimos {days} día/s)
          </p>
        }
        stacked
        center={
          <Tabs value={store} onValueChange={(v) => {
            setStore(v as WooStoreId)
            setCount(null)
          }}>
            <TabsList>
              {WOO_STORE_IDS.map((id) => (
                <TabsTrigger key={id} value={id}>
                  <StoreLogo store={id} />
                  <span className="sr-only">{WOO_STORES[id].name}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
        actions={
          <div className="flex items-center gap-2">
            <WooStatus store={store} />
            <InputGroup className="w-32" title="Ver pedidos de hasta N días atrás">
              <InputGroupInput
                type="number"
                min={1}
                max={120}
                value={days}
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value))
                  if (v >= 1 && v <= 120) setDays(v)
                }}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText>días</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            <Button variant="outline" size="icon" title="Actualizar pedidos" onClick={() => setReload((n) => n + 1)}>
              <RefreshCw />
            </Button>
          </div>
        }
      />
      {master.status === 'loading' && <OrdersSkeleton store={store} />}
      {master.status === 'error' && <p className="text-sm text-destructive">❌ {master.error}</p>}
      {master.status === 'ready' && (
        <WooGate key={store} store={store} loading={<OrdersSkeleton store={store} />}>
          {(client) => (
            <OrdersTable
              key={`${store}-${days}-${reload}`}
              store={store}
              client={client}
              days={days}
              master={master.master}
              onCount={setCount}
            />
          )}
        </WooGate>
      )}
    </div>
  )
}

function OrdersSkeleton({ store }: { store: WooStoreId }) {
  return <TableSkeleton header={HEADER} filters={4} label={`Cargando pedidos de ${WOO_STORES[store].name}…`} />
}

function OrdersTable({
  store,
  client,
  days,
  master,
  onCount,
}: {
  store: WooStoreId
  client: WooReader
  days: number
  master: MasterData
  onCount: (n: number) => void
}) {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; lines: WebOrderLine[] }>({
    status: 'loading',
  })

  useEffect(() => {
    let alive = true
    const after = new Date()
    after.setDate(after.getDate() - days)
    client.ordersByFilter({ after, status: WOO_PENDING_STATUSES }).then(
      (orders) => {
        if (!alive) return
        onCount(orders.length)
        setState({ status: 'ready', lines: webOrderLines(orders, master) })
      },
      (e: unknown) => alive && setState({ status: 'error', error: e instanceof Error ? e.message : String(e) }),
    )
    return () => {
      alive = false
    }
  }, [client, days, master, onCount])

  const lines = state.status === 'ready' ? state.lines : null
  // Fila de la tabla → línea original (para copiar y abrir)
  const { rows, lineOf } = useMemo(() => {
    const lineOf = new Map<unknown[], WebOrderLine>()
    const rows = (lines ?? []).map((l) => {
      const row = [l.payment, l.image, l.date, l.sku, l.quantity, l.transport, l.platform, l.country, l.notes]
      lineOf.set(row, l)
      return row
    })
    return { rows, lineOf }
  }, [lines])

  const copyLine = useCallback(async (l: WebOrderLine) => {
    const tsv = webOrderLineTsv(l)
    try {
      await copyToClipboard(tsv)
      toast.success('Fila copiada al portapapeles.', { description: tsv.replaceAll('\t', ' · ') })
    } catch {
      toast.error('No se pudo copiar.')
    }
  }, [])

  if (state.status === 'loading') return <OrdersSkeleton store={store} />
  if (state.status === 'error') return <p className="text-sm text-destructive">❌ {state.error}</p>

  return (
    <DataTable
      header={HEADER}
      rows={rows}
      filter="OBSERVACIONES"
      facets={[
        { column: 'FECHA' },
        { column: 'TRANSPORTE', options: [...WEB_TRANSPORTS] },
        { column: 'PAÍS', options: ['ESPAÑA', 'FRANCIA', 'PORTUGAL'] },
      ]}
      centered={['UNIDADES', 'TRANSPORTE', 'PLATAFORMA', 'PAÍS', 'OBSERVACIONES']}
      empty="No hay pedidos pendientes en estos días."
      cell={(title, value, row) => {
        if (title === 'PAGO') return <CircleDollarSign className="size-4 text-muted-foreground" aria-label={String(value)} />
        if (title === 'PREVIEW') {
          const l = lineOf.get(row)
          return value ? <img src={String(value)} alt={l?.productName ?? ''} title={l?.productName} className="w-12 rounded" /> : null
        }
        return undefined
      }}
      rowActions={(row) => {
        const l = lineOf.get(row)
        if (!l) return null
        return (
          <>
            <Button variant="ghost" size="icon-sm" title="Copiar fila para el Excel de stock" onClick={() => void copyLine(l)}>
              <Copy />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              title="Abrir pedido en WooCommerce"
              nativeButton={false}
              render={<a href={wooOrderUrl(WOO_STORES[store], l.orderNumber)} target="_blank" rel="noreferrer" />}
            >
              <ExternalLink />
            </Button>
          </>
        )
      }}
    />
  )
}
