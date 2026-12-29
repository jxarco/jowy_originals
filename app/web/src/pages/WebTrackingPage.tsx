import {
  type Row,
  SHIPMENT_STATUS,
  SHIPMENT_TRANSPORTS,
  shipmentKey,
  type ShipmentGroup,
  shipmentOrderIds,
  shipmentOrderNumber,
  shipmentRefBase,
  splitShipments,
  WOO_ORDER_STATUS,
  WOO_STORE_IDS,
  WOO_STORES,
  type WooReader,
  type WooOrder,
  type WooStoreId,
  type WooWritableStatus,
  wooInvoice,
  wooOrderUrl,
} from '@jowy/shared'
import { Copy, ExternalLink, PackageSearch, Eye, LoaderCircle, MoreVertical, PlaneTakeoff, Plus, RefreshCw, CheckCircle, Star, TriangleAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table/data-table'
import { TableSkeleton } from '@/components/data-table/table-skeleton'
import { EmptyDrop } from '@/components/EmptyDrop'
import { FilePickerButton } from '@/components/FilePicker'
import { StoreLogo } from '@/components/icons/StoreLogo'
import { FilesManager } from '@/components/FilesManager'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Choice } from '@/components/web/Choice'
import { NewMessageDialog } from '@/components/web/NewMessageDialog'
import { ShipmentMessage } from '@/components/web/ShipmentMessage'
import { StatusBadge } from '@/components/web/StatusBadge'
import { WooGate, WooStatus } from '@/components/web/WooGate'
import { useFileDrop } from '@/lib/drop'
import { copyToClipboard } from '@/lib/files'
import { useAddShipments } from '@/lib/shipments'
import { setWooStatus } from '@/lib/woo'
import { enabledRows, FILE_GROUP_LABELS, repeatedKeys, usePlatformState, WEB_SHIPMENTS } from '@/lib/workspace'

// "Seguimiento/Facturas" (cbl_tracking_app.js): listado de envíos de CBL/SEUR repartido por marca, cruzado con los
// pedidos de WooCommerce, y mensaje de seguimiento de cada envío, con factura, nota al cliente y cambio de estado.
// Se pueden cargar varios listados a la vez: la tabla junta los que estén marcados en el panel de ficheros.

const HEADER = ['NPEDIDO', 'ESTADO', 'NFACTURA', 'F_DOC', 'SITUACIÓN', 'F_SITUACION', 'REFERENCIA', 'NENVIO', 'LOCALIZADOR', 'NOMBRE', 'POBLACION']
const HIDDEN = ['F_SITUACION', 'REFERENCIA', 'NENVIO', 'LOCALIZADOR', 'POBLACION']
const FILE_LABELS = { ...FILE_GROUP_LABELS, tracking: 'Listados' }
const NOT_FOUND = 'No encontrado'
// Cuándo se ofrece cada "Marcar como…": las mismas condiciones que la app actual (cbl_tracking_app.js)
const STATUS_RULES: Record<WooWritableStatus, (order: WooOrder | undefined, situation: string) => boolean> = {
  'enviado': (o) => (o?.status === 'processing' || o?.status === 'on-hold') && o?.wpo_wcpdf_invoice_number !== '',
  'recordatorio-rese': (o, sit) => sit === 'Entregada' && ['processing', 'on-hold', 'enviado'].includes(o?.status ?? ''),
  'completed': (o, sit) => sit === 'Entregada' && ['enviado', 'recordatorio-rese'].includes(o?.status ?? ''),
}
const TABS: { id: ShipmentGroup; name: string }[] = [...WOO_STORE_IDS.map((id) => ({ id, name: WOO_STORES[id].name })), { id: 'otros', name: 'Otros' }]

