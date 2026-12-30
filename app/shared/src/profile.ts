import { AGENT_CODES, CLIENT_CODES, TRANSPORT_COST_PCT } from './accounting/codes'
import type { ClientCodeTable } from './clientCodes'
import type { Country } from './countries'
import { DEFAULT_SEUR_COLUMNS, type SeurColumn } from './data/seur'
import { PLATFORMS, type PlatformId, type PlatformInfo } from './platforms'
import { ALWAYS_CBL, CBL_RULES } from './transport'

// Perfil de empresa (README §9): los datos de contabilidad y transporte que son de la empresa. Va dentro de los datos
// maestros (MasterData.profile) y de ahí lo leen los albaranes (LAL y ALB) y las reglas de transporte.

/** Regla de CBL: con más de `max` unidades de un SKU que empieza por `prefix`, va por CBL (0 = siempre). */
export interface CblRule {
  prefix: string
  max: number
}

/** Email que se pone en las etiquetas de los pedidos que no traen el del cliente. */
export interface DefaultEmail {
  address: string
  /** Plataformas que lo ponen solas al cargar los pedidos. En las demás se pregunta al exportar las etiquetas. */
  platforms: PlatformId[]
}

/** Línea de transporte del LAL: junta el transporte de los artículos de una marca (lo que va antes del guion del SKU). */
export interface TransportLine {
  brand: string
  /** Artículo con el que sale en el LAL. */
  code: string
  name: string
}

export interface CompanyProfile {
  clientCodes: ClientCodeTable
  agentCodes: Partial<Record<PlatformId, string>>
  transportPct: Partial<Record<PlatformId, Partial<Record<Country, number>>>>
  cblRules: CblRule[]
  alwaysCbl: string[]
  /** Columnas del PDF de SEUR → zona (seur.ts). Falta en los perfiles guardados antes de existir: usar seurColumnsOf. */
  seurColumns?: SeurColumn[]
  /** Falta en los perfiles guardados antes de existir: usar transportLinesOf. */
  transportLines?: TransportLine[]
  /** Falta en los perfiles guardados antes de existir: usar defaultEmailOf. */
  defaultEmail?: DefaultEmail
}

/** La última absorbe los céntimos del redondeo. La app antigua usa P03 para Fucklook y no tiene línea para PT- (B34). */
const DEFAULT_TRANSPORT_LINES: TransportLine[] = [
  { brand: 'JW', code: 'P01', name: 'Transporte Jowy' },
  { brand: 'HG', code: 'P02', name: 'Transporte HxG' },
  { brand: 'PT', code: 'P03', name: 'Transporte Pets' },
  { brand: 'BY', code: 'P04', name: 'Transporte Bathby' },
]

export function transportLinesOf(profile: CompanyProfile): TransportLine[] {
  return profile.transportLines ?? DEFAULT_TRANSPORT_LINES
}

/** Plataformas que sacan etiquetas: las únicas que usan el email del cliente. */
export const LABEL_PLATFORMS: readonly PlatformInfo[] = PLATFORMS.filter((p) => p.carrier !== null)

const DEFAULT_EMAIL: DefaultEmail = { address: 'jowycomercial@gmail.com', platforms: LABEL_PLATFORMS.map((p) => p.id) }

export function defaultEmailOf(profile: CompanyProfile): DefaultEmail {
  return profile.defaultEmail ?? DEFAULT_EMAIL
}

/** Comprobación sencilla (algo@algo.algo, sin espacios): para pillar errores al escribirlo. */
export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

// ⚠️ DATOS DE BASE (LEGACY): se usan hasta que la empresa guarda sus datos en Datos (R2). Desde ese momento manda el
// perfil guardado, y estos valores solo quedan en la versión "Datos iniciales de la app" del historial.
/** Perfil inicial, con los valores del código. */
export function defaultProfile(): CompanyProfile {
  return structuredClone({
    clientCodes: CLIENT_CODES,
    agentCodes: AGENT_CODES,
    transportPct: TRANSPORT_COST_PCT,
    cblRules: CBL_RULES,
    alwaysCbl: ALWAYS_CBL,
    seurColumns: DEFAULT_SEUR_COLUMNS,
    transportLines: DEFAULT_TRANSPORT_LINES,
    defaultEmail: DEFAULT_EMAIL,
  })
}
