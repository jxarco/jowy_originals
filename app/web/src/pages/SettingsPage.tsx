import { type Accent, ACCENTS, type Theme, useTheme } from '@/lib/theme'
import { PageHeader } from '@/components/PageHeader'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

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
      </div>
    </div>
  )
}
