import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { useSession } from '@/lib/auth'

// Sesión de Cloudflare Access caducada (o cerrada en otra pestaña): en vez de errores, este aviso. Recargar lleva al
// login de Access y, al entrar, de vuelta aquí. No se puede cerrar: sin sesión, el servidor no responde.

export function SessionExpired() {
  const session = useSession()
  return (
    <Dialog open={session.status === 'expired'}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Tu sesión ha caducado</DialogTitle>
          <DialogDescription>Vuelve a entrar para seguir. Es lo mismo de siempre: con Google o con el código por email.</DialogDescription>
        </DialogHeader>
        <ul className="ml-5 list-disc space-y-1 text-sm text-muted-foreground">
          <li>Los cambios sin guardar de los datos se quedan en este navegador.</li>
          <li>Los ficheros cargados en las plataformas se pierden al recargar: vuelve a soltarlos después.</li>
        </ul>
        <DialogFooter>
          <Button onClick={() => window.location.reload()}>
            <LogIn /> Volver a entrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
