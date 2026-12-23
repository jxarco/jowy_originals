import * as XLSX from 'xlsx'
import type { PlatformConfig } from './engine/types'
import { PLATFORM_CONFIGS } from './platforms/index'
import type { PlatformId } from './platforms'
import { fixSheetRef, readFirstSheetRows, type Row } from './xlsx'

// Reconoce de qué plataforma (y de qué tipo) es un xlsx mirando sus cabeceras. Sirve para avisar si se carga un
// fichero en la plataforma equivocada y, más adelante, para una zona de carga única que reparta cada fichero solo.
//
// Se mira la hoja tal cual (sin las opciones de lectura de ninguna plataforma), porque cada una tiene la cabecera
// en una fila distinta (Temu en la 6): se buscan las columnas en las primeras filas.

export type Detection =
  /** Export de pedidos de una plataforma (sirve también para IVA/Albarán). */
  | { kind: 'orders'; platform: PlatformId; score: number; headerRow: number }
  /** Listado de envíos de un transportista (para Seguimiento). */
  | { kind: 'tracking'; carrier: string; platforms: PlatformId[]; score: number; headerRow: number }

/** Filas donde se busca la cabecera. */
const HEADER_SCAN_ROWS = 15
/** Proporción mínima de columnas esperadas que tiene que haber para darlo por bueno. */
const MIN_SCORE = 0.8

/** Columnas del export de pedidos que tienen que estar (las que crea el motor, como *_OLD o _quantity, no). */
export function orderSignature(config: PlatformConfig): string[] {
  const { oldSku: _oldSku, priceKind: _priceKind, ...cols } = config.columns
  return [...new Set(Object.values(cols).filter((c): c is string => !!c && !c.startsWith('_')))]
}

/** Columnas del listado del transportista, por transportista (las plataformas que lo usan comparten formato). */
export function trackingSignatures(configs: PlatformConfig[] = Object.values(PLATFORM_CONFIGS)) {
  const byCarrier = new Map<string, { columns: string[]; platforms: PlatformId[] }>()
  for (const c of configs) {
    if (!c.tracking) continue
    const entry = byCarrier.get(c.tracking.carrier) ?? {
      columns: [c.tracking.match.name, c.tracking.match.value],
      platforms: [],
    }
    entry.platforms.push(c.id)
    byCarrier.set(c.tracking.carrier, entry)
  }
  return byCarrier
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase()

/** Mejor fila de cabecera para unas columnas: proporción de columnas encontradas (0..1) y en qué fila. */
function bestHeader(aoa: unknown[][], columns: string[]) {
  let best = { score: 0, headerRow: -1 }
  const wanted = columns.map(norm)
  for (let r = 0; r < Math.min(aoa.length, HEADER_SCAN_ROWS); r++) {
    const cells = new Set((aoa[r] ?? []).map(norm))
    const score = wanted.filter((c) => cells.has(c)).length / wanted.length
    if (score > best.score) best = { score, headerRow: r }
  }
  return best
}

/**
 * Qué puede ser el fichero, de más a menos probable. Vacío si no se reconoce.
 * Varias plataformas con el mismo formato (p. ej. los Mirakl) salen todas con la misma puntuación.
 */
export function detectFromAoA(
  aoa: unknown[][],
  configs: PlatformConfig[] = Object.values(PLATFORM_CONFIGS),
): Detection[] {
  const out: Detection[] = []
  for (const c of configs) {
    const { score, headerRow } = bestHeader(aoa, orderSignature(c))
    if (score >= MIN_SCORE) out.push({ kind: 'orders', platform: c.id, score, headerRow })
  }
  for (const [carrier, sig] of trackingSignatures(configs)) {
    const { score, headerRow } = bestHeader(aoa, sig.columns)
    if (score >= MIN_SCORE) out.push({ kind: 'tracking', carrier, platforms: sig.platforms, score, headerRow })
  }
  return out.sort((a, b) => b.score - a.score)
}

/** Igual que detectFromAoA, leyendo el xlsx (primera hoja, como el resto de la app). */
export function detectFile(data: ArrayBuffer | Uint8Array, configs?: PlatformConfig[]): Detection[] {
  const workbook = XLSX.read(data, { type: 'array', sheetRows: HEADER_SCAN_ROWS })
  const name = workbook.SheetNames[0]
  if (!name) return []
  // Desde la fila 1 real: si no, headerRow saldría descontado cuando la hoja empieza más abajo
  const sheet = fixSheetRef(workbook.Sheets[name]!, 0)
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '' })
  return detectFromAoA(aoa, configs)
}

/**
 * Filas de un fichero de una plataforma, leídas desde la fila donde está su cabecera. Si no se reconoce (p. ej. se ha
 * cargado con "Cargar aquí"), desde la fila habitual: la de la plataforma en pedidos, la primera en seguimiento.
 */
export function readPlatformRows(data: ArrayBuffer | Uint8Array, config: PlatformConfig, kind: Detection['kind']): Row[] {
  const usual = kind === 'orders' ? config.read.startRow : 0
  const startRow = detectFile(data, [config]).find((d) => d.kind === kind)?.headerRow ?? usual
  return readFirstSheetRows(data, { raw: config.read.raw, startRow })
}

/** Plataformas a las que puede pertenecer un fichero (pedidos o, si es de seguimiento, las de ese transportista). */
export function detectedPlatforms(detections: Detection[]): PlatformId[] {
  const best = detections[0]?.score
  return [
    ...new Set(
      detections.filter((d) => d.score === best).flatMap((d) => (d.kind === 'orders' ? [d.platform] : d.platforms)),
    ),
  ]
}
