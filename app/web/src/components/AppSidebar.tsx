import { isPorted } from '@/lib/tools'
import { NavLink, useLocation } from 'react-router-dom'
import { Settings } from 'lucide-react'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar'
import { TOOL_GROUPS } from '@/lib/tools'
import { usePlatformsInUse } from '@/lib/workspace'

export function AppSidebar() {
  const { pathname } = useLocation()
  const inUse = new Set(usePlatformsInUse().map((id) => `/plataformas/${id}`))

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<NavLink to="/" />} tooltip="Inicio">
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-semibold">
                J
              </div>
              <div className="grid flex-1 text-left leading-tight">
                <span className="truncate font-semibold">Jowy Originals</span>
                <span className="truncate text-xs text-muted-foreground">Herramientas</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        {TOOL_GROUPS.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.tools.map((tool) => (
                  <SidebarMenuItem key={tool.path}>
                    <SidebarMenuButton
                      render={<NavLink to={tool.path} />}
                      isActive={pathname === tool.path}
                      tooltip={tool.title}
                      // Sin portar todavía: se ve, pero no se puede abrir
                      aria-disabled={!isPorted(tool.path) || undefined}
                      tabIndex={isPorted(tool.path) ? undefined : -1}
                      className={isPorted(tool.path) ? undefined : "pointer-events-none opacity-40"}
                    >
                      <span className="relative flex">
                        <tool.icon className="size-4" />
                        {/* Con el menú plegado no hay sitio a la derecha: el punto va sobre el icono */}
                        {inUse.has(tool.path) && (
                          <span className="absolute -top-0.5 -right-0.5 hidden size-2 rounded-full bg-primary ring-2 ring-sidebar group-data-[collapsible=icon]:block" />
                        )}
                      </span>
                      <span>{tool.title}</span>
                      {/* Punto "en uso" (como el de "sin guardar" de un editor): la plataforma tiene ficheros cargados */}
                      {inUse.has(tool.path) && (
                        <span className="ml-auto size-2 shrink-0 rounded-full bg-primary" title="Ficheros cargados">
                          <span className="sr-only">(en uso)</span>
                        </span>
                      )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton render={<NavLink to="/ajustes" />} isActive={pathname === '/ajustes'} tooltip="Ajustes">
              <Settings />
              <span>Ajustes</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {/* Con el menú plegado no cabe: se oculta */}
        <p className="px-2 pb-1 text-[11px] leading-tight text-muted-foreground group-data-[collapsible=icon]:hidden">
          {new Date().getFullYear()}.{' '}
          <a href="https://github.com/jxarco" target="_blank" rel="noreferrer" className="hover:text-foreground hover:underline">
            @jxarco
          </a>{' '}
          x INOUT ORIENT ATTRACTION SL.
        </p>
      </SidebarFooter>
    </Sidebar>
  )
}
