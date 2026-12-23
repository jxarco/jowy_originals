import { type MasterData, mapSku } from './master'

// Reglas de transporte (src/constants.js CBL_RULES / ALWAYS_CBL y core.getTransportForItem de la app actual).

// Son los valores iniciales del perfil de empresa (profile.ts): el cálculo usa los del perfil.

/** A partir de `max` unidades de un SKU que empieza por `prefix`, va por CBL. */
export const CBL_RULES = [
  { prefix: 'JW-DF20', max: 3 },
  { prefix: 'JW-DT20', max: 3 },
  { prefix: 'JW-DF25', max: 2 },
  { prefix: 'JW-DT25', max: 2 },
  { prefix: 'JW-DS25', max: 2 },
  { prefix: 'JW-DF3', max: 1 },
  { prefix: 'JW-DF4', max: 1 },
  { prefix: 'JW-DT4', max: 1 },
]

/** SKUs que siempre van por CBL. */
export const ALWAYS_CBL = ['HG-AD24', 'HG-AD32', 'HG-AD40', 'HG-BPB02', 'HG-CD225', 'HG-CD250', 'HG-CD275', 'HG-CD300']

export function transportForItem(
  master: MasterData,
  sku: string,
  quantity: number,
  defaultTransport = 'SEUR',
  secondaryTransport = 'CBL',
): string {
  const { alwaysCbl, cblRules } = master.profile
  const mapped = mapSku(master, sku).sku
  if (alwaysCbl.includes(mapped)) return secondaryTransport
  for (const rule of cblRules) {
    if (mapped.startsWith(rule.prefix) && quantity > rule.max) return secondaryTransport
  }
  return defaultTransport
}
