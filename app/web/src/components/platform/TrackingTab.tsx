import {
  applyTrackingFixes,
  buildTracking,
  type PlatformConfig,
  type PreparedRows,
  trackingFile,
  trackingToTsv,
} from '@jowy/shared'
import { ClipboardCopy, FileDown, TriangleAlert } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table/data-table'
import { FileDrop } from '@/components/FileDrop'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { copyToClipboard, downloadFile, readXlsxFiles } from '@/lib/files'
import { usePlatformState } from '@/lib/workspace'

// Pestaña Seguimiento: se arrastra el listado de trackings del transportista y sale el fichero para la plataforma.
// Los pedidos sin tracking se pueden rellenar a mano (un solo botón de exportar, ver B3).

export function TrackingTab({ config, prepared }: { config: PlatformConfig; prepared: PreparedRows | null }) {
  const [state, update] = usePlatformState(config.id)
  const trackingRows = state.tracking?.rows ?? null
  const fixes = state.trackingFixes
  const setFixes = (fn: (f: Record<number, string>) => Record<number, string>) =>
    update((s) => ({ trackingFixes: fn(s.trackingFixes) }))
  const t = config.tracking!

  const result = useMemo(
    () => (prepared && trackingRows ? buildTracking(prepared, config, trackingRows) : null),
    [prepared, trackingRows, config],
  )
  const data = useMemo(() => (result ? applyTrackingFixes(result, config, fixes) : null), [result, config, fixes])

  if (!prepared) {
    return <p className="text-sm text-muted-foreground">Carga primero los pedidos en la pestaña Pedidos.</p>
  }

  const loadFiles = async (files: File[]) => {
    try {
      const { rows, names } = await readXlsxFiles(files, { raw: config.read.raw })
      update({ tracking: { rows, names }, trackingFixes: {} })
      toast.success(`Trackings cargados: ${names.join(', ')}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  if (!result || !data) return <FileDrop label="un listado de trackings" onFiles={loadFiles} />

  const pending = result.errors.filter((e) => !fixes[e.row])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm text-muted-foreground">
          {data.length - 1} envíos · {result.errors.length ? `${pending.length} sin tracking` : 'todos con tracking'}
        </p>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="ghost" onClick={() => update({ tracking: undefined, trackingFixes: {} })}>
            Cargar otro listado
          </Button>
          {t.copy && (
            <Button
              variant="outline"
              onClick={async () => {
                if (pending.length) return toast.warning('Faltan trackings: rellénalos antes de copiar.')
                try {
                  await copyToClipboard(trackingToTsv(data))
                  toast.success('Seguimiento copiado al portapapeles.')
                } catch {
                  toast.error('No se pudo copiar el seguimiento.')
                }
              }}
            >
              <ClipboardCopy /> Copiar seguimiento
            </Button>
          )}
          <Button onClick={() => downloadFile(trackingFile(config, data, new Date()))}>
            <FileDown /> Exportar seguimiento
          </Button>
        </div>
      </div>

      {result.errors.length > 0 && (
        <div className="space-y-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
          <p className="flex items-center gap-2 text-sm font-medium">
            <TriangleAlert className="size-4 text-amber-600" /> Pedidos sin tracking en el listado
          </p>
          <p className="text-sm text-muted-foreground">
            Escribe el tracking a mano o exporta igualmente (se quedarán vacíos).
          </p>
          <div className="grid grid-cols-[minmax(0,1fr)_16rem] items-center gap-x-4 gap-y-2">
            {result.errors.map((e) => (
              <div key={e.row} className="contents">
                <span className="truncate text-sm">
                  <strong>{e.name}</strong> <span className="text-muted-foreground">({e.uid})</span>
                </span>
                <Input
                  className="h-8"
                  placeholder={t.trackingColumn}
                  value={fixes[e.row] ?? ''}
                  onChange={(ev) => setFixes((f) => ({ ...f, [e.row]: ev.target.value }))}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <DataTable
        header={data[0] as string[]}
        rows={data.slice(1)}
        centered
        filter={t.trackingColumn}
        hiddenColumns={t.hiddenColumns}
      />
    </div>
  )
}
