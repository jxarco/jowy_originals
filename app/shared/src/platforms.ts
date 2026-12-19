import type { Country } from './countries'

// Plataformas con id explícito: nada de claves sacadas del título (en la app actual,
// un título mal escrito hacía que el albarán saliera mal sin avisar).

export type Carrier = 'SEUR' | 'CTT' | 'CBL'

export type PlatformGroup = 'marketplace' | 'mirakl'

export interface PlatformInfo {
  id: PlatformId
  title: string
  group: PlatformGroup
  /** Transportista de las etiquetas y el seguimiento. null = la herramienta no genera etiquetas. */
  carrier: Carrier | null
  countries: readonly Country[]
}

export const PLATFORM_IDS = [
  'shein',
  'tiktok',
  'miravia',
  'temu',
  'decathlon',
  'carrefour',
  'leroy-merlin',
  'sprinter',
  'planeta-huerto',
  'worten',
  'mediamarkt',
] as const

export type PlatformId = (typeof PLATFORM_IDS)[number]

const MIRAKL_COUNTRIES = ['ESPAÑA', 'PORTUGAL', 'FRANCIA'] as const

export const PLATFORMS: readonly PlatformInfo[] = [
  { id: 'shein', title: 'Shein', group: 'marketplace', carrier: 'SEUR', countries: ['ESPAÑA', 'PORTUGAL'] },
  { id: 'tiktok', title: 'TikTok', group: 'marketplace', carrier: 'CTT', countries: ['ESPAÑA'] },
  { id: 'miravia', title: 'Miravia', group: 'marketplace', carrier: null, countries: ['ESPAÑA', 'PORTUGAL', 'FRANCIA', 'ITALIA'] },
  { id: 'temu', title: 'Temu', group: 'marketplace', carrier: 'CTT', countries: ['ESPAÑA'] },
  { id: 'decathlon', title: 'Decathlon', group: 'mirakl', carrier: 'SEUR', countries: ['ESPAÑA', 'PORTUGAL'] },
  { id: 'carrefour', title: 'Carrefour', group: 'mirakl', carrier: 'SEUR', countries: MIRAKL_COUNTRIES },
  { id: 'leroy-merlin', title: 'Leroy Merlin', group: 'mirakl', carrier: 'SEUR', countries: MIRAKL_COUNTRIES },
  { id: 'sprinter', title: 'Sprinter', group: 'mirakl', carrier: 'SEUR', countries: MIRAKL_COUNTRIES },
  { id: 'planeta-huerto', title: 'Planeta Huerto', group: 'mirakl', carrier: 'SEUR', countries: MIRAKL_COUNTRIES },
  { id: 'worten', title: 'Worten', group: 'mirakl', carrier: 'SEUR', countries: MIRAKL_COUNTRIES },
  { id: 'mediamarkt', title: 'MediaMarkt', group: 'mirakl', carrier: 'SEUR', countries: MIRAKL_COUNTRIES },
]

export function getPlatform(id: PlatformId): PlatformInfo {
  const platform = PLATFORMS.find((p) => p.id === id)
  if (!platform) throw new Error(`Plataforma desconocida: ${id}`)
  return platform
}

export function isPlatformId(value: string): value is PlatformId {
  return (PLATFORM_IDS as readonly string[]).includes(value)
}
