import { ChevronRight, Settings } from 'lucide-react'
import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { UserMenu } from '@/components/UserMenu'
import { FOOTER_TOOLS, isPorted, type Tool, TOOL_GROUPS } from '@/lib/tools'
import { cn } from '@/lib/utils'
import { usePlatformsInUse } from '@/lib/workspace'

const SUB_OPEN_KEY = 'jowy.sidebarSubOpen'
const YEAR = new Date().getFullYear()

/** Desplegables abiertos a mano (por etiqueta), recordados en este navegador. */
function readSubOpen(): Record<string, boolean> {
  try {
    return JSON.parse(localStorage.getItem(SUB_OPEN_KEY) ?? '{}') as Record<string, boolean>
  } catch {
    return {}
  }
}

/** Punto "en uso" (como el de "sin guardar" de un editor): la plataforma tiene ficheros cargados. */
function InUseDot() {
  return (
    <span className="ml-auto size-2 shrink-0 rounded-full bg-primary" title="Ficheros cargados">
      <span className="sr-only">(en uso)</span>
    </span>
  )
}

function ToolIcon({ tool, inUse }: { tool: Tool; inUse: boolean }) {
  return (
    <span className="relative flex">
      <tool.icon className="size-4" />
      {/* Con el menú plegado no hay sitio a la derecha: el punto va sobre el icono */}
      {inUse && <span className="absolute -top-0.5 -right-0.5 hidden size-2 rounded-full bg-primary ring-2 ring-sidebar group-data-[collapsible=icon]:block" />}
    </span>
  )
}

// Sin portar todavía: se ve, pero no se puede abrir
const disabledProps = (tool: Tool) =>
  isPorted(tool.path) ? {} : { 'aria-disabled': true, tabIndex: -1, className: 'pointer-events-none opacity-40' }

function ToolItem({ tool, active, inUse }: { tool: Tool; active: boolean; inUse: boolean }) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton render={<NavLink to={tool.path} />} isActive={active} tooltip={tool.title} {...disabledProps(tool)}>
        <ToolIcon tool={tool} inUse={inUse} />
        <span>{tool.title}</span>
        {inUse && <InUseDot />}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

export function AppSidebar() {
  const { pathname } = useLocation()
  const { state } = useSidebar()
  const inUse = new Set(usePlatformsInUse().map((id) => `/plataformas/${id}`))
  const [subOpen, setSubOpen] = useState(readSubOpen)
  const isActive = (path: string) => pathname === path || pathname.startsWith(`${path}/`)

  const toggleSub = (label: string, open: boolean) => {
    const next = { ...subOpen, [label]: open }
    setSubOpen(next)
    localStorage.setItem(SUB_OPEN_KEY, JSON.stringify(next))
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<NavLink to="/" />} tooltip="Inicio">
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary font-semibold text-primary-foreground">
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
        {TOOL_GROUPS.map((group) => {
          const sub = group.sub
          // El desplegable se abre solo si estás en uno de ellos o alguno tiene ficheros; si no, como lo dejaste
          const subForced = !!sub?.tools.some((t) => isActive(t.path) || inUse.has(t.path))
          const subIsOpen = subForced || !!(sub && subOpen[sub.label])
          return (
            <SidebarGroup key={group.label}>
              <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.tools.map((tool) => (
                    <ToolItem key={tool.path} tool={tool} active={isActive(tool.path)} inUse={inUse.has(tool.path)} />
                  ))}
                  {sub &&
                    // Plegado (solo iconos) no caben submenús: van sueltos
                    (state === 'collapsed' ? (
                      sub.tools.map((tool) => <ToolItem key={tool.path} tool={tool} active={isActive(tool.path)} inUse={inUse.has(tool.path)} />)
                    ) : (
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          onClick={() => !subForced && toggleSub(sub.label, !subIsOpen)}
                          aria-expanded={subIsOpen}
                          title={subForced && subIsOpen ? 'Abierto: estás en uno o tiene ficheros cargados' : undefined}
                        >
                          <sub.icon className="size-4" />
                          <span>{sub.label}</span>
                          <span className="ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
                            {sub.tools.length}
                            <ChevronRight className={cn('size-4 transition-transform', subIsOpen && 'rotate-90')} />
                          </span>
                        </SidebarMenuButton>
                        {subIsOpen && (
                          <SidebarMenuSub>
                            {sub.tools.map((tool) => (
                              <SidebarMenuSubItem key={tool.path}>
                                <SidebarMenuSubButton render={<NavLink to={tool.path} />} isActive={isActive(tool.path)} {...disabledProps(tool)}>
                                  <tool.icon className="size-4" />
                                  <span>{tool.title}</span>
                                  {inUse.has(tool.path) && <InUseDot />}
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            ))}
                          </SidebarMenuSub>
                        )}
                      </SidebarMenuItem>
                    ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        })}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          {/* Manual, Ajustes y Chill */}
          {FOOTER_TOOLS.slice(0, 1).map((tool) => (
            <ToolItem key={tool.path} tool={tool} active={isActive(tool.path)} inUse={false} />
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton render={<NavLink to="/ajustes" />} isActive={isActive('/ajustes')} tooltip="Ajustes">
              <Settings />
              <span>Ajustes</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {FOOTER_TOOLS.slice(1).map((tool) => (
            <ToolItem key={tool.path} tool={tool} active={isActive(tool.path)} inUse={false} />
          ))}
          {/* Quién ha entrado y cerrar sesión */}
          <UserMenu />
        </SidebarMenu>
        {/* Con el menú plegado no cabe: se oculta */}
        <p className="px-2 pb-1 text-[11px] leading-tight text-muted-foreground group-data-[collapsible=icon]:hidden">
          {YEAR}.{' '}
          <a href="https://github.com/jxarco" target="_blank" rel="noreferrer" className="hover:text-foreground hover:underline">
            @jxarco
          </a>{' '}
          x INOUT ORIENT ATTRACTION SL.
        </p>
      </SidebarFooter>
    </Sidebar>
  )
}
