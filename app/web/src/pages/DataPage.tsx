import { contentOf, type DatasetContent, hasErrors, type SkuMapRecord } from '@jowy/shared'
import { Database, Download, FolderGit2, Pencil, Plus, RefreshCw, TriangleAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { DataTable } from '@/components/data-table/data-table'
import { DataDot } from '@/components/data/DataDot'
import { HistoryPanel } from '@/components/data/HistoryPanel'
import { IssuesList } from '@/components/data/IssuesList'
import { ProfilePanel } from '@/components/data/ProfilePanel'
import { SkuMapForm } from '@/components/data/SkuMapForm'
import { TariffsPanel } from '@/components/data/TariffsPanel'
import { FilePickerButton } from '@/components/FilePicker'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { downloadBackup, loadBackup, useDraft } from '@/lib/draft'
import { localSource, masterSource, reloadMasterData, useMasterData } from '@/lib/master-data'

// Ajustes → Datos: de dónde salen los datos maestros, su estado, y editar lo que no se edita desde otra pantalla
// (los productos se editan desde el catálogo y su ficha; los mensajes, en Respuestas rápidas).

const TABS = [
  { id: 'resumen', label: 'Resumen' },
  { id: 'mapa', label: 'Mapa de SKUs' },
  { id: 'tarifas', label: 'Tarifas' },
  { id: 'perfil', label: 'Perfil de empresa' },
  { id: 'historial', label: 'Historial' },
] as const
type TabId = (typeof TABS)[number]['id']

export function DataPage() {
  const params = useParams()
  const navigate = useNavigate()
  const tab = (TABS.some((t) => t.id === params.tab) ? params.tab : 'resumen') as TabId
  const data = useMasterData()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Datos"
        icon={Database}
        titleExtra={<DataDot />}
        meta={<p className="text-muted-foreground">Productos, mapa de SKUs, mensajes, tarifas y perfil de empresa: los datos de la empresa que usan las herramientas.</p>}
        center={
          <Tabs value={tab} onValueChange={(v) => navigate(v === 'resumen' ? '/ajustes/datos' : `/ajustes/datos/${v}`)}>
            <TabsList className="h-auto flex-wrap">
              {TABS.map((t) => (
                <TabsTrigger key={t.id} value={t.id}>
                  {t.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
      />
      {!data.dataset ? (
        data.status === 'error' ? <p className="text-destructive">{data.error}</p> : <Skeleton className="h-64" />
      ) : tab === 'resumen' ? (
        <Summary />
      ) : tab === 'mapa' ? (
        <SkuMapTab />
      ) : tab === 'tarifas' ? (
        <TariffsPanel />
      ) : tab === 'perfil' ? (
        <ProfilePanel />
      ) : (
        <HistoryPanel />
      )}
    </div>
  )
}

async function download(content: DatasetContent) {
  try {
    const { exact } = await downloadBackup(content)
    if (exact) toast.success('Copia descargada. Guárdala en tu ordenador, fuera de la app.')
    else toast.warning('Copia descargada, pero algún dato no se podría recuperar igual desde ella.', { description: 'Revisa la Comprobación, aquí abajo: suele ser una zona de SEUR sin columna.' })
  } catch (e) {
    toast.error(`No se pudo hacer la copia: ${e instanceof Error ? e.message : String(e)}`)
  }
}

async function upload(file: File) {
  try {
    const { changes, missing } = await loadBackup(file)
    const kept = missing.length ? `No trae ${missing.join(', ')}: esa parte se queda como está.` : undefined
    if (changes) toast.info('Copia leída. Todavía no se ha guardado: revisa los cambios y pulsa Guardar.', { description: kept })
    else toast.success('La copia es igual que los datos actuales: no hay nada que cambiar.', { description: kept })
  } catch (e) {
    toast.error('No se ha subido la copia', { description: e instanceof Error ? e.message : String(e) })
  }
}

function Summary() {
  const data = useMasterData()
  const draft = useDraft()
  const ds = data.dataset!
  const v = ds.version
  const fromRepo = v.author === null
  const errors = hasErrors(data.issues)

  return (
    <div className="space-y-4">
      {data.repoChanged && (
        <Banner icon={TriangleAlert} tone="warn">
          Los ficheros de app/data/ del repo han cambiado desde la última versión guardada en este navegador. Si ya se subieron tus cambios, vuelve a los del repo.
        </Banner>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Versión actual</CardTitle>
            <CardDescription>{masterSource.kind === 'local' ? 'Sin servidor: base en app/data/ del repo y versiones en este navegador.' : 'La que usan ahora todas las herramientas, para todos.'}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <Row label="Origen">{fromRepo ? 'Datos iniciales de la app' : `Guardada por ${v.author}`}</Row>
            {!fromRepo && <Row label="Fecha">{new Date(v.createdAt).toLocaleString('es-ES')}</Row>}
            {v.note && !fromRepo && <Row label="Nota">{v.note}</Row>}
            <Row label="Id">
              <span className="font-mono">{v.id}</span>
            </Row>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Contenido</CardTitle>
            <CardDescription>Lo que usan las herramientas.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-1 text-sm">
            <Row label="Productos">
              <Link to="/productos" className="hover:underline">
                {ds.products.length}
              </Link>
            </Row>
            <Row label="SKUs de plataforma en el mapa">
              <Link to="/ajustes/datos/mapa" className="hover:underline">
                {ds.skuMap.length}
              </Link>
            </Row>
            <Row label="Mensajes">
              <Link to="/otros/respuestas" className="hover:underline" title="Se editan en Respuestas rápidas">
                {ds.messages.length}
              </Link>
            </Row>
            <Row label="Tarifas">
              <Link to="/ajustes/datos/tarifas" className="hover:underline">
                CBL, SEUR, SALVAT, CTT
              </Link>
            </Row>
            <Row label="Cambios sin guardar">{draft.count}</Row>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Acciones</CardTitle>
            <CardDescription>{masterSource.kind === 'local' ? 'Sin servidor, los cambios se pasan al repo con los ficheros.' : 'Descarga una copia después de cada cambio. Al subirla, primero se revisa: no cambia nada hasta pulsar Guardar.'}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            <Button variant="outline" onClick={() => reloadMasterData().then(() => toast.success('Datos recargados.'))}>
              <RefreshCw /> Recargar
            </Button>
            {/* Con los datos de base sin confirmar no: sería una copia de unos datos que pueden no ser los de la empresa */}
            <Button
              variant="outline"
              disabled={data.offline === 'base'}
              title="Un ZIP con todos los datos guardados, para tenerlo en tu ordenador"
              onClick={() => void download(contentOf(ds))}
            >
              <Download /> Descargar copia
            </Button>
            <FilePickerButton label="Subir copia" accept=".zip" multiple={false} onFiles={(f) => void upload(f[0]!)} />
            {masterSource.kind === 'local' && (
              <Button
                variant="ghost"
                disabled={fromRepo}
                onClick={async () => {
                  await localSource.resetToRepo()
                  await reloadMasterData()
                  toast.success('Usando otra vez los ficheros del repo (el historial se conserva).')
                }}
              >
                <FolderGit2 /> Volver a los datos del repo
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Comprobación</CardTitle>
          <CardDescription>
            {data.issues.length
              ? `${data.issues.filter((i) => i.level === 'error').length} errores y ${data.issues.filter((i) => i.level === 'warning').length} avisos en los datos actuales.${errors ? '' : ' Los avisos no impiden trabajar.'}`
              : 'Todo correcto.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <IssuesList issues={data.issues} max={10} />
        </CardContent>
      </Card>
    </div>
  )
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-0.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right break-words">{children}</span>
    </div>
  )
}

function Banner({ icon: Icon, tone, children }: { icon: React.ComponentType<{ className?: string }>; tone: 'warn'; children: React.ReactNode }) {
  return (
    <div className={tone === 'warn' ? 'flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm' : ''}>
      <Icon className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <p>{children}</p>
    </div>
  )
}

const pct = (n: number) => `${Math.round(n * 1000) / 10} %`

function SkuMapTab() {
  const draft = useDraft()
  const [edit, setEdit] = useState<{ entry: SkuMapRecord | null } | null>(null)
  const list = useMemo(() => draft.next?.skuMap ?? [], [draft.next])
  const rows = useMemo(
    () =>
      list.map((r) => [
        r.platformSku,
        r.skus.join(' + ') || '(sin mapear)',
        r.skus.length > 1 ? (r.prices ? r.prices.map(pct).join(' + ') : 'a partes iguales') : '',
        r.quantity,
      ]),
    [list],
  )
  const byKey = useMemo(() => new Map(list.map((r) => [r.platformSku, r])), [list])
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="text-sm text-muted-foreground">SKU que sale en el export de la plataforma → producto interno (o pack). Hoja SKU MAP de products.xlsx.</p>
        <Button className="ml-auto" onClick={() => setEdit({ entry: null })}>
          <Plus /> Añadir
        </Button>
      </div>
      <DataTable
        header={['SKU DE PLATAFORMA', 'SKU INTERNO', 'REPARTO DEL PRECIO', 'UNIDADES']}
        rows={rows}
        filter="SKU DE PLATAFORMA"
        centered={['UNIDADES']}
        cell={(title, value) => (title === 'SKU DE PLATAFORMA' ? <span className="font-mono text-xs">{String(value)}</span> : undefined)}
        rowActions={(row) => (
          <Button variant="ghost" size="icon-sm" aria-label={`Editar ${row[0]}`} onClick={() => setEdit({ entry: byKey.get(String(row[0])) ?? null })}>
            <Pencil />
          </Button>
        )}
      />
      <SkuMapForm open={!!edit} onOpenChange={(o) => !o && setEdit(null)} entry={edit?.entry ?? null} />
    </div>
  )
}

