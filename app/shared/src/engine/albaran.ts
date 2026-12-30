import { MISSING_TRANSPORT_PCT } from '../accounting/codes'
import { getClientCode } from '../clientCodes'
import { COUNTRY_IVA, type Country } from '../countries'
import { packComponents, sharesAddUp } from '../master'
import type { PlatformId } from '../platforms'
import { type CompanyProfile, transportLinesOf } from '../profile'
import { formatDateDMY, getWeekNumber } from '../util/dates'
import { round, toTitleCase } from '../util/format'
import type { AoA, Row } from '../xlsx'
import { packUnitsOf, type PreparedRows } from './prepare'
import type { PlatformConfig } from './types'

// IVA, LAL y ALB para contabilidad (BaseApp.showAlbaranRelatedInfo + exportIVA/getLALData/getALBData).
// Es el código más delicado de la app: cualquier cambio aquí cambia lo que se declara. Ver docs/PREGUNTAS_Y_BUGS.md.

export interface AlbaranOptions {
  /** Fecha de creación del albarán: da la semana, el año (códigos de cliente) y la columna Fecha del ALB. */
  date: Date
  /** Nº del primer albarán. Cada país usa el siguiente (por su posición en la lista de países). */
  albNumber: number
}

export interface CountryIncome {
  /** Suma de PVP × cantidad. */
  gross: number
  /** Suma del LAL (neto) × IVA. Debe coincidir con el bruto. */
  netPlusIva: number
}

export interface AlbaranResult {
  week: number
  /** Filas del IVA (sin la columna PAÍS) por país, con cabecera. */
  iva: Record<string, AoA>
  /** LAL por país, listo para exportar (con las columnas vacías que espera contabilidad). */
  lal: Record<string, AoA>
  /** ALB por país, listo para exportar. */
  alb: Record<string, AoA>
  income: Record<string, CountryIncome>
  /** Datos del perfil que faltan por país (sin ellos no se deja sacar el LAL ni el ALB). Vacío = todo bien. */
  missing: Record<string, string[]>
  warnings: string[]
}

export class AlbaranError extends Error {}

/** Lo que falta en el perfil de empresa para el albarán de un país. La app antigua ponía -1 o un LAL absurdo. */
function missingData(profile: CompanyProfile, platform: PlatformId, country: Country, year: number): string[] {
  const missing: string[] = []
  if (!getClientCode(profile.clientCodes, platform, country, year)?.trim()) missing.push(`el código de cliente de ${year}`)
  if (!profile.agentCodes[platform]?.trim()) missing.push('el código de agente')
  if (profile.transportPct[platform]?.[country] === undefined) missing.push('el % de transporte')
  return missing
}

const IVA_HEADER = ['NÚMERO PEDIDO', 'FECHA PEDIDO', 'REF', 'CANTIDAD', 'PRECIO SIN IVA', 'IVA', 'PVP']

// Columnas del LAL tal como las espera el programa de contabilidad ('' = columna vacía). La primera, País, no se exporta.
const LAL_HEADER = [
  'Serie', 'Número', 'Posición', 'Artículo', 'Descripción', 'Cantidad', '', '', '', 'Precio', 'Base', 'T',
  '', '', '', '', '', '', '', '', '', '', '', '', '', 'I', '', '', '', '', '', 'Total', 'CantidadR',
]

const ALB_HEADER = [
  'Serie', 'Número', '', 'Fecha', 'Estado', 'Alm', 'Agente', '', 'Cliente', 'Cliente', '', '', '', '', '',
  'IVA', 'Recargo', '', 'Neto', ...Array<string>(26).fill(''), 'Base', '', '', 'IVA', '', '', 'Cuota',
  ...Array<string>(10).fill(''), 'Total', 'Pago', 'Portes', ...Array<string>(10).fill(''),
  'Cobrado', 'Traspaso', 'Impreso', 'Transporte',
]

/** Rellena una fila de valores en las posiciones no vacías de la cabecera. */
function spread(header: string[], values: unknown[]): unknown[] {
  let i = 0
  return header.map((h) => (h === '' ? '' : values[i++]))
}

interface LalItem {
  'Artículo': string
  'Descripción': string
  Cantidad: number
  Total: number
  'País': string
}

