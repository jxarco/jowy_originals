import {
  buildLabels,
  buildStockList,
  buildTable,
  COL,
  formatDateDMYPadded,
  labelsFile,
  type MasterData,
  type MissingField,
  type PlatformConfig,
  prepareRows,
  stockToTsv,
} from '@jowy/shared'
import { ClipboardCopy, Download, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table/data-table'
import { EmptyDrop } from '@/components/EmptyDrop'
import { FilePickerButton } from '@/components/FilePicker'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useFileDrop } from '@/lib/drop'
import { copyToClipboard, downloadFile, readXlsxFiles } from '@/lib/files'
import { enabledRows, type FileGroup, fileSignature, usePlatformState } from '@/lib/workspace'
import { AlbaranTab } from './AlbaranTab'
import { LabelsMissingDialog, type MissingFix } from './LabelsMissingDialog'
import { PlatformHeader } from './PlatformHeader'
import { TrackingTab } from './TrackingTab'

const STOCK_HEADER = ['FECHA', 'SKU', 'Unidades', 'Transporte', 'Plataforma', 'País', 'Observaciones']

// Qué se carga al soltar ficheros según la pestaña
const DROP_TARGET: Record<string, { group: FileGroup; label: string }> = {
  pedidos: { group: 'orders', label: 'los listados de envíos' },
  stock: { group: 'orders', label: 'los listados de envíos' },
  seguimiento: { group: 'tracking', label: 'el listado de trackings' },
  albaran: { group: 'albaran', label: 'los listados para IVA/Albarán' },
}

