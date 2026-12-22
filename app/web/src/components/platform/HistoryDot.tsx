import { Link } from 'react-router-dom'
import { type DotTone, StatusDot } from '@/components/StatusDot'
import { checkHistory, type Connection, useHistoryStatus } from '@/lib/history'

// Punto junto al título de lo que usa el historial (README §20): plataformas, Historial, Productos y Dashboard.
// Verde = conectado, rojo = sin conexión (lo pendiente se guarda en el navegador), gris = comprobando.

const LOOK: Record<Connection, { tone: DotTone; title: string }> = {
  checking: { tone: 'idle', title: 'Comprobando la conexión con el historial…' },
  connected: { tone: 'ok', title: 'Conectado al historial' },
  offline: { tone: 'error', title: 'Sin conexión con el historial' },
  'no-session': { tone: 'error', title: 'Sin sesión: vuelve a entrar' },
}

const time = (ms: number) => new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('es-ES', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })

/**
 * `channel`: canal del enlace "Ver historial" (filtrado); `link: false` lo quita (en la propia página del historial).
 * `sales`: la pantalla lee ventas del historial en vez de guardar pedidos (Productos, Dashboard): cambia el texto.
 */
export function HistoryDot({ channel, link = true, sales = false }: { channel?: string; link?: boolean; sales?: boolean } = {}) {
  const { connection, pending, last } = useHistoryStatus()
  const look = LOOK[connection]

  return (
    <StatusDot tone={look.tone} title={look.title} ping={connection === 'connected' && pending === 0} onCheck={() => void checkHistory()}>
      {connection === 'connected' && <p>{sales ? 'De aquí salen las ventas.' : 'Los pedidos se guardan solos al cargarlos y al exportar etiquetas.'}</p>}
      {connection !== 'connected' && connection !== 'checking' && (
        <p>
          {sales
            ? 'Las ventas no se pueden ver hasta que vuelva. Lo demás funciona igual.'
            : 'Todo funciona igual: lo que haya que guardar se queda en este navegador y se manda solo cuando vuelva.'}
        </p>
      )}
      {pending > 0 && (
        <p className="font-medium">
          {pending} lote{pending === 1 ? '' : 's'} pendiente{pending === 1 ? '' : 's'} de guardar.
        </p>
      )}
      {last && (
        <p className="opacity-80">
          {last.duplicate
            ? `${last.label}: ya estaba guardado (${dateTime(last.duplicate.at)}, ${last.duplicate.by}).`
            : `Último guardado ${time(last.at)} · ${last.label}: ${last.total} línea${last.total === 1 ? '' : 's'} (${last.new} nueva${last.new === 1 ? '' : 's'}).`}
        </p>
      )}
      <p className="opacity-60">Pulsa el punto para volver a comprobar.</p>
      {link && (
        <Link to={channel ? `/historial?canal=${channel}` : '/historial'} className="font-medium underline underline-offset-2">
          Ver historial y deshacer
        </Link>
      )}
    </StatusDot>
  )
}
