import { compactBox, PACKAGE_LIMITS, packageSurcharges, type Sides, type Surcharge, unitsThatFit } from './limits'
import { readWorkbook, sheetRows } from './xlsx'

// Calculadora de transporte (src/apps/trans_calculator.js y las tarifas de src/data.js de la app actual).
// Fase 1: mismo resultado que la app actual, rarezas incluidas (apuntadas en docs/PREGUNTAS_Y_BUGS.md), salvo SEUR por encima
// de 30 kg: la actual no usa los tramos de 40 y 60 kg (seurPrice).
// CTT solo está en esta versión: tiene sus propias zonas, dos servicios (48 h y 24 h) y recargos por bulto.

export const CALC_CARRIERS = ['CBL', 'SEUR', 'SALVAT', 'CTT'] as const
export type CalcCarrier = (typeof CALC_CARRIERS)[number]

export const CALC_COUNTRIES = ['España', 'Francia', 'Portugal'] as const
export type CalcCountry = (typeof CALC_COUNTRIES)[number]

/** Precio por zona y tramo de kg: `prices[zona][tramo]`. El tramo es el texto de la columna KG ("5", "300", "max"…). */
export type ZonePrices = Record<number, Record<string, number>>
export type Tariffs = Record<CalcCarrier, ZonePrices>

interface ZoneRule {
  /** Prefijo del CP, rango "a-b" (solo cuenta el primer dígito de cada lado) o lista de prefijos. */
  prefix: string | string[]
  city: string
  /** Zonas por transportista, en el orden de CALC_CARRIERS (CTT no: ver cttZone). Varias zonas = se suman sus precios. */
  zone: number[][]
}

