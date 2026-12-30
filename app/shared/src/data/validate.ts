import { CALC_CARRIERS } from '../calculator'
import { sharesAddUp } from '../master'
import { PLATFORMS } from '../platforms'
import { defaultEmailOf, isEmail, transportLinesOf } from '../profile'
import { normTitle, SEUR_ZONES, seurColumnsOf } from './seur'
import type { DatasetContent, MessageRecord, ProductRecord, SkuMapRecord } from './dataset'

// Comprobación de los datos maestros antes de usarlos o guardarlos. Los errores impiden guardar; los avisos no.

export type IssueArea = 'products' | 'skuMap' | 'messages' | 'tariffs' | 'profile'

export interface Issue {
  level: 'error' | 'warning'
  area: IssueArea
  /** SKU, SKU de plataforma, título del mensaje, transportista… */
  key: string
  field?: string
  message: string
}

export const AREA_LABEL: Record<IssueArea, string> = {
  products: 'Productos',
  skuMap: 'Mapa de SKUs',
  messages: 'Mensajes',
  tariffs: 'Tarifas',
  profile: 'Perfil de empresa',
}

const SKU_RE = /^[A-Za-z0-9][A-Za-z0-9._\-/ ]*$/
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

export function validateProduct(p: ProductRecord): Issue[] {
  const out: Issue[] = []
  const add = (level: Issue['level'], message: string, field?: string) => out.push({ level, area: 'products', key: p.sku || '(sin SKU)', field, message })
  if (!p.sku?.trim()) add('error', 'Falta el SKU.', 'sku')
  else if (!SKU_RE.test(p.sku)) add('warning', `El SKU "${p.sku}" tiene caracteres raros.`, 'sku')
  if (p.sku !== p.sku?.trim()) add('error', 'El SKU tiene espacios al principio o al final.', 'sku')
  for (const [field, label] of [
    ['width', 'ancho'],
    ['thickness', 'grosor'],
    ['length', 'largo'],
  ] as const) {
    const v = p[field]
    if (!isNum(v) || v <= 0) add('error', `El ${label} tiene que ser un número mayor que 0 (en cm).`, field)
    // Medidas en metros por error (la hoja va en cm): 1,06 en vez de 106
    else if (v < 0.5) add('warning', `El ${label} (${v} cm) parece muy pequeño: ¿está en metros? Va en cm.`, field)
    else if (v > 500) add('warning', `El ${label} (${v} cm) parece muy grande.`, field)
  }
  if (!isNum(p.weight) || p.weight < 0) add('error', 'El peso tiene que ser un número desde 0 (en kg).', 'weight')
  // Hay productos reales con peso 0 (rollos): la calculadora los cobra solo por volumen
  else if (p.weight === 0) add('warning', 'Peso 0: el transporte se calculará solo por volumen.', 'weight')
  else if (p.weight > 1000) add('warning', `El peso (${p.weight} kg) parece muy grande.`, 'weight')
  if (!isNum(p.unitsPerPackage) || p.unitsPerPackage <= 0) add('error', 'Las unidades por bulto tienen que ser un número mayor que 0.', 'unitsPerPackage')
  // Menos de 1 = una unidad ocupa varios bultos (p. ej. 0,5 → 2 bultos), como HG-BPB02
  else if (!Number.isInteger(p.unitsPerPackage) && p.unitsPerPackage > 1)
    add('warning', 'Las unidades por bulto no son un número entero.', 'unitsPerPackage')
  if (!p.description?.trim()) add('warning', 'No tiene descripción.', 'description')
  return out
}