export function WebTrackingPage() {
  const store = usePlatformState(WEB_SHIPMENTS)
  const addShipments = useAddShipments()
  const files = store.state.files.tracking
  const [tab, setTab] = useState<ShipmentGroup>('jowy')
  const [transport, setTransport] = useState('CBL')
  const [newOpen, setNewOpen] = useState(false)
  const split = useMemo(() => (files.length ? splitShipments(enabledRows(files) ?? []) : null), [files])
  // Pedidos que están en más de un listado marcado: se avisa en la tabla
  const repeated = useMemo(() => repeatedKeys(files.filter((f) => f.enabled), shipmentKey), [files])
  const count = files.reduce((n, f) => n + (f.enabled ? f.rows.length : 0), 0)

  const load = async (picked: File[]) => {
    const added = await addShipments(picked)
    if (!added.length) return
    if (!files.length) setTab('jowy')
    toast.success(`${added.reduce((n, f) => n + f.rows.length, 0)} envíos cargados de ${added.map((f) => `"${f.name}"`).join(', ')}.`)
  }

  useFileDrop({ label: 'los listados de envíos', onFiles: (f) => void load(f) })

  const list = split?.groups[tab] ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestión de pedidos WEB"
        icon={PackageSearch}
        meta={
          <p className="text-sm text-muted-foreground">
            {files.length ? `${count} envío${count === 1 ? '' : 's'}` : 'Carga uno o varios listados de envíos (.xlsx) de CBL o SEUR.'}
          </p>
        }
        right={
          files.length > 0 && (
            <FilesManager
              store={store}
              labels={FILE_LABELS}
              rowKey={shipmentKey}
              repeatedText="pedidos repetidos"
              addButton={<FilePickerButton iconOnly label="Añadir listados" onFiles={(f) => void load(f)} />}
            />
          )
        }
        center={
          split && (
            <Tabs value={tab} onValueChange={(v) => setTab(v as ShipmentGroup)}>
              <TabsList>
                {TABS.map((t) => (
                  <TabsTrigger key={t.id} value={t.id}>
                    {t.id !== 'otros' ? (
                      <>
                        <StoreLogo store={t.id} />
                        <span className="sr-only">{t.name}</span>
                      </>
                    ) : (
                      t.name
                    )}
                    <span className="text-muted-foreground tabular-nums">{split.groups[t.id].length}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )
        }
        actions={
          <div className="flex items-center gap-2">
            {tab !== 'otros' && <WooStatus store={tab} />}
            <Choice
              className="w-28"
              label="Transporte del mensaje"
              value={transport}
              options={SHIPMENT_TRANSPORTS.map((t) => ({ value: t, label: t }))}
              onChange={setTransport}
            />
            <Button variant="outline" onClick={() => setNewOpen(true)} title="Mensaje para un pedido suelto">
              <Plus /> Nuevo pedido
            </Button>
          </div>
        }
      />

      {!split ? (
        <EmptyDrop label="los listados de envíos" onFiles={(f) => void load(f)} />
      ) : tab === 'otros' ? (
        <ShipmentsTable list={list} orders={null} repeated={repeated} />
      ) : (
        <WooGate key={tab} store={tab} loading={<ShipmentsSkeleton store={tab} count={list.length} />}>
          {(client) => <StoreShipments store={tab} client={client} list={list} repeated={repeated} transport={transport} />}
        </WooGate>
      )}

      <NewMessageDialog key={String(newOpen)} open={newOpen} onOpenChange={setNewOpen} defaultStore={tab === 'otros' ? 'jowy' : tab} />
    </div>
  )
}

/** Tantas filas como envíos tiene el listado, hasta 8. */
function ShipmentsSkeleton({ store, count }: { store: WooStoreId; count: number }) {
  return (
    <TableSkeleton
      header={HEADER.filter((h) => !HIDDEN.includes(h))}
      rows={Math.min(Math.max(count, 1), 8)}
      label={`Cargando pedidos de ${WOO_STORES[store].name}…`}
    />
  )
}

/** Pedidos del listado de una tienda (getCompOrders), con tabla y mensajes. */
function StoreShipments({
  store,
  client,
  list,
  repeated,
  transport,
}: {
  store: WooStoreId
  client: WooReader
  list: Row[]
  repeated: Set<string>
  transport: string
}) {
  const [orders, setOrders] = useState<Record<string, WooOrder>>({})
  // Pedidos ya pedidos a WooCommerce (estén o no): al marcar o añadir un listado solo se piden los que faltan
  const [asked, setAsked] = useState<ReadonlySet<number>>(new Set())
  const [error, setError] = useState<string | null>(null)
  // Mensaje abierto. Su posición solo vale para la lista con la que se abrió: si cambia, se vuelve a la tabla
  const [open, setOpen] = useState<{ list: Row[]; index: number } | null>(null)
  const message = open?.list === list ? open.index : null
  const setMessage = (index: number | null) => setOpen(index === null ? null : { list, index })
  const missing = useMemo(() => [...new Set(shipmentOrderIds(list))].filter((id) => !asked.has(id)), [list, asked])
  const doReload = () => {
    setError(null)
    setOrders({})
    setAsked(new Set())
  }

  useEffect(() => {
    if (!missing.length || error) return
    let alive = true
    client.ordersByIds(missing).then(
      (r) => {
        if (!alive) return
        setOrders((prev) => ({ ...prev, ...Object.fromEntries(r.map((o) => [String(o.number), o])) }))
        setAsked((prev) => new Set([...prev, ...missing]))
      },
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      alive = false
    }
  }, [client, missing, error])

  if (error && missing.length) {
    return (
      <div className="flex items-center gap-3">
        <p className="text-sm text-destructive">❌ No se han podido cargar los pedidos: {error}</p>
        <Button variant="outline" size="sm" onClick={doReload}>
          <RefreshCw /> Reintentar
        </Button>
      </div>
    )
  }
  if (missing.length) return <ShipmentsSkeleton store={store} count={list.length} />
  if (message !== null) {
    return (
      <ShipmentMessage
        store={store}
        list={list}
        index={message}
        orders={orders}
        transport={transport}
        onIndex={setMessage}
        onClose={() => setMessage(null)}
        onOrderUpdated={(o) => setOrders((prev) => ({ ...prev, [String(o.number)]: o }))}
      />
    )
  }
  return (
    <ShipmentsTable
      list={list}
      orders={orders}
      repeated={repeated}
      store={store}
      onMessage={setMessage}
      onReload={doReload}
      onStatusChanged={(updated) =>
        setOrders((prev) => {
          const byId = new Map(updated.map((u) => [u.id, u.status]))
          return Object.fromEntries(Object.entries(prev).map(([n, o]) => [n, byId.has(o.id) ? { ...o, status: byId.get(o.id)! } : o]))
        })
      }
    />
  )
}

function ShipmentsTable({
  list,
  orders,
  repeated,
  store,
  onMessage,
  onReload,
  onStatusChanged,
}: {
  list: Row[]
  /** null en "Otros": sin WooCommerce. */
  orders: Record<string, WooOrder> | null
  /** Pedidos que están en más de un listado (shipmentKey). */
  repeated: Set<string>
  store?: WooStoreId
  onMessage?: (index: number) => void
  onReload?: () => void
  onStatusChanged?: (updated: { id: number; status: string }[]) => void
}) {
  const [selected, setSelected] = useState<unknown[][]>([])
  const [confirmOpen, setConfirmOpen] = useState<string[] | null>(null)
  // "Marcar como…" pendiente de confirmar
  const [marking, setMarking] = useState<{ status: WooWritableStatus; orders: WooOrder[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [clearSelection, setClearSelection] = useState(0)
  // La selección va por posición: si cambian los listados, se quita para no actuar sobre otros pedidos
  useEffect(() => setClearSelection((n) => n + 1), [list])

  const situationOf = (row: unknown[]) => String(row[HEADER.indexOf('SITUACIÓN')] ?? '')
  /** Marcar los seleccionados: solo los que cumplen la condición de ese estado (markSelectedOrdersAs). */
  const markSelected = (status: WooWritableStatus) => {
    const targets = selected
      .map((row) => ({ order: orders?.[String(row[0])], situation: situationOf(row) }))
      .filter((t) => t.order && STATUS_RULES[status](t.order, t.situation))
      .map((t) => t.order!)
    if (!targets.length) toast.error('No hay pedidos para actualizar.')
    else setMarking({ status, orders: targets })
  }
  const confirmMark = async () => {
    if (!store || !marking) return
    setBusy(true)
    try {
      const r = await setWooStatus(store, marking.orders.map((o) => o.id), marking.status)
      onStatusChanged?.(r.updated)
      const numberOf = new Map(marking.orders.map((o) => [o.id, o.number]))
      if (r.updated.length) toast.success(`Pedidos ${r.updated.map((u) => numberOf.get(u.id) ?? u.id).join(', ')} actualizados con éxito.`)
      for (const f of r.failed) toast.error(`Pedido ${numberOf.get(f.id) ?? f.id}: ${f.error}`, { duration: Infinity })
      setClearSelection((n) => n + 1)
    } catch (e) {
      toast.error(`WooCommerce: ${e instanceof Error ? e.message : String(e)}`, { duration: Infinity })
    } finally {
      setBusy(false)
      setMarking(null)
    }
  }

  const repeatedOrders = useMemo(
    () => new Set(list.filter((r) => repeated.has(shipmentKey(r) ?? '')).map(shipmentOrderNumber)),
    [list, repeated],
  )

  const { rows, indexOf } = useMemo(() => {
    const indexOf = new Map<unknown[], number>()
    const rows = list.map((r, i) => {
      const oN = shipmentOrderNumber(r)
      const order = oN !== null ? orders?.[oN] : undefined
      const status = orders && oN !== null ? (order ? (WOO_ORDER_STATUS[order.status] ?? order.status) : NOT_FOUND) : ''
      const row = [
        oN ?? '',
        status,
        wooInvoice(order)?.numberFormatted ?? '',
        r['F_DOC'] ?? '?',
        r['CLAVE'] ?? '?',
        r['F_SITUACION'] ?? '?',
        shipmentRefBase(r),
        r['NENVIO'] ?? '?',
        r['LOCALIZADOR'] ?? '?',
        r['NOMCONS'] ?? '?',
        r['POBLACION'] ?? '?',
      ]
      indexOf.set(row, i)
      return row
    })
    return { rows, indexOf }
  }, [list, orders])

  const urlOf = (row: unknown[]) => (store && row[0] ? wooOrderUrl(WOO_STORES[store], String(row[0])) : null)
  const openSelected = () => {
    const links = selected.map(urlOf).filter((l): l is string => !!l)
    if (links.length > 1) setConfirmOpen(links)
    else links.forEach((l) => window.open(l))
  }

  return (
    <div className="space-y-2">
      {orders && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" disabled={!selected.length} onClick={openSelected}>
            <ExternalLink /> Abrir pedidos{selected.length ? ` (${selected.length})` : ''}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={!selected.length} />}>
              Marcar seleccionados
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => markSelected('enviado')}>
                <PlaneTakeoff /> Enviado
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => markSelected('recordatorio-rese')}>
                <Star /> 1a Reseña
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => markSelected('completed')}>
                <CheckCircle /> Completado
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {onMessage && (
            <Button variant="outline" size="sm" className="ml-auto" onClick={() => onMessage(0)} disabled={!list.length}>
              <Eye /> Ver mensajes
            </Button>
          )}
          {onReload && (
            <Button variant="outline" size="icon-sm" title="Actualizar pedidos" onClick={onReload}>
              <RefreshCw />
            </Button>
          )}
        </div>
      )}
      <DataTable
        header={HEADER}
        rows={rows}
        filter="NOMBRE"
        hiddenColumns={HIDDEN}
        selectable={!!orders}
        onSelectionChange={setSelected}
        clearSelection={clearSelection}
        centered={['NPEDIDO', 'ESTADO']}
        facets={[
          ...(orders ? [{ column: 'ESTADO', options: [...Object.values(WOO_ORDER_STATUS), NOT_FOUND] }] : []),
          { column: 'SITUACIÓN', options: [...SHIPMENT_STATUS] },
          { column: 'F_DOC' },
        ]}
        empty="No hay envíos de esta marca en los listados marcados."
        cell={(title, value) => {
          if (title === 'NPEDIDO' && repeatedOrders.has(String(value))) {
            return (
              <span className="inline-flex items-center gap-1" title="Este pedido está en varios listados">
                {String(value)}
                <TriangleAlert className="size-3.5 text-amber-600 dark:text-amber-400" />
              </span>
            )
          }
          if (title === 'ESTADO') {
            if (value === NOT_FOUND) return <StatusBadge status="Incidencia" title="Pedido no encontrado en WooCommerce" />
            return <StatusBadge status={String(value)} />
          }
          if (title === 'SITUACIÓN') return <StatusBadge status={String(value)} />
          return undefined
        }}
        rowActions={
          orders && store
            ? (row) => {
                const order = orders[String(row[0])]
                return (
                  <RowActions
                    row={row}
                    index={indexOf.get(row) ?? 0}
                    url={urlOf(row)}
                    order={order}
                    onMessage={onMessage}
                    onMark={(status) => order && setMarking({ status, orders: [order] })}
                  />
                )
              }
            : undefined
        }
      />

      <Dialog open={!!marking} onOpenChange={(v) => !v && !busy && setMarking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Actualizar estado en WooCommerce</DialogTitle>
            <DialogDescription>
              Vas a marcar como <strong>{marking && WOO_ORDER_STATUS[marking.status]}</strong>{' '}
              {marking?.orders.length === 1 ? 'el pedido' : `estos ${marking?.orders.length} pedidos`} de {store && WOO_STORES[store].name}. ¿Quieres continuar?
            </DialogDescription>
          </DialogHeader>
          <p className="max-h-40 overflow-y-auto font-mono text-sm">{marking?.orders.map((o) => o.number).join(', ')}</p>
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => setMarking(null)}>
              Cancelar
            </Button>
            <Button disabled={busy} onClick={() => void confirmMark()}>
              {busy && <LoaderCircle className="animate-spin" />} Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!confirmOpen} onOpenChange={(v) => !v && setConfirmOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Abrir pedidos</DialogTitle>
            <DialogDescription>Esto abrirá {confirmOpen?.length} pestañas al mismo tiempo. ¿Quieres continuar?</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(null)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                confirmOpen?.forEach((l) => window.open(l))
                setConfirmOpen(null)
              }}
            >
              Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function RowActions({
  row,
  index,
  url,
  order,
  onMessage,
  onMark,
}: {
  row: unknown[]
  index: number
  url: string | null
  order: WooOrder | undefined
  onMessage?: (index: number) => void
  onMark: (status: WooWritableStatus) => void
}) {
  const name = String(row[HEADER.indexOf('NOMBRE')] ?? '')
  const situation = String(row[HEADER.indexOf('SITUACIÓN')] ?? '')
  const canSent = STATUS_RULES['enviado'](order, situation)
  const canReview = STATUS_RULES['recordatorio-rese'](order, situation)
  const canComplete = STATUS_RULES['completed'](order, situation)

  return (
    <>
      <Button variant="ghost" size="icon-sm" title="Ver mensaje" onClick={() => onMessage?.(index)}>
        <Eye />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" title="Más opciones" />}>
          <MoreVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={!url} onClick={() => url && window.open(url)}>
            <ExternalLink /> Abrir pedido
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={async () => {
              try {
                await copyToClipboard(name)
                toast.success(`"${name}" copiado al portapapeles.`)
              } catch {
                toast.error('No se pudo copiar el nombre.')
              }
            }}
          >
            <Copy /> Copiar nombre
          </DropdownMenuItem>
          {order && (canSent || canReview || canComplete) && <DropdownMenuSeparator />}
          {order && canSent && (
            <DropdownMenuItem onClick={() => onMark('enviado')}>
              <PlaneTakeoff /> Marcar como Enviado
            </DropdownMenuItem>
          )}
          {order && canReview && (
            <DropdownMenuItem onClick={() => onMark('recordatorio-rese')}>
              <Star /> Marcar como 1a Reseña
            </DropdownMenuItem>
          )}
          {order && canComplete && (
            <DropdownMenuItem onClick={() => onMark('completed')}>
              <CheckCircle /> Marcar como Completado
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
