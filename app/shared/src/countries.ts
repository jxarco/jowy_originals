// Países con los que se trabaja y cómo vienen escritos en los exports de cada plataforma.
// Equivale a core.countryFormat / getCountryCode / countryIVA de la app actual (src/index.js).

export const COUNTRIES = ['ESPAÑA', 'PORTUGAL', 'FRANCIA', 'ITALIA'] as const
export type Country = (typeof COUNTRIES)[number]

const COUNTRY_ALIASES: Record<string, Country> = {
  'España': 'ESPAÑA',
  'Spain': 'ESPAÑA',
  'ES': 'ESPAÑA',
  'Portugal': 'PORTUGAL',
  'PT': 'PORTUGAL',
  'Italia': 'ITALIA',
  'Italy': 'ITALIA',
  'IT': 'ITALIA',
  'Francia': 'FRANCIA',
  'France': 'FRANCIA',
  'FR': 'FRANCIA',
}

/** Nombre del país normalizado. Si no se reconoce, se devuelve tal cual (igual que la app actual). */
export function normalizeCountry(country: string): string {
  return COUNTRY_ALIASES[country] ?? country
}

const COUNTRY_CODES: Record<Country, string> = {
  ESPAÑA: 'ES',
  PORTUGAL: 'PT',
  FRANCIA: 'FR',
  ITALIA: 'IT',
}

export function countryCode(country: string): string {
  return COUNTRY_CODES[country as Country] ?? country
}

/** Multiplicador de IVA por país (1.21 = 21 %). */
export const COUNTRY_IVA: Record<Country, number> = {
  ESPAÑA: 1.21,
  PORTUGAL: 1.23,
  FRANCIA: 1.2,
  ITALIA: 1.22,
}

export function isCountry(value: string): value is Country {
  return (COUNTRIES as readonly string[]).includes(value)
}