export function PlatformWorkspace({ config, master }: { config: PlatformConfig; master: MasterData }) {
  const store = usePlatformState(config.id)
  const { state, update } = store
  const tab = state.tab
  const [missing, setMissing] = useState<MissingField[] | null>(null)

  const input = useMemo(() => enabledRows(state.files.orders), [state.files.orders])
  const prepared = useMemo(() => (input ? prepareRows(input, config, master, 'pedidos') : null), [input, config, master])
  const orders = useMemo(() => (prepared ? buildTable(prepared, config.orders) : null), [prepared, config])
  const stock = useMemo(
    () => (prepared ? buildStockList(prepared, config, formatDateDMYPadded(new Date())) : null),
    [prepared, config],
  )

  const loadFiles = (group: FileGroup) => async (files: File[]) => {
    try {
      const read = await readXlsxFiles(files, group === 'tracking' ? { raw: config.read.raw } : config.read)
      for (const f of read.filter((f) => f.rows.length === 0)) {
        toast.error(`"${f.name}" no tiene filas: ¿es el fichero correcto?`)
      }
      // Duplicados: un fichero con las mismas filas que otro ya cargado (o que otro de esta tanda) no se añade.
      // Mismo nombre con otro contenido: se sustituye, como hasta ahora, pero se avisa.
      const current = state.files[group]
      const seen = new Map(current.map((f) => [fileSignature(f.rows), f.name]))
      const loaded: typeof read = []
      for (const f of read.filter((f) => f.rows.length > 0)) {
        const sig = fileSignature(f.rows)
        const twin = seen.get(sig)
        if (twin !== undefined) {
          toast.warning(
            twin === f.name ? `"${f.name}" ya estaba cargado.` : `"${f.name}" es igual que "${twin}": no se añade.`,
          )
          continue
        }
        if (current.some((c) => c.name === f.name)) toast.info(`"${f.name}" sustituye al fichero con el mismo nombre.`)
        seen.set(sig, f.name)
        loaded.push(f)
      }
      if (!loaded.length) return
      store.addFiles(group, loaded)
      if (group === 'orders') {
        const warnings = prepareRows(loaded.flatMap((f) => f.rows), config, master, 'pedidos').warnings
        warnings.forEach((w) => toast.warning(w, { duration: Infinity }))
      }
      toast.success(`Cargado: ${loaded.map((f) => f.name).join(', ')}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  const target = DROP_TARGET[tab]
  useFileDrop(target ? { label: target.label, onFiles: loadFiles(target.group) } : null)

  const exportLabels = (ignoreErrors: boolean, rows = prepared) => {
    if (!rows) return
    const result = buildLabels(rows, config, { ignoreErrors })
    if (result.ok) {
      setMissing(null)
      downloadFile(labelsFile(config, result.data, new Date()))
    } else if ('missing' in result) {
      setMissing(result.missing)
    } else {
      toast.error(`No se han podido generar las etiquetas: ${result.error}`)
    }
  }

  const applyFixes = (fixes: MissingFix[]) => {
    if (!prepared) return
    const fixed = { ...prepared, rows: structuredClone(prepared.rows) }
    for (const f of fixes) fixed.rows[f.rowIndex]![f.column] = fixed.rows[f.rowIndex]![f.from]
    exportLabels(false, fixed)
  }

  const copyStock = async () => {
    if (!stock?.length) return toast.warning('No hay datos de stock para copiar.')
    try {
      await copyToClipboard(stockToTsv(stock))
      toast.success('Listado de stock copiado al portapapeles.')
    } catch {
      toast.error('No se pudo copiar el listado.')
    }
  }

  const clearAll = () =>
    update({ files: { orders: [], tracking: [], albaran: [] }, trackingFixes: {} })

  const tabs = [
    { value: 'pedidos', label: 'Pedidos' },
    { value: 'stock', label: 'Listado Stock' },
    ...(config.tracking ? [{ value: 'seguimiento', label: 'Seguimiento' }] : []),
    { value: 'albaran', label: 'IVA/Albarán' },
  ]
  const hasFiles = Object.values(state.files).some((f) => f.length > 0)

  return (
    <>
      <Tabs value={tab} onValueChange={(v) => update({ tab: String(v) })} className="gap-4">
        <PlatformHeader
          config={config}
          store={store}
          orderCount={prepared?.rows.length ?? null}
          center={
            <TabsList>
              {tabs.map((t) => (
                <TabsTrigger key={t.value} value={t.value}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          }
          actions={
            <div className="flex flex-wrap items-center justify-end gap-2">
              {hasFiles && (
                <Button variant="ghost" onClick={clearAll}>
                  <Trash2 /> Limpiar todo
                </Button>
              )}
              {target && <FilePickerButton label="Añadir ficheros" onFiles={loadFiles(target.group)} />}
              {/* Separa los ficheros de las acciones de la pestaña */}
              {(tab === 'stock' || (config.labels && tab === 'pedidos')) && (
                // Separador y botones de la pestaña van juntos: si no caben, bajan de línea a la vez
                <div className="flex items-center gap-2">
                  <span aria-hidden className="mx-1 h-5 w-px bg-muted-foreground/40" />
                  {tab === 'stock' && (
                    <Button variant="outline" disabled={!stock?.length} onClick={copyStock}>
                      <ClipboardCopy /> Copiar listado stock
                    </Button>
                  )}
                  {config.labels && (tab === 'pedidos' || tab === 'stock') && (
                    <Button disabled={!prepared?.rows.length} onClick={() => exportLabels(false)}>
                      <Download /> Exportar etiquetas
                    </Button>
                  )}
                </div>
              )}
            </div>
          }
        />

        <TabsContent value="pedidos">
          {orders ? (
            <DataTable
              header={orders.header}
              rows={orders.rows}
              selectable
              filter={COL.SKU}
              facets={[{ column: COL.COUNTRY, options: [...config.countries] }]}
              centered={[COL.ORDER, COL.SKU, COL.OLD_SKU]}
            />
          ) : (
            <EmptyDrop label="los listados de envíos" onFiles={loadFiles('orders')} />
          )}
        </TabsContent>

        <TabsContent value="stock">
          {stock ? (
            <DataTable
              selectable
              centered
              copyColumns
              filter="SKU"
              facets={[{ column: 'País', options: [...config.countries] }]}
              header={STOCK_HEADER}
              rows={stock.map((s) => [s.fecha, s.sku, s.unidades, s.transporte, s.plataforma, s.pais, s.observaciones])}
            />
          ) : (
            <EmptyDrop label="los listados de envíos" onFiles={loadFiles('orders')} />
          )}
        </TabsContent>

        {config.tracking && (
          <TabsContent value="seguimiento">
            <TrackingTab config={config} prepared={prepared} onFiles={loadFiles('tracking')} />
          </TabsContent>
        )}

        <TabsContent value="albaran">
          <AlbaranTab config={config} master={master} onFiles={loadFiles('albaran')} />
        </TabsContent>
      </Tabs>

      {missing && prepared && (
        <LabelsMissingDialog
          missing={missing}
          columns={Object.keys(prepared.rows[0] ?? {})}
          onIgnore={() => exportLabels(true)}
          onExport={applyFixes}
          onClose={() => setMissing(null)}
        />
      )}
    </>
  )
}
