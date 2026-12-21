import {
  type Row,
  SHIPMENT_STATUS,
  SHIPMENT_TRANSPORTS,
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
import { Copy, ExternalLink, PackageSearch, Eye, LoaderCircle, MoreVertical, PlaneTakeoff, Plus, RefreshCw, CheckCircle, Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table/data-table'
import { EmptyDrop } from '@/components/EmptyDrop'
import { FilePickerButton } from '@/components/FilePicker'
import { StoreLogo } from '@/components/icons/StoreLogo'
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
import { ReadOnlyNote, WooGate, WooStatus } from '@/components/web/WooGate'
import { useFileDrop } from '@/lib/drop'
import { copyToClipboard, readXlsxFiles } from '@/lib/files'
import { setWooStatus } from '@/lib/woo'

// "Seguimiento/Facturas" (cbl_tracking_app.js): listado de envíos de CBL/SEUR repartido por marca, cruzado con los
// pedidos de WooCommerce, y mensaje de seguimiento de cada envío. Solo lectura: facturar, notas y estados, desactivados.

const HEADER = ['NPEDIDO', 'ESTADO', 'NFACTURA', 'F_DOC', 'SITUACIÓN', 'F_SITUACION', 'REFERENCIA', 'NENVIO', 'LOCALIZADOR', 'NOMBRE', 'POBLACION']
const HIDDEN = ['F_SITUACION', 'REFERENCIA', 'NENVIO', 'LOCALIZADOR', 'POBLACION']
const NOT_FOUND = 'No encontrado'
// Cuándo se ofrece cada "Marcar como…": las mismas condiciones que la app actual (cbl_tracking_app.js)
const STATUS_RULES: Record<WooWritableStatus, (order: WooOrder | undefined, situation: string) => boolean> = {
  'enviado': (o) => (o?.status === 'processing' || o?.status === 'on-hold') && o?.wpo_wcpdf_invoice_number !== '',
  'recordatorio-rese': (o, sit) => sit === 'Entregada' && ['processing', 'on-hold', 'enviado'].includes(o?.status ?? ''),
  'completed': (o, sit) => sit === 'Entregada' && ['enviado', 'recordatorio-rese'].includes(o?.status ?? ''),
}
const TABS: { id: ShipmentGroup; name: string }[] = [...WOO_STORE_IDS.map((id) => ({ id, name: WOO_STORES[id].name })), { id: 'otros', name: 'Otros' }]

// El listado se queda al cambiar de pantalla (como en la app actual, hasta "Limpiar")
let loaded: { name: string; rows: Row[] } | null = null

export function WebTrackingPage() {
  const [file, setFile] = useState(loaded)
  const [tab, setTab] = useState<ShipmentGroup>('jowy')
  const [transport, setTransport] = useState('CBL')
  const [newOpen, setNewOpen] = useState(false)
  const split = useMemo(() => (file ? splitShipments(file.rows) : null), [file])

  const load = useCallback(async (files: File[]) => {
    try {
      const [first] = await readXlsxFiles(files.slice(0, 1), { raw: false, startRow: 0 })
      if (!first) return
      if (first.rows.length && !('REFERENCIA' in first.rows[0]!)) {
        toast.error(`"${first.name}" no parece un listado de envíos (no tiene REFERENCIA).`)
        return
      }
      loaded = first
      setFile(first)
      setTab('jowy')
      const s = splitShipments(first.rows)
      if (s.missingRef) toast.warning(`${s.missingRef} fila/s sin REFERENCIA: van a "Otros".`)
      toast.success(`${first.rows.length} envíos cargados de "${first.name}".`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useFileDrop({ label: 'el listado de envíos', onFiles: (f) => void load(f) })

  const list = split?.groups[tab] ?? []

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gestión de pedidos WEB"
        icon={PackageSearch}
        titleExtra={<ReadOnlyNote label="Notas y facturas: app actual" title="Marcar estados ya funciona aquí. Mandar el mensaje de seguimiento y facturar, todavía en la app actual." />}
        meta={
          <p className="text-sm text-muted-foreground">
            {file ? `${file.name} · ${file.rows.length} envíos` : 'Carga un listado de envíos (.xlsx) de CBL o SEUR.'}
          </p>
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
            {file && <FilePickerButton iconOnly label="Cargar otro listado" onFiles={(f) => void load(f)} />}
          </div>
        }
      />

      {!split ? (
        <EmptyDrop label="el listado de envíos" onFiles={(f) => void load(f)} />
      ) : tab === 'otros' ? (
        <ShipmentsTable list={list} orders={null} />
      ) : (
        <WooGate key={tab} store={tab}>
          {(client) => <StoreShipments key={`${tab}-${file?.name}`} store={tab} client={client} list={list} transport={transport} />}
        </WooGate>
      )}

      <NewMessageDialog key={String(newOpen)} open={newOpen} onOpenChange={setNewOpen} defaultStore={tab === 'otros' ? 'jowy' : tab} />
    </div>
  )
}

/** Pedidos del listado de una tienda (getCompOrders), con tabla y mensajes. */
function StoreShipments({ store, client, list, transport }: { store: WooStoreId; client: WooReader; list: Row[]; transport: string }) {
  const [reload, setReload] = useState(0)
  const [orders, setOrders] = useState<Record<string, WooOrder> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<number | null>(null)
  const doReload = () => {
    setOrders(null)
    setError(null)
    setReload((n) => n + 1)
  }

  useEffect(() => {
    let alive = true
    client.ordersByIds(shipmentOrderIds(list)).then(
      (r) => alive && setOrders(Object.fromEntries(r.map((o) => [String(o.number), o]))),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      alive = false
    }
  }, [client, list, reload])

  if (error) {
    return (
      <div className="flex items-center gap-3">
        <p className="text-sm text-destructive">❌ No se han podido cargar los pedidos: {error}</p>
        <Button variant="outline" size="sm" onClick={doReload}>
          <RefreshCw /> Reintentar
        </Button>
      </div>
    )
  }
  if (!orders) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" /> Cargando pedidos de {WOO_STORES[store].name}…
      </p>
    )
  }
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
      />
    )
  }
  return (
    <ShipmentsTable
      list={list}
      orders={orders}
      store={store}
      onMessage={setMessage}
      onReload={doReload}
      onStatusChanged={(updated) =>
        setOrders((prev) => {
          if (!prev) return prev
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
  store,
  onMessage,
  onReload,
  onStatusChanged,
}: {
  list: Row[]
  /** null en "Otros": sin WooCommerce. */
  orders: Record<string, WooOrder> | null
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
        empty="No hay envíos de esta marca en el listado."
        cell={(title, value) => {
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
