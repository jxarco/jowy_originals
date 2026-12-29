import { LoaderCircle, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { BlockedNote, errorText, LotList, plural } from '@/components/history/lots'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { channelLabel } from '@/lib/dashboard'
import { fmtDateTime, type ImportDetail, importDetail, type ImportRow, ImportsError, KIND_LABEL, undoImport } from '@/lib/imports'

export interface Undone {
  ids: number[]
  deleted: number
  restored: number
}

/** "Se borrarán 3 líneas nuevas y 2 volverán a como estaban" (sin partes a cero). */
function undoSummary(created: number, restored: number): string {
  const parts = [
    created > 0 && `se borrará${created === 1 ? '' : 'n'} ${plural(created, 'línea nueva', 'líneas nuevas')}`,
    restored > 0 && `${plural(restored, 'línea volverá', 'líneas volverán')} a como estaba${restored === 1 ? '' : 'n'}`,
  ].filter(Boolean) as string[]
  const text = parts.length ? parts.join(' y ') : 'no hay líneas que cambiar'
  return text[0]!.toUpperCase() + text.slice(1)
}

/** Del más nuevo al más viejo: así un lote no bloquea a los anteriores que también se deshacen. */
const newestFirst = (rows: ImportRow[]) => [...rows].sort((a, b) => b.id - a.id)

/**
 * Deshace uno o varios lotes, de uno en uno. Si otro posterior que no está en la lista tocó sus líneas, deja añadirlo.
 * Si falla a medias, los ya deshechos se quedan así y el diálogo sigue con los que faltan.
 */
export function UndoDialog({
  rows,
  onClose,
  onShowLot,
  onUndone,
}: {
  rows: ImportRow[]
  onClose: () => void
  onShowLot: (id: number) => void
  onUndone: (r: Undone) => void
}) {
  const [lots, setLots] = useState(() => newestFirst(rows))
  // Se piden al abrir: lo que diga el diálogo tiene que ser lo que va a pasar
  const [details, setDetails] = useState<{ lots: ImportRow[]; list: ImportDetail[] } | { lots: ImportRow[]; error: string } | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const busy = progress !== null

  useEffect(() => {
    let alive = true
    Promise.all(lots.map((l) => importDetail(l.id))).then(
      (list) => alive && setDetails({ lots, list }),
      (e: unknown) => alive && setDetails({ lots, error: errorText(e) }),
    )
    return () => {
      alive = false
    }
  }, [lots])

  const current = details?.lots === lots ? details : null
  const ready = current && 'list' in current ? current.list : null
  const ids = new Set(lots.map((l) => l.id))
  const blockedBy = newestFirst([
    ...new Map((ready ?? []).flatMap((d) => d.blockedBy).filter((b) => !ids.has(b.id)).map((b) => [b.id, b])).values(),
  ])
  const created = (ready ?? []).reduce((n, d) => n + d.created, 0)
  const restored = (ready ?? []).reduce((n, d) => n + d.restored, 0)
  const one = lots.length === 1 ? lots[0]! : null

  const run = async () => {
    const done: Undone = { ids: [], deleted: 0, restored: 0 }
    let error: unknown = null
    for (const lot of lots) {
      setProgress(done.ids.length)
      try {
        const r = await undoImport(lot.id)
        done.deleted += r.deleted
        done.restored += r.restored
      } catch (e) {
        // Otra persona lo ha deshecho mientras tanto: ya está
        const undone = e instanceof ImportsError && (e.body?.import as ImportRow | undefined)?.undoneAt
        if (!undone) {
          error = e
          break
        }
      }
      done.ids.push(lot.id)
    }
    setProgress(null)
    if (done.ids.length) onUndone(done)
    if (!error) return onClose()
    const left = lots.length - done.ids.length
    toast.error(`No se ha${left === 1 ? '' : 'n'} podido deshacer ${plural(left, 'lote', 'lotes')}: ${errorText(error)}`, { duration: 10_000 })
    // Lista nueva: se vuelve a comprobar qué los bloquea
    setLots(lots.filter((l) => !done.ids.includes(l.id)))
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{one ? 'Deshacer lote' : `Deshacer ${lots.length} lotes`}</DialogTitle>
          <DialogDescription>
            {one
              ? `${channelLabel(one.channel)} · ${KIND_LABEL[one.kind] ?? one.kind}${one.fileName ? ` · ${one.fileName}` : ''} · de ${one.createdBy}, ${fmtDateTime(one.createdAt)}`
              : 'Revisa la lista antes de continuar.'}
          </DialogDescription>
        </DialogHeader>
        {!one && <LotList rows={lots} />}
        {!current ? (
          <Skeleton className="h-12" />
        ) : 'error' in current ? (
          <p className="text-sm text-destructive">
            No se ha{one ? '' : 'n'} podido comprobar {one ? 'el lote' : 'los lotes'}: {current.error}
          </p>
        ) : blockedBy.length ? (
          <BlockedNote blockedBy={blockedBy} many={!one} onShowLot={one ? onShowLot : undefined} />
        ) : one ? (
          <p className="text-sm">
            {undoSummary(created, restored)}. El lote pasa a la lista de deshechos
            {one.fileName ? ' y el fichero se podrá volver a cargar' : ''}. ¿Continuar?
          </p>
        ) : (
          <p className="text-sm">
            {created > 0 && `Se borrará${created === 1 ? '' : 'n'} ${plural(created, 'línea', 'líneas')} de pedidos, que dejan de contar en el Dashboard. `}
            {restored > 0 && 'Las líneas que solo se modificaron vuelven a como estaban. '}
            Los lotes pasan a la lista de deshechos y sus ficheros se podrán volver a cargar. ¿Continuar?
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cerrar
          </Button>
          {blockedBy.length > 0 ? (
            <Button variant="outline" onClick={() => setLots(newestFirst([...lots, ...blockedBy]))}>
              <Plus /> Añadir {plural(blockedBy.length, 'lote', 'lotes')} a la lista
            </Button>
          ) : (
            <Button variant="destructive" disabled={busy || !ready} onClick={() => void run()}>
              {busy && <LoaderCircle className="animate-spin" />}
              {one ? 'Deshacer' : busy ? `Deshaciendo ${progress + 1} de ${lots.length}…` : `Deshacer ${lots.length} lotes`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
