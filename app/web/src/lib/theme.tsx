import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react'

// Tema claro/oscuro: clase .dark en <html>. index.html la pone antes de pintar (sin parpadeo) leyendo la misma clave.

export type Theme = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'jowy.theme'
const ACCENT_KEY = 'jowy.accent'

/** Color del tema (como "Color del tema" de la app actual). "neutral" = el de shadcn, sin color. */
export const ACCENTS = ['neutral', 'amber', 'blue', 'green', 'orange', 'purple', 'red', 'rose', 'teal', 'violet', 'yellow'] as const
export type Accent = (typeof ACCENTS)[number]

function readAccent(): Accent {
  const a = localStorage.getItem(ACCENT_KEY)
  return (ACCENTS as readonly string[]).includes(a ?? '') ? (a as Accent) : 'neutral'
}
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function readTheme(): Theme {
  const t = localStorage.getItem(STORAGE_KEY)
  return t === 'light' || t === 'dark' ? t : 'system'
}

interface ThemeState {
  theme: Theme
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: Theme) => void
  accent: Accent
  setAccent: (accent: Accent) => void
}

const ThemeContext = createContext<ThemeState | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readTheme)
  const [accent, setAccentState] = useState<Accent>(readAccent)
  const [systemDark, setSystemDark] = useState(() => media().matches)

  useEffect(() => {
    const mq = media()
    const onChange = () => setSystemDark(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolvedTheme = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
  }, [resolvedTheme])

  // data-accent en <html> elige las variables de color de index.css (index.html lo pone antes de pintar)
  useEffect(() => {
    if (accent === 'neutral') delete document.documentElement.dataset.accent
    else document.documentElement.dataset.accent = accent
  }, [accent])

  const setAccent = useCallback((a: Accent) => {
    if (a === 'neutral') localStorage.removeItem(ACCENT_KEY)
    else localStorage.setItem(ACCENT_KEY, a)
    setAccentState(a)
  }, [])

  const setTheme = useCallback((t: Theme) => {
    if (t === 'system') localStorage.removeItem(STORAGE_KEY)
    else localStorage.setItem(STORAGE_KEY, t)
    setThemeState(t)
  }, [])

  return <ThemeContext.Provider value={{ theme, resolvedTheme, setTheme, accent, setAccent }}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeState {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme fuera de ThemeProvider')
  return ctx
}
