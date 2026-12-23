import { isSessionResponse, reportSessionExpired } from '@/lib/auth'

// Lotes del historial de pedidos (README §20): listarlos, ver sus líneas, deshacerlos y eliminar los deshechos. Página: /historial.

export interface ImportRow {
  id: number
  channel: string
  kind: string
  fileName: string | null
  createdBy: string
  createdAt: string
  total: number
  new: number
  undoneAt: string | null
  undoneBy: string | null
}

export interface ImportLine {
  id: number
  orderId: string
  lineKey: string
  orderDate: string
  country: string
  platformSku: string
  sku: string | null
  quantity: number
  status: string
  carrier: string | null
  tracking: string | null
  /** true: la creó el lote (deshacer la borra); false: la modificó (deshacer la devuelve a como estaba). */
  created: boolean
}

export interface ImportDetail {
  import: ImportRow
  lines: ImportLine[]
  created: number
  restored: number
  /** Lotes posteriores que tocaron sus líneas: hay que deshacerlos antes. */
  blockedBy: ImportRow[]
}

export const KIND_LABEL: Record<string, string> = { orders: 'Pedidos', labels: 'Etiquetas', tracking: 'Seguimiento' }

export const LINE_STATUS_LABEL: Record<string, string> = { received: 'Recibido', shipped: 'Enviado', cancelled: 'Cancelado', returned: 'Devuelto' }

export class ImportsError extends Error {
  readonly body: Record<string, unknown> | null
  constructor(message: string, body: Record<string, unknown> | null = null) {
    super(message)
    this.body = body
  }
}

async function call<T>(path: string, method: 'GET' | 'POST' | 'DELETE' = 'GET'): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/${path}`, { method, credentials: 'same-origin', cache: 'no-store', redirect: 'manual' })
  } catch {
    throw new ImportsError('No hay conexión con el servidor.')
  }
  if (isSessionResponse(r)) {
    reportSessionExpired()
    throw new ImportsError('La sesión ha caducado.')
  }
  const body = (await r.json().catch(() => null)) as (Record<string, unknown> & T) | null
  if (r.status === 503) throw new ImportsError('El historial no responde ahora mismo. Prueba en un rato.')
  if (!r.ok) throw new ImportsError(typeof body?.error === 'string' ? body.error : `El servidor ha respondido ${r.status}.`, body)
  return body as T
}

export interface ImportFilters {
  channel?: string
  kind?: string
  mine?: boolean
  /** true = solo los deshechos; false = solo los activos. */
  undone?: boolean
}

export function listImports(f: ImportFilters & { before?: number } = {}): Promise<{ imports: ImportRow[]; more: boolean }> {
  const q = new URLSearchParams({ limit: '50' })
  if (f.before) q.set('before', String(f.before))
  if (f.channel) q.set('channel', f.channel)
  if (f.kind) q.set('kind', f.kind)
  if (f.mine) q.set('mine', '1')
  if (f.undone !== undefined) q.set('undone', f.undone ? '1' : '0')
  return call(`imports?${q}`)
}

export const importDetail = (id: number) => call<ImportDetail>(`imports/${id}`)

export const undoImport = (id: number) => call<{ deleted: number; restored: number; undoneAt: string; undoneBy: string }>(`imports/${id}/undo`, 'POST')

/** Elimina del todo un lote ya deshecho. */
export const deleteImport = (id: number) => call<{ ok: true }>(`imports/${id}`, 'DELETE')

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })
