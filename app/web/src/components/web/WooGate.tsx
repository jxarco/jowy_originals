import { WOO_STORES, type WooReader, type WooStoreId } from '@jowy/shared'
import { LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { type ReactNode, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { connectWoo, useWoo } from '@/lib/woo'

/**
 * Muestra `children` cuando el Worker llega a la tienda. Se conecta sola al entrar: las claves están en el Worker
 * (README §21), aquí no se piden. Si falla, el error y un botón para reintentar.
 */
export function WooGate({ store, children }: { store: WooStoreId; children: (client: WooReader) => ReactNode }) {
  const conn = useWoo(store)

  useEffect(() => {
    if (conn.status === 'idle') void connectWoo(store)
    // Solo al entrar en la tienda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store])

  if (conn.status === 'connected') return <>{children(conn.client)}</>

  const s = WOO_STORES[store]
  if (conn.status !== 'error') {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <LoaderCircle className="size-4 animate-spin" /> Conectando con {s.name}…
      </p>
    )
  }
  return (
    <Card className="mx-auto max-w-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TriangleAlert className="size-4 text-destructive" /> No se puede conectar con {s.name}
        </CardTitle>
        <CardDescription>{conn.error}</CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={() => void connectWoo(store)}>
          <RefreshCw /> Reintentar
        </Button>
      </CardContent>
    </Card>
  )
}

/** Indicador de tienda conectada. */
export function WooStatus({ store }: { store: WooStoreId }) {
  const conn = useWoo(store)
  if (conn.status !== 'connected') return null
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
      <span className="size-2 rounded-full bg-green-600" /> {WOO_STORES[store].name} conectada
    </span>
  )
}

/** Aviso fijo de lo que todavía no escribe en WooCommerce. */
export function ReadOnlyNote({
  label = 'Solo lectura',
  title = 'Esta pantalla solo lee de WooCommerce.',
}: {
  label?: string
  title?: string
}) {
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"
      title={title}
    >
      {label}
    </span>
  )
}
