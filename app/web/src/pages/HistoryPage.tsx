import { HISTORY_CHANNELS } from '@jowy/shared'
import { ChevronDown, ChevronRight, History, LoaderCircle, RotateCcw, TriangleAlert, Undo2 } from 'lucide-react'
import { Fragment, useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { HistoryDot } from '@/components/platform/HistoryDot'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Choice } from '@/components/web/Choice'
import { channelLabel } from '@/lib/dashboard'
import { checkHistory } from '@/lib/history'
import {
  fmtDateTime,
  type ImportDetail,
  importDetail,
  type ImportRow,
  KIND_LABEL,
  LINE_STATUS_LABEL,
  listImports,
  undoImport,
} from '@/lib/imports'
import { cn } from '@/lib/utils'

// Historial (README §20): los lotes que la app ha guardado en D1, del más nuevo al más viejo. Cada uno se puede abrir
// para ver sus líneas y deshacer (borra las líneas que creó y devuelve a como estaban las que modificó).

const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))

const CHANNEL_OPTIONS = [{ value: 'all', label: 'Todos los canales' }, ...HISTORY_CHANNELS.map((c) => ({ value: c, label: channelLabel(c) }))]
const KIND_OPTIONS = [{ value: 'all', label: 'Todos los pasos' }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))]

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "Se borrarán 3 líneas nuevas y 2 volverán a como estaban" (sin partes a cero). */
function undoSummary(created: number, restored: number): string {
  const parts = [
    created > 0 && `se borrará${created === 1 ? '' : 'n'} ${plural(created, 'línea nueva', 'líneas nuevas')}`,
    restored > 0 && `${plural(restored, 'línea volverá', 'líneas volverán')} a como estaba${restored === 1 ? '' : 'n'}`,
  ].filter(Boolean) as string[]
  const text = parts.length ? parts.join(' y ') : 'no hay líneas que cambiar'
  return text[0]!.toUpperCase() + text.slice(1)
}

/** AAAA-MM-DD → d/m/aaaa */
const fmtDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return y && m && d ? `${Number(d)}/${Number(m)}/${y}` : iso
}

const lotName = (i: ImportRow) => `${channelLabel(i.channel)} · ${KIND_LABEL[i.kind] ?? i.kind} · ${fmtDateTime(i.createdAt)}`