export const ZONE_RULES: Record<CalcCountry, ZoneRule[]> = {
  'España': [
    { prefix: '04', city: 'ALMERÍA', zone: [[6], [3]] },
    { prefix: '11', city: 'CÁDIZ', zone: [[6], [3]] },
    { prefix: '14', city: 'CORDOBA', zone: [[6], [3]] },
    { prefix: '18', city: 'GRANADA', zone: [[6], [3]] },
    { prefix: '21', city: 'HUELVA', zone: [[6], [3]] },
    { prefix: '23', city: 'JAÉN', zone: [[6], [3]] },
    { prefix: '29', city: 'MÁLAGA', zone: [[6], [3]] },
    { prefix: '41', city: 'SEVILLA', zone: [[6], [3]] },
    { prefix: '22', city: 'HUESCA', zone: [[5], [2]] },
    { prefix: '44', city: 'TERUEL', zone: [[6], [2]] },
    { prefix: '50', city: 'ZARAGOZA', zone: [[3], [2]] },
    { prefix: '33', city: 'ASTURIAS', zone: [[5], [3]] },
    { prefix: '39', city: 'CANTABRIA', zone: [[5], [3]] },
    { prefix: '02', city: 'ALBACETE', zone: [[5], [3]] },
    { prefix: '13', city: 'CIUDAD REAL', zone: [[5], [3]] },
    { prefix: '16', city: 'CUENCA', zone: [[6], [2]] },
    { prefix: '19', city: 'GUADALAJARA', zone: [[5], [2]] },
    { prefix: '45', city: 'TOLEDO', zone: [[5], [3]] },
    { prefix: '05', city: 'ÁVILA', zone: [[6], [3]] },
    { prefix: '09', city: 'BURGOS', zone: [[4], [3]] },
    { prefix: '24', city: 'LEON', zone: [[5], [3]] },
    { prefix: '34', city: 'PALENCIA', zone: [[5], [3]] },
    { prefix: '37', city: 'SALAMANCA', zone: [[5], [3]] },
    { prefix: '40', city: 'SEGOVIA', zone: [[6], [3]] },
    { prefix: '42', city: 'SORIA', zone: [[6], [2]] },
    { prefix: '47', city: 'VALLADOLID', zone: [[5], [3]] },
    { prefix: '49', city: 'ZAMORA', zone: [[6], [3]] },
    { prefix: '08', city: 'BARCELONA', zone: [[1], [1]] },
    { prefix: '17', city: 'GIRONA', zone: [[2], [2]] },
    { prefix: '25', city: 'LLEIDA', zone: [[2], [2]] },
    { prefix: '43', city: 'TARRAGONA', zone: [[2], [2]] },
    { prefix: '06', city: 'BADAJOZ', zone: [[6], [3]] },
    { prefix: '10', city: 'CÁCERES', zone: [[6], [3]] },
    { prefix: '15', city: 'LA CORUÑA', zone: [[6], [3]] },
    { prefix: '27', city: 'LUGO', zone: [[6], [3]] },
    { prefix: '32', city: 'ORENSE', zone: [[6], [3]] },
    { prefix: '36', city: 'PONTEVEDRA', zone: [[6], [3]] },
    { prefix: '26', city: 'LA RIOJA', zone: [[4], [2]] },
    { prefix: '03', city: 'ALICANTE', zone: [[4], [2]] },
    { prefix: '12', city: 'CASTELLÓN', zone: [[3], [2]] },
    { prefix: '46', city: 'VALENCIA', zone: [[3], [2]] },
    { prefix: '28', city: 'MADRID', zone: [[5], [2]] },
    { prefix: '30', city: 'MURCIA', zone: [[5], [2]] },
    { prefix: '31', city: 'NAVARRA', zone: [[4], [2]] },
    { prefix: '48', city: 'VIZCAYA', zone: [[4], [3]] },
    { prefix: '20', city: 'GIPUZKOA', zone: [[4], [2]] },
    { prefix: '01', city: 'ÁLAVA', zone: [[4], [3]] },
    { prefix: '07', city: 'BALEARES', zone: [[7], [5]] },
    // Especiales
    { prefix: 'AD', city: 'ANDORRA', zone: [[7], []] },
    { prefix: '51', city: 'CEUTA', zone: [[6, 10], [7]] },
    { prefix: '52', city: 'MELILLA', zone: [[6, 10], [7]] },
    { prefix: '35', city: 'CANARIAS', zone: [[], [6]] },
    { prefix: '38', city: 'CANARIAS', zone: [[], [6]] },
  ],
  'Portugal': [
    { prefix: '1-49', city: 'Portugal 1', zone: [[8], [4]] },
    { prefix: '50-89', city: 'Portugal 2', zone: [[9], [4]] },
    { prefix: '9', city: 'ISLAS', zone: [[9, 10], [4]] },
  ],
  'Francia': [
    { prefix: ['01', '38', '42', '43', '63'], city: 'FRANCIA Z1', zone: [[], [], [1]] },
    { prefix: ['02', '08'], city: 'FRANCIA Z2', zone: [[], [], [2]] },
    { prefix: ['03', '05', '07', '26', '74'], city: 'FRANCIA Z3', zone: [[], [], [3]] },
    { prefix: ['04'], city: 'FRANCIA Z4', zone: [[], [], [4]] },
    { prefix: ['06'], city: 'FRANCIA Z5', zone: [[], [], [5]] },
    { prefix: ['09', '65'], city: 'FRANCIA Z6', zone: [[], [], [6]] },
    { prefix: ['10'], city: 'FRANCIA Z7', zone: [[], [], [7]] },
    { prefix: ['11', '32', '81'], city: 'FRANCIA Z8', zone: [[], [], [8]] },
    { prefix: ['12', '34', '40', '46', '47'], city: 'FRANCIA Z9', zone: [[], [], [9]] },
    { prefix: ['13'], city: 'FRANCIA Z10', zone: [[], [], [10]] },
    { prefix: ['14', '50'], city: 'FRANCIA Z11', zone: [[], [], [11]] },
    { prefix: ['15', '21', '48'], city: 'FRANCIA Z12', zone: [[], [], [12]] },
    { prefix: ['16'], city: 'FRANCIA Z13', zone: [[], [], [13]] },
    { prefix: ['17', '24'], city: 'FRANCIA Z14', zone: [[], [], [14]] },
    { prefix: ['18', '28', '41'], city: 'FRANCIA Z15', zone: [[], [], [15]] },
    { prefix: ['19', '87'], city: 'FRANCIA Z16', zone: [[], [], [16]] },
    { prefix: ['20'], city: 'FRANCIA Z17', zone: [[], [], [17]] },
    { prefix: ['22', '29'], city: 'FRANCIA Z18', zone: [[], [], [18]] },
    { prefix: ['23'], city: 'FRANCIA Z19', zone: [[], [], [19]] },
    { prefix: ['25'], city: 'FRANCIA Z20', zone: [[], [], [20]] },
    { prefix: ['27', '76'], city: 'FRANCIA Z21', zone: [[], [], [21]] },
    { prefix: ['30'], city: 'FRANCIA Z22', zone: [[], [], [22]] },
    { prefix: ['31'], city: 'FRANCIA Z23', zone: [[], [], [23]] },
    { prefix: ['33'], city: 'FRANCIA Z24', zone: [[], [], [24]] },
    { prefix: ['35', '37', '49', '53', '56', '72', '79', '85', '86'], city: 'FRANCIA Z25', zone: [[], [], [25]] },
    { prefix: ['36'], city: 'FRANCIA Z26', zone: [[], [], [26]] },
    { prefix: ['39', '71', '73'], city: 'FRANCIA Z27', zone: [[], [], [27]] },
    { prefix: ['44'], city: 'FRANCIA Z28', zone: [[], [], [28]] },
    { prefix: ['45'], city: 'FRANCIA Z29', zone: [[], [], [29]] },
    { prefix: ['51', '89'], city: 'FRANCIA Z30', zone: [[], [], [30]] },
    { prefix: ['52'], city: 'FRANCIA Z31', zone: [[], [], [31]] },
    { prefix: ['54', '88'], city: 'FRANCIA Z32', zone: [[], [], [32]] },
    { prefix: ['55'], city: 'FRANCIA Z33', zone: [[], [], [33]] },
    { prefix: ['57', '68', '90'], city: 'FRANCIA Z34', zone: [[], [], [34]] },
    { prefix: ['58'], city: 'FRANCIA Z35', zone: [[], [], [35]] },
    { prefix: ['59'], city: 'FRANCIA Z36', zone: [[], [], [36]] },
    { prefix: ['60'], city: 'FRANCIA Z37', zone: [[], [], [37]] },
    { prefix: ['61'], city: 'FRANCIA Z38', zone: [[], [], [38]] },
    { prefix: ['62', '80'], city: 'FRANCIA Z39', zone: [[], [], [39]] },
    { prefix: ['64', '66'], city: 'FRANCIA Z40', zone: [[], [], [40]] },
    { prefix: ['67'], city: 'FRANCIA Z41', zone: [[], [], [41]] },
    { prefix: ['69'], city: 'FRANCIA Z42', zone: [[], [], [42]] },
    { prefix: ['70'], city: 'FRANCIA Z43', zone: [[], [], [43]] },
    { prefix: ['75', '91', '92', '93', '94'], city: 'FRANCIA Z44', zone: [[], [], [44]] },
    { prefix: ['77', '78', '95'], city: 'FRANCIA Z45', zone: [[], [], [45]] },
    { prefix: ['82'], city: 'FRANCIA Z46', zone: [[], [], [46]] },
    { prefix: ['83'], city: 'FRANCIA Z47', zone: [[], [], [47]] },
    { prefix: ['84'], city: 'FRANCIA Z48', zone: [[], [], [48]] },
    { prefix: ['98'], city: 'FRANCIA Z49', zone: [[], [], [49]] },
  ],
}

