import { Database } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { type Accent, ACCENTS, type Theme, useTheme } from '@/lib/theme'
import { PageHeader } from '@/components/PageHeader'
import { SidebarOrder } from '@/components/SidebarOrder'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { reopenLast } from '@/lib/prefs'

const THEMES = [
  { value: 'system', label: 'Sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
]

const ACCENT_LABELS: Record<Accent, string> = {
  neutral: 'Neutro',
  amber: 'Ámbar',
  blue: 'Azul',
  green: 'Verde',
  orange: 'Naranja',
  purple: 'Morado',
  red: 'Rojo',
  rose: 'Rosa',
  teal: 'Turquesa',
  violet: 'Violeta',
  yellow: 'Amarillo',
}
const ACCENT_ITEMS = ACCENTS.map((a) => ({ value: a, label: ACCENT_LABELS[a] }))

/** Muestra del color (el neutro es el primario por defecto, gris). */
const Swatch = ({ accent }: { accent: Accent }) => (
  <span
    className="size-3 shrink-0 rounded-full border"
    style={{ background: accent === 'neutral' ? 'var(--muted-foreground)' : `var(--color-${accent}-500)` }}
  />
)

export function SettingsPage() {
  const { theme, setTheme, accent, setAccent } = useTheme()
  const reopen = reopenLast.use()

  return (
    <div className="max-w-md space-y-6">
      <PageHeader title="Ajustes" />
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <Label>Tema</Label>
          <Select items={THEMES} value={theme} onValueChange={(v) => v && setTheme(v as Theme)}>
            <SelectTrigger className="w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {THEMES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between gap-4">
          <Label>Color del tema</Label>
          <Select items={ACCENT_ITEMS} value={accent} onValueChange={(v) => v && setAccent(v as Accent)}>
            <SelectTrigger className="w-40">
              <Swatch accent={accent} />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACCENT_ITEMS.map((a) => (
                <SelectItem key={a.value} value={a.value}>
                  <Swatch accent={a.value} />
                  {a.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-1">
            <Label htmlFor="reopen">Abrir donde lo dejaste</Label>
            <p className="text-xs text-muted-foreground">Al entrar, vuelve a la última pantalla en vez de a Inicio.</p>
          </div>
          <Switch id="reopen" checked={reopen} onCheckedChange={(v) => reopenLast.set(v)} />
        </div>
        <div className="space-y-2">
          <div className="space-y-1">
            <Label>Orden del menú</Label>
            <p className="text-xs text-muted-foreground">Arrastra las categorías para cambiarlas de sitio.</p>
          </div>
          <SidebarOrder />
        </div>
      </div>
      <Link to="/ajustes/datos" className="block">
        <Card className="transition-colors hover:bg-accent">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="size-4" /> Datos
            </CardTitle>
            <CardDescription>Productos, mapa de SKUs, mensajes, tarifas y perfil de empresa: ver su estado, editarlos y su historial.</CardDescription>
          </CardHeader>
        </Card>
      </Link>
    </div>
  )
}
