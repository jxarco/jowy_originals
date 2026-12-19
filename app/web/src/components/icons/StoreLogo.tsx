import type { WooStoreId } from '@jowy/shared'
import bathbyDark from '@/assets/logos/bathby_dark.png'
import bathbyLight from '@/assets/logos/bathby_light.png'
import hxgDark from '@/assets/logos/hxg_dark.png'
import hxgLight from '@/assets/logos/hxg_light.png'
import jowyDark from '@/assets/logos/jowy_dark.png'
import jowyLight from '@/assets/logos/jowy_light.png'
import { cn } from '@/lib/utils'

// Logos de las tiendas en horizontal, para tema claro y oscuro. Salen de los de data/ (los de la app actual):
// recortados al contenido y, en Jowy, sin el círculo, solo las letras. La altura se ajusta por marca para que las
// letras se vean del mismo tamaño (la X de HxG sobresale de las letras).
const LOGOS: Record<WooStoreId, { light: string; dark: string; size: string }> = {
  jowy: { light: jowyLight, dark: jowyDark, size: 'h-5' },
  hxg: { light: hxgLight, dark: hxgDark, size: 'h-5' },
  bathby: { light: bathbyLight, dark: bathbyDark, size: 'h-4' },
}

export function StoreLogo({ store, className }: { store: WooStoreId; className?: string }) {
  const l = LOGOS[store]
  return (
    <>
      <img src={l.light} alt="" aria-hidden="true" className={cn('w-auto object-contain dark:hidden', l.size, className)} />
      <img src={l.dark} alt="" aria-hidden="true" className={cn('hidden w-auto object-contain dark:block', l.size, className)} />
    </>
  )
}
