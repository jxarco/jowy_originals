import type { ComponentType } from 'react'

// Contenido del manual como datos: el texto vive en manual/guides/*.ts y la página solo lo pinta.
// En los textos, **negrita** y `código` (nombres de fichero, columnas).

export type Block =
  | { type: 'p'; text: string }
  | { type: 'list'; items: string[] }
  /** Botón o acción de la herramienta, con su icono. */
  | { type: 'action'; icon: ComponentType<{ className?: string }>; title: string; blocks: Block[] }
  /** Hueco reservado para una captura de la app nueva. */
  | { type: 'shot'; caption: string }
  /** Parte que falta por escribir (en la app actual salía en rojo con "..."). */
  | { type: 'todo'; text: string }

export interface Section {
  title: string
  blocks: Block[]
}

export interface Chapter {
  title: string
  intro?: Block[]
  /** Desplegables, cerrados al empezar (como en la app actual). */
  sections?: Section[]
}

export interface Guide {
  id: string
  /** Nombre en el índice del manual. */
  label: string
  title: string
  /** Sin texto todavía: sale como "En construcción". */
  draft?: boolean
  chapters: Chapter[]
  /** Herramientas cuyo botón de ayuda abre esta guía (rutas). */
  paths?: string[]
  /** De esas rutas, las que abren un capítulo concreto (índice desde 0). */
  pathChapters?: Record<string, number>
  /** Ids antiguos de guía que ahora son un capítulo de esta (`/manual/<id>` lleva ahí). */
  aliases?: Record<string, number>
}
