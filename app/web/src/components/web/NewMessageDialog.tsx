import { SHIPMENT_TRANSPORTS, trackingMessage, WOO_ORDER_STATUS, WOO_STORE_IDS, WOO_STORES, type WooStoreId } from '@jowy/shared'
import { Copy, FilePlus, LoaderCircle, Save, Send } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { copyToClipboard } from '@/lib/files'
import { parseInvoiceNumber, sendTrackingNote, setWooStatus, todayInput } from '@/lib/woo'
import { Choice, MessagePreview } from './Choice'
import { InvoiceDialog } from './InvoiceDialog'

/** "Nuevo pedido" (openMessageDialog): mensaje de seguimiento, nota, factura y estado de un pedido suelto. */
export function NewMessageDialog({
  open,
  onOpenChange,
  defaultStore,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  defaultStore: WooStoreId
}) {
  const [order, setOrder] = useState('')
  const [store, setStore] = useState<WooStoreId>(defaultStore)
  const [transport, setTransport] = useState('SEUR')
  const [tracking, setTracking] = useState('')
  const [status, setStatus] = useState('enviado')
  const message = trackingMessage(store, tracking, transport)
  const [confirmNote, setConfirmNote] = useState(false)
  const [sending, setSending] = useState(false)
  const [invoiceNumber, setInvoiceNumber] = useState('')
  const [invoiceDate, setInvoiceDate] = useState(todayInput)
  const [confirmInvoice, setConfirmInvoice] = useState<number | null>(null)
  const [confirmStatus, setConfirmStatus] = useState(false)
  const [saving, setSaving] = useState(false)

  const orderId = /^\d+$/.test(order.trim()) ? Number(order.trim()) : null
  const askNote = () => {
    if (!orderId || !tracking.trim()) toast.error('Rellena todos campos necesarios.')
    else setConfirmNote(true)
  }
  const askInvoice = () => {
    const n = parseInvoiceNumber(invoiceNumber)
    if (!orderId) toast.error('Escribe el número de pedido.')
    else if (n === null) toast.error('Escribe un número de factura válido.')
    else if (!invoiceDate) toast.error('Elige la fecha de factura.')
    else setConfirmInvoice(n)
  }
  const askStatus = () => {
    if (!orderId) toast.error('Escribe el número de pedido.')
    else setConfirmStatus(true)
  }
  const saveStatus = async () => {
    if (!orderId) return
    setSaving(true)
    try {
      const r = await setWooStatus(store, [orderId], status)
      if (r.updated.length) toast.success(`Pedido ${orderId} (${WOO_STORES[store].name}) marcado como ${WOO_ORDER_STATUS[status] ?? status}.`)
      for (const f of r.failed) toast.error(`Pedido ${f.id}: ${f.error}`, { duration: Infinity })
    } catch (e) {
      toast.error(`WooCommerce: ${e instanceof Error ? e.message : String(e)}`, { duration: Infinity })
    } finally {
      setSaving(false)
      setConfirmStatus(false)
    }
  }
  const sendNote = async () => {
    if (!orderId) return
    setSending(true)
    try {
      await sendTrackingNote(store, orderId, tracking.trim(), transport)
      toast.success(`Nota enviada al cliente del pedido ${orderId} (${WOO_STORES[store].name}).`)
      setTracking('')
    } catch (e) {
      toast.error(`WooCommerce: ${e instanceof Error ? e.message : String(e)}`, { duration: Infinity })
    } finally {
      setSending(false)
      setConfirmNote(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Seguimiento por pedido</DialogTitle>
          <DialogDescription>Genera el mensaje de seguimiento de un pedido que no viene en el listado.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
          <div className="space-y-3">
            <Row label="Número de pedido">
              <Input value={order} placeholder="00000" onChange={(e) => setOrder(e.target.value)} />
            </Row>
            <Separator />
            <Row label="Empresa">
              <Choice
                className="w-full"
                value={store}
                options={WOO_STORE_IDS.map((id) => ({ value: id, label: WOO_STORES[id].name }))}
                onChange={(v) => setStore(v as WooStoreId)}
              />
            </Row>
            <Row label="Transporte">
              <Choice className="w-full" value={transport} options={SHIPMENT_TRANSPORTS.map((t) => ({ value: t, label: t }))} onChange={setTransport} />
            </Row>
            <Row label="Número seguimiento">
              <Input value={tracking} placeholder="0A00MD00" onChange={(e) => setTracking(e.target.value)} />
            </Row>
            <Button variant="outline" className="w-full" onClick={askNote}>
              <Send /> Enviar nota al cliente
            </Button>
            <Separator />
            <Row label="Número de factura">
              <Input inputMode="numeric" placeholder="000000" value={invoiceNumber} onChange={(e) => setInvoiceNumber(e.target.value)} />
            </Row>
            <Row label="Fecha de factura">
              <Input type="date" value={invoiceDate} onChange={(e) => setInvoiceDate(e.target.value)} />
            </Row>
            <Button variant="outline" className="w-full" onClick={askInvoice}>
              <FilePlus /> Facturar
            </Button>
            <Separator />
            <Row label="Estado">
              <Choice
                className="w-full"
                value={status}
                options={Object.entries(WOO_ORDER_STATUS).map(([value, label]) => ({ value, label }))}
                onChange={setStatus}
              />
            </Row>
            <Button variant="outline" className="w-full" onClick={askStatus}>
              <Save /> Guardar estado
            </Button>
          </div>
          <div className="space-y-2">
            <MessagePreview html={message} />
            <Button
              className="w-full"
              onClick={async () => {
                try {
                  await copyToClipboard(message)
                  toast.success('Mensaje copiado al portapapeles.')
                } catch {
                  toast.error('No se pudo copiar el mensaje.')
                }
              }}
            >
              <Copy /> Copiar mensaje
            </Button>
          </div>
        </div>
      </DialogContent>

      {confirmInvoice !== null && orderId && (
        <InvoiceDialog
          open
          onOpenChange={(v) => !v && setConfirmInvoice(null)}
          store={store}
          orderId={orderId}
          number={confirmInvoice}
          date={invoiceDate}
          onDone={() => setInvoiceNumber('')}
        />
      )}

      <Dialog open={confirmStatus} onOpenChange={(v) => !v && !saving && setConfirmStatus(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Actualizar pedido</DialogTitle>
            <DialogDescription>
              Vas a marcar el pedido <strong>{orderId}</strong> de {WOO_STORES[store].name} como <strong>{WOO_ORDER_STATUS[status] ?? status}</strong> en
              WooCommerce. ¿Quieres continuar?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={() => setConfirmStatus(false)}>
              Cerrar
            </Button>
            <Button disabled={saving} onClick={() => void saveStatus()}>
              {saving && <LoaderCircle className="animate-spin" />} Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmNote} onOpenChange={(v) => !v && !sending && setConfirmNote(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Enviar nota al cliente</DialogTitle>
            <DialogDescription>
              Se va a enviar un mensaje al cliente del pedido <strong>{orderId}</strong> de {WOO_STORES[store].name} ({transport}, {tracking.trim()}). ¿Quieres
              continuar?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={sending} onClick={() => setConfirmNote(false)}>
              Cancelar
            </Button>
            <Button disabled={sending} onClick={() => void sendNote()}>
              {sending && <LoaderCircle className="animate-spin" />} Continuar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] items-center gap-2">
      <Label>{label}</Label>
      {children}
    </div>
  )
}
