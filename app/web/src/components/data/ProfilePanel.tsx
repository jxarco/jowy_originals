import { type CompanyProfile, COUNTRIES, type Country, defaultEmailOf, isEmail, LABEL_PLATFORMS, PLATFORMS, type PlatformId, type TransportLine, transportLinesOf } from '@jowy/shared'
import { Plus, TriangleAlert, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { draftProfile, useDraft } from '@/lib/draft'
import { masterSource } from '@/lib/master-data'
import { parseDecimal, showDecimal } from './format'

// Perfil de empresa: códigos de cliente y agente, % y líneas de transporte, email por defecto y reglas de CBL. Lo que se guarda aquí es lo que usan
// los albaranes (LAL y ALB) y el transporte de las plataformas (en local, al guardar se descarga además perfil.json).

const THIS_YEAR = new Date().getFullYear()
const title = (id: string) => PLATFORMS.find((p) => p.id === id)?.title ?? id

function update(p: CompanyProfile, fn: (draft: CompanyProfile) => void) {
  const next = structuredClone(p)
  fn(next)
  draftProfile(next)
}

function ClientCodes({ profile }: { profile: CompanyProfile }) {
  const years = [...new Set(Object.values(profile.clientCodes).flatMap((byCountry) => Object.values(byCountry ?? {}).flatMap((y) => Object.keys(y ?? {}))))]
    .map(Number)
    .sort()
  const rows = PLATFORMS.flatMap((p) => p.countries.map((c) => ({ platform: p.id, country: c as Country })))
  const last = years[years.length - 1] ?? THIS_YEAR

  return (
    <Card>
      <CardHeader>
        <CardTitle>Códigos de cliente</CardTitle>
        <CardDescription>Por plataforma, país y año (ALB y LAL). Si un año no tiene, se usa el último anterior.</CardDescription>
        <CardAction>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              update(profile, (d) => {
                // Año nuevo con los mismos códigos que el anterior (luego se cambian los que toque)
                for (const byCountry of Object.values(d.clientCodes)) for (const y of Object.values(byCountry ?? {})) if (y && y[last] !== undefined) y[last + 1] = y[last]!
              })
            }
          >
            <Plus /> Año {last + 1}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plataforma</TableHead>
              <TableHead>País</TableHead>
              {years.map((y) => (
                <TableHead key={y} className="w-24 text-center">
                  {y}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ platform, country }) => (
              <TableRow key={`${platform}-${country}`}>
                <TableCell>{title(platform)}</TableCell>
                <TableCell className="text-muted-foreground">{country}</TableCell>
                {years.map((y) => (
                  <TableCell key={y} className="p-1">
                    <Input
                      className="h-8 text-center tabular-nums"
                      value={profile.clientCodes[platform]?.[country]?.[y] ?? ''}
                      onChange={(e) =>
                        update(profile, (d) => {
                          const byCountry = (d.clientCodes[platform] ??= {})
                          const byYear = (byCountry[country] ??= {})
                          if (e.target.value.trim()) byYear[y] = e.target.value.trim()
                          else delete byYear[y]
                        })
                      }
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function TransportPct({ profile }: { profile: CompanyProfile }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>% de transporte</CardTitle>
        <CardDescription>Parte del precio sin IVA que se descuenta como transporte en el LAL. En %, p. ej. 19.</CardDescription>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plataforma</TableHead>
              {COUNTRIES.map((c) => (
                <TableHead key={c} className="w-24 text-center">
                  {c}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {PLATFORMS.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.title}</TableCell>
                {COUNTRIES.map((c) => (
                  <TableCell key={c} className="p-1">
                    {p.countries.includes(c) ? (
                      <Input
                        className="h-8 text-center tabular-nums"
                        inputMode="decimal"
                        defaultValue={showDecimal(profile.transportPct[p.id]?.[c] === undefined ? undefined : Math.round(profile.transportPct[p.id]![c]! * 10000) / 100)}
                        onBlur={(e) =>
                          update(profile, (d) => {
                            const v = parseDecimal(e.target.value)
                            const byCountry = (d.transportPct[p.id as PlatformId] ??= {})
                            if (Number.isNaN(v)) delete byCountry[c]
                            else byCountry[c] = Math.round(v * 100) / 10000
                          })
                        }
                      />
                    ) : null}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  )
}

function TransportLines({ profile }: { profile: CompanyProfile }) {
  const lines = transportLinesOf(profile)
  const change = (fn: (lines: TransportLine[]) => void) =>
    update(profile, (d) => {
      d.transportLines = structuredClone(lines)
      fn(d.transportLines)
    })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Líneas de transporte</CardTitle>
        <CardDescription>
          En qué línea del LAL va el transporte de cada marca. La marca es lo que va antes del guion del SKU. La última línea se queda los céntimos del redondeo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {lines.map((l, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              className="h-8 w-16 text-center font-mono"
              aria-label="Marca"
              placeholder="JW"
              value={l.brand}
              onChange={(e) => change((d) => void (d[i]!.brand = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')))}
            />
            <Input
              className="h-8 w-20 text-center font-mono"
              aria-label="Código"
              placeholder="P01"
              value={l.code}
              onChange={(e) => change((d) => void (d[i]!.code = e.target.value.trim().toUpperCase()))}
            />
            <Input className="h-8 flex-1" aria-label="Nombre" placeholder="Transporte…" value={l.name} onChange={(e) => change((d) => void (d[i]!.name = e.target.value))} />
            <Button variant="ghost" size="icon-sm" aria-label="Quitar línea" disabled={lines.length === 1} onClick={() => change((d) => void d.splice(i, 1))}>
              <X />
            </Button>
          </div>
        ))}
        {/* Antes de la última, que es la que absorbe el redondeo */}
        <Button variant="outline" size="sm" onClick={() => change((d) => void d.splice(-1, 0, { brand: '', code: '', name: '' }))}>
          <Plus /> Línea
        </Button>
      </CardContent>
    </Card>
  )
}

function AgentCodes({ profile }: { profile: CompanyProfile }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Códigos de agente</CardTitle>
        <CardDescription>Por plataforma (no dependen del año).</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-2 sm:grid-cols-2">
        {PLATFORMS.map((p) => (
          <label key={p.id} className="flex items-center justify-between gap-3 text-sm">
            {p.title}
            <Input
              className="h-8 w-24 text-center tabular-nums"
              value={profile.agentCodes[p.id] ?? ''}
              onChange={(e) =>
                update(profile, (d) => {
                  if (e.target.value.trim()) d.agentCodes[p.id] = e.target.value.trim()
                  else delete d.agentCodes[p.id]
                })
              }
            />
          </label>
        ))}
      </CardContent>
    </Card>
  )
}

function CblRules({ profile }: { profile: CompanyProfile }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Reglas de CBL</CardTitle>
        <CardDescription>Qué va por CBL en los pedidos de las plataformas y de las tiendas web. A partir de más de "máximo" unidades de un SKU que empieza por el prefijo, CBL (con 0, siempre).</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {profile.cblRules.map((r, i) => (
            <div key={i} className="flex items-center gap-2">
              <Input className="h-8 font-mono" value={r.prefix} onChange={(e) => update(profile, (d) => void (d.cblRules[i]!.prefix = e.target.value.toUpperCase()))} />
              <span className="text-sm text-muted-foreground">máx.</span>
              <Input
                className="h-8 w-20 text-center"
                inputMode="numeric"
                value={String(r.max)}
                onChange={(e) => update(profile, (d) => void (d.cblRules[i]!.max = Number.parseInt(e.target.value) || 0))}
              />
              <Button variant="ghost" size="icon-sm" aria-label="Quitar regla" onClick={() => update(profile, (d) => void d.cblRules.splice(i, 1))}>
                <X />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => update(profile, (d) => void d.cblRules.push({ prefix: '', max: 1 }))}>
            <Plus /> Regla
          </Button>
        </div>
        <label className="block space-y-1.5 text-sm">
          <span>Siempre por CBL (SKUs separados por comas)</span>
          <Input
            className="font-mono"
            defaultValue={profile.alwaysCbl.join(', ')}
            onBlur={(e) => update(profile, (d) => void (d.alwaysCbl = e.target.value.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)))}
          />
        </label>
      </CardContent>
    </Card>
  )
}

function DefaultEmailCard({ profile }: { profile: CompanyProfile }) {
  const email = defaultEmailOf(profile)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Email por defecto</CardTitle>
        <CardDescription>
          Para las etiquetas de los pedidos que no traen el email del cliente. En las plataformas marcadas se pone solo; en las demás se pregunta al exportar las etiquetas.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Input
          type="email"
          aria-label="Email por defecto"
          aria-invalid={!isEmail(email.address)}
          value={email.address}
          onChange={(e) => update(profile, (d) => void (d.defaultEmail = { ...email, address: e.target.value.trim() }))}
        />
        <div className="grid gap-2.5 sm:grid-cols-2">
          {LABEL_PLATFORMS.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={email.platforms.includes(p.id)}
                onCheckedChange={(on) =>
                  update(profile, (d) => {
                    const ids = LABEL_PLATFORMS.map((x) => x.id).filter((id) => (id === p.id ? on : email.platforms.includes(id)))
                    d.defaultEmail = { ...email, platforms: ids }
                  })
                }
              />
              {p.title}
            </label>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function ProfilePanel() {
  const draft = useDraft()
  const profile = draft.next?.profile
  if (!profile) return null
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <p>
          <span className="font-medium text-amber-700 dark:text-amber-400">Cuidado: estos datos afectan a la contabilidad.</span> Los códigos y los % de
          transporte salen en los albaranes (LAL y ALB) de IVA/Albarán, y las reglas de CBL deciden con qué transportista va cada pedido. Al guardar, los cambios
          se aplican a todos los ficheros que se generen desde ese momento.{masterSource.kind === 'local' && (<> También se descarga <code>perfil.json</code>.</>)}
        </p>
      </div>
      <ClientCodes profile={profile} />
      <div className="grid gap-4 xl:grid-cols-2">
        {/* Campos que se guardan al salir: se vuelven a montar si el valor cambia por fuera (p. ej. al descartar) */}
        <TransportPct key={JSON.stringify(profile.transportPct)} profile={profile} />
        <div className="space-y-4">
          <TransportLines profile={profile} />
          <AgentCodes profile={profile} />
          <DefaultEmailCard profile={profile} />
          <CblRules key={profile.alwaysCbl.join()} profile={profile} />
        </div>
      </div>
    </div>
  )
}
