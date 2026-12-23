import { detectedPlatforms, detectFile } from './detect'
import { isSeurLabelsFile } from './engine/packer'
import { prepareRows } from './engine/prepare'
import { buildTracking } from './engine/tracking'
import type { EngineContext, PlatformConfig } from './engine/types'
import { getPlatform, PLATFORM_IDS, type PlatformId } from './platforms'
import { PLATFORM_CONFIGS } from './platforms/index'
import { readFirstSheetRows, type Row } from './xlsx'

// Reparto de ficheros sueltos (Inicio): a dónde va cada uno. Primero manda el contenido (detect.ts); el nombre del
// fichero solo sirve para elegir entre plataformas con el mismo formato (los Mirakl, o las de un transportista).
// Lo que sigue sin saberse lo pregunta la pantalla.

export type FileKind =
  /** Export de pedidos: las plataformas que tienen ese formato (varias en los Mirakl). */
  | { kind: 'orders'; platforms: PlatformId[] }
  /** Listado del transportista: lo pueden usar todas sus plataformas (y las tiendas web si trae REFERENCIA). */
  | { kind: 'tracking'; carrier: string; platforms: PlatformId[]; web: boolean }
  /** Listado de envíos de las tiendas web (Gestión de pedidos). */
  | { kind: 'shipments' }
  /** Etiquetas SEUR ya generadas (Packer SEUR). */
  | { kind: 'labels' }
  | { kind: 'unknown' }

export function classifyFile(data: ArrayBuffer | Uint8Array): FileKind {
  const detections = detectFile(data)
  const best = detections[0]
  if (best?.kind === 'orders') return { kind: 'orders', platforms: detectedPlatforms(detections) }
  const rows = readFirstSheetRows(data)
  const has = (column: string) => rows.some((r) => column in r)
  if (best) return { kind: 'tracking', carrier: best.carrier, platforms: best.platforms, web: has('REFERENCIA') }
  if (isSeurLabelsFile(rows)) return { kind: 'labels' }
  if (has('REFERENCIA') && has('NENVIO')) return { kind: 'shipments' }
  return { kind: 'unknown' }
}

/** Alias que valen por "tiendas web" en el nombre de un listado de envíos. */
const WEB_ALIASES = ['web', 'woo']

/** Nombre de fichero en palabras: sin acentos, en minúsculas y con espacios en vez de signos. */
const words = (name: string) =>
  ` ${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\.[a-z]+$/, '').replace(/[^a-z0-9]+/g, ' ').trim()} `

/** Un alias vale si empieza una palabra ("carre" en "Carrefour"); los de 3 letras o menos, solo como palabra entera. */
const hasAlias = (text: string, alias: string) => text.includes(alias.length <= 3 ? ` ${alias} ` : ` ${alias}`)

/** La plataforma que dice el nombre del fichero, de entre las posibles. null si no dice ninguna o dice varias. */
export function platformFromName(name: string, options: readonly PlatformId[]): PlatformId | null {
  const text = words(name)
  const found = options.filter((id) => getPlatform(id).aliases.some((a) => hasAlias(text, a)))
  return found.length === 1 ? found[0]! : null
}

/**
 * Plataforma de un export de pedidos: la que dice el contenido o, si son varias, la del nombre. Si no se sabe, o el
 * nombre dice otra distinta de la del contenido, id es null y hay que preguntar entre `options`.
 */
export function ordersPlatform(name: string, platforms: PlatformId[]): { id: PlatformId | null; options: PlatformId[] } {
  const named = platformFromName(name, PLATFORM_IDS)
  if (named && !platforms.includes(named)) return { id: null, options: [...platforms, named] }
  return { id: platforms.length === 1 ? platforms[0]! : named, options: platforms }
}

export const isWebName = (name: string) => WEB_ALIASES.some((a) => hasAlias(words(name), a))

/** Si el listado del transportista trae algún pedido de los cargados en la plataforma (se cruzan como en Seguimiento). */
export function trackingMatches(trackingRows: Row[], orderRows: Row[], config: PlatformConfig, master: EngineContext['master']): boolean {
  if (!config.tracking || !orderRows.length) return false
  const { data, errors } = buildTracking(prepareRows(orderRows, config, master, 'pedidos'), config, trackingRows)
  return data.length - 1 > errors.length
}

/** Plataformas (con sus pedidos cargados) a las que sirve un listado del transportista. */
export function trackingPlatforms(
  trackingRows: Row[],
  platforms: readonly PlatformId[],
  ordersOf: (id: PlatformId) => Row[],
  master: EngineContext['master'],
): PlatformId[] {
  return platforms.filter((id) => {
    const config = PLATFORM_CONFIGS[id]
    return !!config && trackingMatches(trackingRows, ordersOf(id), config, master)
  })
}
