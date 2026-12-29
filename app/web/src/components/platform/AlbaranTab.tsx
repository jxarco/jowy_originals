import {
  type AlbaranResult,
  albaranesZip,
  albFile,
  blockedCountries,
  buildAlbaran,
  countriesWithAlbaran,
  formatDateDMY,
  ivaFile,
  lalFile,
  type MasterData,
  type PlatformConfig,
  prepareRows,
} from '@jowy/shared'
import { CircleAlert, Download, FileArchive } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { DataTable, type DataTableProps } from '@/components/data-table/data-table'
import { EmptyDrop } from '@/components/EmptyDrop'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { downloadFile } from '@/lib/files'
import { enabledRows, usePlatformState } from '@/lib/workspace'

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

export function AlbaranTab({
  config,
  master,
  onFiles,
}: {
  config: PlatformConfig
  master: MasterData
  onFiles: (files: File[]) => void
}) {
  const { state, update } = usePlatformState(config.id)
  // Por defecto, los mismos ficheros que en Pedidos; si se sueltan otros en esta pestaña, se usan esos
  const rows = useMemo(
    () => enabledRows(state.files.albaran) ?? enabledRows(state.files.orders),
    [state.files.albaran, state.files.orders],
  )
  const date = useMemo(() => new Date(state.albDate), [state.albDate])
  const albNumber = state.albNumber
  const setAlbNumber = (albNumber: string) => update({ albNumber })
  const setDate = (d: Date) => update({ albDate: d.getTime() })

  const computed = useMemo((): { result: AlbaranResult } | { error: string } | null => {
    if (!rows) return null
    try {
      const prepared = prepareRows(rows, config, master, 'albaran')
      return { result: buildAlbaran(prepared, config, { date, albNumber: Number.parseFloat(albNumber) }) }
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  }, [rows, config, master, date, albNumber])

  const number = Number.parseFloat(albNumber)
  const validNumber = !Number.isNaN(number) && number >= 0
  const requireNumber = () => {
    if (!validNumber) toast.error('Pon un número de albarán válido.')
    return validNumber
  }

  if (!rows) return <EmptyDrop label="los listados de envíos de la semana" onFiles={onFiles} />
  if (!computed) return null
  if ('error' in computed) {
    return (
      <p className="text-sm text-destructive">❌ {computed.error}</p>
    )
  }

  const { result } = computed
  const zipCountries = countriesWithAlbaran(result)
  // Sin códigos o % de transporte no se saca nada para contabilidad (el IVA no los usa)
  const blocked = blockedCountries(result)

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
            disabled={blocked.length > 0}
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
                <DropdownMenuItem key={`lal-${c}`} disabled={!!result.missing[c]} onClick={() => requireNumber() && downloadFile(lalFile(result, c))}>
                  LAL {c}
                </DropdownMenuItem>
              ))}
              {config.countries.map((c) => (
                <DropdownMenuItem key={`alb-${c}`} disabled={!!result.missing[c]} onClick={() => requireNumber() && downloadFile(albFile(result, c))}>
                  ALB {c}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {blocked.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-500/50 bg-red-500/10 px-4 py-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-red-600 dark:text-red-400" />
          <div className="space-y-1">
            <p className="font-medium">No se pueden sacar los albaranes: faltan datos</p>
            <ul>
              {blocked.map((c) => (
                <li key={c}>
                  {c}: {result.missing[c]!.join(', ')}
                </li>
              ))}
            </ul>
            <p>
              Se rellenan en{' '}
              <Link to="/ajustes/datos/perfil" className="font-medium underline underline-offset-4">
                Ajustes → Datos → Perfil de empresa
              </Link>
              . El IVA sí se puede exportar.
            </p>
          </div>
        </div>
      )}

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
                  {kind !== 'iva' && blocked.includes(c) ? (
                    <p className="text-sm text-muted-foreground">Faltan datos de {c}: {result.missing[c]!.join(', ')}.</p>
                  ) : (
                    <DataTable header={t.header} rows={t.rows} {...TABLE_OPTIONS[kind]} />
                  )}
                </section>
              )
            })}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
