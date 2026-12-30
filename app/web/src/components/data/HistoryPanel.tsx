import { contentOf, type Dataset, type DatasetVersion, diffCount, diffDatasets } from '@jowy/shared'
import { Eye, History, RotateCcw, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { isRestore, masterSource, reloadMasterData, setCurrentDataset, useMasterData } from '@/lib/master-data'
import { DiffView } from './DiffView'

// Historial de versiones de los datos: qué cambió en cada una y "volver a esta" (crea una versión nueva con su
// contenido, así nada se pierde). Eliminar es para siempre: pide escribir el id. En local, las guardadas en este navegador; en Cloudflare, las de todos (R2).

const when = (v: DatasetVersion) => (v.author === null ? 'Datos iniciales' : new Date(v.createdAt).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }))

export function HistoryPanel() {
  const data = useMasterData()
  const currentId = data.dataset?.version.id
  const [versions, setVersions] = useState<DatasetVersion[] | null>(null)
  const [open, setOpen] = useState<{ v: DatasetVersion; ds: Dataset; prev: Dataset | null } | null>(null)
  const [asking, setAsking] = useState<DatasetVersion | null>(null)
  const [deleting, setDeleting] = useState<number | null>(null)
  const [typed, setTyped] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let alive = true
    masterSource.history().then((h) => alive && setVersions(h))
    return () => {
      alive = false
    }
  }, [currentId])

  const show = async (i: number) => {
    const v = versions![i]!
    const [ds, prev] = await Promise.all([masterSource.get(v.id), versions![i + 1] ? masterSource.get(versions![i + 1]!.id) : Promise.resolve(null)])
    if (!ds) return toast.error('Esa versión ya no está guardada.')
    setOpen({ v, ds, prev })
  }

  const restore = async (v: DatasetVersion) => {
    setSaving(true)
    try {
      setCurrentDataset(await masterSource.restore(v.id))
      setAsking(null)
      toast.success('Hecho: los datos vuelven a esa versión (como versión nueva).')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const remove = async (v: DatasetVersion) => {
    setSaving(true)
    try {
      await masterSource.remove(v, versions![0]!)
      toast.success('Versión eliminada.')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
    // También si ha fallado: puede que la lista de la pantalla ya no sea la buena
    try {
      await reloadMasterData()
      setVersions(await masterSource.history())
    } catch {
      // Sin conexión: se queda la lista que había
    }
    setDeleting(null)
    setSaving(false)
  }

  if (!versions) return <Skeleton className="h-40" />
  // Un mismo contenido puede salir varias veces (al volver a una versión): la actual es la primera
  const currentAt = versions.findIndex((v) => v.id === currentId)
  // Una vuelta atrás es una copia: se vuelve a la original, salvo que ya no esté
  const isCopy = (v: DatasetVersion) => isRestore(v) && versions.some((o) => o.id === v.id && !isRestore(o))
  // En el servidor la actual es siempre la primera, aunque aquí aún no se hayan cargado sus datos
  const removingCurrent = deleting !== null && deleting === (masterSource.kind === 'worker' ? 0 : currentAt)
  const removing = deleting === null ? null : versions[deleting]
  const next = removingCurrent ? versions[deleting! + 1] : undefined
  const shared = !!removing && versions.some((v, i) => i !== deleting && v.id === removing.id)
  const confirmed = !!removing && typed.trim().toLowerCase() === removing.id.slice(0, 8)
  const diff = open?.prev ? diffDatasets(contentOf(open.prev), contentOf(open.ds)) : null

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {masterSource.kind === 'local'
          ? 'Versiones guardadas en este navegador (las 30 últimas).'
          : 'Todas las versiones guardadas.'}
      </p>
      <ul className="divide-y rounded-xl border">
        {versions.map((v, i) => (
          <li key={`${v.id}-${i}`} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
            <History className="size-4 shrink-0 text-muted-foreground" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-medium">
                {when(v)}
                {i === currentAt && <Badge variant="outline">Actual</Badge>}
              </div>
              <div className="truncate text-xs text-muted-foreground">
                {v.author ?? 'App'} · {v.note ?? 'Sin nota'} · <span className="font-mono">{v.id.slice(0, 8)}</span>
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => show(i)}>
              <Eye /> Ver
            </Button>
            {i !== currentAt && !isCopy(v) && (
              <Button variant="outline" size="sm" onClick={() => setAsking(v)}>
                <RotateCcw /> Volver a esta
              </Button>
            )}
            {/* Los datos iniciales (sin autor) son los de la app, no un guardado; y siempre tiene que quedar una versión */}
            {v.author !== null && versions.length > 1 && (
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Eliminar versión"
                title="Eliminar versión"
                onClick={() => {
                  setTyped('')
                  setDeleting(i)
                }}
              >
                <Trash2 />
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Dialog open={!!asking} onOpenChange={(o) => !o && !saving && setAsking(null)}>
        <DialogContent>
          {asking && (
            <>
              <DialogHeader>
                <DialogTitle>¿Volver a esta versión?</DialogTitle>
                <DialogDescription>
                  {masterSource.kind === 'local' ? 'Pasa a ser la actual en este navegador.' : 'Pasa a ser la actual para todos.'} Se guarda como una versión nueva y las demás siguen en el historial.
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border px-3 py-2 text-sm">
                <div className="font-medium">{when(asking)}</div>
                <div className="text-xs break-words text-muted-foreground">
                  {asking.author ?? 'App'} · {asking.note ?? 'Sin nota'} · <span className="font-mono">{asking.id.slice(0, 8)}</span>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" disabled={saving} onClick={() => setAsking(null)}>
                  Cancelar
                </Button>
                <Button disabled={saving} onClick={() => restore(asking)}>
                  <RotateCcw /> Volver a esta
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(o) => !o && !saving && setDeleting(null)}>
        <DialogContent>
          {removing && (
            <form
              className="contents"
              onSubmit={(e) => {
                e.preventDefault()
                if (confirmed && !saving) void remove(removing)
              }}
            >
              <DialogHeader>
                <DialogTitle>¿Eliminar esta versión?</DialogTitle>
                <DialogDescription>
                  {shared
                    ? 'Se quita del historial y no se puede recuperar. Otra versión tiene los mismos datos, así que se podrá seguir volviendo a ellos desde esa.'
                    : 'Se borra para siempre: no se podrá recuperar ni volver a ella.'}
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border px-3 py-2 text-sm">
                <div className="font-medium">{when(removing)}</div>
                <div className="text-xs break-words text-muted-foreground">
                  {removing.author ?? 'App'} · {removing.note ?? 'Sin nota'} · <span className="font-mono">{removing.id.slice(0, 8)}</span>
                </div>
              </div>
              {next && (
                <p className="text-sm text-destructive">
                  Es la versión actual. {masterSource.kind === 'local' ? 'Pasará' : 'Para todos, pasará'} a ser la actual la anterior: {when(next)} ({next.note ?? 'sin nota'}).
                </p>
              )}
              <div className="space-y-2">
                <Label htmlFor="delete-version-id" className="block font-normal">
                  Escribe <span className="font-mono font-medium">{removing.id.slice(0, 8)}</span> para confirmar
                </Label>
                <Input id="delete-version-id" className="font-mono" value={typed} onChange={(e) => setTyped(e.target.value)} disabled={saving} autoFocus autoComplete="off" autoCapitalize="none" spellCheck={false} />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" disabled={saving} onClick={() => setDeleting(null)}>
                  Cancelar
                </Button>
                <Button type="submit" variant="destructive" disabled={saving || !confirmed}>
                  <Trash2 /> Eliminar
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="w-full sm:max-w-lg">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{when(open.v)}</SheetTitle>
                <SheetDescription>{open.prev ? 'Cambios respecto a la versión anterior.' : 'Primera versión: los ficheros de data/.'}</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
                {diff && diffCount(diff) ? <DiffView diff={diff} /> : <p className="text-sm text-muted-foreground">{open.prev ? 'Sin cambios.' : `${open.ds.products.length} productos, ${open.ds.skuMap.length} SKUs en el mapa, ${open.ds.messages.length} mensajes.`}</p>}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  )
}