// ---------- Zonas y servicios de CTT ----------

/** Saliendo de Barcelona. La zona de la tarifa es la posición (1-5) en el servicio de 48 h, y +5 en el de 24 h. */
const CTT_ZONES = ['Provincial', 'Regional', 'Peninsular', 'Peninsular+', 'Portugal'] as const
/** El primero es el que se usa por defecto (y el que cuenta al comparar con otros transportistas). */
export const CTT_SERVICES = ['48 h', '24 h'] as const

const CTT_REGIONAL = ['17', '25', '43']
/** Asturias, Galicia, Extremadura y Andalucía (dicho por la empresa: la oferta solo pone "más de 800 km"). */
const CTT_FAR = ['33', '15', '27', '32', '36', '06', '10', '04', '11', '14', '18', '21', '23', '29', '41']
/** Baleares, Canarias, Ceuta, Melilla y Andorra: sin tarifa, la empresa no envía ahí con CTT (igual que a las islas de Portugal). */
const CTT_NONE = ['07', '35', '38', '51', '52', 'AD']

/** Zona de CTT (servicio de 48 h) para un CP que ya se sabe que existe en `ZONE_RULES`. */
function cttZone(postalCode: string, country: CalcCountry): number[] {
  // Portugal: los CP que empiezan por 9 son las islas
  if (country === 'Portugal') return postalCode.startsWith('9') ? [] : [5]
  const prefix = postalCode.slice(0, 2)
  if (country !== 'España' || CTT_NONE.includes(prefix)) return []
  if (prefix === '08') return [1]
  if (CTT_REGIONAL.includes(prefix)) return [2]
  return [CTT_FAR.includes(prefix) ? 4 : 3]
}

