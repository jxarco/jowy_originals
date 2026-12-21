import {
  type Row,
  shipmentOrderId,
  shipmentRefBase,
  trackingMessage,
  WOO_STORES,
  type WooOrder,
  type WooStoreId,
  wooInvoice,
  wooOrderUrl,
} from '@jowy/shared'
import { ArrowLeft, ArrowRight, ArrowRightToLine, CircleAlert, Copy, ExternalLink, FilePlus, Table2 } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { copyToClipboard } from '@/lib/files'
import { parseInvoiceNumber, todayInput } from '@/lib/woo'
import { InvoiceDialog } from './InvoiceDialog'
import { MessagePreview } from './Choice'
import { StatusBadge } from './StatusBadge'

async function copy(text: string, what: string) {
  try {
    await copyToClipboard(text)
    toast.success(`${what} copiado al portapapeles.`)
  } catch {
    toast.error(`No se pudo copiar ${what.toLowerCase()}.`)
  }
}

/** Siguiente fila (desde `from`) con nº de pedido, o la siguiente si no hay ninguna (como "Siguiente (con #Pedido)"). */
export function nextWithOrder(list: Row[], from: number): number {
  for (let i = from + 1; i < list.length; i++) if (shipmentOrderId(list[i]!) !== null) return i
  return from + 1
}

/** Mensaje de seguimiento de una fila del listado (showMessages). */
export function ShipmentMessage({
  store,
  list,
  index,
  orders,
  transport,
  onIndex,
  onClose,
  onOrderUpdated,
}: {
  store: WooStoreId
  list: Row[]
  index: number
  orders: Record<string, WooOrder>
  transport: string
  onIndex: (i: number) => void
  onClose: () => void
  /** El pedido ha cambiado en WooCommerce (p. ej. al facturar). */
  onOrderUpdated?: (order: WooOrder) => void
}) {
  const row = list[index]
  if (!row) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-4">
          <p className="text-lg font-semibold">No hay más mensajes</p>
          <Button variant="outline" onClick={onClose}>
            <Table2 /> Volver a la tabla
          </Button>
        </CardContent>
      </Card>
    )
  }

  const orderId = shipmentOrderId(row)
  const order = orderId !== null ? orders[String(orderId)] : undefined
  const hasOrder = orderId !== null && !!order
  const invoice = wooInvoice(order)
  const message = trackingMessage(store, String(row['LOCALIZADOR'] ?? ''), transport)
  const name = String(row['NOMCONS'] ?? '')

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-1.5">
          <div className="flex items-center gap-1">
            <span className="text-2xl font-semibold">{name}</span>
            <Button variant="ghost" size="icon-sm" title="Copiar nombre" onClick={() => void copy(name, 'Nombre')}>
              <Copy />
            </Button>
          </div>
          <Field label="Población">{String(row['POBLACION'] ?? '')}</Field>
          <Field label="Situación">
            <StatusBadge status={String(row['CLAVE'] ?? '')} />
          </Field>
          <Field label="Número de envío">{String(row['NENVIO'] ?? '')}</Field>
          <Field label="Referencia">{shipmentRefBase(row)}</Field>
          <Field label="Número de pedido">
            {orderId !== null ? (
              <>
                {orderId}
                {!order && <span className="text-destructive"> · no encontrado en WooCommerce</span>}
              </>
            ) : (
              <span className="inline-flex items-center gap-1 text-destructive">
                <CircleAlert className="size-4" /> Sin número
              </span>
            )}
          </Field>
        </CardContent>
      </Card>

      {hasOrder && (
        <Card>
          <CardContent className="grid max-w-xl gap-3 sm:grid-cols-[auto_1fr] sm:items-center">
            {invoice ? (
              <>
                <Label>Factura (FT)</Label>
                <p className="font-medium">{invoice.numberFormatted}</p>
                <Label>Fecha de factura</Label>
                <p className="font-medium">{invoice.date}</p>
              </>
            ) : (
              <InvoiceForm
                key={order.id}
                store={store}
                orderId={order.id}
                note={{ tracking: String(row['LOCALIZADOR'] ?? ''), transport }}
                onDone={onOrderUpdated}
              />
            )}
          </CardContent>
        </Card>
      )}

      <MessagePreview html={message} />

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={onClose} title="Volver a la tabla">
          <Table2 /> Tabla
        </Button>
        <Button
          variant="outline"
          disabled={!hasOrder}
          title="Abrir pedido"
          nativeButton={false}
          render={hasOrder ? <a href={wooOrderUrl(WOO_STORES[store], orderId)} target="_blank" rel="noreferrer" /> : undefined}
        >
          <ExternalLink /> Abrir pedido
        </Button>
        <Button variant="outline" onClick={() => void copy(message, 'Mensaje')}>
          <Copy /> Copiar mensaje
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="icon" title="Anterior" disabled={index === 0} onClick={() => onIndex(index - 1)}>
            <ArrowLeft />
          </Button>
          <Button variant="outline" size="icon" title="Siguiente" onClick={() => onIndex(index + 1)}>
            <ArrowRight />
          </Button>
          <Button variant="outline" size="icon" title="Siguiente (con nº de pedido)" onClick={() => onIndex(nextWithOrder(list, index))}>
            <ArrowRightToLine />
          </Button>
          <span className="text-sm text-muted-foreground tabular-nums">
            {index + 1}/{list.length}
          </span>
        </div>
      </div>
    </div>
  )
}

/** Número y fecha de factura y botón Facturar (con confirmación) de un pedido sin factura. */
function InvoiceForm({
  store,
  orderId,
  note,
  onDone,
}: {
  store: WooStoreId
  orderId: number
  note: { tracking: string; transport: string }
  onDone?: (order: WooOrder) => void
}) {
  const [number, setNumber] = useState('')
  const [date, setDate] = useState(todayInput)
  const [confirm, setConfirm] = useState<number | null>(null)
  const ask = () => {
    const n = parseInvoiceNumber(number)
    if (n === null) toast.error('Escribe un número de factura válido.')
    else if (!date) toast.error('Elige la fecha de factura.')
    else setConfirm(n)
  }
  return (
    <>
      <Label htmlFor="invoice-number">Número de factura</Label>
      <Input
        id="invoice-number"
        inputMode="numeric"
        placeholder="000000"
        value={number}
        onChange={(e) => setNumber(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && ask()}
      />
      <Label htmlFor="invoice-date">Fecha de factura</Label>
      <Input id="invoice-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      <span />
      <Button onClick={ask}>
        <FilePlus /> Facturar
      </Button>
      {confirm !== null && (
        <InvoiceDialog
          open
          onOpenChange={(v) => !v && setConfirm(null)}
          store={store}
          orderId={orderId}
          number={confirm}
          date={date}
          note={note}
          onDone={onDone}
        />
      )}
    </>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 text-sm">
      <span className="font-light text-muted-foreground">{label}</span>
      <span className="flex items-center font-medium">{children}</span>
    </div>
  )
}
