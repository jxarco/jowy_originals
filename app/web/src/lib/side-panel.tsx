import { createContext, type ReactNode, useContext, useState } from 'react'
import { createPortal } from 'react-dom'

// Panel a la derecha del contenido (como el de ficheros de un editor). AppShell pone el hueco; la página activa
// pinta dentro lo que quiera con <SidePanelContent>. Si la página no pinta nada, el hueco no se ve.
// Abierto/cerrado se recuerda al cambiar de herramienta; el ancho (se arrastra el borde) se guarda en localStorage.

const WIDTH_KEY = 'jowy_sidePanelWidth'
export const PANEL_MIN_WIDTH = 240
export const PANEL_MAX_WIDTH = 640
const DEFAULT_WIDTH = 320

const clampWidth = (w: number) => Math.min(PANEL_MAX_WIDTH, Math.max(PANEL_MIN_WIDTH, Math.round(w)))

function storedWidth() {
  const w = Number(localStorage.getItem(WIDTH_KEY))
  return w ? clampWidth(w) : DEFAULT_WIDTH
}

interface SidePanelCtx {
  open: boolean
  setOpen: (open: boolean) => void
  width: number
  /** Cambia el ancho; con `save` lo guarda (al soltar el borde). */
  setWidth: (width: number, save?: boolean) => void
  target: HTMLElement | null
  setTarget: (el: HTMLElement | null) => void
}

const Ctx = createContext<SidePanelCtx | null>(null)

export function SidePanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [width, setW] = useState(storedWidth)
  const [target, setTarget] = useState<HTMLElement | null>(null)
  const setWidth = (w: number, save = false) => {
    const v = clampWidth(w)
    setW(v)
    if (save) localStorage.setItem(WIDTH_KEY, String(v))
  }
  return <Ctx.Provider value={{ open, setOpen, width, setWidth, target, setTarget }}>{children}</Ctx.Provider>
}

export function useSidePanel() {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useSidePanel fuera de SidePanelProvider')
  return ctx
}

export function SidePanelContent({ children }: { children: ReactNode }) {
  const { open, target } = useSidePanel()
  if (!open || !target) return null
  return createPortal(children, target)
}