// ---------- Tarifas (data/cbl.xlsx, seur.xlsx, salvat.xlsx, ctt.xlsx) ----------

export const TARIFF_LAYOUT: Record<CalcCarrier, { zones: number; kgColumn: string; zoneColumn: (i: number) => string }> = {
  CBL: { zones: 11, kgColumn: 'KG', zoneColumn: (i) => `${i}` },
  SEUR: { zones: 7, kgColumn: 'Kilos', zoneColumn: (i) => `${i}` },
  SALVAT: { zones: 49, kgColumn: 'KG', zoneColumn: (i) => `ZONA ${i}` },
  // "48 h Provincial" … "24 h Portugal"
  CTT: {
    zones: CTT_ZONES.length * CTT_SERVICES.length,
    kgColumn: 'KG',
    zoneColumn: (i) => `${CTT_SERVICES[Math.floor((i - 1) / CTT_ZONES.length)]} ${CTT_ZONES[(i - 1) % CTT_ZONES.length]}`,
  },
}

/** Nombre de una columna de la tarifa, para enseñarla: "Zona 3" o, en CTT, "48 h Peninsular". */
export const tariffZoneLabel = (carrier: CalcCarrier, zone: number) => (carrier === 'CTT' ? TARIFF_LAYOUT.CTT.zoneColumn(zone) : `Zona ${zone}`)

/** Zona de un destino, sin el servicio: "zona 6 + 10" o, en CTT, "Peninsular". */
export const destinationZoneLabel = (carrier: CalcCarrier, zones: readonly number[]) =>
  carrier === 'CTT' ? zones.map((z) => CTT_ZONES[(z - 1) % CTT_ZONES.length]).join(' + ') : `zona ${zones.join(' + ')}`

