import {
  chunkLines,
  historyLines,
  type HistoryChannel,
  type HistoryLine,
  type ImportPayload,
  labelRows,
  type MasterData,
  type PlatformConfig,
  type PreparedRows,
  prepareRows,
  type Row,
} from '@jowy/shared'
import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { isSessionResponse, reportSessionExpired } from '@/lib/auth'
import { idbGet, idbSet } from '@/lib/idb'
import { fileSignature } from '@/lib/workspace'

// Historial de pedidos (README §20): cada pedido que pasa por la app se manda a la API, solo y sin preguntar.
// Nunca bloquea nada: si la API o D1 no responden, el lote se guarda en el navegador (IndexedDB) y se reintenta
// más tarde. Solo lo usan las plataformas que declaran `history` en su config.

export type Connection = 'checking' | 'connected' | 'offline' | 'no-session'

export interface HistoryState {
  connection: Connection
  /** Lotes guardados en el navegador a la espera de poder mandarse. */
  pending: number
  /** Último lote mandado. */
  last: { at: number; label: string; total: number; new: number; duplicate?: { at: string; by: string } } | null
}

interface Queued {
  id: string
  label: string
  payload: ImportPayload
}

const OUTBOX = 'history-outbox'
const RETRY_MS = 5 * 60_000

let state: HistoryState = { connection: 'checking', pending: 0, last: null }
const listeners = new Set<() => void>()

function publish(patch: Partial<HistoryState>) {
  const before = state.connection
  state = { ...state, ...patch }
  for (const l of listeners) l()
  // Un solo aviso al perder la conexión (no uno por lote)
  if (before === 'connected' && state.connection === 'offline') {
    toast.warning('Historial sin conexión', { description: 'Todo funciona igual. Lo pendiente se guardará solo cuando vuelva.' })
  }
}

export function useHistoryStatus(): HistoryState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

// --- Envío ---------------------------------------------------------------------------------------------------------

type Outcome = 'saved' | 'duplicate' | 'retry' | 'rejected'

async function send(item: Queued): Promise<Outcome> {
  let r: Response
  try {
    r = await fetch('/api/imports', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(item.payload),
      credentials: 'same-origin',
      redirect: 'manual',
    })
  } catch {
    publish({ connection: 'offline' })
    return 'retry'
  }
  if (isSessionResponse(r)) {
    reportSessionExpired()
    publish({ connection: 'no-session' })
    return 'retry'
  }
  const body = (await r.json().catch(() => null)) as Record<string, any> | null
  if (r.ok && body) {
    publish({ connection: 'connected', last: { at: Date.now(), label: item.label, total: body.total, new: body.new } })
    return 'saved'
  }
  if (r.status === 409 && body?.duplicate) {
    publish({ connection: 'connected', last: { at: Date.now(), label: item.label, total: 0, new: 0, duplicate: body.duplicate } })
    return 'duplicate'
  }
  if (r.status === 400) {
    // No debería pasar (la web comprueba lo mismo): se descarta para no atascar la cola, y se avisa
    console.error('Historial: lote rechazado', body)
    toast.error('No se ha podido guardar en el historial', { description: `${item.label}: ${body?.errors?.[0] ?? 'lote no válido'}` })
    return 'rejected'
  }
  // 503 (D1 no disponible), 404 (sin API), 5xx…
  publish({ connection: 'offline' })
  return 'retry'
}

const readOutbox = async () => (await idbGet<Queued[]>(OUTBOX).catch(() => undefined)) ?? []
const writeOutbox = async (items: Queued[]) => {
  await idbSet(OUTBOX, items).catch(() => undefined)
  publish({ pending: items.length })
}

// Todo pasa por esta cadena: un envío detrás de otro, en orden, sin dos vaciados de la cola a la vez
let chain: Promise<unknown> = Promise.resolve()
const serial = <T>(fn: () => Promise<T>): Promise<T> => {
  const next = chain.then(fn, fn)
  chain = next.catch(() => undefined)
  return next
}

/** Intenta mandar lo pendiente, en orden. Para en el primero que no se puede mandar. */
async function drain(): Promise<boolean> {
  const items = await readOutbox()
  let i = 0
  for (; i < items.length; i++) if ((await send(items[i]!)) === 'retry') break
  if (i > 0) await writeOutbox(items.slice(i))
  else publish({ pending: items.length })
  return i === items.length
}

