import {
  CALC_COUNTRIES,
  type CalcCarrier,
  type CalcCountry,
  type Dimensions,
  type MasterData,
  type ShippingOption,
  type Tariffs,
  calculateShipping,
  carriersFor,
  cityZone,
  destinationZoneLabel,
  mainOption,
  shownPrice,
  TRANSPORT_VAT,
} from '@jowy/shared'
import { Calculator as CalculatorIcon, Check, ChevronsUpDown, Copy, IdCard, Package, Package2, ShoppingBag, TriangleAlert } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { FavStar } from '@/components/FavStar'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useMaster } from '@/lib/master'
import { addRecent, quickSkus, useSkuPrefs } from '@/lib/sku-prefs'
import { useTariffs } from '@/lib/tariffs'
import { cn } from '@/lib/utils'

// Calculadora de transporte (trans_calculator.js de la app actual). Misma lógica (shared/calculator.ts);
// las medidas a mano van en el propio formulario en vez de en un diálogo.

type Mode = 'catalog' | 'custom'
type CustomDims = Record<keyof Dimensions, string>

interface CalcState {
  mode: Mode
  sku: string
  custom: CustomDims
  units: string
  cp: string
  country: CalcCountry
  /** Mostrar el detalle (volumen, kg, tramo…) de cada opción. */
  details: boolean
  /** Precios con IVA. */
  vat: boolean
  /** Enseñar también lo que cuesta la devolución. */
  returns: boolean
}

const STORAGE_KEY = 'jowy.transportCalc'
// Valores por defecto de la app actual
const DEFAULT_STATE: CalcState = {
  mode: 'catalog',
  sku: 'HG-AD12',
  custom: { width: '', height: '', depth: '', weight: '' },
  units: '1',
  cp: '08150',
  country: 'España',
  details: false,
  vat: false,
  returns: false,
}

function loadState(): CalcState {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null')
    return saved ? { ...DEFAULT_STATE, ...saved, custom: { ...DEFAULT_STATE.custom, ...saved.custom } } : DEFAULT_STATE
  } catch {
    return DEFAULT_STATE
  }
}

const EUR = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const num = (n: number, digits = 3) => n.toLocaleString('es-ES', { maximumFractionDigits: digits })
/** Acepta coma o punto decimal. */
const parseNum = (s: string) => Number(s.trim().replace(',', '.'))

const CARRIER_COLOR: Record<CalcCarrier, string> = {
  CBL: 'text-red-600 dark:text-red-400',
  SALVAT: 'text-orange-600 dark:text-orange-400',
  SEUR: 'text-sky-600 dark:text-sky-400',
  CTT: 'text-rose-600 dark:text-rose-400',
}

export function TransportPage() {
  const master = useMaster()
  const tariffs = useTariffs()
  const [state, setState] = useState<CalcState>(loadState)
  const set = (patch: Partial<CalcState>) => setState((s) => ({ ...s, ...patch }))

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  // ?sku=… (desde el buscador Ctrl+K): elige ese producto y limpia la URL
  const [params, setParams] = useSearchParams()
  const skuParam = params.get('sku')
  const location = useLocation()
  const [seenNav, setSeenNav] = useState<string | null>(null)
  if (skuParam && seenNav !== location.key) {
    setSeenNav(location.key)
    setState((s) => ({ ...s, mode: 'catalog', sku: skuParam }))
  }
  useEffect(() => {
    if (skuParam) setParams({}, { replace: true })
  }, [skuParam, setParams])

  const error = master.status === 'error' ? master.error : tariffs.status === 'error' ? tariffs.error : null
  const ready = master.status === 'ready' && tariffs.status === 'ready'

  return (
    <>
      <PageHeader
        title="Transporte"
        icon={CalculatorIcon}
        meta={<p className="text-sm text-muted-foreground">Coste de envío con CBL (SALVAT en Francia), SEUR y CTT.</p>}
      />
      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : !ready ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <Calculator master={master.master} tariffs={tariffs.tariffs} state={state} set={set} />
      )}
    </>
  )
}

