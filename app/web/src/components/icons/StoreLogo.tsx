import type { WooStoreId } from '@jowy/shared'
import bathbyDark from '../../../../../data/bathby_dark.png?url'
import bathbyLight from '../../../../../data/bathby_light.png?url'
import hxgDark from '../../../../../data/hxg_dark.png?url'
import hxgLight from '../../../../../data/hxg_light.png?url'
import jowyDark from '../../../../../data/jowy_dark.png?url'
import jowyLight from '../../../../../data/jowy_light.png?url'
import { cn } from '@/lib/utils'

// Logos de las tiendas (los de data/ que usa la app actual), con versión para tema claro y oscuro.
const LOGOS: Record<WooStoreId, { light: string; dark: string }> = {
  jowy: { light: jowyLight, dark: jowyDark },
  hxg: { light: hxgLight, dark: hxgDark },
  bathby: { light: bathbyLight, dark: bathbyDark },
}

export function StoreLogo({ store, className }: { store: WooStoreId; className?: string }) {
  const l = LOGOS[store]
  return (
    <>
      <img src={l.light} alt="" aria-hidden="true" className={cn('h-4 w-auto object-contain dark:hidden', className)} />
      <img src={l.dark} alt="" aria-hidden="true" className={cn('hidden h-4 w-auto object-contain dark:block', className)} />
    </>
  )
}