/** Lee la hoja de tarifas de un transportista (como Data.load). Se lee como texto, igual que la app actual. */
export function parseTariffWorkbook(carrier: CalcCarrier, data: ArrayBuffer | Uint8Array): ZonePrices {
  const { zones, kgColumn, zoneColumn } = TARIFF_LAYOUT[carrier]
  const rows = sheetRows(readWorkbook(data), 0, false)
  const prices: ZonePrices = {}
  for (let i = 1; i <= zones; i++) {
    prices[i] = {}
    for (const row of rows) {
      const price = row[zoneColumn(i)]
      if (!price) throw new Error(carrier === 'CTT' ? `Falta algún precio en la columna "${zoneColumn(i)}"` : `Falta el precio de la zona ${i} en la tarifa de ${carrier}`)
      // Ojo: "1,327.51" → 1 (parseFloat corta en la coma). Igual que la app actual: ver PREGUNTAS_Y_BUGS.
      prices[i]![row[kgColumn]] = Number.parseFloat(price)
    }
  }
  return prices
}

// ---------- Zona por código postal ----------

function matchPostalCode(postalCode: string, prefixRule: string | string[]): boolean {
  if (Array.isArray(prefixRule)) return prefixRule.some((p) => postalCode.startsWith(p))
  if (prefixRule.includes('-')) {
    // Igual que la app actual: de cada extremo solo cuenta el primer dígito ("50-89" → 5..8)
    const [a, b] = prefixRule.split('-').map((s) => s.trim())
    const start = Number(a![0])
    const end = Number(b![0])
    if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
      for (let n = start; n <= end; n++) if (postalCode.startsWith(String(n))) return true
    }
  }
  return postalCode.startsWith(prefixRule)
}

export interface CityZone {
  city: string
  /** Zonas de la tarifa. Vacío = el transportista no tiene tarifa para ese destino. */
  zones: number[]
}

export function cityZone(postalCode: string, country: CalcCountry, carrier: CalcCarrier): CityZone | null {
  const pc = String(postalCode).trim()
  if (!pc) return null
  const matches = ZONE_RULES[country].filter((r) => matchPostalCode(pc, r.prefix))
  if (!matches.length) return null
  // La regla con el prefijo más largo (en las listas cuenta el nº de prefijos, como en la app actual)
  const best = [...matches].sort((a, b) => b.prefix.length - a.prefix.length)[0]!
  if (carrier === 'CTT') return { city: best.city, zones: cttZone(pc.toUpperCase(), country) }
  return { city: best.city, zones: best.zone[CALC_CARRIERS.indexOf(carrier)] ?? [] }
}

// ---------- Bultos ----------

export interface Packaging {
  /** 'Bulto': solo en CTT, según las uds. por bulto del producto. */
  type: 'Pallet' | 'Saca' | 'Bulto'
  count: number
  unitsPerPackage: number[]
}

/** Opciones de bultos para planchas de 1,06×1,06 m según su grosor (en m). */
export function packagingOptions(thicknessM: number, units: number): Packaging[] {
  const size = Number(thicknessM * 100)
  const bag = size === 2 ? { perBag: 10, special: 11 } : size === 2.5 || size === 3 ? { perBag: 5, special: 6 } : size === 4 ? { perBag: 5 } : null
  const pallet = size === 2 ? { min: 51, max: 92 } : size === 2.5 || size === 3 ? { min: 26, max: 77 } : size === 4 ? { min: 30, max: 45 } : null

  const options: Packaging[] = []
  if (pallet && units >= pallet.min) {
    const numPallets = Math.ceil(units / pallet.max)
    const base = Math.floor(units / numPallets)
    const extra = units % numPallets
    const unitsPerPackage = Array.from({ length: numPallets }, (_, i) => base + (i < extra ? 1 : 0))
    options.push({ type: 'Pallet', count: unitsPerPackage.length, unitsPerPackage })
  }
  if (bag) {
    const unitsPerPackage: number[] = []
    if ('special' in bag && units === bag.special) unitsPerPackage.push(units)
    else {
      let remaining = units
      while (remaining > 0) {
        const n = Math.min(remaining, bag.perBag)
        unitsPerPackage.push(n)
        remaining -= n
      }
    }
    options.push({ type: 'Saca', count: unitsPerPackage.length, unitsPerPackage })
  }
  return options
}

