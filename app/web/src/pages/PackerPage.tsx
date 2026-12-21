import {
  buildLabels,
  detectedPlatforms,
  detectFile,
  getPlatform,
  isSeurLabelsFile,
  labelsToRows,
  type MasterData,
  PLATFORM_CONFIGS,
  type PlatformConfig,
  type PreparedRows,
  packerFile,
  packSeurLabels,
  prepareRows,
  readFirstSheetRows,
  type Row,
  SEUR_PACKER_COLUMNS,
  sortSeurLabels,
} from '@jowy/shared'
import { ArrowRight, CircleAlert, Download, FileSpreadsheet, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table/data-table'
import { FilePickerButton } from '@/components/FilePicker'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { useFileDrop } from '@/lib/drop'
import { downloadFile } from '@/lib/files'
import { saveLabelsHistory } from '@/lib/history'
import { useFileLoader } from '@/lib/loader'
import { useMaster } from '@/lib/master'
import { findTool } from '@/lib/tools'
import { enabledRows, usePlatformState, usePlatformStates, useWorkspace } from '@/lib/workspace'

// Packer SEUR: junta en un solo fichero las etiquetas SEUR de todas las plataformas que van por SEUR (Shein, Decathlon
// y los Mirakl), sacadas de los pedidos ya cargados en cada una (no hay que volver a soltarlos). Como en la app
// actual, también se pueden soltar ficheros de etiquetas SEUR ya exportados. Mismo fichero que la app actual
// (golden: shared/src/golden/packer.golden.test.ts).

const PATH = '/otros/packer-seur'
/** Ficheros de etiquetas sueltos: se guardan como una "plataforma" más del espacio de trabajo. */
const LOOSE = 'packer-seur'
const ORIGIN = '__origen'

const SEUR_CONFIGS = Object.values(PLATFORM_CONFIGS).filter(
  (c): c is PlatformConfig => !!c && c.labels?.carrier === 'SEUR',
)
const SEUR_IDS = new Set<string>(SEUR_CONFIGS.map((c) => c.id))

type Source =
  | { config: PlatformConfig; status: 'empty' }
  | { config: PlatformConfig; status: 'missing'; files: number; missing: number }
  | { config: PlatformConfig; status: 'ok'; files: number; prepared: PreparedRows; rows: Row[] }

export function PackerPage() {
  const master = useMaster()
  return (
    <>
      {master.status === 'loading' && <p className="text-sm text-muted-foreground">Cargando productos…</p>}
      {master.status === 'error' && <p className="text-sm text-destructive">❌ {master.error}</p>}
      {master.status === 'ready' && <Packer master={master.master} />}
    </>
  )
}

function Packer({ master }: { master: MasterData }) {
  const tool = findTool(PATH)
  const stateOf = usePlatformStates()
  const { update } = useWorkspace()
  const loose = usePlatformState(LOOSE)
  const load = useFileLoader()
  const [excluded, setExcluded] = useState<Set<string>>(new Set())

  // Etiquetas de cada plataforma SEUR, a partir de sus pedidos cargados (las mismas que su "Exportar etiquetas")
  const sources = useMemo<Source[]>(
    () =>
      SEUR_CONFIGS.map((config): Source => {
        const files = stateOf(config.id).files.orders
        const input = enabledRows(files)
        if (!input) return { config, status: 'empty' }
        const prepared = prepareRows(input, config, master, 'pedidos')
        const result = buildLabels(prepared, config)
        if (result.ok) return { config, status: 'ok', files: files.length, prepared, rows: labelsToRows(result.data) }
        if ('missing' in result) return { config, status: 'missing', files: files.length, missing: new Set(result.missing.map((m) => m.order)).size }
        return { config, status: 'empty' } // sin etiquetas (p. ej. todo va por CBL)
      }),
    [master, stateOf],
  )

  const included = sources.filter((s): s is Extract<Source, { status: 'ok' }> => s.status === 'ok' && !excluded.has(s.config.id))
  const looseFiles = loose.state.files.orders
  const allRows = useMemo<Row[]>(
    () => [
      ...included.flatMap((s) => s.rows.map((r) => ({ ...r, [ORIGIN]: getPlatform(s.config.id).title }))),
      ...looseFiles.filter((f) => f.enabled).flatMap((f) => f.rows.map((r) => ({ ...r, [ORIGIN]: f.name }))),
    ],
    [included, looseFiles],
  )
  const tableRows = useMemo(
    () => sortSeurLabels(allRows).map((r) => [r[ORIGIN], ...SEUR_PACKER_COLUMNS.map((c) => r[c] ?? '?')]),
    [allRows],
  )

  // Ficheros soltados aquí: etiquetas SEUR ya exportadas, o exports de pedidos de una plataforma SEUR (van a su plataforma)
  const onFiles = async (files: File[]) => {
    const labels: { name: string; rows: Row[] }[] = []
    for (const file of files) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const rows = readFirstSheetRows(bytes)
      if (isSeurLabelsFile(rows)) {
        labels.push({ name: file.name, rows })
        continue
      }
      const platforms = detectedPlatforms(detectFile(bytes)).filter((p) => SEUR_IDS.has(p))
      if (platforms.length === 1) {
        await load(platforms[0]!, 'orders', [file])
      } else if (platforms.length > 1) {
        toast.warning('Este export es de Mirakl y no se sabe de qué marketplace: cárgalo con el botón de su plataforma.', {
          description: file.name,
        })
      } else {
        toast.warning('No es un fichero de etiquetas SEUR ni un export de pedidos de una plataforma que vaya por SEUR.', {
          description: file.name,
        })
      }
    }
    if (labels.length) loose.addFiles('orders', labels)
  }
  useFileDrop({ label: 'etiquetas SEUR o exports de pedidos', onFiles: (f) => void onFiles(f) })

  const clearPlatform = (id: string) => update(id, (s) => ({ files: { ...s.files, orders: [] }, trackingFixes: {} }))
  const clearAll = () => {
    for (const s of sources) if (s.status !== 'empty') clearPlatform(s.config.id)
    loose.update({ files: { orders: [], tracking: [], albaran: [] } })
  }
  const toggle = (id: string) =>
    setExcluded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const exportAll = () => {
    if (!allRows.length) return
    downloadFile(packerFile(packSeurLabels(allRows), new Date()))
    // Historial: las líneas de cada plataforma pasan a enviadas, igual que al exportar sus etiquetas
    for (const s of included) {
      try {
        saveLabelsHistory(s.config, s.prepared)
      } catch (e) {
        console.error('Historial', e)
      }
    }
  }

  const hasAnything = sources.some((s) => s.status !== 'empty') || looseFiles.length > 0

  return (
    <div className="space-y-4">
      <PageHeader
        title={tool?.title ?? 'Packer SEUR'}
        icon={tool?.icon}
        meta={<span className="text-sm text-muted-foreground">Todas las etiquetas SEUR del día en un solo fichero.</span>}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {hasAnything && (
              <Button variant="ghost" onClick={clearAll}>
                <Trash2 /> Limpiar todo
              </Button>
            )}
            <FilePickerButton iconOnly label="Añadir ficheros de etiquetas" onFiles={(f) => void onFiles(f)} />
            <Button disabled={!allRows.length} onClick={exportAll}>
              <Download /> Exportar etiquetas
            </Button>
          </div>
        }
      />

      <Card className="py-2">
        <CardContent className="divide-y px-4">
          {sources.map((s) => (
            <SourceRow
              key={s.config.id}
              source={s}
              included={s.status === 'ok' && !excluded.has(s.config.id)}
              onToggle={() => toggle(s.config.id)}
              onFiles={(f) => void load(s.config.id, 'orders', f)}
              onClear={() => clearPlatform(s.config.id)}
            />
          ))}
          {looseFiles.map((f) => (
            <div key={f.name} className="flex items-center gap-3 py-2 text-sm">
              <Checkbox checked={f.enabled} onCheckedChange={() => loose.toggleFile('orders', f.name)} />
              <FileSpreadsheet className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
              <span className="text-muted-foreground tabular-nums">{f.rows.length} etiquetas</span>
              <Button variant="ghost" size="icon-sm" aria-label="Quitar fichero" onClick={() => loose.removeFile('orders', f.name)}>
                <X />
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {tableRows.length > 0 ? (
        <DataTable
          header={['Origen', ...SEUR_PACKER_COLUMNS]}
          rows={tableRows}
          filter="SKU del vendedor"
          facets={[{ column: 'Origen' }, { column: 'País', options: ['ESPAÑA', 'PORTUGAL', 'FRANCIA', 'ITALIA'] }]}
        />
      ) : (
        <p className="rounded-xl bg-muted/20 px-6 py-12 text-center text-sm text-muted-foreground">
          Carga los pedidos en cada plataforma (aquí con su botón o en su pantalla) o suelta ficheros de etiquetas SEUR
          ya exportados.
        </p>
      )}
    </div>
  )
}

function SourceRow({
  source,
  included,
  onToggle,
  onFiles,
  onClear,
}: {
  source: Source
  included: boolean
  onToggle: () => void
  onFiles: (files: File[]) => void
  onClear: () => void
}) {
  const { config } = source
  const tool = findTool(`/plataformas/${config.id}`)
  const Icon = tool?.icon
  return (
    <div className="flex items-center gap-3 py-2 text-sm">
      <Checkbox checked={included} disabled={source.status !== 'ok'} onCheckedChange={onToggle} aria-label={`Incluir ${getPlatform(config.id).title}`} />
      {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" />}
      <Link to={`/plataformas/${config.id}`} className="font-medium hover:underline">
        {getPlatform(config.id).title}
      </Link>
      <span className="min-w-0 flex-1 truncate text-muted-foreground">
        {source.status === 'empty' && 'Sin pedidos cargados'}
        {source.status === 'ok' && `${source.files === 1 ? '1 fichero' : `${source.files} ficheros`} · ${source.rows.length} etiquetas`}
        {source.status === 'missing' && (
          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
            <CircleAlert className="size-3.5" /> Faltan datos en {source.missing === 1 ? '1 pedido' : `${source.missing} pedidos`}:
            corrígelos al exportar en su pantalla y suelta aquí ese fichero
          </span>
        )}
      </span>
      {source.status === 'missing' && (
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link to={`/plataformas/${config.id}`} />}>
          Ir <ArrowRight />
        </Button>
      )}
      {source.status !== 'empty' && (
        <Button variant="ghost" size="icon-sm" aria-label={`Quitar los pedidos de ${getPlatform(config.id).title}`} title="Quitar sus pedidos" onClick={onClear}>
          <X />
        </Button>
      )}
      <FilePickerButton iconOnly label={`Cargar pedidos de ${getPlatform(config.id).title}`} onFiles={onFiles} />
    </div>
  )
}
