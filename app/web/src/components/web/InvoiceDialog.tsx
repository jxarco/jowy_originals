import { WOO_STORES, type WooOrder, type WooStoreId, wooOrderUrl } from '@jowy/shared'
import { LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { invoiceTimestamp, sendTrackingNote, setWooInvoice } from '@/lib/woo'

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * "Facturar en WooCommerce": confirma número y fecha y factura. Con `note`, ofrece además mandar antes la nota de
 * seguimiento al cliente (marcado por defecto, como la app actual).
 */
export function InvoiceDialog({
  open,
  onOpenChange,
  store,
  orderId,
  number,
  date,
  note,
  onDone,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  store: WooStoreId
  /** Id del pedido en WooCommerce. */
  orderId: number
  number: number
  /** AAAA-MM-DD */
  date: string
  note?: { tracking: string; transport: string } | null
  onDone?: (order: WooOrder) => void
}) {
  const [withNote, setWithNote] = useState(true)
  const [busy, setBusy] = useState(false)
  const [y, m, d] = date.split('-')
  const prefix = WOO_STORES[store].invoicePrefix

  const run = async () => {
    const timestamp = invoiceTimestamp(date)
    if (timestamp === null) {
      toast.error('Fecha de factura no válida.')
      return
    }
    setBusy(true)
    try {
      if (note && withNote) {
        try {
          await sendTrackingNote(store, orderId, note.tracking.trim(), note.transport)
        } catch (e) {
          toast.error(`WooCommerce (nota): ${errorText(e)}`, { duration: Infinity })
          return
        }
      }
      const order = await setWooInvoice(store, orderId, number, timestamp)
      onDone?.(order)
      toast.success(`Pedido ${orderId} facturado (${prefix}${String(number).padStart(6, '0')}).`, {
        action: { label: 'Ver', onClick: () => window.open(wooOrderUrl(WOO_STORES[store], orderId), '_blank', 'noreferrer') },
      })
      onOpenChange(false)
    } catch (e) {
      toast.error(`WooCommerce (factura): ${errorText(e)}`, { duration: Infinity })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => !busy && onOpenChange(v)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Facturar en WooCommerce</DialogTitle>
          <DialogDescription>
            Vas a facturar con estos datos el pedido <strong>{orderId}</strong> de {WOO_STORES[store].name}. Revisa los datos antes de continuar.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2 text-sm">
          <span className="text-muted-foreground">Número de factura</span>
          <span className="font-medium tabular-nums">
            {number} <span className="text-muted-foreground">({prefix}{String(number).padStart(6, '0')})</span>
          </span>
          <span className="text-muted-foreground">Fecha de factura</span>
          <span className="font-medium tabular-nums">{y && m && d ? `${Number(d)}/${Number(m)}/${y}` : '—'}</span>
        </div>
        {note && (
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox checked={withNote} onCheckedChange={(v) => setWithNote(!!v)} disabled={busy} />
            Añadir nota de seguimiento ({note.transport}, {note.tracking || 'sin localizador'})
          </Label>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={() => onOpenChange(false)} autoFocus>
            Cerrar
          </Button>
          <Button disabled={busy} onClick={() => void run()}>
            {busy && <LoaderCircle className="animate-spin" />} Continuar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
