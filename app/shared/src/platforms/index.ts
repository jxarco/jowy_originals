import type { PlatformConfig } from '../engine/types'
import type { PlatformId } from '../platforms'
import { shein } from './shein'
import { tiktok } from './tiktok'

/** Plataformas ya portadas a la app nueva. */
export const PLATFORM_CONFIGS: Partial<Record<PlatformId, PlatformConfig>> = { shein, tiktok }

export { shein, tiktok }
