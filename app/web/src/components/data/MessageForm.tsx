import { hasErrors, type Issue, type MessageRecord, validateMessage } from '@jowy/shared'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { draftMessage, draftRemoveMessage, useDraft } from '@/lib/draft'
import { FormField } from './form'

// Mensaje de atención al cliente (hoja MENSAJES). Va al borrador.

export function MessageForm({ open, onOpenChange, message }: { open: boolean; onOpenChange: (open: boolean) => void; message: MessageRecord | null }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">{open && <MessageFormBody message={message} onClose={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  )
}

function MessageFormBody({ message, onClose }: { message: MessageRecord | null; onClose: () => void }) {
  const draft = useDraft()
  const [m, setM] = useState<MessageRecord>(() => message ?? { title: '', message: '', type: null, image: null })
  const record: MessageRecord = { title: m.title.trim(), message: m.message, type: m.type?.trim() || null, image: m.image?.trim() || null }
  const taken = record.title !== message?.title && !!draft.next?.messages.some((x) => x.title === record.title)
  const issues: Issue[] = [
    ...validateMessage(record),
    ...(taken ? [{ level: 'error' as const, area: 'messages' as const, key: record.title, field: 'title', message: 'Ya hay un mensaje con ese título.' }] : []),
  ]
  const types = [...new Set((draft.next?.messages ?? []).map((x) => x.type ?? 'info'))].sort()

  const submit = () => {
    draftMessage(record, message?.title)
    toast.success(`"${record.title}": cambio añadido. Guárdalo desde "Cambios sin guardar".`)
    onClose()
  }
  const remove = () => {
    if (!message) return
    draftRemoveMessage(message.title)
    toast.success(`"${message.title}": se quitará al guardar.`)
    onClose()
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{message ? 'Editar mensaje' : 'Nuevo mensaje'}</DialogTitle>
        <DialogDescription>Respuesta tipo de atención al cliente.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-[1fr_10rem]">
        <FormField label="Título" issues={issues} field="title">
          <Input value={m.title} onChange={(e) => setM({ ...m, title: e.target.value })} />
        </FormField>
        <FormField label="Tipo" hint={`Para filtrar (${types.join(', ')})`}>
          <Input value={m.type ?? ''} placeholder="info" onChange={(e) => setM({ ...m, type: e.target.value })} />
        </FormField>
        <FormField label="Texto" issues={issues} field="message" className="sm:col-span-2">
          <Textarea rows={10} value={m.message} onChange={(e) => setM({ ...m, message: e.target.value })} />
        </FormField>
        <FormField label="Imagen (URL, opcional)" className="sm:col-span-2">
          <Input value={m.image ?? ''} onChange={(e) => setM({ ...m, image: e.target.value })} />
        </FormField>
      </div>
      <DialogFooter className="gap-2">
        {message && (
          <Button variant="ghost" className="mr-auto text-destructive" onClick={remove}>
            <Trash2 /> Quitar mensaje
          </Button>
        )}
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button disabled={hasErrors(issues)} onClick={submit}>
          {message ? 'Guardar cambio' : 'Añadir'}
        </Button>
      </DialogFooter>
    </>
  )
}