// ---------- Cálculo ----------

export interface Dimensions {
  /** Metros. */
  width: number
  /** Metros (grosor de una unidad). */
  height: number
  /** Metros. */
  depth: number
  /** Kg de una unidad. */
  weight: number
}

export interface ShippingInput {
  dims: Dimensions
  units: number
  /** Uds. por bulto del producto (solo CTT). Sin indicar, todo en un bulto. */
  unitsPerPackage?: number
  postalCode: string
  country: CalcCountry
}

export interface ShippingOption {
  packaging: Packaging
  /** Altura total (m), con 0,15 m por pallet. */
  height: number
  width: number
  depth: number
  /** Peso real total (kg). */
  weight: number
  /** m³ */
  totalVolume: number
  /** Kg que se cobran: el mayor entre volumétricos y reales. */
  chargeableKgs: number
  /** Kg volumétricos (antes de comparar con el peso real). */
  volumeKgs: number
  volFactor: number
  /** true si se cobra por volumen (los kg volumétricos superan el peso real). */
  byVolume: boolean
  /** Tramo de la tarifa usado ("5", "300", "max"…). */
  bracket: string
  zones: number[]
  city: string
  /** Precio de tarifa, sin combustible. */
  price: number
  fuelFactor: number
  /** Precio final con combustible (y recargos, si los hay). */
  finalPrice: number
  /** Servicio (solo CTT: una opción por servicio, la primera es la de por defecto). */
  service?: string
  /** Recargos por bulto, sin combustible. */
  surcharges?: Surcharge[]
  /** Medidas de los bultos en metros, sin repetir (solo CTT; `height` es el total apilado, para el volumen). */
  packageSizes?: Sides[]
  warnings?: string[]
  /** El transportista no tiene tarifa para este destino (el precio sale 0). */
  noTariff: boolean
}

/** Las tarifas van sin IVA. El del transporte es siempre el 21 %: lo factura el transportista a la empresa, sea cual sea el destino. */
export const TRANSPORT_VAT = 0.21
/** Una devolución cuesta un 30 % más que ese mismo envío, igual en todos los transportistas (INOUT, 29/12/2026). Solo la vuelta. */
export const RETURN_FACTOR = 1.3

/** Precio para enseñar, a partir del final sin IVA: el del envío o el de su devolución, con IVA o sin él. */
export const shownPrice = (finalPrice: number, opts: { vat?: boolean; isReturn?: boolean }) =>
  finalPrice * (opts.isReturn ? RETURN_FACTOR : 1) * (opts.vat ? 1 + TRANSPORT_VAT : 1)

/** Transportistas que se comparan para un país: CBL, SEUR y CTT, y en Francia, SALVAT y SEUR. */
export function carriersFor(country: CalcCountry): CalcCarrier[] {
  return country === 'Francia' ? ['SALVAT', 'SEUR'] : ['CBL', 'SEUR', 'CTT']
}

/** La opción que cuenta para comparar transportistas: la más barata o, si hay servicios, la del servicio por defecto. null = sin tarifa. */
export function mainOption(options: ShippingOption[] | null): ShippingOption | null {
  const valid = options?.filter((o) => !o.noTariff) ?? []
  if (!valid.length) return null
  return valid[0]!.service ? valid[0]! : valid.reduce((best, o) => (o.finalPrice < best.finalPrice ? o : best))
}

function volumeBracket(tariffs: Tariffs, carrier: CalcCarrier, kgs: number): string {
  // Tramos de la zona 1, en orden; por encima del último, "max"
  for (const key of Object.keys(tariffs[carrier][1] ?? {})) {
    const n = Number.parseInt(key)
    if (!Number.isNaN(n) && kgs <= n) return String(n)
  }
  return 'max'
}

/**
 * SEUR: el precio del tramo y, por encima del último, ese precio + €/kg por cada kg de más. Si los últimos tramos
 * repiten precio, el €/kg cuenta desde el primero de ellos: así viene en el PDF de 2026 ("Desde 40 kg" en Canarias, Ceuta y
 * Melilla, con 40 y 60 kg al mismo precio; "Desde 60 kg" en el resto).
 */
function seurPrice(row: Record<string, number>, kgs: number): { price: number; bracket: string } {
  const steps = Object.keys(row).map(Number).filter((n) => !Number.isNaN(n)).sort((a, b) => a - b)
  const lastPrice = row[steps.at(-1)!]!
  const from = steps.find((n) => row[n] === lastPrice)!
  if (kgs > from) return { price: lastPrice + (kgs - from) * row['max']!, bracket: 'max' }
  const step = steps.find((n) => kgs <= n)!
  return { price: row[step]!, bracket: String(step) }
}

/** Opciones de envío para un transportista (como execute() de la app actual). null si el CP no tiene zona. */
export function calculateShipping(tariffs: Tariffs, carrier: CalcCarrier, input: ShippingInput): ShippingOption[] | null {
  const { dims, units: q, postalCode, country } = input
  if (!Number.isFinite(q)) return null
  const cz = cityZone(postalCode, country, carrier)
  if (!cz) return null

  const { width, height, depth, weight } = dims
  if (carrier === 'CTT') return calculateCtt(tariffs.CTT ?? {}, input, cz)
  const packaging = width === 1.06 && depth === 1.06 ? packagingOptions(height, q) : [{ type: 'Saca' as const, count: 1, unitsPerPackage: [q] }]

  const balears = postalCode.startsWith('07')
  const volFactor = carrier === 'SEUR' ? 200 : country === 'Francia' ? 300 : balears || country === 'Portugal' ? 333 : 220
  const fuelFactor = country === 'Francia' ? 1.065 : 1.09
  const zonePrices = tariffs[carrier]

  return packaging.map((pack) => {
    let fullHeight = q * height
    const fullWeight = q * weight
    if (pack.type === 'Pallet') fullHeight += 0.15 * pack.count
    const totalVolume = fullHeight * width * depth
    const volumeKgs = totalVolume * volFactor
    const byVolume = !(fullWeight >= volumeKgs)
    const chargeableKgs = byVolume ? volumeKgs : fullWeight

    let bracket = volumeBracket(tariffs, carrier, chargeableKgs)
    let price = 0
    for (const z of cz.zones) price += zonePrices[z]?.[bracket] ?? 0

    if (carrier === 'CBL') {
      // Desde 300 kg la tarifa es en €/kg
      if (chargeableKgs > 300) price *= chargeableKgs
    } else if (carrier === 'SEUR') {
      // Cada destino tiene una sola zona de SEUR
      const row = zonePrices[cz.zones[0] ?? 0]
      if (row) ({ price, bracket } = seurPrice(row, chargeableKgs))
    }

    return {
      packaging: pack,
      height: fullHeight,
      width,
      depth,
      weight: fullWeight,
      totalVolume,
      chargeableKgs,
      volumeKgs,
      volFactor,
      byVolume,
      bracket,
      zones: cz.zones,
      city: cz.city,
      price,
      fuelFactor,
      finalPrice: price * fuelFactor,
      noTariff: cz.zones.length === 0,
    }
  })
}

// ---------- CTT ----------

/** Reparte las unidades en bultos. `perPackage` puede ser menor que 1 (una unidad en varios bultos). */
function splitUnits(units: number, perPackage: number): number[] {
  const size = perPackage > 0 ? perPackage : 1
  const full = Math.floor(units / size + 1e-9)
  const rest = Math.round((units - full * size) * 1000) / 1000
  return [...Array.from({ length: full }, () => size), ...(rest > 0 ? [rest] : [])]
}

/**
 * CTT (oferta del 28/9/2026): una opción por servicio. Se cobra el envío entero (todos los bultos sumados) por el mayor
 * de los kg reales y los volumétricos (167 kg/m³), con los recargos por bulto aparte y sin combustible.
 */