export function validateSkuMapEntry(r: SkuMapRecord, productSkus: ReadonlySet<string>): Issue[] {
  const out: Issue[] = []
  const add = (level: Issue['level'], message: string, field?: string) =>
    out.push({ level, area: 'skuMap', key: r.platformSku || '(sin SKU de plataforma)', field, message })
  if (!r.platformSku?.trim()) add('error', 'Falta el SKU de plataforma.', 'platformSku')
  for (const s of r.skus) {
    if (!s.trim()) add('error', 'Hay un SKU interno vacío.', 'skus')
    else if (!productSkus.has(s)) add('warning', `${s} no está en los productos.`, 'skus')
  }
  if (r.prices) {
    if (r.prices.length !== r.skus.length) add('error', `Hay ${r.skus.length} SKUs y ${r.prices.length} partes de precio: tienen que coincidir.`, 'prices')
    else if (r.prices.some((x) => !isNum(x) || x < 0)) add('error', 'Las partes del precio tienen que ser números desde 0.', 'prices')
    else if (!sharesAddUp(r.prices.reduce((a, b) => a + b, 0))) add('error', 'Las partes del precio tienen que sumar 1 (100 %).', 'prices')
  }
  if (!isNum(r.quantity) || r.quantity < 1 || !Number.isInteger(r.quantity)) add('error', 'Las unidades tienen que ser un número entero desde 1.', 'quantity')
  return out
}

export function validateMessage(m: MessageRecord): Issue[] {
  const out: Issue[] = []
  if (!m.title?.trim()) out.push({ level: 'error', area: 'messages', key: '(sin título)', field: 'title', message: 'Falta el título.' })
  if (!m.message?.trim()) out.push({ level: 'error', area: 'messages', key: m.title || '(sin título)', field: 'message', message: 'Falta el texto.' })
  return out
}

function duplicates<T>(items: readonly T[], key: (t: T) => string): string[] {
  const seen = new Set<string>()
  const dup = new Set<string>()
  for (const it of items) {
    const k = key(it)
    if (seen.has(k)) dup.add(k)
    seen.add(k)
  }
  return [...dup]
}

