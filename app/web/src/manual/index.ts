import { dataGuide } from './guides/data'
import { generalGuide } from './guides/general'
import { messagesGuide } from './guides/messages'
import { exportPlatformsGuide, miraklGuide, miraviaGuide, transportGuide } from './guides/platforms'
import { webGuide } from './guides/web'
import type { Guide } from './types'

export type { Block, Chapter, Guide, Section } from './types'

/**
 * Índice del manual (panel derecho), por el trabajo de cada día: primero lo básico, luego la web y los
 * marketplaces (lo diario), y al final las herramientas de consulta y los datos. El orden es también el de
 * Anterior / Siguiente.
 */
export const GUIDE_GROUPS: { label: string; guides: Guide[] }[] = [
  { label: 'Empezar', guides: [generalGuide] },
  { label: 'Pedidos de la web', guides: [webGuide] },
  {
    label: 'Marketplaces',
    guides: [exportPlatformsGuide, miraviaGuide, miraklGuide],
  },
  { label: 'Herramientas y datos', guides: [transportGuide, messagesGuide, dataGuide] },
]

/** Todas las guías, en orden. */
export const GUIDES: Guide[] = GUIDE_GROUPS.flatMap((g) => g.guides)

/** Ruta de una guía (General es /manual). */
export const guidePath = (g: Guide) => (g.id === 'general' ? '/manual' : `/manual/${g.id}`)

/** Ancla de un capítulo dentro de su guía (#capitulo-1...). */
export const chapterAnchor = (index: number) => `capitulo-${index + 1}`

/** Todas las paradas de Anterior / Siguiente: cada capítulo de cada guía, en orden. */
export const MANUAL_STOPS: { guide: Guide; chapter: number }[] = GUIDES.flatMap((guide) =>
  guide.chapters.map((_, chapter) => ({ guide, chapter })),
)

export function findGuide(id: string | undefined): Guide | undefined {
  return GUIDES.find((g) => g.id === id)
}

/** Guía de una herramienta, para su botón de ayuda. */
export function guideForPath(pathname: string): Guide | undefined {
  return GUIDES.find((g) => g.paths?.includes(pathname))
}

/** Enlace del botón de ayuda: la guía, o el capítulo de esa herramienta si lo tiene. */
export function helpLinkForPath(pathname: string): { guide: Guide; to: string } | undefined {
  const guide = guideForPath(pathname)
  if (!guide) return undefined
  const chapter = guide.pathChapters?.[pathname]
  return { guide, to: chapterLink(guide, chapter ?? 0) }
}

/** Enlace a un capítulo (el primero, sin ancla). */
export const chapterLink = (g: Guide, chapter: number) => `${guidePath(g)}${chapter > 0 ? `#${chapterAnchor(chapter)}` : ''}`

/** Id antiguo de guía que ahora es un capítulo de otra (/manual/shein → Shein, TikTok y Temu, capítulo Shein). */
export function guideAlias(id: string): string | undefined {
  for (const g of GUIDES) {
    const chapter = g.aliases?.[id]
    if (chapter !== undefined) return chapterLink(g, chapter)
  }
  return undefined
}
