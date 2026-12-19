import { stripTags } from '../util/format'
import type { AoA, Row } from '../xlsx'
import type { PreparedRows } from './prepare'
import type { PlatformConfig } from './types'

// Fichero de seguimiento para subir a la plataforma (getTrackingListTable + exportSEURTrackings de la app actual).
// El tracking se busca en el listado del transportista por el nombre del destinatario (ver B6).

export interface TrackingError {
  /** Fila del fichero de seguimiento (sin contar la cabecera). */
  row: number
  name: string
  uid: string
}

export interface TrackingResult {
  data: AoA
  /** Pedidos sin tracking en el listado: se pueden rellenar a mano antes de exportar. */
  errors: TrackingError[]
}

export function buildTracking(prepared: PreparedRows, config: PlatformConfig, trackingRows: Row[]): TrackingResult {
  const t = config.tracking
  if (!t) throw new Error('Esta plataforma no genera fichero de seguimiento.')

  const header = t.columns.map((c) => c[1] ?? c[0])
  const errors: TrackingError[] = []
  const rows = prepared.rows.filter((row) => !t.include || t.include(row))

  const data = rows.map((row, i) =>
    t.columns.map(([source, header, fn]) => {
      if ((header ?? source) === t.trackingColumn) {
        const name = String(row[t.clientName] ?? '').toUpperCase()
        const entry = trackingRows.find((d) => {
          const other = d[t.match.name]
          return t.match.caseInsensitive ? String(other ?? '').toUpperCase() === name : other === name
        })
        if (!entry) {
          errors.push({ row: i, name, uid: t.errorUid(row) })
          return ''
        }
        return entry[t.match.value]
      }
      const value = row[source] ?? '?'
      return fn ? fn(value, row, prepared.ctx) : value
    }),
  )

  return { data: [header, ...data], errors }
}

/** Escribe a mano los trackings que faltaban (fila → tracking). */
export function applyTrackingFixes(result: TrackingResult, config: PlatformConfig, fixes: Record<number, string>): AoA {
  const col = (result.data[0] as string[]).indexOf(config.tracking!.trackingColumn)
  return result.data.map((r, i) => (i > 0 && fixes[i - 1] !== undefined ? r.map((v, c) => (c === col ? fixes[i - 1] : v)) : r))
}

/** Texto para pegar en la plataforma (TikTok): las filas sin cabecera, separadas por tabuladores. */
export function trackingToTsv(data: AoA): string {
  return data
    .slice(1)
    .map((r) => r.map((v) => (typeof v === 'string' && v.includes('<') ? stripTags(v) : String(v))).join('\t'))
    .join('\n')
}
