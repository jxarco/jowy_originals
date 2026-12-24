import { useCallback } from 'react'

/**
 * Marca en el elemento con scroll si queda contenido por encima (`data-more-above`) o por debajo (`data-more-below`),
 * para difuminar ese borde solo entonces. Se usa como `ref` junto con SCROLL_FADE.
 */
export function useScrollFade() {
  return useCallback((el: HTMLElement | null) => {
    if (!el) return
    const update = () => {
      // Con el menú plegado no hay scroll (overflow oculto): sin difuminado
      const scrolls = getComputedStyle(el).overflowY !== 'hidden'
      el.toggleAttribute('data-more-above', scrolls && el.scrollTop > 1)
      el.toggleAttribute('data-more-below', scrolls && el.scrollHeight - el.clientHeight - el.scrollTop > 1)
    }
    // Cambia al hacer scroll, al cambiar el alto de la ventana y al abrir o cerrar un desplegable de dentro
    const resize = new ResizeObserver(update)
    resize.observe(el)
    for (const child of el.children) resize.observe(child)
    el.addEventListener('scroll', update, { passive: true })
    return () => {
      resize.disconnect()
      el.removeEventListener('scroll', update)
    }
  }, [])
}

export const SCROLL_FADE = 'data-more-above:mask-t-from-[calc(100%-3rem)] data-more-below:mask-b-from-[calc(100%-3rem)]'
