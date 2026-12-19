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
  type WooClient,
  type WooOrder,
  type WooStoreId,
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

// "Seguimiento/Facturas" (cbl_tracking_app.js): listado de envíos de CBL/SEUR repartido por marca, cruzado con los
// pedidos de WooCommerce, y mensaje de seguimiento de cada envío. Solo lectura: facturar, notas y estados, desactivados.

const HEADER = ['NPEDIDO', 'ESTADO', 'NFACTURA', 'F_DOC', 'SITUACIÓN', 'F_SITUACION', 'REFERENCIA', 'NENVIO', 'LOCALIZADOR', 'NOMBRE', 'POBLACION']
const HIDDEN = ['F_SITUACION', 'REFERENCIA', 'NENVIO', 'LOCALIZADOR', 'POBLACION']
const NOT_FOUND = 'No encontrado'
const READ_ONLY = 'Solo lectura por ahora: hazlo desde la app actual'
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
        titleExtra={<ReadOnlyNote />}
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
                        <StoreLogo store={t.id} className="h-5" />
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
function StoreShipments({ store, client, list, transport }: { store: WooStoreId; client: WooClient; list: Row[]; transport: string }) {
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
    />
  )
}

function ShipmentsTable({
  list,
  orders,
  store,
  onMessage,
  onReload,
}: {
  list: Row[]
  /** null en "Otros": sin WooCommerce. */
  orders: Record<string, WooOrder> | null
  store?: WooStoreId
  onMessage?: (index: number) => void
  onReload?: () => void
}) {
  const [selected, setSelected] = useState<unknown[][]>([])
  const [confirmOpen, setConfirmOpen] = useState<string[] | null>(null)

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
              <DropdownMenuItem disabled title={READ_ONLY}>
                <PlaneTakeoff /> Enviado
              </DropdownMenuItem>
              <DropdownMenuItem disabled title={READ_ONLY}>
                <Star /> 1a Reseña
              </DropdownMenuItem>
              <DropdownMenuItem disabled title={READ_ONLY}>
                <CheckCircle /> Completado
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="text-xs text-muted-foreground">Marcar: solo lectura por ahora.</span>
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
            ? (row) => <RowActions row={row} index={indexOf.get(row) ?? 0} url={urlOf(row)} order={orders[String(row[0])]} onMessage={onMessage} />
            : undefined
        }
      />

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
}: {
  row: unknown[]
  index: number
  url: string | null
  order: WooOrder | undefined
  onMessage?: (index: number) => void
}) {
  const name = String(row[HEADER.indexOf('NOMBRE')] ?? '')
  const situation = String(row[HEADER.indexOf('SITUACIÓN')] ?? '')
  const st = order?.status
  // Mismas condiciones que la app actual para ofrecer cada cambio de estado
  const canSent = (st === 'processing' || st === 'on-hold') && order?.wpo_wcpdf_invoice_number !== ''
  const canReview = situation === 'Entregada' && (st === 'processing' || st === 'on-hold' || st === 'enviado')
  const canComplete = situation === 'Entregada' && (st === 'enviado' || st === 'recordatorio-rese')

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
            <DropdownMenuItem disabled title={READ_ONLY}>
              <PlaneTakeoff /> Marcar como Enviado (solo lectura)
            </DropdownMenuItem>
          )}
          {order && canReview && (
            <DropdownMenuItem disabled title={READ_ONLY}>
              <Star /> Marcar como 1a Reseña (solo lectura)
            </DropdownMenuItem>
          )}
          {order && canComplete && (
            <DropdownMenuItem disabled title={READ_ONLY}>
              <CheckCircle /> Marcar como Completado (solo lectura)
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  )
}
