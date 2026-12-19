import { LogOut } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { authSource, initials, logout, methodLabel, type SessionUser, useSession } from '@/lib/auth'

// Pie del menú: quién ha entrado (Cloudflare Access) y cerrar sesión. Sin Cloudflare, el usuario local.

function Avatar({ user }: { user: SessionUser | null }) {
  return (
    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-xs font-semibold text-sidebar-primary-foreground">
      {user ? initials(user) : '…'}
    </span>
  )
}

export function UserMenu() {
  const session = useSession()
  const user = session.status === 'ready' ? session.user : null
  const local = authSource.kind === 'local'
  const name = user?.name ?? user?.email ?? 'Comprobando sesión…'
  const method = methodLabel(user?.method ?? null)

  return (
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={<SidebarMenuButton size="lg" tooltip={name} className="data-[popup-open]:bg-sidebar-accent" />}
        >
          <Avatar user={user} />
          <span className="grid min-w-0 flex-1 text-left leading-tight">
            <span className="truncate text-sm font-medium">{name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {local ? 'Sin Cloudflare: sin sesión' : user?.name ? user.email : (method ?? '')}
            </span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="space-y-0.5 py-1.5">
              <p className="truncate text-sm font-medium text-foreground">{name}</p>
              {!local && user?.name && <p className="truncate">{user.email}</p>}
              <p>{local ? 'Usuario de prueba: la app no está detrás de Cloudflare Access.' : method ? `Entraste con ${method}.` : null}</p>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={local} onClick={logout}>
            <LogOut />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  )
}
