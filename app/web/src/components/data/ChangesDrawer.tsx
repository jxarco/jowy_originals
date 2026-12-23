import { hasErrors } from '@jowy/shared'
import { FilePen, Save, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { discardAll, discardChange, saveDraft, setReviewHandler, useDraft } from '@/lib/draft'
import { masterSource, useMasterData } from '@/lib/master-data'
import { DiffView } from './DiffView'
import { IssuesList } from './IssuesList'

/**
 * Cajón de cambios: botón en la cabecera cuando hay cambios sin guardar en los datos maestros. Dentro, el diff de
 * todo lo tocado (cada cambio se puede descartar), los errores de la comprobación y "Guardar".
 */
export function ChangesDrawer() {
  const draft = useDraft()
  const data = useMasterData()
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  // Al subir una copia (Ajustes → Datos) se abre solo, para revisarla
  useEffect(() => {
    setReviewHandler((n) => {
      setNote(n)
      setOpen(true)
    })
    return () => setReviewHandler(null)
  }, [])

  if (!draft.count || !draft.diff || !draft.next) return null
  const blocking = hasErrors(draft.issues)
  const local = masterSource.kind === 'local'

  const save = async () => {
    setSaving(true)
    try {
      const { files } = await saveDraft(draft.next!, note.trim() || null)
      setNote('')
      setOpen(false)
      toast.success(
        local
          ? `Cambios guardados en este navegador.${files ? ` Descargado el ZIP con ${files === 1 ? 'el fichero' : `los ${files} ficheros`} para data/.` : ''}`
          : 'Cambios guardados.',
      )
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)} className="gap-2">
        <FilePen />
        <span className="max-sm:hidden">Cambios sin guardar</span>
        <Badge className="h-5 min-w-5 px-1.5 tabular-nums">{draft.count}</Badge>
      </Button>
      <SheetContent className="w-full sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Cambios en los datos</SheetTitle>
          <SheetDescription>
            {local
              ? 'Al guardar, la versión nueva se queda en este navegador y se descargan los ficheros de data/ que cambian, para subirlos al repo.'
              : 'Al guardar, la versión nueva se guarda para todos.'}
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4">
          {draft.issues.length > 0 && (
            <div className="space-y-2 rounded-lg border p-3">
              <div className="text-sm font-medium">{blocking ? 'Hay errores: corrígelos antes de guardar' : 'Avisos (se puede guardar igual)'}</div>
              <IssuesList issues={draft.issues} max={5} />
            </div>
          )}
          <DiffView diff={draft.diff} onDiscard={discardChange} />
        </div>
        <SheetFooter className="gap-2 border-t">
          <Input placeholder="Nota (opcional): qué y por qué" value={note} onChange={(e) => setNote(e.target.value)} />
          <div className="flex gap-2">
            <Button variant="ghost" className="text-destructive" onClick={() => {
                discardAll()
                setNote('')
                setOpen(false)
              }}
            >
              <Trash2 /> Descartar todo
            </Button>
            <Button className="ml-auto" disabled={!draft.canSave || saving} onClick={save} title={data.offline ? 'Sin conexión con los datos: no se puede guardar' : undefined}>
              <Save /> {saving ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
