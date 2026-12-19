import {
  Ban,
  CircleAlert,
  CircleCheck,
  CircleDollarSign,
  CircleQuestionMark,
  CircleX,
  Clock3,
  File,
  FileText,
  Frown,
  HandCoins,
  Loader,
  type LucideIcon,
  Package,
  PlaneTakeoff,
  Star,
  TriangleAlert,
  Truck,
  Warehouse,
} from 'lucide-react'

// Colores e iconos de los estados (core.orderStatusColors y core.trackStatusColors de la app actual).

const STYLES: Record<string, { icon: LucideIcon; bg: string; fg: string }> = {
  // Estado del pedido en WooCommerce
  'Pendiente de pago': { icon: HandCoins, bg: '#2560da', fg: '#e5e5e5' },
  'Procesando': { icon: Loader, bg: '#272c31', fg: '#e5e5e5' },
  'En espera': { icon: Clock3, bg: '#ca8a04', fg: '#e5e5e5' },
  'Enviado': { icon: PlaneTakeoff, bg: '#d5d5d5', fg: '#222' },
  'Completado': { icon: CircleCheck, bg: '#218118', fg: '#e5e5e5' },
  'Cancelado': { icon: Ban, bg: '#dc2626', fg: '#e5e5e5' },
  'Reembolsado': { icon: CircleDollarSign, bg: '#a21caf', fg: '#e5e5e5' },
  'Fallido': { icon: CircleX, bg: '#dc2626', fg: '#e5e5e5' },
  'Borrador': { icon: FileText, bg: '#0c8377', fg: '#e5e5e5' },
  '1a Reseña': { icon: Star, bg: '#FFC844', fg: '#222' },
  // Situación del envío
  'Documentada': { icon: File, bg: '#272c31', fg: '#e5e5e5' },
  'Entregada': { icon: CircleCheck, bg: '#218118', fg: '#e5e5e5' },
  'Incidencia': { icon: CircleAlert, bg: '#dc2626', fg: '#e5e5e5' },
  'En reparto': { icon: Truck, bg: '#0c8377', fg: '#e5e5e5' },
  'En destino': { icon: Warehouse, bg: '#2560da', fg: '#e5e5e5' },
  'En tránsito': { icon: Package, bg: '#a21caf', fg: '#e5e5e5' },
  'En gestión': { icon: TriangleAlert, bg: '#ca8a04', fg: '#e5e5e5' },
  'Devuelta': { icon: Frown, bg: '#dc2626', fg: '#e5e5e5' },
  'Falta': { icon: CircleQuestionMark, bg: '#dc2626', fg: '#e5e5e5' },
}

export function StatusBadge({ status, title }: { status: string; title?: string }) {
  if (!status) return null
  const s = STYLES[status]
  const Icon = s?.icon
  return (
    <span
      className="inline-flex h-5 items-center gap-1 rounded-full px-2 text-xs font-semibold whitespace-nowrap"
      style={s ? { backgroundColor: s.bg, color: s.fg } : undefined}
      title={title ?? status}
    >
      {Icon && <Icon className="size-3.5" />}
      {status}
    </span>
  )
}
