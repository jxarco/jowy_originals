import { PLATFORM_CONFIGS, PLATFORMS } from '@jowy/shared'
import type { ComponentType } from 'react'
import {
  BookOpen,
  Calculator,
  Coffee,
  Earth,
  LayoutDashboard,
  MessageSquare,
  Package,
  PackageSearch,
  ShoppingBag,
  Store,
} from 'lucide-react'
import {
  CarrefourIcon,
  DecathlonIcon,
  LeroyMerlinIcon,
  MediaMarktIcon,
  SheinIcon,
  SprinterIcon,
  TemuIcon,
  TikTokIcon,
  WooCommerceIcon,
  WortenIcon,
} from '@/components/icons/brand-icons'

// Herramientas de la app (mismo menú que la versión actual). El menú lateral se genera a partir de aquí.

export interface Tool {
  path: string
  title: string
  description: string
  /** Icono de lucide o de marca (los dos aceptan className). */
  icon: ComponentType<{ className?: string }>
}

export interface ToolGroup {
  label: string
  tools: Tool[]
}

// Iconos de marca de la app actual. Planeta Huerto, un planeta; Miravia no tenía y va con uno genérico
const PLATFORM_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  'shein': SheinIcon,
  'tiktok': TikTokIcon,
  'temu': TemuIcon,
  'decathlon': DecathlonIcon,
  'carrefour': CarrefourIcon,
  'leroy-merlin': LeroyMerlinIcon,
  'sprinter': SprinterIcon,
  'worten': WortenIcon,
  'mediamarkt': MediaMarktIcon,
  'planeta-huerto': Earth,
}

const platformTool = (p: (typeof PLATFORMS)[number]): Tool => ({
  path: `/plataformas/${p.id}`,
  title: p.title,
  description: p.carrier
    ? `Pedidos, stock, etiquetas ${p.carrier}, seguimiento e IVA/albaranes.`
    : 'Pedidos, stock e IVA/albaranes.',
  icon: PLATFORM_ICONS[p.id] ?? (p.group === 'mirakl' ? Store : ShoppingBag),
})

export const TOOL_GROUPS: ToolGroup[] = [
  {
    label: 'Análisis',
    tools: [
      { path: '/dashboard', title: 'Dashboard', description: 'Ventas de tiendas web y plataformas: cifras, evolución y productos.', icon: LayoutDashboard },
      { path: '/productos', title: 'Productos', description: 'Catálogo con la ficha de cada producto: medidas, plataformas, transporte y ventas.', icon: Package },
    ],
  },
  {
    label: 'Web',
    tools: [
      { path: '/web/seguimiento', title: 'Seguimiento/Facturas', description: 'Listado de envíos, mensajes de seguimiento, facturas y estados de WooCommerce.', icon: PackageSearch },
      { path: '/web/pedidos', title: 'Pedidos', description: 'Pedidos pendientes de las tiendas web.', icon: WooCommerceIcon },
    ],
  },
  { label: 'Plataformas', tools: PLATFORMS.filter((p) => p.group === 'marketplace').map(platformTool) },
  { label: 'Mirakl', tools: PLATFORMS.filter((p) => p.group === 'mirakl').map(platformTool) },
  {
    label: 'Otros',
    tools: [
      { path: '/otros/transporte', title: 'Transporte', description: 'Calculadora de costes CBL, SALVAT y SEUR.', icon: Calculator },
      { path: '/otros/packer-seur', title: 'Packer SEUR', description: 'Combinar varios ficheros de etiquetas SEUR en uno.', icon: Package },
      { path: '/otros/mensajes-ac', title: 'Mensajes AC', description: 'Respuestas tipo de atención al cliente.', icon: MessageSquare },
      { path: '/otros/decathlon-api', title: 'DecathlonMirakl', description: 'Pedidos de Decathlon por la API de Mirakl.', icon: DecathlonIcon },
      { path: '/manual', title: 'Manual', description: 'Guías de uso de la aplicación.', icon: BookOpen },
      { path: '/chill', title: 'Chill', description: 'Un respiro.', icon: Coffee },
    ],
  },
]

export const ALL_TOOLS = TOOL_GROUPS.flatMap((g) => g.tools)

export function findTool(pathname: string): Tool | undefined {
  return ALL_TOOLS.find((t) => t.path === pathname)
}

/** Seguimiento probado con un listado real (golden). En el resto la pestaña sale desactivada hasta probarlo. */
export const TRACKING_VERIFIED: readonly string[] = ['tiktok']

/** Herramientas (fuera de plataformas) que ya tienen página propia. */
export const TOOL_PAGES: readonly string[] = ['/dashboard', '/productos', '/manual', '/otros/transporte', '/web/pedidos', '/web/seguimiento']

/** Herramientas ya portadas a la app nueva. Las demás salen desactivadas en el menú. */
export function isPorted(path: string): boolean {
  if (path === '/' || path === '/ajustes' || TOOL_PAGES.includes(path)) return true
  const id = path.startsWith('/plataformas/') ? path.slice('/plataformas/'.length) : null
  return !!id && id in PLATFORM_CONFIGS
}