/** Manda lotes (o los deja en cola si no se puede). */
function enqueue(items: Queued[]) {
  if (!items.length) return
  void serial(async () => {
    const outbox = await readOutbox()
    await writeOutbox([...outbox, ...items])
    const hadPending = outbox.length > 0
    const done = await drain()
    if (hadPending && done) toast.success('Historial: guardado lo que estaba pendiente.')
  })
}

/** Comprueba la conexión (sin gastar lecturas de D1) y, si hay, manda lo pendiente. */
export function checkHistory() {
  return serial(async () => {
    try {
      const r = await fetch('/api/history/status', { credentials: 'same-origin', cache: 'no-store', redirect: 'manual' })
      if (isSessionResponse(r)) {
        reportSessionExpired()
        publish({ connection: 'no-session' })
      } else publish({ connection: r.ok ? 'connected' : 'offline' })
    } catch {
      publish({ connection: 'offline' })
    }
    const waiting = (await readOutbox()).length
    if (state.connection !== 'connected') return publish({ pending: waiting })
    if ((await drain()) && waiting > 0) toast.success('Historial: guardado lo que estaba pendiente.')
  })
}

if (typeof window !== 'undefined') {
  void checkHistory()
  window.addEventListener('online', () => void checkHistory())
  setInterval(() => {
    if (state.connection !== 'connected' || state.pending > 0) void checkHistory()
  }, RETRY_MS)
}

// --- Qué se guarda -------------------------------------------------------------------------------------------------

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function warnSkipped(skipped: string[], what: string) {
  if (!skipped.length) return
  toast.warning(`${skipped.length} línea${skipped.length === 1 ? '' : 's'} de ${what} no se guarda${skipped.length === 1 ? '' : 'n'} en el historial`, {
    description: skipped.slice(0, 5).join(' · ') + (skipped.length > 5 ? '…' : ''),
  })
}

/** Al cargar exports de pedidos: un lote por fichero (con su huella, para no guardar dos veces el mismo). */
export async function saveOrdersHistory(config: PlatformConfig, master: MasterData, files: { name: string; rows: Row[] }[]) {
  if (!config.history) return
  const items: Queued[] = []
  // history.rows: la plataforma dice qué filas se guardan (Miravia: todas, no solo las pendientes de Pedidos)
  const rowsConfig = config.history.rows ? { ...config, preparePedidos: config.history.rows } : config
  for (const f of files) {
    const { byChannel, skipped } = historyLines(prepareRows(f.rows, rowsConfig, master, 'pedidos'), config)
    warnSkipped(skipped, f.name)
    const sig = fileSignature(f.rows)
    for (const [channel, lines] of Object.entries(byChannel) as [HistoryChannel, HistoryLine[]][]) {
      const chunks = chunkLines(lines)
      // La huella de siempre para el canal de la plataforma; los demás canales del mismo fichero, con el suyo
      const prefix = channel === config.id ? 'orders' : `orders|${channel}`
      const name = channel === config.id ? f.name : `${f.name} · ${channel}`
      for (const [i, chunk] of chunks.entries()) {
        items.push({
          id: crypto.randomUUID(),
          label: chunks.length > 1 ? `${name} (${i + 1}/${chunks.length})` : name,
          payload: { channel, kind: 'orders', file: { hash: await sha256(`${prefix}|${i}|${sig}`), name: f.name }, lines: chunk },
        })
      }
    }
  }
  enqueue(items)
}

// Etiquetas ya guardadas en esta pestaña del navegador, por plataforma: exportarlas otra vez (desde la plataforma o
// desde el Packer SEUR) no crea otro lote igual.
const savedLabels = new Map<string, string>()

/** Al descargar el fichero de etiquetas: esas líneas pasan a enviadas hoy, con su transportista. */
export function saveLabelsHistory(config: PlatformConfig, prepared: PreparedRows) {
  if (!config.history || !config.labels) return
  const rows = labelRows(prepared, config)
  const signature = fileSignature(rows.rows)
  if (savedLabels.get(config.id) === signature) return
  savedLabels.set(config.id, signature)
  const { byChannel, skipped } = historyLines(rows, config, {
    status: 'shipped',
    shippedAt: today(),
    carrier: config.labels.carrier,
  })
  warnSkipped(skipped, 'las etiquetas')
  enqueue(
    (Object.entries(byChannel) as [HistoryChannel, HistoryLine[]][]).flatMap(([channel, lines]) =>
      chunkLines(lines).map((chunk) => ({
        id: crypto.randomUUID(),
        label: `Etiquetas ${config.name}`,
        payload: { channel, kind: 'labels' as const, lines: chunk },
      })),
    ),
  )
}
