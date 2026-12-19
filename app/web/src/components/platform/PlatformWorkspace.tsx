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
import { FileDrop } from '@/components/FileDrop'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { copyToClipboard, downloadFile, readXlsxFiles } from '@/lib/files'
import { usePlatformState } from '@/lib/workspace'
import { AlbaranTab } from './AlbaranTab'
import { LabelsMissingDialog, type MissingFix } from './LabelsMissingDialog'
import { PlatformHeader } from './PlatformHeader'
import { TrackingTab } from './TrackingTab'

const STOCK_HEADER = ['FECHA', 'SKU', 'Unidades', 'Transporte', 'Plataforma', 'País', 'Observaciones']

export function PlatformWorkspace({ config, master }: { config: PlatformConfig; master: MasterData }) {
  const [state, update] = usePlatformState(config.id)
  const input = state.orders?.rows ?? null
  const tab = state.tab
  const setTab = (tab: string) => update({ tab })
  const [missing, setMissing] = useState<MissingField[] | null>(null)

  const prepared = useMemo(() => (input ? prepareRows(input, config, master, 'pedidos') : null), [input, config, master])
  const orders = useMemo(() => (prepared ? buildTable(prepared, config.orders) : null), [prepared, config])
  const stock = useMemo(
    () => (prepared ? buildStockList(prepared, config, formatDateDMYPadded(new Date())) : null),
    [prepared, config],
  )

  const loadFiles = async (files: File[]) => {
    try {
      const { rows, names } = await readXlsxFiles(files, config.read)
      update({ orders: { rows, names }, trackingFixes: {} })
      const warnings = prepareRows(rows, config, master, 'pedidos').warnings
      warnings.forEach((w) => toast.warning(w, { duration: Infinity }))
      toast.success(`Datos cargados: ${names.join(', ')}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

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

  const removeFiles = (group: 'orders' | 'tracking' | 'albaran') => {
    if (group === 'orders') update({ orders: undefined, tracking: undefined, trackingFixes: {} })
    else if (group === 'tracking') update({ tracking: undefined, trackingFixes: {} })
    else update({ albaran: undefined })
  }

  const tabs = [
    { value: 'pedidos', label: 'Pedidos' },
    { value: 'stock', label: 'Listado Stock' },
    ...(config.tracking ? [{ value: 'seguimiento', label: 'Seguimiento' }] : []),
    { value: 'albaran', label: 'IVA/Albarán' },
  ]

  return (
    <div className="space-y-4">
    <PlatformHeader config={config} state={state} orderCount={prepared?.rows.length ?? null} onRemove={removeFiles} />
    <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <TabsList>
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="ml-auto flex flex-wrap gap-2">
          {input && tab !== 'albaran' && (
            <Button variant="ghost" onClick={() => removeFiles('orders')}>
              <Trash2 /> Limpiar
            </Button>
          )}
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
      </div>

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
          <FileDrop label="un nuevo listado de envíos" onFiles={loadFiles} />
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
          <FileDrop label="un nuevo listado de envíos" onFiles={loadFiles} />
        )}
      </TabsContent>

      {config.tracking && (
        <TabsContent value="seguimiento">
          <TrackingTab config={config} prepared={prepared} />
        </TabsContent>
      )}

      <TabsContent value="albaran">
        <AlbaranTab config={config} master={master} />
      </TabsContent>

      {missing && prepared && (
        <LabelsMissingDialog
          missing={missing}
          columns={Object.keys(prepared.rows[0] ?? {})}
          onIgnore={() => exportLabels(true)}
          onExport={applyFixes}
          onClose={() => setMissing(null)}
        />
      )}
    </Tabs>
    </div>
  )
}
