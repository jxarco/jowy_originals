import { createContext, type ReactNode, useContext, useEffect, useRef } from 'react'

// Soltar ficheros en cualquier parte del contenido: la página activa registra qué hacer con ellos.

export interface DropHandler {
  /** Texto del aviso al arrastrar ("Suelta para cargar …"). */
  label: string
  onFiles: (files: File[]) => void
}

const DropContext = createContext<{ set: (h: DropHandler | null) => void; current: () => DropHandler | null } | null>(
  null,
)

export function DropProvider({ children }: { children: ReactNode }) {
  // El destino se lee al soltar: no hace falta volver a pintar al cambiarlo
  const ref = useRef<DropHandler | null>(null)
  const value = useRef({
    set: (h: DropHandler | null) => {
      ref.current = h
    },
    current: () => ref.current,
  }).current
  return <DropContext.Provider value={value}>{children}</DropContext.Provider>
}

export function useDropContext() {
  const ctx = useContext(DropContext)
  if (!ctx) throw new Error('useDropContext fuera de DropProvider')
  return ctx
}

/** Registra el destino de los ficheros soltados mientras el componente esté en pantalla. */
export function useFileDrop(handler: DropHandler | null) {
  const ctx = useDropContext()
  const latest = useRef(handler)
  latest.current = handler
  const label = handler?.label ?? null
  useEffect(() => {
    if (label === null) {
      ctx.set(null)
      return
    }
    ctx.set({ label, onFiles: (files) => latest.current?.onFiles(files) })
    return () => ctx.set(null)
  }, [ctx, label])
}
