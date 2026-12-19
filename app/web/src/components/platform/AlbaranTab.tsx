import {
  type AlbaranResult,
  albaranesZip,
  albFile,
  buildAlbaran,
  countriesWithAlbaran,
  formatDateDMY,
  ivaFile,
  lalFile,
  type MasterData,
  type PlatformConfig,
  prepareRows,
  type Row,
} from '@jowy/shared'
import { Download, FileArchive } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { DataTable, type DataTableProps } from '@/components/data-table/data-table'
import { FileDrop } from '@/components/FileDrop'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { downloadFile, readXlsxFiles } from '@/lib/files'

// Pestaña IVA/Albarán: se arrastran los exports de la semana y salen IVA, LAL y ALB para contabilidad.

const NUMERIC = ['CANTIDAD', 'PRECIO SIN IVA', 'IVA', 'PVP', 'Serie', 'Posición', 'Número', 'Cantidad', 'Precio', 'Base', 'T', 'I', 'Total', 'CantidadR']

// Mismas opciones que las tablas de la app actual
const TABLE_OPTIONS: Record<'iva' | 'lal' | 'alb', Partial<DataTableProps>> = {
  iva: { filter: 'NÚMERO PEDIDO', centered: NUMERIC },
  lal: { filter: 'Artículo', centered: NUMERIC, hiddenColumns: ['Serie', 'Posición', 'Número'] },
  alb: { centered: NUMERIC, hiddenColumns: ['Serie', 'Número'] },
}

const toInputDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Quita las columnas vacías (las que contabilidad necesita pero no llevan nada) para mostrar la tabla. */
function compact(aoa: unknown[][]): { header: string[]; rows: unknown[][] } {
  const header = (aoa[0] ?? []) as string[]
  const keep = header.map((h, i) => (h !== '' ? i : -1)).filter((i) => i >= 0)
  return { header: keep.map((i) => header[i]!), rows: aoa.slice(1).map((r) => keep.map((i) => r[i])) }
}

export function AlbaranTab({ config, master }: { config: PlatformConfig; master: MasterData }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [date, setDate] = useState(() => new Date())
  const [albNumber, setAlbNumber] = useState('')

  const computed = useMemo((): { result: AlbaranResult } | { error: string } | null => {
    if (!rows) return null
    try {
      const prepared = prepareRows(rows, config, master, 'albaran')
      return { result: buildAlbaran(prepared, config, { date, albNumber: Number.parseFloat(albNumber) }) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }, [rows, config, master, date, albNumber])

  const loadFiles = async (files: File[]) => {
    try {
      const { rows, names } = await readXlsxFiles(files, config.read)
      setRows(rows)
      toast.success(`Datos cargados: ${names.join(', ')}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  const number = Number.parseFloat(albNumber)
  const validNumber = !Number.isNaN(number) && number >= 0
  const requireNumber = () => {
    if (!validNumber) toast.error('Pon un número de albarán válido.')
    return validNumber
  }

  if (!rows) return <FileDrop label="los listados de envíos de la semana" onFiles={loadFiles} />
  if (!computed) return null
  if ('error' in computed) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-destructive">❌ {computed.error}</p>
        <FileDrop label="otros listados" onFiles={loadFiles} />
      </div>
    )
  }

  const { result } = computed
  const zipCountries = countriesWithAlbaran(result)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="alb-number">Nº albarán</Label>
          <Input
            id="alb-number"
            className="w-32"
            inputMode="numeric"
            placeholder="# Albarán"
            value={albNumber}
            onChange={(e) => setAlbNumber(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="alb-date">Fecha creación</Label>
          <Input
            id="alb-date"
            type="date"
            className="w-40"
            value={toInputDate(date)}
            onChange={(e) => {
              const [y, m, d] = e.target.value.split('-').map(Number)
              if (y && m && d) setDate(new Date(y, m - 1, d))
            }}
          />
        </div>
        <p className="pb-2 text-sm text-muted-foreground">
          Semana {result.week} · {formatDateDMY(date)}
        </p>

        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => downloadFile(ivaFile(config, result))}>
            <Download /> Exportar IVA
          </Button>
          <Button
            onClick={async () => {
              if (!requireNumber()) return
              if (!zipCountries.length) return toast.error('No hay líneas de albarán.')
              downloadFile(await albaranesZip(result))
            }}
          >
            <FileArchive /> Exportar albaranes
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline">LAL / ALB sueltos</Button>} />
            <DropdownMenuContent align="end">
              {config.countries.map((c) => (
                <DropdownMenuItem key={`lal-${c}`} onClick={() => requireNumber() && downloadFile(lalFile(result, c))}>
                  LAL {c}
                </DropdownMenuItem>
              ))}
              {config.countries.map((c) => (
                <DropdownMenuItem key={`alb-${c}`} onClick={() => requireNumber() && downloadFile(albFile(result, c))}>
                  ALB {c}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" onClick={() => setRows(null)}>
            Cargar otros
          </Button>
        </div>
      </div>

      {result.warnings.map((w) => (
        <p key={w} className="text-sm text-amber-600">
          ⚠️ {w}
        </p>
      ))}

      <div className="flex flex-wrap gap-3">
        {config.countries.map((c) => (
          <div key={c} className="rounded-lg border px-4 py-2 text-sm">
            <div className="font-medium">{c}</div>
            <div className="text-muted-foreground">
              Bruto {result.income[c]?.gross.toFixed(2)} € · Neto + IVA {result.income[c]?.netPlusIva.toFixed(2)} €
            </div>
          </div>
        ))}
      </div>

      <Tabs defaultValue="iva">
        <TabsList>
          <TabsTrigger value="iva">IVA</TabsTrigger>
          <TabsTrigger value="lal">LAL</TabsTrigger>
          <TabsTrigger value="alb">ALB</TabsTrigger>
        </TabsList>
        {(['iva', 'lal', 'alb'] as const).map((kind) => (
          <TabsContent key={kind} value={kind} className="space-y-4 pt-2">
            {config.countries.map((c) => {
              const t = compact(result[kind][c] ?? [])
              return (
                <section key={c} className="space-y-2">
                  <h3 className="text-sm font-medium">{c}</h3>
                  <DataTable header={t.header} rows={t.rows} {...TABLE_OPTIONS[kind]} />
                </section>
              )
            })}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