function Calculator({
  master,
  tariffs,
  state,
  set,
}: {
  master: MasterData
  tariffs: Tariffs
  state: CalcState
  set: (patch: Partial<CalcState>) => void
}) {
  const product = master.products[state.sku]

  const dims: Dimensions | null = useMemo(() => {
    if (state.mode === 'catalog') {
      return product ? { width: product.ANCHO, height: product.GROSOR, depth: product.LARGO, weight: product.PESO } : null
    }
    const d = {
      width: parseNum(state.custom.width),
      height: parseNum(state.custom.height),
      depth: parseNum(state.custom.depth),
      weight: parseNum(state.custom.weight),
    }
    return Object.values(d).every((v) => Number.isFinite(v) && v >= 0) ? d : null
  }, [state.mode, state.custom, product])

  const units = Number.parseInt(state.units)
  const carriers = carriersFor(state.country)
  const results = carriers.map((carrier) =>
    dims && Number.isFinite(units) && state.cp.trim()
      ? calculateShipping(tariffs, carrier, {
          dims,
          units,
          unitsPerPackage: state.mode === 'catalog' ? product?.['UDS./BULTO'] : undefined,
          postalCode: state.cp.trim(),
          country: state.country,
        })
      : null,
  )

  // Lo que cuenta de cada transportista: su opción más barata o, en CTT, la de 48 h (null = sin tarifa)
  const best = results.map((r) => mainOption(r)?.finalPrice ?? null)
  const priced = best.filter((p) => p !== null)
  const cheapest = priced.length > 1 ? best.indexOf(Math.min(...priced)) : null

  const switchMode = (mode: string) => {
    if (mode === state.mode) return
    // Al pasar a medidas a mano se parte de las del producto elegido
    if (mode === 'custom' && product) {
      set({
        mode,
        custom: {
          width: String(product.ANCHO),
          height: String(product.GROSOR),
          depth: String(product.LARGO),
          weight: String(product.PESO),
        },
      })
    } else set({ mode: mode as Mode })
  }

  const copySummary = () => {
    const d = dims!
    const what =
      state.mode === 'catalog'
        ? `${state.sku} ×${units}`
        : `${num(d.width)} × ${num(d.depth)} × ${num(d.height)} m, ${num(d.weight)} kg ×${units}`
    const city = results.find((r) => r?.length)?.[0]?.city
    const where = city ? `${city} (${state.cp.trim()})` : `CP ${state.cp.trim()}`
    const prices = carriers.map((c, i) => {
      const main = mainOption(results[i]!)
      if (!main) return `${c} ${results[i] ? 'sin tarifa' : 'sin zona'}`
      const price = EUR.format(shownPrice(main.finalPrice, { vat: state.vat }))
      const back = state.returns ? ` (devolución ${EUR.format(shownPrice(main.finalPrice, { vat: state.vat, isReturn: true }))})` : ''
      return `${main.service ? `${c} ${main.service}` : c} ${price}${back}`
    })
    const text = [what, where, ...prices, state.vat ? 'IVA incluido' : 'sin IVA'].join(' · ')
    navigator.clipboard.writeText(text).then(
      () => toast.success('Resumen copiado', { description: text }),
      () => toast.error('No se pudo copiar'),
    )
  }

  const missing = !dims
    ? state.mode === 'catalog'
      ? 'Elige un producto.'
      : 'Rellena las medidas.'
    : !Number.isFinite(units)
      ? 'Indica las unidades.'
      : !state.cp.trim()
        ? 'Indica el código postal.'
        : null

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-start gap-x-4 gap-y-3">
          <Field label="Producto">
            <Tabs value={state.mode} onValueChange={switchMode}>
              <TabsList>
                <TabsTrigger value="catalog">Catálogo</TabsTrigger>
                <TabsTrigger value="custom">Medidas</TabsTrigger>
              </TabsList>
            </Tabs>
          </Field>

          {state.mode === 'catalog' ? (
            <Field label="Referencia" className="min-w-56 flex-[2]">
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <SkuPicker master={master} value={state.sku} onChange={(sku) => set({ sku })} />
                </div>
                {product && (
                  <Button variant="outline" size="icon" nativeButton={false} render={<Link to={`/productos/${encodeURIComponent(state.sku)}`} />} title="Ver ficha del producto" aria-label="Ver ficha del producto">
                    <IdCard />
                  </Button>
                )}
              </div>
            </Field>
          ) : (
            <>
              <DimField label="Ancho" unit="m" value={state.custom.width} onChange={(width) => set({ custom: { ...state.custom, width } })} />
              <DimField label="Grosor" unit="m" value={state.custom.height} onChange={(height) => set({ custom: { ...state.custom, height } })} />
              <DimField label="Largo" unit="m" value={state.custom.depth} onChange={(depth) => set({ custom: { ...state.custom, depth } })} />
              <DimField label="Peso" unit="kg" value={state.custom.weight} onChange={(weight) => set({ custom: { ...state.custom, weight } })} />
            </>
          )}

          <Field label="Unidades" className="w-24">
            <Input inputMode="numeric" value={state.units} onChange={(e) => set({ units: e.target.value })} placeholder="0" />
          </Field>
          <Field label="País" className="w-32">
            <Select items={CALC_COUNTRIES.map((c) => ({ value: c, label: c }))} value={state.country} onValueChange={(v) => v && set({ country: v as CalcCountry })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CALC_COUNTRIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Código postal">
            <Input className="w-32" value={state.cp} onChange={(e) => set({ cp: e.target.value })} placeholder="00000" />
            <CpHint cp={state.cp} country={state.country} />
          </Field>
        {state.mode === 'catalog' && product && (
          <p className="basis-full text-xs text-muted-foreground">
            {product['DESCRIPCIÓN'] && <span className="text-foreground">{product['DESCRIPCIÓN']} · </span>}
            {num(product.ANCHO)} × {num(product.LARGO)} m · grosor {num(product.GROSOR)} m · {num(product.PESO)} kg por unidad
          </p>
        )}
        </CardContent>
      </Card>

      {missing ? (
        <p className="text-sm text-muted-foreground">{missing}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button variant="outline" size="sm" onClick={copySummary}>
              <Copy />
              Copiar resumen
            </Button>
            <Tabs value={state.vat ? 'with' : 'without'} onValueChange={(v) => set({ vat: v === 'with' })} className="ml-auto">
              <TabsList aria-label="IVA">
                <TabsTrigger value="without">Sin IVA</TabsTrigger>
                <TabsTrigger value="with">Con IVA</TabsTrigger>
              </TabsList>
            </Tabs>
            <Label className="flex items-center gap-2 text-sm font-normal">
              <Switch checked={state.returns} onCheckedChange={(returns) => set({ returns })} />
              Ver devolución
            </Label>
            <Label className="flex items-center gap-2 text-sm font-normal">
              <Switch checked={state.details} onCheckedChange={(details) => set({ details })} />
              Ver detalle
            </Label>
          </div>
          <div className={cn('grid gap-4 lg:grid-cols-2', carriers.length > 2 && '2xl:grid-cols-3')}>
            {carriers.map((carrier, i) => (
              <CarrierCard
                key={carrier}
                carrier={carrier}
                options={results[i]!}
                country={state.country}
                cheapest={cheapest === i}
                diff={cheapest !== null && cheapest !== i && best[i] !== null ? best[i]! - best[cheapest]! : null}
                other={cheapest !== null ? carriers[cheapest]! : carrier}
                details={state.details}
                vat={state.vat}
                returns={state.returns}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  )
}

/** Ciudad y zona de cada transportista para el CP, debajo del campo, para ver al momento si el CP cuadra. */
function CpHint({ cp, country }: { cp: string; country: CalcCountry }) {
  const pc = cp.trim()
  if (!pc) return null
  const zones = carriersFor(country).map((c) => [c, cityZone(pc, country, c)] as const)
  const city = zones[0]![1]?.city
  if (!city) {
    return (
      <p className="flex items-center gap-1 text-xs whitespace-nowrap text-destructive">
        <TriangleAlert className="size-3.5" />
        Sin zona en {country}
      </p>
    )
  }
  return (
    <p className="text-xs whitespace-nowrap text-muted-foreground">
      <span className="font-medium text-foreground">{city}</span>
      {zones.map(([c, z]) => (
        <span key={c}>
          {' · '}
          {z?.zones.length ? `${c} ${destinationZoneLabel(c, z.zones)}` : `sin tarifa ${c}`}
        </span>
      ))}
    </p>
  )
}

function DimField({ label, unit, value, onChange }: { label: string; unit: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label} className="w-28">
      <InputGroup>
        <InputGroupInput inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} placeholder="0" />
        <InputGroupAddon align="inline-end">
          <InputGroupText>{unit}</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  )
}

function SkuPicker({ master, value, onChange }: { master: MasterData; value: string; onChange: (sku: string) => void }) {
  const [open, setOpen] = useState(false)
  const products = useMemo(() => Object.values(master.products), [master])
  const prefs = useSkuPrefs()
  const current = master.products[value]
  const isFav = prefs.favorites.includes(value)
  const quick = quickSkus(prefs, (s) => s in master.products)
  const quickSet = new Set(quick.map((q) => q.sku))

  // Cada SKU elegido (aquí o desde el buscador Ctrl+K) pasa a recientes
  useEffect(() => {
    if (value in master.products) addRecent(value)
  }, [value, master])

  const item = (code: string, favorite: boolean) => {
    const p = master.products[code]
    return (
      <CommandItem
        key={code}
        value={`${code} ${p?.['DESCRIPCIÓN'] ?? ''}`}
        onSelect={() => {
          onChange(code)
          setOpen(false)
        }}
        // Sin el check final de CommandItem (ya lleva el suyo delante): así la estrella queda al final
        className="group/item [&>svg:last-child]:hidden"
      >
        <Check className={cn('size-4', code === value ? 'opacity-100' : 'opacity-0')} />
        <span className="font-medium whitespace-nowrap">{code}</span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">{p?.['DESCRIPCIÓN']}</span>
        <FavStar
          sku={code}
          on={favorite}
          className={cn('size-6 shrink-0', !favorite && 'opacity-0 group-hover/item:opacity-100 group-data-selected/item:opacity-100')}
        />
      </CommandItem>
    )
  }

  return (
    <div className="relative">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button variant="outline" className="w-full justify-between pr-2 font-normal">
              <span className="truncate">
                {current ? (
                  <>
                    <span className="font-medium">{value}</span>
                    {current['DESCRIPCIÓN'] && <span className="text-muted-foreground"> · {current['DESCRIPCIÓN']}</span>}
                  </>
                ) : (
                  <span className="text-muted-foreground">Buscar referencia…</span>
                )}
              </span>
              {/* Hueco para la estrella, que va fuera del botón (no se puede anidar un botón en otro) */}
              <span className="flex shrink-0 items-center gap-1">
                <span className="size-7" />
                <ChevronsUpDown className="opacity-50" />
              </span>
            </Button>
          }
        />
        <PopoverContent className="w-(--anchor-width) min-w-80 p-0" align="start">
          <Command>
            <CommandInput placeholder="Código o descripción…" />
            <CommandList>
              <CommandEmpty>Sin resultados.</CommandEmpty>
              {quick.length > 0 && (
                <CommandGroup heading="Favoritos y recientes">{quick.map((q) => item(q.sku, q.favorite))}</CommandGroup>
              )}
              <CommandGroup heading={quick.length ? 'Todos' : undefined}>
                {products.filter((p) => !quickSet.has(p['CÓDIGO'])).map((p) => item(p['CÓDIGO'], prefs.favorites.includes(p['CÓDIGO'])))}
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {current && <FavStar sku={value} on={isFav} className="absolute top-1/2 right-8 size-7 -translate-y-1/2" />}
    </div>
  )
}

function CarrierCard({
  carrier,
  options,
  country,
  cheapest,
  diff,
  other,
  details,
  vat,
  returns,
}: {
  carrier: CalcCarrier
  options: ShippingOption[] | null
  country: CalcCountry
  cheapest: boolean
  diff: number | null
  other: CalcCarrier
  details: boolean
  vat: boolean
  returns: boolean
}) {
  const noTariff = options?.[0]?.noTariff
  const main = mainOption(options)

  return (
    <Card className={cn(cheapest && 'ring-2 ring-primary')}>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2">
          <Package2 className={cn('size-5', CARRIER_COLOR[carrier])} />
          <h2 className="text-lg font-semibold">{carrier}</h2>
          {cheapest && <Badge>Más barato</Badge>}
          {diff != null && (
            <span className="text-sm text-muted-foreground">
              {diff > 0 ? '+' : ''}
              {EUR.format(shownPrice(diff, { vat }))} vs {other}
            </span>
          )}
        </div>

        {!options ? (
          <p className="text-sm text-muted-foreground">Ese código postal no tiene zona para {country}.</p>
        ) : noTariff ? (
          <p className="text-sm text-muted-foreground">
            {carrier} no tiene tarifa para {options[0]!.city}.
          </p>
        ) : (
          options.map((o) => <OptionBlock key={o.service ?? o.packaging.type} carrier={carrier} option={o} main={main!} highlight={options.length > 1 && o === main} details={details} vat={vat} returns={returns} />)
        )}
      </CardContent>
    </Card>
  )
}

function OptionBlock({
  carrier,
  option: o,
  main,
  highlight,
  details,
  vat,
  returns,
}: {
  carrier: CalcCarrier
  option: ShippingOption
  /** La opción principal del transportista: con servicios, las demás enseñan la diferencia con ella. */
  main: ShippingOption
  highlight: boolean
  details: boolean
  vat: boolean
  returns: boolean
}) {
  const formatted = EUR.format(shownPrice(o.finalPrice, { vat }))
  const formattedReturn = EUR.format(shownPrice(o.finalPrice, { vat, isReturn: true }))
  const copy = (price: string) => {
    const text = price.replace('€', '').trim()
    navigator.clipboard.writeText(text).then(
      () => toast.success(`${text} copiado al portapapeles`),
      () => toast.error('No se pudo copiar'),
    )
  }
  const pallet = o.packaging.type === 'Pallet'
  const count = o.packaging.count
  const kind = o.packaging.type.toLowerCase() + (count === 1 ? '' : 's')
  const extra = o.surcharges?.reduce((t, s) => t + s.price, 0) ?? 0
  // Con recargos e IVA hace falta el paréntesis: el IVA va sobre todo
  const withVat = (base: string) => (vat ? `${extra ? `(${base})` : base} × ${num(1 + TRANSPORT_VAT)} IVA` : base)
  const formula = withVat(`${EUR.format(o.price)} × ${num(o.fuelFactor)}${extra ? ` + ${EUR.format(extra)}` : ''}`)
  const diff = o.service && o !== main ? o.finalPrice - main.finalPrice : null
  const service = o.service && (
    <span className="font-medium whitespace-nowrap">
      {o.service}
      {diff !== null && <span className="font-normal text-muted-foreground"> ({diff >= 0 ? '+' : ''}{EUR.format(shownPrice(diff, { vat }))})</span>}
    </span>
  )
  // Los recargos y avisos son del envío, no del servicio: se enseñan una vez, en la opción principal
  const notes = o === main && !!(o.surcharges?.length || o.warnings?.length) && (
    <ul className="mt-2 space-y-0.5 text-xs">
      {o.surcharges?.map((s) => (
        <li key={s.label} className="flex justify-between gap-3 text-muted-foreground">
          <span>
            Recargo: {s.label.toLowerCase()}
            {s.count > 1 && ` (×${s.count})`}
          </span>
          <span className="tabular-nums">{EUR.format(shownPrice(s.price, { vat }))}</span>
        </li>
      ))}
      {o.warnings?.map((w) => (
        <li key={w} className="flex gap-1.5 text-amber-600 dark:text-amber-400">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          {w}
        </li>
      ))}
    </ul>
  )
  const perPackage = o.packaging.unitsPerPackage

  const icon = pallet || o.service ? <Package className="size-4 shrink-0 text-muted-foreground" /> : <ShoppingBag className="size-4 shrink-0 text-muted-foreground" />
  const copyButton = (
    <Button variant="ghost" size="icon-sm" onClick={() => copy(formatted)} title="Copiar precio" aria-label="Copiar precio">
      <Copy />
    </Button>
  )

  // Devolución: una línea pequeña debajo del precio, con su propio botón de copiar alineado con el de arriba
  const returnLine = returns && (
    <div className={cn('flex items-center justify-end text-sm text-muted-foreground', details ? 'gap-1' : 'gap-2')}>
      <span>
        Devolución <span className="font-medium text-foreground tabular-nums">{formattedReturn}</span>
      </span>
      <Button variant="ghost" size="icon-sm" onClick={() => copy(formattedReturn)} title="Copiar precio de la devolución" aria-label="Copiar precio de la devolución">
        <Copy />
      </Button>
    </div>
  )

  // Plegado: una sola línea (el destino ya sale debajo del código postal)
  if (!details) {
    return (
      <div className={cn('@container rounded-lg border px-3 py-2', highlight && 'border-primary/50 bg-primary/5')}>
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            {icon}
            {service}
            {/* Con servicios, los bultos son los mismos: solo en la opción principal (en móvil no caben en las dos) */}
            {diff === null && (
              <>
                <span className="font-medium whitespace-nowrap">
                  {count} {kind}
                </span>
                {count > 1 && <span className="truncate text-muted-foreground">({groupUnits(perPackage)})</span>}
              </>
            )}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <span className="hidden text-xs whitespace-nowrap text-muted-foreground tabular-nums @md:inline" title={withVat(`Tarifa × recargo de combustible${extra ? ' + recargos' : ''}`)}>
              {formula}
            </span>
            <span className="text-xl font-semibold tabular-nums" title={withVat(`${EUR.format(o.price)} × ${num(o.fuelFactor)} combustible${extra ? ` + ${EUR.format(extra)} de recargos` : ''}`)}>
              {formatted}
            </span>
            {copyButton}
          </div>
        </div>
        {returnLine}
        {notes}
      </div>
    )
  }

  return (
    <div className={cn('@container rounded-lg border p-4', highlight && 'border-primary/50 bg-primary/5')}>
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm">
          {icon}
          {service}
          <span className="font-medium whitespace-nowrap">
            {count} {kind}
          </span>
          {count > 1 && (
            <span className="text-muted-foreground" title="Unidades por bulto">
              ({groupUnits(perPackage)})
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-1">
          <div className="text-right">
            <div className="text-2xl font-semibold tabular-nums">{formatted}</div>
            <div className="text-xs text-muted-foreground tabular-nums">
              {withVat(`${EUR.format(o.price)} × ${num(o.fuelFactor)} combustible${extra > 0 ? ` + ${EUR.format(extra)}` : ''}`)}
            </div>
          </div>
          {copyButton}
        </div>
      </div>
      {returnLine}

      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm @lg:grid-cols-[auto_1fr_auto_1fr]">
        <Item label="Destino">
          {o.city} · {destinationZoneLabel(carrier, o.zones)}
        </Item>
        {o.packageSizes ? (
          <Item label={count > 1 ? 'Cada bulto' : 'Bulto'}>
            {o.packageSizes.length ? o.packageSizes.map((s) => `${s.map((n) => num(n)).join(' × ')} m`).join(' y ') : 'sin medidas'}
          </Item>
        ) : (
          <Item label="Medidas">
            {num(o.height)} × {num(o.width)} × {num(o.depth)} m
          </Item>
        )}
        <Item label="Volumen">{num(o.totalVolume, 5)} m³</Item>
        <Item label="Peso real">{num(o.weight)} kg</Item>
        <Item label="Kg volum.">
          {num(o.volumeKgs, 2)} kg <span className="text-muted-foreground">(×{o.volFactor})</span>
        </Item>
        <Item label="Se cobra">
          {num(o.chargeableKgs, 2)} kg <span className="text-muted-foreground">{o.byVolume ? 'por volumen' : 'por peso'}</span>
        </Item>
        <Item label="Tramo">{o.bracket === 'max' ? (o.service ? 'último + kg adicional' : 'último (€/kg)') : `hasta ${o.bracket} kg`}</Item>
      </dl>
      {notes}
    </div>
  )
}

/** Unidades por bulto agrupadas: [10, 10, 10, 2] → "3 × 10 uds + 2 uds". */
function groupUnits(units: number[]): string {
  const groups: [number, number][] = []
  for (const u of units) {
    const last = groups.at(-1)
    if (last && last[1] === u) last[0]++
    else groups.push([1, u])
  }
  return groups.map(([n, u]) => (n > 1 ? `${n} × ${u} uds` : `${u} uds`)).join(' + ')
}

function Item({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 tabular-nums @lg:whitespace-nowrap">{children}</dd>
    </>
  )
}
