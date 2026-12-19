import type { PlatformConfig } from '../engine/types'
import type { PlatformId } from '../platforms'
import { shein } from './shein'
import { temu } from './temu'
import { tiktok } from './tiktok'

/** Plataformas ya portadas a la app nueva. */
export const PLATFORM_CONFIGS: Partial<Record<PlatformId, PlatformConfig>> = { shein, temu, tiktok }

export { shein, temu, tiktok }
