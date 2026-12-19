import { dataGuide } from './guides/data'
import { generalGuide } from './guides/general'
import { miraklGuide, miraviaGuide, platformGuide, transportGuide } from './guides/platforms'
import { webGuide } from './guides/web'
import type { Guide } from './types'

export type { Block, Chapter, Guide, Section } from './types'

/** Pestañas del manual, en orden. */
export const GUIDES: Guide[] = [
  generalGuide,
  webGuide,
  platformGuide('shein'),
  platformGuide('tiktok'),
  platformGuide('temu'),
  miraviaGuide,
  miraklGuide,
  transportGuide,
  dataGuide,
]

export function findGuide(id: string | undefined): Guide | undefined {
  return GUIDES.find((g) => g.id === id)
}

/** Guía de una herramienta, para su botón de ayuda. */
export function guideForPath(pathname: string): Guide | undefined {
  return GUIDES.find((g) => g.paths?.includes(pathname))
}
