import type { PlatformConfig } from '../engine/types'
import type { PlatformId } from '../platforms'
import { carrefour, decathlon, leroyMerlin, mediamarkt, planetaHuerto, sprinter, worten } from './mirakl'
import { miravia } from './miravia'
import { shein } from './shein'
import { temu } from './temu'
import { tiktok } from './tiktok'

/** Plataformas ya portadas a la app nueva. */
export const PLATFORM_CONFIGS: Partial<Record<PlatformId, PlatformConfig>> = {
  shein,
  temu,
  tiktok,
  decathlon,
  carrefour,
  'leroy-merlin': leroyMerlin,
  sprinter,
  'planeta-huerto': planetaHuerto,
  worten,
  mediamarkt,
  miravia,
}

/** Plataformas verificadas con exports reales (tests golden). El resto lleva un aviso en la cabecera. */
export const GOLDEN_VERIFIED: readonly PlatformId[] = [
  'shein',
  'temu',
  'tiktok',
  'miravia',
  'decathlon',
  'carrefour',
  'leroy-merlin',
  'sprinter',
  'planeta-huerto',
  'worten',
  'mediamarkt',
]

export { carrefour, decathlon, leroyMerlin, mediamarkt, miravia, planetaHuerto, shein, sprinter, temu, tiktok, worten }
