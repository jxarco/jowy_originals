import type { PlatformConfig } from '../engine/types'
import type { PlatformId } from '../platforms'
import { shein } from './shein'

/** Plataformas ya portadas a la app nueva. */
export const PLATFORM_CONFIGS: Partial<Record<PlatformId, PlatformConfig>> = { shein }

export { shein }