export function validateDataset(ds: DatasetContent): Issue[] {
  const issues: Issue[] = []
  const productSkus = new Set(ds.products.map((p) => p.sku))

  for (const p of ds.products) issues.push(...validateProduct(p))
  for (const k of duplicates(ds.products, (p) => p.sku)) issues.push({ level: 'error', area: 'products', key: k, message: 'SKU repetido.' })

  for (const r of ds.skuMap) issues.push(...validateSkuMapEntry(r, productSkus))
  for (const k of duplicates(ds.skuMap, (r) => r.platformSku)) issues.push({ level: 'error', area: 'skuMap', key: k, message: 'SKU de plataforma repetido.' })

  for (const m of ds.messages) issues.push(...validateMessage(m))
  for (const k of duplicates(ds.messages, (m) => m.title)) issues.push({ level: 'error', area: 'messages', key: k, message: 'Título repetido.' })

  for (const carrier of CALC_CARRIERS) {
    const zones = ds.tariffs[carrier]
    const add = (message: string) => issues.push({ level: 'error', area: 'tariffs', key: carrier, message })
    if (!zones || !Object.keys(zones).length) {
      add('No hay tarifa.')
      continue
    }
    const brackets = Object.keys(zones[1] ?? {})
    for (const [zone, prices] of Object.entries(zones)) {
      const keys = Object.keys(prices)
      if (keys.join('|') !== brackets.join('|')) add(`La zona ${zone} no tiene los mismos tramos de peso que la zona 1.`)
      for (const [kg, price] of Object.entries(prices)) {
        if (!isNum(price) || price < 0) add(`Zona ${zone}, ${kg} kg: el precio no es un número válido.`)
      }
    }
    if (carrier === 'CTT' && !brackets.includes('max')) add('Falta la fila "max" (precio de cada kg adicional).')
    // Sin ella, la calculadora daría 0 € por encima del último tramo (el Excel de CBL de 2027 traía "Más kg")
    if (carrier === 'CBL' && !brackets.includes('max')) add('Falta la fila "max" (€/kg por encima del último tramo). Si se llama de otra forma, como "Más kg", hay que ponerle "max".')
    const numeric = brackets.filter((b) => b !== 'max').map(Number)
    if (numeric.some(Number.isNaN)) add('Hay tramos de peso que no son números.')
    else if (numeric.some((n, i) => i > 0 && n <= numeric[i - 1]!)) add('Los tramos de peso no van de menor a mayor.')
  }

  for (const r of ds.profile.cblRules) {
    if (!r.prefix.trim() || !isNum(r.max) || r.max < 0)
      issues.push({ level: 'error', area: 'profile', key: r.prefix || '(sin prefijo)', message: 'Regla de CBL con prefijo vacío o máximo no válido.' })
  }
  for (const [platform, byCountry] of Object.entries(ds.profile.transportPct)) {
    for (const [country, pct] of Object.entries(byCountry ?? {})) {
      if (!isNum(pct) || pct < 0 || pct >= 1)
        issues.push({ level: 'error', area: 'profile', key: `${platform} ${country}`, message: 'El % de transporte tiene que ir entre 0 y 1 (p. ej. 0,19).' })
    }
  }

  // Cada plataforma y país con el que se trabaja necesita las dos cosas: sin %, el LAL sale absurdo; sin código, -1
  const { clientCodes, transportPct, agentCodes } = ds.profile
  for (const p of PLATFORMS) {
    let used = false
    for (const country of p.countries) {
      const code = Object.values(clientCodes[p.id]?.[country] ?? {}).some((v) => v?.trim())
      const pct = transportPct[p.id]?.[country] !== undefined
      if (code || pct) used = true
      if (code !== pct)
        issues.push({ level: 'error', area: 'profile', key: `${p.title} ${country}`, message: code ? 'Falta el % de transporte.' : 'Falta el código de cliente.' })
    }
    if (used && !agentCodes[p.id]?.trim()) issues.push({ level: 'error', area: 'profile', key: p.title, message: 'Falta el código de agente.' })
  }

  const lines = transportLinesOf(ds.profile)
  const lineIssue = (key: string, message: string) => issues.push({ level: 'error', area: 'profile', key, message })
  if (!lines.length) lineIssue('Líneas de transporte', 'Tiene que haber al menos una.')
  for (const l of lines) {
    if (!l.brand.trim() || !l.code.trim() || !l.name.trim()) lineIssue(l.code || l.brand || '(vacía)', 'Línea de transporte sin marca, código o nombre.')
  }
  for (const k of duplicates(lines, (l) => l.brand)) if (k) lineIssue(`${k}-`, 'La marca está en dos líneas de transporte.')

  if (!isEmail(defaultEmailOf(ds.profile).address))
    issues.push({ level: 'error', area: 'profile', key: 'Email por defecto', message: 'No es un email válido.' })

  const seurTitles = new Set<string>()
  const seurZones = new Set<number>()
  for (const c of seurColumnsOf(ds.profile)) {
    const key = normTitle(c.title)
    const add = (message: string) => issues.push({ level: 'error', area: 'profile', key: c.title || '(sin título)', message })
    if (!key) add('Columna de SEUR sin título.')
    else if (seurTitles.has(key)) add('Columna de SEUR repetida.')
    seurTitles.add(key)
    if (c.zone !== null && (!Number.isInteger(c.zone) || c.zone < 1 || c.zone > SEUR_ZONES)) add(`La zona de SEUR tiene que ir de 1 a ${SEUR_ZONES}.`)
    else if (c.zone !== null) seurZones.add(c.zone)
  }
  for (let z = 1; z <= SEUR_ZONES; z++) {
    if (!seurZones.has(z))
      issues.push({ level: 'warning', area: 'profile', key: `SEUR zona ${z}`, message: `Ninguna columna del PDF de SEUR va a la zona ${z}: no se podrá subir la tarifa.` })
  }

  return issues
}

export const hasErrors = (issues: readonly Issue[]) => issues.some((i) => i.level === 'error')
