import { ChevronRight, House, Settings, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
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
import { SCROLL_FADE, useScrollFade } from '@/hooks/use-scroll-fade'
import { CURRENT_RELEASE } from '@/changelog'
import { useUnseenRelease } from '@/lib/release'
import { FOOTER_TOOLS, isPorted, type Tool, orderedToolGroups } from '@/lib/tools'
import { sidebarOrder } from '@/lib/prefs'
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
  const { pathname, key } = useLocation()
  const { state, setOpenMobile } = useSidebar()
  const unseen = useUnseenRelease()
  const scrollFade = useScrollFade()
  const inUse = new Set(usePlatformsInUse().map((id) => `/plataformas/${id}`))
  const [subOpen, setSubOpen] = useState(readSubOpen)
  const groups = orderedToolGroups(sidebarOrder.use())
  const isActive = (path: string) => pathname === path || pathname.startsWith(`${path}/`)

  // En móvil el menú es un panel por encima: se cierra al ir a cualquier sitio.
  // Con `key` (cambia en cada navegación) también al pulsar la página en la que ya estás.
  useEffect(() => setOpenMobile(false), [key, setOpenMobile])

  const toggleSub = (label: string, open: boolean) => {
    const next = { ...subOpen, [label]: open }
    setSubOpen(next)
    localStorage.setItem(SUB_OPEN_KEY, JSON.stringify(next))
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        {/* Marca y quién ha entrado; al pulsar, cerrar sesión */}
        <SidebarMenu>
          <UserMenu />
        </SidebarMenu>
      </SidebarHeader>

      {/* Los bordes se difuminan si queda menú por ver */}
      <SidebarContent ref={scrollFade} className={SCROLL_FADE}>
        {/* Inicio: recientes y carga de ficheros. Suelto, sin grupo */}
        <SidebarGroup className="pb-0">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton render={<NavLink to="/" end />} isActive={pathname === '/'} tooltip="Inicio">
                <House />
                <span>Inicio</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {groups.map((group) => {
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
          {/* Manual y Ajustes */}
          {FOOTER_TOOLS.map((tool) => (
            <ToolItem key={tool.path} tool={tool} active={isActive(tool.path)} inUse={false} />
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton render={<NavLink to="/ajustes" />} isActive={isActive('/ajustes')} tooltip="Ajustes">
              <Settings />
              <span>Ajustes</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {/* Versión de la app; el punto, novedades sin leer */}
          <SidebarMenuItem>
            <SidebarMenuButton
              render={<NavLink to="/novedades" />}
              isActive={isActive('/novedades')}
              tooltip={`Novedades (${CURRENT_RELEASE.version})`}
            >
              <span className="relative flex">
                <Sparkles className="size-4" />
                {unseen && <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary ring-2 ring-sidebar" />}
              </span>
              <span>Novedades{unseen && <span className="sr-only"> (sin leer)</span>}</span>
              <span className="ml-auto text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">{CURRENT_RELEASE.version}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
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