export function buildAlbaran(prepared: PreparedRows, config: PlatformConfig, options: AlbaranOptions): AlbaranResult {
  const c = config.columns
  const { rows, ctx } = prepared
  const { agentCodes, clientCodes, transportPct: transportPcts } = ctx.master.profile
  const warnings: string[] = []
  const countries = config.countries
  const ivaOf = (country: string) => COUNTRY_IVA[country as Country]

  const dateStr = formatDateDMY(options.date)
  const week = getWeekNumber(options.date)
  const year = options.date.getFullYear()

  const qntOf = (row: Row) => Number.parseInt(row[c.quantity])
  const lineNet = c.priceKind === 'lineNet'
  /** PVP de la línea, con la columna de precio por unidad o ya como total (Mirakl, Shein y Miravia). */
  const lineGross = (row: Row) => (c.priceKind === 'lineGross' ? 1 : qntOf(row)) * Number.parseFloat(row[c.price])
  const priceWithoutIva = (row: Row) => {
    const iva = ivaOf(row[c.country])
    if (!iva) warnings.push(`Falta IVA para el país ${row[c.country]}: se usa 21%.`)
    // Temu (B21): la columna ya es el total de la línea sin IVA
    if (lineNet) return round(Number.parseFloat(row[c.price]))
    return round(lineGross(row) / (iva ?? 1.21))
  }
  /** Total de la línea con IVA. */
  const linePvp = (row: Row) =>
    lineNet
      ? Number.parseFloat(row[c.price]) * (ivaOf(row[c.country]) ?? 1.21)
      : lineGross(row)

  // Ingresos brutos por país
  const gross: Record<string, number> = {}
  for (const country of countries) {
    gross[country] = round(
      rows.reduce((acc, row) => (row[c.country] !== country ? acc : acc + linePvp(row)), 0),
    )
  }

  // IVA: una fila por línea
  const ivaRows = rows.map((row) => {
    const q = qntOf(row)
    const sinIva = priceWithoutIva(row)
    const value = (v: unknown) => v ?? '?'
    return [
      value(row[c.country]),
      value(row[c.order]),
      value(row[c.orderDate]),
      value(row[c.sku]),
      q * packUnitsOf(ctx, row[c.oldSku]),
      sinIva,
      round(linePvp(row) - sinIva),
      round(linePvp(row)),
    ]
  })

  // LAL: por artículo y país, descontando el % de transporte de la plataforma
  const items = new Map<string, LalItem>()
  const transportPerBrand: Record<string, number> = {}
  for (const row of rows) {
    const sku = row[c.sku]
    const country = row[c.country]
    const components = packComponents(ctx.master, sku)
    const shares = components.reduce((acc, component) => acc + component.price, 0)
    if (!sharesAddUp(shares)) {
      throw new AlbaranError(`Han ocurrido problemas calculando el Total bruto (reparto de precio del pack ${sku}).`)
    }
    for (const component of components) {
      const totalQuantity = qntOf(row) * packUnitsOf(ctx, row[c.oldSku])
      // Entre la suma: con 33 % + 33 % + 33 % también se reparte todo el importe
      const pct = component.price / shares
      const sinIva = priceWithoutIva(row) * pct
      const transportPct = transportPcts[config.id]?.[country as Country] ?? MISSING_TRANSPORT_PCT
      // El % del componente se aplica dos veces (B4): se mantiene igual que la app actual
      const transport = sinIva * transportPct * pct
      const productTotal = sinIva - transport

      const key = `${component.sku}_${country}`
      const item = items.get(key)
      if (!item) {
        items.set(key, {
          'Artículo': component.sku,
          'Descripción': ctx.master.products[component.sku]?.['DESCRIPCIÓN'] ?? '',
          Cantidad: totalQuantity,
          Total: productTotal,
          'País': country,
        })
      } else {
        item.Cantidad += totalQuantity
        item.Total += productTotal
      }

      const brand = component.sku.substring(0, component.sku.indexOf('-'))
      const brandKey = `${brand}_${country}`
      transportPerBrand[brandKey] = (transportPerBrand[brandKey] ?? 0) + transport
    }
  }

  const lalItems: LalItem[] = [...items.values()]
  const netPlusIva: Record<string, number> = {}
  const lines = transportLinesOf(ctx.master.profile)
  // Sin línea para su marca, el transporte se lo queda la última al cuadrar, y con IVA (B34)
  for (const [key, transport] of Object.entries(transportPerBrand)) {
    const [brand, country] = key.split('_') as [string, string]
    if (!transport || !countries.includes(country as Country) || lines.some((l) => l.brand === brand)) continue
    warnings.push(
      `Los artículos ${brand ? `${brand}-` : 'sin marca en el SKU'} no tienen línea de transporte: el suyo se suma a ${lines.at(-1)!.code}. Se añade en Datos → Perfil de empresa.`,
    )
  }
  for (const country of countries) {
    const t = (brand: string) => transportPerBrand[`${brand}_${country}`] ?? 0
    lalItems.push(
      ...lines.map((l) => ({ 'Artículo': l.code, 'Descripción': l.name, Cantidad: 1, Total: t(l.brand), 'País': country })),
    )
    netPlusIva[country] = round(
      lalItems.reduce((acc, it) => (it['País'] !== country ? acc : acc + it.Total), 0) * (ivaOf(country) ?? Number.NaN),
    )
    // El último transporte absorbe el descuadre por redondeo para que el total cuadre con el bruto
    const last = lalItems.at(-1)!
    last.Total = round(last.Total + (gross[country]! - netPlusIva[country]!))
  }

  const lalRows = lalItems
    .filter((it) => it.Total > 0)
    .map((it) => [
      it['País'],
      '1',
      -1,
      -1,
      it['Artículo'],
      it['Descripción'],
      it.Cantidad,
      round(it.Total / it.Cantidad),
      round(it.Total),
      0,
      0,
      round(it.Total),
      it.Cantidad,
    ])

  // ALB: una cabecera por país
  const albRows = countries.map((country) => {
    const total = gross[country]!
    const iva = ivaOf(country)!
    return [
      country,
      '1',
      -1,
      dateStr,
      0,
      'LLA',
      agentCodes[config.id] ?? -1,
      getClientCode(clientCodes, config.id, country, year) ?? -1,
      `Ventas ${toTitleCase(config.name)} ${country} Semana ${week}`,
      0,
      0,
      round(total / iva),
      round(total / iva),
      round((iva - 1) * 100),
      round((total / iva) * (iva - 1)),
      total,
      'TR',
      0,
      0,
      0,
      'N',
      9,
    ]
  })

  const iva: Record<string, AoA> = {}
  const lal: Record<string, AoA> = {}
  const alb: Record<string, AoA> = {}
  const income: Record<string, CountryIncome> = {}
  const missing: Record<string, string[]> = {}

  countries.forEach((country, offset) => {
    const number = options.albNumber + offset
    iva[country] = [IVA_HEADER, ...ivaRows.filter((r) => r[0] === country).map((r) => r.slice(1))] as AoA
    lal[country] = [
      LAL_HEADER,
      ...lalRows
        .filter((r) => r[0] === country)
        .map((r, index) => {
          const m = r.slice(1)
          m[1] = number
          m[2] = index + 1
          return spread(LAL_HEADER, m)
        }),
    ] as AoA
    alb[country] = [
      ALB_HEADER,
      ...albRows
        .filter((r) => r[0] === country)
        .map((r) => {
          const m = r.slice(1)
          m[1] = number
          return spread(ALB_HEADER, m)
        }),
    ] as AoA
    const lacks = missingData(ctx.master.profile, config.id, country, year)
    if (lacks.length) missing[country] = lacks
    income[country] = { gross: gross[country]!, netPlusIva: netPlusIva[country]! }
  })

  return { week, iva, lal, alb, income, missing, warnings: [...new Set(warnings)] }
}

/** Países con líneas en el LAL: son los que van al ZIP de albaranes (los demás se saltan, como en la app actual). */
export function countriesWithAlbaran(result: AlbaranResult): string[] {
  return Object.keys(result.lal).filter((country) => (result.lal[country]?.length ?? 0) > 1)
}

/** Países con ventas a los que les falta algún dato: mientras haya uno, no se saca el ZIP de albaranes. */
export function blockedCountries(result: AlbaranResult): string[] {
  return countriesWithAlbaran(result).filter((country) => result.missing[country])
}