export function HistoryPage() {
  const [params, setParams] = useSearchParams()
  const channel = params.get('canal') ?? 'all'
  const [kind, setKind] = useState('all')
  const [mine, setMine] = useState(false)
  // Cada respuesta va con la clave de sus filtros: al cambiarlos, lo anterior deja de valer y sale "cargando"
  const [list, setList] = useState<{ key: string; rows: ImportRow[]; more: boolean } | { key: string; error: string } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const [details, setDetails] = useState<Record<number, ImportDetail | 'loading' | { error: string }>>({})
  const [undoing, setUndoing] = useState<ImportRow | null>(null)
  const [reload, setReload] = useState(0)

  const filters = { channel: channel === 'all' ? undefined : channel, kind: kind === 'all' ? undefined : kind, mine }
  const key = `${channel}|${kind}|${mine}|${reload}`
  const current = list?.key === key ? list : null
  const rows = current && 'rows' in current ? current.rows : null
  const more = current && 'rows' in current ? current.more : false
  const error = current && 'error' in current ? current.error : null
  const setRows = (f: (rows: ImportRow[]) => ImportRow[]) =>
    setList((l) => (l && 'rows' in l ? { ...l, rows: f(l.rows) } : l))

  useEffect(() => {
    let alive = true
    const [c, k, m] = key.split('|')
    listImports({ channel: c === 'all' ? undefined : c, kind: k === 'all' ? undefined : k, mine: m === 'true' }).then(
      (r) => alive && setList({ key, rows: r.imports, more: r.more }),
      (e: unknown) => alive && setList({ key, error: errorText(e) }),
    )
    return () => {
      alive = false
    }
  }, [key])

  const loadMore = async () => {
    if (!rows?.length) return
    setLoadingMore(true)
    try {
      const r = await listImports({ ...filters, before: rows[rows.length - 1]!.id })
      setList({ key, rows: [...rows, ...r.imports], more: r.more })
    } catch (e) {
      toast.error(`No se han podido cargar más lotes: ${errorText(e)}`)
    } finally {
      setLoadingMore(false)
    }
  }

  const loadDetail = useCallback(async (id: number): Promise<ImportDetail | null> => {
    setDetails((d) => ({ ...d, [id]: 'loading' }))
    try {
      const d = await importDetail(id)
      setDetails((all) => ({ ...all, [id]: d }))
      return d
    } catch (e) {
      setDetails((all) => ({ ...all, [id]: { error: errorText(e) } }))
      return null
    }
  }, [])

  const toggle = (id: number) => {
    if (open === id) return setOpen(null)
    setOpen(id)
    if (!details[id] || (typeof details[id] === 'object' && 'error' in details[id])) void loadDetail(id)
  }

  const askUndo = (row: ImportRow) => {
    setUndoing(row)
    // Siempre fresco: lo que diga el diálogo tiene que ser lo que va a pasar
    void loadDetail(row.id)
  }

  const onUndone = (row: ImportRow, r: { deleted: number; restored: number; undoneAt: string; undoneBy: string }) => {
    setRows((all) => all.map((x) => (x.id === row.id ? { ...x, undoneAt: r.undoneAt, undoneBy: r.undoneBy } : x)))
    // Las líneas de este lote y de los anteriores han cambiado
    setDetails({})
    setOpen(null)
    toast.success(`Lote deshecho: ${plural(r.deleted, 'línea borrada', 'líneas borradas')}, ${plural(r.restored, 'restaurada', 'restauradas')}.`)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Historial"
        icon={History}
        titleExtra={<HistoryDot link={false} />}
        meta={<p className="text-muted-foreground">Cada fichero de pedidos o etiquetas que pasa por la app queda apuntado aquí para las ventas del Dashboard. Si se cargó uno por error, se puede deshacer.</p>}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Choice
          value={channel}
          options={CHANNEL_OPTIONS}
          onChange={(v) => setParams(v === 'all' ? {} : { canal: v }, { replace: true })}
          className="w-48"
          label="Canal"
        />
        <Choice value={kind} options={KIND_OPTIONS} onChange={setKind} className="w-40" label="Paso" />
        <Label className="ml-2 flex items-center gap-2 font-normal">
          <Switch checked={mine} onCheckedChange={(v) => setMine(!!v)} /> Solo los míos
        </Label>
        <Button variant="ghost" size="icon" className="ml-auto" title="Recargar" onClick={() => setReload((n) => n + 1)}>
          <RotateCcw />
        </Button>
      </div>

      {error ? (
        <div className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
          <p>
            <span className="font-medium">No se ha podido leer el historial.</span> <span className="text-muted-foreground">{error}</span>
          </p>
          <Button variant="outline" size="sm" className="ml-auto" onClick={() => void checkHistory().then(() => setReload((n) => n + 1))}>
            Reintentar
          </Button>
        </div>
      ) : !rows ? (
        <Skeleton className="h-64" />
      ) : rows.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <History />
            </EmptyMedia>
            <EmptyTitle>No hay lotes</EmptyTitle>
            <EmptyDescription>
              {channel !== 'all' || kind !== 'all' || mine
                ? 'Ninguno con estos filtros.'
                : 'Se guardan solos al cargar un export de pedidos o descargar etiquetas en las plataformas conectadas.'}
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Fecha</TableHead>
                <TableHead className="hidden xl:table-cell">Quién</TableHead>
                <TableHead>Canal · paso</TableHead>
                <TableHead>Fichero</TableHead>
                <TableHead className="text-right">Líneas</TableHead>
                <TableHead className="text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const isOpen = open === row.id
                return (
                  <Fragment key={row.id}>
                    <TableRow className={cn('cursor-pointer', row.undoneAt && 'text-muted-foreground')} onClick={() => toggle(row.id)}>
                      <TableCell>{isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}</TableCell>
                      <TableCell className="tabular-nums">{fmtDateTime(row.createdAt)}</TableCell>
                      <TableCell className="hidden max-w-40 truncate xl:table-cell" title={row.createdBy}>
                        {row.createdBy}
                      </TableCell>
                      <TableCell>
                        {channelLabel(row.channel)} <span className="text-muted-foreground">· {KIND_LABEL[row.kind] ?? row.kind}</span>
                      </TableCell>
                      <TableCell className="max-w-48 truncate" title={row.fileName ?? undefined}>
                        {row.fileName ?? '—'}
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {row.total}
                        {row.kind === 'orders' && <span className="text-muted-foreground"> ({row.new} nueva{row.new === 1 ? '' : 's'})</span>}
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        {row.undoneAt ? (
                          <span className="text-xs" title={`Deshecho por ${row.undoneBy ?? '—'}`}>
                            Deshecho {fmtDateTime(row.undoneAt)}
                            <br />
                            {row.undoneBy}
                          </span>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => askUndo(row)}>
                            <Undo2 /> Deshacer
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                    {isOpen && (
                      <TableRow className="hover:bg-transparent">
                        <TableCell />
                        <TableCell colSpan={6} className="pb-4">
                          <LotLines detail={details[row.id]} undone={!!row.undoneAt} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
          {more && (
            <div className="flex justify-center border-t p-2">
              <Button variant="ghost" size="sm" disabled={loadingMore} onClick={() => void loadMore()}>
                {loadingMore && <LoaderCircle className="animate-spin" />} Cargar más
              </Button>
            </div>
          )}
        </div>
      )}

      {undoing && (
        <UndoDialog
          row={undoing}
          detail={details[undoing.id]}
          onClose={() => setUndoing(null)}
          onShowLot={(id) => {
            setUndoing(null)
            if (rows?.some((r) => r.id === id)) {
              setOpen(id)
              if (!details[id]) void loadDetail(id)
            }
          }}
          onUndone={(r) => {
            onUndone(undoing, r)
            setUndoing(null)
          }}
        />
      )}
    </div>
  )
}

function LotLines({ detail, undone }: { detail: ImportDetail | 'loading' | { error: string } | undefined; undone: boolean }) {
  if (!detail || detail === 'loading') return <Skeleton className="h-24" />
  if ('error' in detail) return <p className="text-sm text-destructive">No se han podido leer las líneas: {detail.error}</p>
  if (undone) return <p className="text-sm text-muted-foreground">Lote deshecho: sus líneas ya no están en el historial.</p>
  if (!detail.lines.length) return <p className="text-sm text-muted-foreground">Sin líneas.</p>
  const hasTracking = detail.lines.some((l) => l.tracking)
  return (
    <div className="space-y-2">
      {detail.blockedBy.length > 0 && <BlockedNote blockedBy={detail.blockedBy} />}
      <div className="max-h-96 overflow-auto rounded-md border">
        <Table className="w-auto min-w-full">
          <TableHeader className="sticky top-0 z-10 bg-muted">
            <TableRow className="hover:bg-transparent">
              <TableHead className="px-3">Pedido</TableHead>
              <TableHead className="px-3">Fecha</TableHead>
              <TableHead className="px-3">SKU</TableHead>
              <TableHead className="px-3 text-center">Uds.</TableHead>
              <TableHead className="px-3">País</TableHead>
              <TableHead className="px-3">Estado</TableHead>
              {hasTracking && <TableHead className="px-3">Tracking</TableHead>}
              <TableHead className="px-3">Cambio</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {detail.lines.map((l) => (
              <TableRow key={l.id}>
                <TableCell className="px-3 tabular-nums">{l.orderId}</TableCell>
                <TableCell className="px-3 tabular-nums">{fmtDate(l.orderDate)}</TableCell>
                <TableCell className="px-3" title={l.sku && l.sku !== l.platformSku ? `En la plataforma: ${l.platformSku}` : undefined}>
                  {l.sku ?? l.platformSku}
                </TableCell>
                <TableCell className="px-3 text-center tabular-nums">{l.quantity}</TableCell>
                <TableCell className="px-3">{l.country}</TableCell>
                <TableCell className="px-3">
                  {LINE_STATUS_LABEL[l.status] ?? l.status}
                  {l.carrier && <span className="text-muted-foreground"> · {l.carrier}</span>}
                </TableCell>
                {hasTracking && <TableCell className="px-3 tabular-nums">{l.tracking ?? ''}</TableCell>}
                <TableCell className="px-3">
                  <Badge variant="outline" title={l.created ? 'Deshacer la borra' : 'Deshacer la devuelve a como estaba'}>
                    {l.created ? 'Nueva' : 'Modificada'}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function BlockedNote({ blockedBy, onShowLot }: { blockedBy: ImportRow[]; onShowLot?: (id: number) => void }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div>
        <p>Lotes posteriores han tocado estas líneas. Para deshacer este, antes hay que deshacer:</p>
        <ul className="mt-1 list-disc pl-5">
          {blockedBy.map((b) => (
            <li key={b.id}>
              {onShowLot ? (
                <button type="button" className="underline underline-offset-2" onClick={() => onShowLot(b.id)}>
                  {lotName(b)}
                </button>
              ) : (
                lotName(b)
              )}{' '}
              <span className="text-muted-foreground">({b.createdBy})</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function UndoDialog({
  row,
  detail,
  onClose,
  onShowLot,
  onUndone,
}: {
  row: ImportRow
  detail: ImportDetail | 'loading' | { error: string } | undefined
  onClose: () => void
  onShowLot: (id: number) => void
  onUndone: (r: { deleted: number; restored: number; undoneAt: string; undoneBy: string }) => void
}) {
  const [busy, setBusy] = useState(false)
  const ready = detail && detail !== 'loading' && !('error' in detail) ? detail : null
  const blocked = !!ready?.blockedBy.length

  const run = async () => {
    setBusy(true)
    try {
      onUndone(await undoImport(row.id))
    } catch (e) {
      toast.error(`No se ha podido deshacer: ${errorText(e)}`, { duration: Infinity })
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Deshacer lote</DialogTitle>
          <DialogDescription>
            {channelLabel(row.channel)} · {KIND_LABEL[row.kind] ?? row.kind}
            {row.fileName ? ` · ${row.fileName}` : ''} · de {row.createdBy}, {fmtDateTime(row.createdAt)}
          </DialogDescription>
        </DialogHeader>
        {!detail || detail === 'loading' ? (
          <Skeleton className="h-12" />
        ) : 'error' in detail ? (
          <p className="text-sm text-destructive">No se ha podido comprobar el lote: {detail.error}</p>
        ) : blocked ? (
          <BlockedNote blockedBy={detail.blockedBy} onShowLot={onShowLot} />
        ) : (
          <p className="text-sm">
            {undoSummary(detail.created, detail.restored)}. El lote queda marcado como deshecho
            {row.fileName ? ' y el fichero se podrá volver a cargar' : ''}. ¿Continuar?
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Cerrar
          </Button>
          <Button variant="destructive" disabled={busy || !ready || blocked} onClick={() => void run()}>
            {busy && <LoaderCircle className="animate-spin" />} Deshacer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
