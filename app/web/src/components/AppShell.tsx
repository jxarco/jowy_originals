import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { AppSidebar } from '@/components/AppSidebar'
import { ThemeToggle } from '@/components/ThemeToggle'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { useDropContext } from '@/lib/drop'

export function AppShell() {
  const drop = useDropContext()
  const [dragLabel, setDragLabel] = useState<string | null>(null)
  const depth = useRef(0) // dragenter/dragleave se disparan también al pasar por los hijos

  const hasFiles = (e: React.DragEvent) => e.dataTransfer.types.includes('Files')

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ml-1" />
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </header>
        <main
          className="relative min-w-0 flex-1 space-y-4 p-6"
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
          <Outlet />
          {dragLabel && (
            <div className="pointer-events-none absolute inset-2 z-50 flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/80 backdrop-blur-sm">
              <div className="flex flex-col items-center gap-2 text-center">
                <Upload className="size-8" />
                <p className="text-lg font-medium">Suelta para cargar {dragLabel}</p>
              </div>
            </div>
          )}
        </main>
      </SidebarInset>
      <Toaster position="top-center" />
    </SidebarProvider>
  )
}
