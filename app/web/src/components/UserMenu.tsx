import { WOO_STORE_IDS, WOO_STORES } from '@jowy/shared'
import { ExternalLink, LogOut } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar'
import { authSource, initials, logout, methodLabel, type SessionUser, useSession } from '@/lib/auth'

// Cabecera del menú: avatar con las iniciales de quien ha entrado (Cloudflare Access), la marca y debajo el usuario.
// Al pulsarlo: cómo entró, el wp-admin de cada tienda (como los logos de la app actual) y cerrar sesión. Sin Cloudflare, el usuario local.

function Avatar({ user }: { user: SessionUser | null }) {
  return (
    <span className="flex aspect-square size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-semibold text-primary-foreground">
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
          render={<SidebarMenuButton size="lg" tooltip={`Jowy Originals · ${name}`} className="data-[popup-open]:bg-sidebar-accent" />}
        >
          <Avatar user={user} />
          <span className="grid min-w-0 flex-1 text-left leading-tight">
            <span className="truncate font-semibold">Jowy Originals</span>
            <span className="truncate text-xs text-muted-foreground">{name}</span>
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="bottom" align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="space-y-0.5 py-1.5">
              <p className="truncate text-sm font-medium text-foreground">{name}</p>
              {!local && user?.name && <p className="truncate">{user.email}</p>}
              <p>{local ? 'Usuario de prueba: la app no está detrás de Cloudflare Access.' : method ? `Entraste con ${method}.` : null}</p>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Administrar webs</DropdownMenuLabel>
            {WOO_STORE_IDS.map((id) => (
              <DropdownMenuItem key={id} onClick={() => window.open(WOO_STORES[id].admin, '_blank', 'noreferrer')}>
                <ExternalLink />
                {WOO_STORES[id].name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" disabled={local} onClick={logout}>
            <LogOut />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  )
}
