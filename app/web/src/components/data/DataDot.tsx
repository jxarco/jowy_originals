import { type DotTone, StatusDot } from '@/components/StatusDot'
import { masterSource, reloadMasterData, useMasterData } from '@/lib/master-data'

// Punto junto al título de Datos: si los datos maestros vienen del servidor (R2, README §8.9). Sin servidor
// (`npm run dev`), gris: los datos son los de app/data/ y este navegador.

export function DataDot() {
  const { status, offline } = useMasterData()
  const local = masterSource.kind === 'local'
  const failed = offline || status === 'error'
  const tone: DotTone = failed ? 'error' : local || status === 'loading' ? 'idle' : 'ok'
  const title = failed
    ? 'Sin conexión con los datos'
    : status === 'loading'
      ? 'Comprobando la conexión con los datos…'
      : local
        ? 'Datos de este navegador, sin servidor'
        : 'Conectado a los datos de la empresa'

  return (
    <StatusDot tone={tone} title={title} onCheck={() => void reloadMasterData()}>
      {tone === 'ok' && <p>Lo que se guarda aquí lo ven todos.</p>}
      {failed && offline && <p>{offline === 'base' ? 'Se usan los datos de base de la app.' : 'Se usan los datos de la última vez que hubo conexión.'} Se puede trabajar, pero no guardar cambios hasta que vuelva.</p>}
      <p className="opacity-60">Pulsa el punto para volver a comprobar.</p>
    </StatusDot>
  )
}
