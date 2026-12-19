import { createContext, type ReactNode, useContext, useState } from 'react'
import { createPortal } from 'react-dom'

// Panel a la derecha del contenido (como el de ficheros de un editor). AppShell pone el hueco; la página activa
// pinta dentro lo que quiera con <SidePanelContent>. Si la página no pinta nada, el hueco no se ve.
// Abierto/cerrado se recuerda al cambiar de herramienta.

interface SidePanelCtx {
  open: boolean
  setOpen: (open: boolean) => void
  target: HTMLElement | null
  setTarget: (el: HTMLElement | null) => void
}

const Ctx = createContext<SidePanelCtx | null>(null)

export function SidePanelProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<HTMLElement | null>(null)
  return <Ctx.Provider value={{ open, setOpen, target, setTarget }}>{children}</Ctx.Provider>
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
