import {
  CALC_CARRIERS,
  type CalcCarrier,
  type DatasetContent,
  diffDatasets,
  hasErrors,
  parseTariffWorkbook,
  validateDataset,
  writeTariffWorkbook,
  type ZonePrices,
} from '@jowy/shared'
import { Download, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { FilePickerButton } from '@/components/FilePicker'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { draftTariffs, discardChange, useDraft } from '@/lib/draft'
import { downloadFile } from '@/lib/files'
import { useMasterData } from '@/lib/master-data'
import { TariffChanges } from './DiffView'
import { IssuesList } from './IssuesList'

// Tarifas: subir el xlsx nuevo de un transportista, ver qué precios cambian y pasarlo al borrador.

const FILE: Record<CalcCarrier, string> = { CBL: 'cbl.xlsx', SEUR: 'seur.xlsx', SALVAT: 'salvat.xlsx' }
const ABOUT: Record<CalcCarrier, string> = { CBL: 'Península y Portugal (palés y sacas)', SEUR: 'Paquetería', SALVAT: 'Francia' }

const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

function summary(z: ZonePrices) {
  const zones = Object.keys(z).length
  const brackets = Object.keys(z[1] ?? {})
  return { zones, brackets: brackets.length, first: brackets[0], last: brackets[brackets.length - 1] }
}

function CarrierCard({ carrier, current, next }: { carrier: CalcCarrier; current: DatasetContent; next: DatasetContent }) {
  const [preview, setPreview] = useState<ZonePrices | null>(null)
  const pending = JSON.stringify(current.tariffs[carrier]) !== JSON.stringify(next.tariffs[carrier])
  const s = summary(next.tariffs[carrier])

  const onFiles = async (files: File[]) => {
    try {
      setPreview(parseTariffWorkbook(carrier, await files[0]!.arrayBuffer()))
    } catch (e) {
      toast.error(`No se pudo leer la tarifa de ${carrier}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }

  const candidate = preview ? { ...next, tariffs: { ...next.tariffs, [carrier]: preview } } : null
  const issues = candidate ? validateDataset(candidate).filter((i) => i.area === 'tariffs' && i.key === carrier) : []
  const diff = candidate ? diffDatasets(next, candidate) : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>{carrier}</CardTitle>
        <CardDescription>
          {ABOUT[carrier]} · {s.zones} zonas, {s.brackets} tramos ({s.first}–{s.last} kg)
          {pending && <span className="text-amber-600 dark:text-amber-400"> · cambio sin guardar</span>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <FilePickerButton label="Subir tarifa nueva" onFiles={onFiles} />
          <Button variant="ghost" onClick={() => downloadFile({ filename: FILE[carrier], bytes: writeTariffWorkbook(carrier, next.tariffs[carrier]) })}>
            <Download /> {FILE[carrier]}
          </Button>
        </div>
        {pending && !preview && (
          <Button variant="outline" size="sm" onClick={() => discardChange('tariffs')}>
            <Undo2 /> Descartar las tarifas nuevas
          </Button>
        )}
        {preview && diff && (
          <div className="space-y-3 rounded-lg border p-3">
            <div className="text-sm font-medium">Fichero subido: {diff.tariffs.length ? `${diff.tariffs.length} precios cambian` : 'no cambia ningún precio'}</div>
            <IssuesList issues={issues} />
            {diff.tariffs.length > 0 && <TariffChanges diff={diff} max={20} />}
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={hasErrors(issues) || !diff.tariffs.length}
                onClick={() => {
                  draftTariffs(carrier, preview)
                  setPreview(null)
                  toast.success(`Tarifa de ${carrier} añadida. Guárdala desde "Cambios sin guardar".`)
                }}
              >
                Usar esta tarifa
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setPreview(null)}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Ejemplo: zona 1, {s.first} kg = {eur.format(next.tariffs[carrier][1]?.[s.first ?? ''] ?? 0)}. El xlsx tiene que tener el mismo formato que {FILE[carrier]} (una fila por tramo de kg y una columna por zona).
        </p>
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
