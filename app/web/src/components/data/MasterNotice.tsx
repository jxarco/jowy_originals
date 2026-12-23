import { CircleAlert, RefreshCw, WifiOff } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { reloadMasterData, useMasterData } from '@/lib/master-data'
import { cn } from '@/lib/utils'

// Aviso encima de las herramientas que usan los datos de la empresa cuando el servidor no los da (README §8.2):
// naranja = lo que había la última vez que este navegador conectó (puede faltar lo último), rojo = datos de base sin
// saber si son los de la empresa (este navegador nunca ha conectado).

const PATHS = ['/plataformas/', '/web/pedidos', '/otros/transporte', '/productos', '/otros/packer-seur', '/otros/respuestas', '/ajustes/datos']

const usesMaster = (path: string) => PATHS.some((p) => path.startsWith(p))

export function MasterNotice() {
  const { offline, dataset } = useMasterData()
  const { pathname } = useLocation()
  const [checking, setChecking] = useState(false)
  if (!offline || !dataset || !usesMaster(pathname)) return null

  const base = offline === 'base'
  const Icon = base ? CircleAlert : WifiOff
  const retry = () => {
    setChecking(true)
    void reloadMasterData().finally(() => setChecking(false))
  }

  return (
    <div
      role="alert"
      className={cn(
        'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-4 py-3 text-sm',
        base ? 'border-red-500/50 bg-red-500/10' : 'border-amber-500/40 bg-amber-500/10',
      )}
    >
      <Icon className={cn('size-4 shrink-0', base ? 'text-red-600 dark:text-red-400' : 'text-amber-600 dark:text-amber-400')} />
      <p className="min-w-0 flex-1 basis-64">
        {base ? (
          <>
            <span className="font-medium">No se han podido cargar los datos de la empresa y este navegador no tiene copia.</span> Se usan los datos de base de la
            app, que pueden estar anticuados. No generes IVA ni albaranes hasta que se recupere la conexión, y revisa las etiquetas y el stock.
          </>
        ) : (
          <>
            <span className="font-medium">No se han podido cargar los datos de la empresa.</span>{' '}
            {dataset.version.author === null
              ? 'Se usan los datos iniciales de la app, los mismos que la última vez que hubo conexión: solo faltaría lo que se haya guardado después.'
              : `Se usa la copia de este navegador, con lo guardado el ${new Date(dataset.version.createdAt).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })}: pueden faltar cambios posteriores.`}
          </>
        )}
      </p>
      <Button variant="outline" size="sm" onClick={retry} disabled={checking}>
        <RefreshCw className={cn(checking && 'animate-spin')} />
        Reintentar
      </Button>
    </div>
  )
}
