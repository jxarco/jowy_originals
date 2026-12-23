import { type DatasetDiff, type DatasetOverrides, type EntityChange, tariffZoneLabel } from '@jowy/shared'
import { Undo2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { FIELD_LABEL, fmtValue } from './format'

// Diferencias entre dos versiones de los datos (o entre la actual y el borrador), agrupadas por tipo.

const KIND = {
  added: { label: 'Nuevo', className: 'border-[#008a17]/40 text-[#006c10] dark:text-[#53c556]' },
  removed: { label: 'Quitado', className: 'border-destructive/40 text-destructive' },
  changed: { label: 'Cambiado', className: '' },
} as const

function Entities<T>({
  title,
  area,
  changes,
  onDiscard,
}: {
  title: string
  area: keyof DatasetOverrides
  changes: EntityChange<T>[]
  onDiscard?: (area: keyof DatasetOverrides, key?: string) => void
}) {
  if (!changes.length) return null
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">
        {title} <span className="text-muted-foreground">· {changes.length}</span>
      </h3>
      <ul className="divide-y rounded-lg border text-sm">
        {changes.map((c) => (
          <li key={c.key} className="flex items-start gap-2 px-3 py-2">
            <Badge variant="outline" className={cn('mt-0.5 shrink-0', KIND[c.kind].className)}>
              {KIND[c.kind].label}
            </Badge>
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{c.key}</div>
              {c.kind === 'changed' && (
                <ul className="text-xs text-muted-foreground">
                  {c.fields.map((f) => (
                    <li key={f.field}>
                      {FIELD_LABEL[f.field] ?? f.field}: <span className="line-through">{fmtValue(f.before)}</span> → <span className="text-foreground">{fmtValue(f.after)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {onDiscard && (
              <Button variant="ghost" size="icon-sm" title="Descartar este cambio" aria-label={`Descartar el cambio de ${c.key}`} onClick={() => onDiscard(area, c.key)}>
                <Undo2 />
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const pct = new Intl.NumberFormat('es-ES', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' })
const eur = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

export function TariffChanges({ diff, max = 12 }: { diff: DatasetDiff; max?: number }) {
  const byCarrier: Record<string, DatasetDiff['tariffs']> = {}
  for (const t of diff.tariffs) (byCarrier[t.carrier] ??= []).push(t)
  return (
    <>
      {Object.entries(byCarrier).map(([carrier, changes]) => (
        <div key={carrier} className="space-y-1">
          <div className="text-xs text-muted-foreground">
            {carrier}: {changes.length} precios cambian
          </div>
          <table className="w-full text-xs tabular-nums">
            <tbody>
              {changes.slice(0, max).map((t) => (
                <tr key={`${t.zone}-${t.bracket}`} className="border-t">
                  <td className="py-1">{tariffZoneLabel(t.carrier, Number(t.zone))}</td>
                  <td>{t.bracket === 'max' ? 'más' : `${t.bracket} kg`}</td>
                  <td className="text-right">{t.before === null ? '—' : eur.format(t.before)}</td>
                  <td className="text-right">→ {t.after === null ? '—' : eur.format(t.after)}</td>
                  <td className="text-right text-muted-foreground">{t.before && t.after !== null ? pct.format((t.after - t.before) / t.before) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {changes.length > max && <div className="text-xs text-muted-foreground">… y {changes.length - max} más</div>}
        </div>
      ))}
    </>
  )
}

export function DiffView({ diff, onDiscard }: { diff: DatasetDiff; onDiscard?: (area: keyof DatasetOverrides, key?: string) => void }) {
  return (
    <div className="space-y-5">
      <Entities title="Productos" area="products" changes={diff.products} onDiscard={onDiscard} />
      <Entities title="Mapa de SKUs" area="skuMap" changes={diff.skuMap} onDiscard={onDiscard} />
      <Entities title="Mensajes" area="messages" changes={diff.messages} onDiscard={onDiscard} />
      {diff.tariffs.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">Tarifas</h3>
            {onDiscard && (
              <Button variant="ghost" size="sm" onClick={() => onDiscard('tariffs')}>
                <Undo2 /> Descartar
              </Button>
            )}
          </div>
          <TariffChanges diff={diff} />
        </section>
      )}
      {diff.profile.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium">
              Perfil de empresa <span className="text-muted-foreground">· {diff.profile.length}</span>
            </h3>
            {onDiscard && (
              <Button variant="ghost" size="sm" onClick={() => onDiscard('profile')}>
                <Undo2 /> Descartar
              </Button>
            )}
          </div>
          <ul className="space-y-0.5 rounded-lg border px-3 py-2 text-xs">
            {diff.profile.map((f) => (
              <li key={f.field}>
                <span className="font-mono">{f.field}</span>: <span className="line-through">{fmtValue(f.before)}</span> → {fmtValue(f.after)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
