import type { Country } from './countries'
import type { PlatformId } from './platforms'

/** Códigos de cliente de contabilidad: plataforma → país → año → código. */
export type ClientCodeTable = Partial<Record<PlatformId, Partial<Record<Country, Record<number, string>>>>>

/** Cuántos años hacia atrás se buscan códigos si el año pedido no tiene. */
const MAX_YEARS_BACK = 5

/**
 * Código de cliente para una plataforma, país y año.
 * Si ese año no tiene código, usa el del último año anterior que lo tenga (p. ej. 2027 → 2026).
 * Devuelve undefined si no hay ninguno (la app actual devolvía -1).
 */
export function getClientCode(
  table: ClientCodeTable,
  platform: PlatformId,
  country: Country,
  year: number,
): string | undefined {
  const byYear = table[platform]?.[country]
  if (!byYear) return undefined

  for (let y = year; y >= year - MAX_YEARS_BACK; y--) {
    const code = byYear[y]
    if (code !== undefined) return code
  }

  return undefined
}
