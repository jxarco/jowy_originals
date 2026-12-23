import { AGENT_CODES, CLIENT_CODES, TRANSPORT_COST_PCT } from './accounting/codes'
import type { ClientCodeTable } from './clientCodes'
import type { Country } from './countries'
import { DEFAULT_SEUR_COLUMNS, type SeurColumn } from './data/seur'
import type { PlatformId } from './platforms'
import { ALWAYS_CBL, CBL_RULES } from './transport'

// Perfil de empresa (README §9): los datos de contabilidad y transporte que son de la empresa. Va dentro de los datos
// maestros (MasterData.profile) y de ahí lo leen los albaranes (LAL y ALB) y las reglas de transporte.

/** Regla de CBL: a partir de `max` unidades de un SKU que empieza por `prefix`, va por CBL. */
export interface CblRule {
  prefix: string
  max: number
}

export interface CompanyProfile {
  clientCodes: ClientCodeTable
  agentCodes: Partial<Record<PlatformId, string>>
  transportPct: Partial<Record<PlatformId, Partial<Record<Country, number>>>>
  cblRules: CblRule[]
  alwaysCbl: string[]
  /** Columnas del PDF de SEUR → zona (seur.ts). Falta en los perfiles guardados antes de existir: usar seurColumnsOf. */
  seurColumns?: SeurColumn[]
}

// ⚠️ DATOS DE BASE (LEGACY): se usan hasta que la empresa guarda sus datos en Ajustes → Datos (R2). Desde ese momento manda el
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
  })
}
