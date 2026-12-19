import { WOO_STORES, type WooClient, type WooStoreId } from '@jowy/shared'
import { KeyRound, LoaderCircle, LogOut, Plug } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { connectWoo, disconnectWoo, forgetWooKeys, savedKeys, useWoo } from '@/lib/woo'

/**
 * Muestra `children` cuando la tienda está conectada; si no, el formulario de claves (openWooCommerceLogin).
 * Con claves guardadas se conecta sola al abrir.
 */
export function WooGate({ store, children }: { store: WooStoreId; children: (client: WooClient) => ReactNode }) {
  const conn = useWoo(store)
  const [keys, setKeys] = useState(() => savedKeys(store))

  useEffect(() => {
    const k = savedKeys(store)
    if (conn.status === 'idle' && k.ck && k.cs) void connectWoo(store, k.ck, k.cs)
    // Solo al entrar en la tienda: si falla, se queda el formulario con el error
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store])

  if (conn.status === 'connected') return <>{children(conn.client)}</>

  const s = WOO_STORES[store]
  const busy = conn.status === 'connecting'
  if (busy && keys.ck === savedKeys(store).ck) {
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
          <KeyRound className="size-4" /> Conectar con {s.name}
        </CardTitle>
        <CardDescription>
          {s.store} · claves de la API REST de WooCommerce. Se guardan solo en este navegador.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            void connectWoo(store, keys.ck, keys.cs)
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor={`${store}-ck`}>Clave cliente</Label>
            <Input
              id={`${store}-ck`}
              type="password"
              autoComplete="off"
              placeholder="ck_…"
              value={keys.ck}
              onChange={(e) => setKeys({ ...keys, ck: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`${store}-cs`}>Clave secreta</Label>
            <Input
              id={`${store}-cs`}
              type="password"
              autoComplete="off"
              placeholder="cs_…"
              value={keys.cs}
              onChange={(e) => setKeys({ ...keys, cs: e.target.value })}
            />
          </div>
          {conn.status === 'error' && <p className="text-sm text-destructive">❌ {conn.error}</p>}
          <Button type="submit" className="w-full" disabled={busy || !keys.ck || !keys.cs}>
            {busy ? <LoaderCircle className="animate-spin" /> : <Plug />} Conectar
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

/** Indicador de tienda conectada con opciones para desconectar u olvidar las claves. */
export function WooStatus({ store }: { store: WooStoreId }) {
  const conn = useWoo(store)
  if (conn.status !== 'connected') return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" />}>
        <span className="size-2 rounded-full bg-green-600" /> {WOO_STORES[store].name} conectada
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => disconnectWoo(store)}>
          <LogOut /> Desconectar
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => forgetWooKeys(store)}>
          <KeyRound /> Olvidar claves en este navegador
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Aviso fijo de la fase actual. */
export function ReadOnlyNote() {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-700 dark:text-amber-400"
      title="Esta versión solo lee de WooCommerce. Facturar, notas y cambios de estado: en la app actual."
    >
      Solo lectura
    </span>
  )
}
