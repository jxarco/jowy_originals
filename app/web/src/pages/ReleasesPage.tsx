import { ArrowRight, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { type Change, type ChangeType, CURRENT_RELEASE, RELEASES } from '@/changelog'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { markReleaseSeen } from '@/lib/release'

// Novedades: todas las versiones publicadas, la más nueva arriba (textos en src/changelog.ts). Abrirla las da por leídas.

const TYPES: { type: ChangeType; label: string }[] = [
  { type: 'nuevo', label: 'Nuevo' },
  { type: 'mejorado', label: 'Mejorado' },
  { type: 'corregido', label: 'Corregido' },
]

export function ReleasesPage() {
  useEffect(markReleaseSeen, [])
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader title="Novedades" icon={Sparkles} />
      {RELEASES.map((r) => (
        <Card key={r.version}>
          <CardContent className="space-y-5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-3">
                <h2 className="text-xl font-semibold">{r.version}</h2>
                <span className="text-sm text-muted-foreground">{r.date}</span>
                {r === CURRENT_RELEASE && (
                  <Badge variant="outline" className="self-center">
                    Actual
                  </Badge>
                )}
              </div>
              {r.intro && <p className="leading-relaxed text-muted-foreground">{r.intro}</p>}
            </div>
            {TYPES.map(({ type, label }) => {
              const changes = r.changes.filter((c) => c.type === type)
              if (!changes.length) return null
              return (
                <section key={type} className="space-y-3">
                  <Badge variant={type === 'nuevo' ? 'default' : 'secondary'}>{label}</Badge>
                  <ul className="space-y-3">
                    {changes.map((c) => (
                      <ChangeItem key={c.title} change={c} />
                    ))}
                  </ul>
                </section>
              )
            })}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function ChangeItem({ change }: { change: Change }) {
  return (
    <li>
      {change.to ? (
        <Link to={change.to} className="inline-flex items-center gap-1 font-medium hover:underline">
          {change.title} <ArrowRight className="size-3.5 text-muted-foreground" />
        </Link>
      ) : (
        <p className="font-medium">{change.title}</p>
      )}
      <p className="leading-relaxed text-muted-foreground">{change.text}</p>
    </li>
  )
}
