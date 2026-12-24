import { X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { CURRENT_RELEASE } from '@/changelog'
import { Button } from '@/components/ui/button'
import { markReleaseSeen, useUnseenRelease } from '@/lib/release'

/** Aviso al estrenar versión: tarjeta abajo a la derecha, sin tapar el trabajo, hasta que se cierra. */
export function WhatsNew() {
  if (!useUnseenRelease()) return null
  return (
    <section
      aria-label={`Novedades de ${CURRENT_RELEASE.version}`}
      className="fixed right-4 bottom-4 z-40 w-80 max-w-[calc(100vw-2rem)] space-y-3 rounded-xl border bg-popover p-4 text-sm text-popover-foreground shadow-lg"
    >
      <div className="flex items-start gap-2">
        <div>
          <p className="font-medium">Novedades de {CURRENT_RELEASE.version}</p>
          <p className="text-xs text-muted-foreground">{CURRENT_RELEASE.date}</p>
        </div>
        <Button variant="ghost" size="icon-sm" className="-mt-1 -mr-1 ml-auto" aria-label="Cerrar" title="Cerrar" onClick={markReleaseSeen}>
          <X />
        </Button>
      </div>
      <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
        {CURRENT_RELEASE.changes
          .filter((c) => c.highlight)
          .slice(0, 3)
          .map((c) => (
            <li key={c.title}>{c.title}</li>
          ))}
      </ul>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" nativeButton={false} render={<Link to="/novedades" />}>
          Ver todo
        </Button>
        <Button size="sm" onClick={markReleaseSeen}>
          Entendido
        </Button>
      </div>
    </section>
  )
}
