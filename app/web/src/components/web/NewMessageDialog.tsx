import { SHIPMENT_TRANSPORTS, trackingMessage, WOO_ORDER_STATUS, WOO_STORE_IDS, WOO_STORES, type WooStoreId } from '@jowy/shared'
import { Copy, FilePlus, Save, Send } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { copyToClipboard } from '@/lib/files'
import { Choice, MessagePreview } from './Choice'

const READ_ONLY = 'Solo lectura por ahora: hazlo desde la app actual'

/** "Nuevo pedido" (openMessageDialog): mensaje de seguimiento para un pedido suelto. Las escrituras, desactivadas. */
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
            <Button variant="outline" className="w-full" disabled title={READ_ONLY}>
              <Send /> Enviar nota al cliente (solo lectura)
            </Button>
            <Separator />
            <Row label="Número de factura">
              <Input disabled placeholder="000000" />
            </Row>
            <Button variant="outline" className="w-full" disabled title={READ_ONLY}>
              <FilePlus /> Facturar (solo lectura)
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
            <Button variant="outline" className="w-full" disabled title={READ_ONLY}>
              <Save /> Guardar estado (solo lectura)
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
