import { LoaderCircle, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { channelLabel } from '@/lib/dashboard'
import { deleteImport, fmtDateTime, type ImportRow, KIND_LABEL, listImports } from '@/lib/imports'

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * Lotes deshechos, debajo de los activos en Historial. Sus líneas ya no están: aquí solo queda el registro, que se puede
 * eliminar del todo. Si no hay ninguno (con los filtros puestos), no sale nada. `reload` cambia para volver a leerlos.
 */
export function UndoneLots({ channel, kind, mine, reload }: { channel?: string; kind?: string; mine: boolean; reload: number }) {
  const [list, setList] = useState<{ filters: string; rows: ImportRow[]; more: boolean } | { filters: string; error: string } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [deleting, setDeleting] = useState<ImportRow | null>(null)
  const [again, setAgain] = useState(0)

  // Al recargar con los mismos filtros se deja lo que había hasta que llegue lo nuevo
  const filters = `${channel ?? ''}|${kind ?? ''}|${mine}`
  const current = list?.filters === filters ? list : null

  useEffect(() => {
    let alive = true
    listImports({ channel, kind, mine, undone: true }).then(
      (r) => alive && setList({ filters, rows: r.imports, more: r.more }),
      (e: unknown) => alive && setList({ filters, error: errorText(e) }),
    )
    return () => {
      alive = false
    }
  }, [channel, kind, mine, filters, reload, again])

  if (!current) return null
  if ('rows' in current && !current.rows.length) return null

  const loadMore = async () => {
    if (!('rows' in current)) return
    setLoadingMore(true)
    try {
      const r = await listImports({ channel, kind, mine, undone: true, before: current.rows[current.rows.length - 1]!.id })
      setList((l) => (l === current ? { ...current, rows: [...current.rows, ...r.imports], more: r.more } : l))
    } catch (e) {
      toast.error(`No se han podido cargar más lotes: ${errorText(e)}`)
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <section className="space-y-4" aria-labelledby="undone-lots">
      <div className="flex items-center gap-3 pt-2">
        <h2 id="undone-lots" className="font-medium">
          Lotes deshechos
        </h2>
        <Separator className="flex-1" />
      </div>
      {'error' in current ? (
        <p className="text-sm text-destructive">No se han podido leer los lotes deshechos: {current.error}</p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Sus líneas ya no están en el historial ni cuentan en el Dashboard. Aquí solo queda el registro.</p>
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="pl-4">Fecha</TableHead>
                  <TableHead className="hidden xl:table-cell">Quién</TableHead>
                  <TableHead>Canal · paso</TableHead>
                  <TableHead>Fichero</TableHead>
                  <TableHead>Deshecho</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {current.rows.map((row) => (
                  <TableRow key={row.id} className="text-muted-foreground">
                    <TableCell className="pl-4 tabular-nums">{fmtDateTime(row.createdAt)}</TableCell>
                    <TableCell className="hidden max-w-40 truncate xl:table-cell" title={row.createdBy}>
                      {row.createdBy}
                    </TableCell>
                    <TableCell>
                      {channelLabel(row.channel)} · {KIND_LABEL[row.kind] ?? row.kind}
                    </TableCell>
                    <TableCell className="max-w-48 truncate" title={row.fileName ?? undefined}>
                      {row.fileName ?? '—'}
                    </TableCell>
                    <TableCell className="max-w-40 truncate text-xs" title={row.undoneBy ?? undefined}>
                      {row.undoneAt && fmtDateTime(row.undoneAt)}
                      <br />
                      {row.undoneBy}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" className="text-destructive" onClick={() => setDeleting(row)}>
                        <Trash2 /> Eliminar
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {current.more && (
              <div className="flex justify-center border-t p-2">
                <Button variant="ghost" size="sm" disabled={loadingMore} onClick={() => void loadMore()}>
                  {loadingMore && <LoaderCircle className="animate-spin" />} Cargar más
                </Button>
              </div>
            )}
          </div>
        </>
      )}
      {deleting && (
        <DeleteDialog
          row={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            setAgain((n) => n + 1)
            toast.success('Lote eliminado.')
          }}
        />
      )}
    </section>
  )
}

function DeleteDialog({ row, onClose, onDeleted }: { row: ImportRow; onClose: () => void; onDeleted: () => void }) {
  const [busy, setBusy] = useState(false)

  const run = async () => {
    setBusy(true)
    try {
      await deleteImport(row.id)
      onDeleted()
    } catch (e) {
      toast.error(`No se ha podido eliminar: ${errorText(e)}`, { duration: Infinity })
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Eliminar lote</DialogTitle>
          <DialogDescription>
            {channelLabel(row.channel)} · {KIND_LABEL[row.kind] ?? row.kind}
            {row.fileName ? ` · ${row.fileName}` : ''} · de {row.createdBy}, {fmtDateTime(row.createdAt)}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm">Se borrará para siempre el registro de este lote. No se puede recuperar. ¿Continuar?</p>
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cerrar
          </Button>
          <Button variant="destructive" disabled={busy} onClick={() => void run()}>
            {busy && <LoaderCircle className="animate-spin" />} Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