function calculateCtt(prices: ZonePrices, input: ShippingInput, cz: CityZone): ShippingOption[] {
  const { dims, units } = input
  const { width, height, depth, weight } = dims
  const tile = width === 1.06 && depth === 1.06
  const limits = PACKAGE_LIMITS.CTT
  const unit: Sides = [width * 100, height * 100, depth * 100]
  // Las del catálogo o, si juntas se pasan de medidas y por separado no, menos
  const catalog = input.unitsPerPackage && input.unitsPerPackage > 0 ? input.unitsPerPackage : units
  const perPackage = tile || catalog < 1 ? catalog : unitsThatFit(limits, unit, units, catalog)
  const bags = tile ? packagingOptions(height, units).find((o) => o.type === 'Saca') : undefined
  const unitsPerPackage = bags?.unitsPerPackage ?? splitUnits(units, perPackage)
  const packaging: Packaging = { type: 'Bulto', count: unitsPerPackage.length, unitsPerPackage }

  // Medidas de cada bulto: las planchas van apiladas; el resto, de la forma más compacta. Una unidad en varios bultos: no se sabe
  const sizes = new Map<number, Sides | null>()
  for (const n of unitsPerPackage) {
    if (!sizes.has(n)) sizes.set(n, tile ? [unit[0], unit[1] * n, unit[2]] : n < 1 ? null : compactBox(limits, unit, n).sides)
  }
  const { surcharges, warnings } = packageSurcharges(
    limits,
    'CTT',
    unitsPerPackage.map((n) => ({ sides: sizes.get(n)!, weight: n * weight })),
  )
  // Nota solo si la estimación ha contado: se han hecho más bultos que los del catálogo o hay recargo en un bulto de varias unidades
  const boxed = [...sizes].filter(([n, sides]) => !tile && n > 1 && sides && compactBox(limits, unit, n).price > 0)
  const split = !tile && unitsPerPackage.length > splitUnits(units, catalog).length
  if (split || boxed.length) warnings.push('Bultos estimados juntando las unidades de la forma más compacta: el recargo puede cambiar según cómo se empaquete.')
  const packageSizes = [...sizes.values()].filter((x) => x !== null).map((x) => x.map((cm) => cm / 100) as Sides)
  const extra = surcharges.reduce((t, s) => t + s.price, 0)

  const volFactor = 167
  const fuelFactor = 1.09
  const fullHeight = units * height
  const fullWeight = units * weight
  const totalVolume = fullHeight * width * depth
  const volumeKgs = totalVolume * volFactor
  const byVolume = !(fullWeight >= volumeKgs)
  const chargeableKgs = byVolume ? volumeKgs : fullWeight

  return CTT_SERVICES.map((service, i) => {
    const zones = cz.zones.map((z) => z + i * CTT_ZONES.length)
    const row = prices[zones[0] ?? 0] ?? {}
    const steps = Object.keys(row).map(Number).filter((n) => !Number.isNaN(n))
    const step = steps.find((n) => chargeableKgs <= n)
    const last = steps.at(-1) ?? 0
    // Por encima del último tramo: su precio y el kg adicional por cada kg de más (con decimales)
    const price = step !== undefined ? row[step]! : (row[last] ?? 0) + (chargeableKgs - last) * (row['max'] ?? 0)
    return {
      service,
      packaging,
      height: fullHeight,
      width,
      depth,
      weight: fullWeight,
      totalVolume,
      chargeableKgs,
      volumeKgs,
      volFactor,
      byVolume,
      bracket: step !== undefined ? String(step) : 'max',
      zones,
      city: cz.city,
      price,
      fuelFactor,
      finalPrice: price * fuelFactor + extra,
      surcharges,
      packageSizes,
      warnings,
      noTariff: !zones.length || !steps.length,
    }
  })
}
