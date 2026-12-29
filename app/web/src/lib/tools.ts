import { PLATFORM_CONFIGS, PLATFORMS } from '@jowy/shared'
import type { ComponentType } from 'react'
import {
  BookOpen,
  Boxes,
  Calculator,
  Database,
  Earth,
  History,
  LayoutDashboard,
  MessageSquareQuote,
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

// Herramientas de la app. El menú lateral y el buscador se generan a partir de aquí.

export interface Tool {
  path: string
  title: string
  description: string
  /** Icono de lucide o de marca (los dos aceptan className). */
  icon: ComponentType<{ className?: string }>
  /** Otras palabras con las que sale en el buscador. */
  keywords?: string[]
}

export interface ToolGroup {
  label: string
  tools: Tool[]
  /** Desplegable al final del grupo (Mirakl dentro de Marketplaces). */
  sub?: { label: string; icon: ComponentType<{ className?: string }>; tools: Tool[] }
}

/** Categoría del menú. El id es fijo: con él se guarda el orden elegido en Ajustes. */
export interface MenuGroup extends ToolGroup {
  id: string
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

const MARKETPLACE_ORDER = ['shein', 'tiktok', 'temu', 'miravia']
const marketplaces = MARKETPLACE_ORDER.map((id) => PLATFORMS.find((p) => p.id === id)!).map(platformTool)

// Menú ordenado por el trabajo de cada día: tiendas web y marketplaces arriba, herramientas sueltas, y el análisis
// abajo. Mirakl va desplegable dentro de Marketplaces. La API de Decathlon (DecathlonMirakl) ya no tiene entrada
// propia: cuando se porte, será una pestaña API dentro de Decathlon.
export const TOOL_GROUPS: MenuGroup[] = [
  {
    id: 'web',
    label: 'Tiendas web',
    tools: [
      { path: '/web/seguimiento', title: 'Gestión de pedidos', description: 'Listado de envíos, mensajes de seguimiento, facturas y estados de WooCommerce.', icon: PackageSearch },
      { path: '/web/pedidos', title: 'Pedidos pendientes', description: 'Consultar los pedidos pendientes de las tiendas web.', icon: WooCommerceIcon },
    ],
  },
  {
    id: 'marketplaces',
    label: 'Marketplaces',
    tools: marketplaces,
    sub: { label: 'Mirakl', icon: Store, tools: PLATFORMS.filter((p) => p.group === 'mirakl').map(platformTool) },
  },
  {
    id: 'herramientas',
    label: 'Herramientas',
    tools: [
      { path: '/productos', title: 'Productos', description: 'Catálogo con la ficha de cada producto: medidas, plataformas, transporte y ventas.', icon: Boxes },
      { path: '/otros/transporte', title: 'Transporte', description: 'Calculadora de costes CBL, SALVAT, SEUR y CTT.', icon: Calculator },
      { path: '/otros/packer-seur', title: 'Packer SEUR', description: 'Combinar varios ficheros de etiquetas SEUR en uno.', icon: Package },
      { path: '/otros/respuestas', title: 'Respuestas rápidas', description: 'Respuestas listas para copiar en atención al cliente.', icon: MessageSquareQuote },
    ],
  },
  {
    id: 'analisis',
    label: 'Análisis',
    tools: [
      { path: '/dashboard', title: 'Dashboard', description: 'Ventas de tiendas web y plataformas: cifras, evolución y productos.', icon: LayoutDashboard },
      { path: '/historial', title: 'Historial', description: 'Los ficheros de pedidos y etiquetas apuntados para las ventas. Para revisarlos y deshacer un error.', icon: History },
    ],
  },
]

/** Categorías en el orden elegido en Ajustes. Las que no estén en él (nuevas) van detrás, en su orden. */
export function orderedToolGroups(order: string[]): MenuGroup[] {
  const position = (g: MenuGroup) => (order.includes(g.id) ? order.indexOf(g.id) : order.length)
  return [...TOOL_GROUPS].sort((a, b) => position(a) - position(b))
}

/** Pie de la barra lateral (junto a Ajustes). */
export const FOOTER_TOOLS: Tool[] = [
  { path: '/manual', title: 'Manual', description: 'Guías de uso de la aplicación.', icon: BookOpen },
  {
    path: '/datos',
    title: 'Datos',
    description: 'Los datos de la empresa: mapa de SKUs, tarifas y perfil, con el historial de cambios.',
    icon: Database,
    keywords: ['maestros', 'productos', 'mapa', 'tarifas', 'mensajes', 'perfil'],
  },
]

/** Grupos planos (el desplegable como grupo propio y el pie como "Más"), para el buscador. */
export const TOOL_SECTIONS: ToolGroup[] = [
  ...TOOL_GROUPS.flatMap((g) => (g.sub ? [{ label: g.label, tools: g.tools }, { label: g.sub.label, tools: g.sub.tools }] : [g])),
  { label: 'Más', tools: FOOTER_TOOLS },
]

export const ALL_TOOLS = TOOL_SECTIONS.flatMap((g) => g.tools)

export function findTool(pathname: string): Tool | undefined {
  return ALL_TOOLS.find((t) => t.path === pathname)
}

/** Herramienta a la que pertenece una ruta (la ficha de un producto es Productos). */
export function toolForPath(pathname: string): Tool | undefined {
  return ALL_TOOLS.find((t) => pathname === t.path || pathname.startsWith(`${t.path}/`))
}

/** Seguimiento probado con un listado real (golden). En el resto la pestaña sale desactivada hasta probarlo. */
export const TRACKING_VERIFIED: readonly string[] = [
  'tiktok',
  'shein',
  'temu',
  'decathlon',
  'carrefour',
  'leroy-merlin',
  'sprinter',
  'planeta-huerto',
  'worten',
  'mediamarkt', // sin golden: mismo código que los demás Mirakl
]

/** Herramientas (fuera de plataformas) que ya tienen página propia. */
export const TOOL_PAGES: readonly string[] = ['/dashboard', '/historial', '/productos', '/manual', '/datos', '/otros/transporte', '/otros/respuestas', '/otros/packer-seur', '/web/pedidos', '/web/seguimiento']

/** Herramientas ya portadas a la app nueva. Las demás salen desactivadas en el menú. */
export function isPorted(path: string): boolean {
  if (path === '/' || path === '/ajustes' || TOOL_PAGES.includes(path)) return true
  const id = path.startsWith('/plataformas/') ? path.slice('/plataformas/'.length) : null
  return !!id && id in PLATFORM_CONFIGS
}
