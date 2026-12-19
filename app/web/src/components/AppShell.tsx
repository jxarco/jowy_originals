import { Outlet, useLocation } from 'react-router-dom'
import { AppSidebar } from '@/components/AppSidebar'
import { ThemeToggle } from '@/components/ThemeToggle'
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar'
import { Toaster } from '@/components/ui/sonner'
import { findTool } from '@/lib/tools'

export function AppShell() {
  const { pathname } = useLocation()
  const title = pathname === '/' ? 'Inicio' : pathname === '/ajustes' ? 'Ajustes' : findTool(pathname)?.title ?? ''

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
        <main className="min-w-0 flex-1 space-y-4 p-6">
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          <Outlet />
        </main>
      </SidebarInset>
      <Toaster position="top-center" />
    </SidebarProvider>
  )
}
