import {
  buildLabels,
  buildStockList,
  buildTable,
  COL,
  defaultEmailOf,
  formatDateDMYPadded,
  labelsFile,
  type MasterData,
  type MissingField,
  type PlatformConfig,
  prepareRows,
  unknownSkus,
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
import { UnknownSkusBanner } from '@/components/data/UnknownSkusBanner'
import { useFileDrop } from '@/lib/drop'
import { copyToClipboard, downloadFile } from '@/lib/files'
import { saveLabelsHistory } from '@/lib/history'
import { useFileLoader } from '@/lib/loader'
import { TRACKING_VERIFIED } from '@/lib/tools'
import { enabledRows, type FileGroup, usePlatformState } from '@/lib/workspace'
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
  // SKUs del export que no se sabe a qué producto corresponden (se pueden añadir al mapa desde aquí)
  const unknown = useMemo(
    () => (prepared ? unknownSkus(master, prepared.rows.map((r) => r[config.columns.oldSku] as string)) : []),
    [prepared, master, config],
  )
  const stock = useMemo(
    () => (prepared ? buildStockList(prepared, config, formatDateDMYPadded(new Date())) : null),
    [prepared, config],
  )

  // Carga común: detecta si el fichero es de otra plataforma, duplicados, avisos (lib/loader)
  const load = useFileLoader()
  const loadFiles = (group: FileGroup) => (files: File[]) => load(config.id, group, files)

  const target = DROP_TARGET[tab]
  useFileDrop(target ? { label: target.label, onFiles: loadFiles(target.group) } : null)

  const exportLabels = (ignoreErrors: boolean, rows = prepared) => {
    if (!rows) return
    const result = buildLabels(rows, config, { ignoreErrors })
    if (result.ok) {
      setMissing(null)
      downloadFile(labelsFile(config, result.data, new Date()))
      // Historial: esas líneas pasan a enviadas (solo las plataformas conectadas)
      try {
        saveLabelsHistory(config, rows)
      } catch (e) {
        console.error('Historial', e)
      }
    } else if ('missing' in result) {
      setMissing(result.missing)
    } else {
      toast.error(`No se han podido generar las etiquetas: ${result.error}`)
    }
  }

  const applyFixes = (fixes: MissingFix[]) => {
    if (!prepared) return
    const fixed = { ...prepared, rows: structuredClone(prepared.rows) }
    for (const f of fixes) {
      const row = fixed.rows[f.rowIndex]!
      row[f.column] = 'value' in f ? f.value : row[f.from]
    }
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
    // Seguimiento sin probar con un listado real: se ve, pero desactivado (lib/tools TRACKING_VERIFIED)
    ...(config.tracking
      ? [{ value: 'seguimiento', label: 'Seguimiento', disabled: !TRACKING_VERIFIED.includes(config.id) }]
      : []),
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
        addButton={target && <FilePickerButton iconOnly label="Añadir ficheros" onFiles={loadFiles(target.group)} />}
          center={
            <TabsList>
              {tabs.map((t) => (
                <TabsTrigger
                  key={t.value}
                  value={t.value}
                  disabled={"disabled" in t && t.disabled}
                  title={"disabled" in t && t.disabled ? "Pendiente de probar con un listado real" : undefined}
                >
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
              {/* Separa los ficheros de las acciones de la pestaña */}
              {(tab === 'stock' || (config.labels && tab === 'pedidos')) && (
                // Separador y botones de la pestaña van juntos: si no caben, bajan de línea a la vez
                <div className="flex items-center gap-2">
                  {hasFiles && <span aria-hidden className="mx-1 h-5 w-px bg-muted-foreground/40" />}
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

        {(tab === 'pedidos' || tab === 'stock') && <UnknownSkusBanner skus={unknown} />}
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
          emailColumn={config.columns.email}
          defaultEmail={defaultEmailOf(master.profile).address}
          onIgnore={() => exportLabels(true)}
          onExport={applyFixes}
          onClose={() => setMissing(null)}
        />
      )}
    </>
  )
}
