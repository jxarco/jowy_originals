import { Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { CURRENT_RELEASE } from '@/changelog'
import { MasterNotice } from '@/components/data/MasterNotice'
import { AppSidebar } from '@/components/AppSidebar'
import { CommandPalette } from '@/components/CommandPalette'
import { ChangesDrawer } from '@/components/data/ChangesDrawer'
import { SessionExpired } from '@/components/SessionExpired'
import { WhatsNew } from '@/components/WhatsNew'
import { ThemeToggle } from '@/components/ThemeToggle'
import { Button } from '@/components/ui/button'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { useDropContext } from '@/lib/drop'
import { recordVisit } from '@/lib/prefs'
import { useUnseenRelease } from '@/lib/release'
import { useSidePanel } from '@/lib/side-panel'
import { toolForPath } from '@/lib/tools'
import { usePlatformsInUse } from '@/lib/workspace'

export function AppShell() {
  const drop = useDropContext()
  const panel = useSidePanel()
  const unseen = useUnseenRelease()
  const [dragLabel, setDragLabel] = useState<string | null>(null)
  const depth = useRef(0) // dragenter/dragleave se disparan también al pasar por los hijos

  const { pathname } = useLocation()
  useEffect(() => recordVisit(pathname, toolForPath(pathname)?.path), [pathname])

  // Los ficheros cargados solo viven en esta pestaña: el navegador pregunta antes de recargar o cerrar
  const filesLoaded = usePlatformsInUse().length > 0
  useEffect(() => {
    if (!filesLoaded) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [filesLoaded])

  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')

  return (
    <SidebarProvider>
      <AppSidebar />
      {/* Altura fija: el contenido y el panel derecho hacen scroll cada uno por su cuenta */}
      <SidebarInset className="h-svh min-w-0 overflow-hidden">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <div className="ml-auto flex items-center gap-2">
            <ChangesDrawer />
            {/* Versión actual: lleva a Novedades; el punto, novedades sin leer */}
            <Button
              variant="ghost"
              size="sm"
              className="font-mono font-bold text-muted-foreground/70"
              nativeButton={false}
              render={<Link to="/novedades" title="Novedades" aria-label={`${CURRENT_RELEASE.version}: ver novedades${unseen ? ' (sin leer)' : ''}`} />}
            >
              {unseen && <span className="size-2 rounded-full bg-primary" />}
              {CURRENT_RELEASE.version}
            </Button>
            <CommandPalette />
            <ThemeToggle />
          </div>
        </header>
        <div
          className="relative flex min-h-0 flex-1"
          onDragEnter={(e) => {
            if (!hasFiles(e)) return
            depth.current++
            const handler = drop.current()
            setDragLabel(handler ? handler.label : null)
          }}
          onDragOver={(e) => {
            if (hasFiles(e) && drop.current()) e.preventDefault()
          }}
          onDragLeave={(e) => {
            if (!hasFiles(e)) return
            depth.current = Math.max(0, depth.current - 1)
            if (depth.current === 0) setDragLabel(null)
          }}
          onDrop={(e) => {
            const handler = drop.current()
            depth.current = 0
            setDragLabel(null)
            if (!handler) return
            e.preventDefault()
            const files = [...e.dataTransfer.files]
            if (files.length) handler.onFiles(files)
          }}
        >
          <main className="min-w-0 flex-1 space-y-4 overflow-auto p-6">
            <MasterNotice />
            <Outlet />
          </main>
          {/* Panel derecho: lo rellena la página con <SidePanelContent> (vacío = oculto) */}
          <aside
            style={{ width: panel.fixedWidth ?? panel.width }}
            className="relative flex shrink-0 flex-col border-l bg-background has-[>[data-panel-target]:empty]:hidden max-md:absolute max-md:inset-y-0 max-md:right-0 max-md:z-40 max-md:shadow-lg"
          >
            {/* Borde arrastrable para cambiar el ancho (doble clic: ancho por defecto); no con ancho fijo */}
            {panel.fixedWidth === null && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Cambiar ancho del panel"
              title="Arrastra para cambiar el ancho"
              className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize transition-colors hover:bg-primary/20 active:bg-primary/30"
              onPointerDown={(e) => {
                e.preventDefault()
                const startX = e.clientX
                const startW = panel.width
                const el = e.currentTarget
                el.setPointerCapture(e.pointerId)
                // El contenido nunca baja de 520px (si no, las tablas y la cabecera no caben)
                const room = (el.closest('aside')?.parentElement?.clientWidth ?? Infinity) - 520
                const next = (ev: PointerEvent) => Math.min(room, startW + (startX - ev.clientX))
                const move = (ev: PointerEvent) => panel.setWidth(next(ev))
                const up = (ev: PointerEvent) => {
                  panel.setWidth(next(ev), true)
                  el.removeEventListener('pointermove', move)
                  el.removeEventListener('pointerup', up)
                }
                el.addEventListener('pointermove', move)
                el.addEventListener('pointerup', up)
              }}
              onDoubleClick={() => panel.setWidth(320, true)}
            />
            )}
            <div ref={panel.setTarget} data-panel-target className="flex min-h-0 flex-1 flex-col" />
          </aside>
          {dragLabel && (
            <div className="pointer-events-none absolute inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/80 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2 text-center">
                <Upload className="size-8" />
                <p className="text-lg font-medium">Suelta para cargar {dragLabel}</p>
              </div>
            </div>
          )}
        </div>
      </SidebarInset>
      <WhatsNew />
      <SessionExpired />
      <Toaster position="top-center" />
    </SidebarProvider>
  )
}
