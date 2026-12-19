import { Star } from 'lucide-react'
import { Toggle } from '@/components/ui/toggle'
import { toggleFavorite } from '@/lib/sku-prefs'
import { cn } from '@/lib/utils'

export /** Estrella para marcar un SKU como favorito (como la de la barra de direcciones de Chrome). */
function FavStar({ sku, on, className }: { sku: string; on: boolean; className?: string }) {
  return (
    <Toggle
      size="sm"
      pressed={on}
      onPressedChange={() => toggleFavorite(sku)}
      // Dentro de la lista: que no elija el SKU al pulsar la estrella
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      aria-label={on ? `Quitar ${sku} de favoritos` : `Marcar ${sku} como favorito`}
      title={on ? 'Quitar de favoritos' : 'Marcar como favorito'}
      className={cn('min-w-0 p-0 hover:bg-transparent aria-pressed:bg-transparent data-[state=on]:bg-transparent', className)}
    >
      <Star className={cn('size-4', on ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground')} />
    </Toggle>
  )
}
