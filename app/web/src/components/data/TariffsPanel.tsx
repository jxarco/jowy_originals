import {
  CALC_CARRIERS,
  type CalcCarrier,
  type DatasetContent,
  diffDatasets,
  hasErrors,
  type Issue,
  isSeurTitleWorkbook,
  parseSeurTitleWorkbook,
  parseTariffWorkbook,
  seurColumnsOf,
  tariffZoneLabel,
  validateDataset,
  writeSeurTitleWorkbook,
  writeTariffWorkbook,
  type ZonePrices,
} from '@jowy/shared'
import { Download, Undo2 } from 'lucide-react'
import { type DragEvent, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { FilePickerButton } from '@/components/FilePicker'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { draftTariffs, discardChange, setSeurColumn, useDraft } from '@/lib/draft'
import { downloadFile } from '@/lib/files'
import { useMasterData } from '@/lib/master-data'
import { cn } from '@/lib/utils'
import { TariffChanges } from './DiffView'
import { IssuesList } from './IssuesList'
import { SeurColumnsList, ZoneSelect } from './SeurColumns'

// Tarifas: subir el xlsx nuevo de un transportista, ver qué precios cambian y pasarlo al borrador.

const FILE: Record<CalcCarrier, string> = { CBL: 'cbl.xlsx', SEUR: 'seur.xlsx', SALVAT: 'salvat.xlsx', CTT: 'ctt.xlsx' }
const ABOUT: Record<CalcCarrier, string> = { CBL: 'Península y Portugal (palés y sacas)', SEUR: 'Paquetería', SALVAT: 'Francia', CTT: 'Península y Portugal, 48 h y 24 h' }

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

function summary(z: ZonePrices) {
  const zones = Object.keys(z).length
  const brackets = Object.keys(z[1] ?? {})
  return { zones, brackets: brackets.length, first: brackets[0], last: brackets[brackets.length - 1] }
}

function CarrierCard({ carrier, current, next }: { carrier: CalcCarrier; current: DatasetContent; next: DatasetContent }) {
  // Fichero subido (se vuelve a leer si cambia la relación de columnas de SEUR)
  const [upload, setUpload] = useState<Uint8Array | null>(null)
  const pending = JSON.stringify(current.tariffs[carrier]) !== JSON.stringify(next.tariffs[carrier])
  const s = summary(next.tariffs[carrier])
  const seurColumns = seurColumnsOf(next.profile)

  const read = useMemo(() => {
    if (!upload) return null
    if (carrier === 'SEUR') {
      if (!isSeurTitleWorkbook(upload)) {
        const message = 'Este Excel no tiene las columnas del PDF (fila "Kilos" con los títulos). Descarga seur.xlsx aquí, cambia los precios en ese y súbelo.'
        return { prices: null, issues: [{ level: 'error', area: 'tariffs', key: carrier, message }] as Issue[], unknown: [] as string[] }
      }
      const r = parseSeurTitleWorkbook(upload, seurColumns)
      const issues: Issue[] = r.issues.map((i) => ({ level: i.level, area: 'tariffs', key: carrier, message: i.message }))
      return { prices: r.prices, issues, unknown: r.unknown }
    }
    try {
      return { prices: parseTariffWorkbook(carrier, upload), issues: [] as Issue[], unknown: [] as string[] }
    } catch (e) {
      return { prices: null, issues: [{ level: 'error', area: 'tariffs', key: carrier, message: e instanceof Error ? e.message : String(e) }] as Issue[], unknown: [] as string[] }
    }
  }, [upload, carrier, seurColumns])

  const onFiles = async (files: File[]) => setUpload(new Uint8Array(await files[0]!.arrayBuffer()))
  // La tarjeta entera acepta el Excel arrastrado
  const [over, setOver] = useState(false)
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files')
  const drop = {
    onDragOver: (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: (e: DragEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
    },
    onDrop: (e: DragEvent) => {
      if (!hasFiles(e)) return
      e.preventDefault()
      setOver(false)
      const files = Array.from(e.dataTransfer.files)
      if (files.length) void onFiles(files)
    },
  }
  const preview = read?.prices ?? null

  const candidate = preview ? { ...next, tariffs: { ...next.tariffs, [carrier]: preview } } : null
  const issues = [...(read?.issues ?? []), ...(candidate ? validateDataset(candidate).filter((i) => i.area === 'tariffs' && i.key === carrier) : [])]
  const diff = candidate ? diffDatasets(next, candidate) : null
  const download = () =>
    downloadFile({
      filename: FILE[carrier],
      bytes: carrier === 'SEUR' ? writeSeurTitleWorkbook(next.tariffs.SEUR, seurColumns) : writeTariffWorkbook(carrier, next.tariffs[carrier]),
    })

  return (
    <Card {...drop} className={cn('transition-shadow', over && 'ring-2 ring-primary')}>
      <CardHeader>
        <CardTitle>{carrier}</CardTitle>
        <CardDescription>
          {ABOUT[carrier]} · {s.zones} {carrier === 'CTT' ? 'columnas (5 zonas por servicio)' : 'zonas'}, {s.brackets} tramos ({s.first}–{s.last} kg)
          {pending && <span className="text-amber-600 dark:text-amber-400"> · cambio sin guardar</span>}
          {over && <span className="text-primary"> · suelta para subir la tarifa</span>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <FilePickerButton label="Subir tarifa nueva" onFiles={onFiles} />
          <Button variant="ghost" onClick={download}>
            <Download /> {FILE[carrier]}
          </Button>
        </div>
        {pending && !upload && (
          <Button variant="outline" size="sm" onClick={() => discardChange('tariffs')}>
            <Undo2 /> Descartar las tarifas nuevas
          </Button>
        )}
        {upload && (
          <div className="space-y-3 rounded-lg border p-3">
            <div className="text-sm font-medium">
              Fichero subido: {!diff ? 'no se puede usar todavía' : diff.tariffs.length ? `${diff.tariffs.length} precios cambian` : 'no cambia ningún precio'}
            </div>
            <IssuesList issues={issues} />
            {read && read.unknown.length > 0 && (
              <ul className="space-y-1 text-sm">
                {read.unknown.map((t) => (
                  <li key={t} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-medium">{t}</span>
                    <ZoneSelect value={undefined} onChange={(z) => setSeurColumn(next.profile, t, z)} />
                  </li>
                ))}
              </ul>
            )}
            {diff && diff.tariffs.length > 0 && <TariffChanges diff={diff} max={20} />}
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={!preview || !diff?.tariffs.length || hasErrors(issues)}
                onClick={() => {
                  draftTariffs(carrier, preview!)
                  setUpload(null)
                  toast.success(`Tarifa de ${carrier} añadida. Guárdala desde "Cambios sin guardar".`)
                }}
              >
                Usar esta tarifa
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setUpload(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          También se puede arrastrar el Excel a esta tarjeta. Ejemplo: {carrier === 'CTT' ? tariffZoneLabel(carrier, 1) : 'zona 1'}, {s.first} kg = {eur.format(next.tariffs[carrier][1]?.[s.first ?? ''] ?? 0)}.{' '}
          {carrier === 'SEUR'
            ? 'El xlsx lleva la tabla del PDF tal cual: los títulos de columna en la fila "Kilos" y las filas "Hasta N kg". Cada título va a su zona según la lista de abajo.'
            : carrier === 'CTT'
              ? 'El xlsx lleva una fila por tramo de kg y una columna por servicio y zona. La fila "max" es el precio de cada kg adicional.'
              : `El xlsx tiene que tener el mismo formato que ${FILE[carrier]} (una fila por tramo de kg y una columna por zona).`}
        </p>
        {carrier === 'SEUR' && <SeurColumnsList profile={next.profile} />}
      </CardContent>
    </Card>
  )
}

export function TariffsPanel() {
  const data = useMasterData()
  const draft = useDraft()
  if (!data.dataset || !draft.next) return null
  const { version: _v, ...current } = data.dataset
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {CALC_CARRIERS.map((c) => (
        <CarrierCard key={c} carrier={c} current={current} next={draft.next!} />
      ))}
    </div>
  )
}
