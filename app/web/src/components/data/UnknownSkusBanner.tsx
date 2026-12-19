import { CircleHelp, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useDraft } from '@/lib/draft'
import { SkuMapForm } from './SkuMapForm'

/**
 * SKUs de un export que no están en el catálogo ni en el mapa. No bloquea nada (como hoy, salen con su SKU tal cual),
 * pero se pueden añadir al mapa ahí mismo, sin pedírselo a nadie.
 */
export function UnknownSkusBanner({ skus, max = 8 }: { skus: string[]; max?: number }) {
  const draft = useDraft()
  const [adding, setAdding] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  if (!skus.length) return null
  const inDraft = (s: string) => draft.overrides.skuMap?.[s] != null
  const shown = all ? skus : skus.slice(0, max)
  return (
    <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
      <CircleHelp className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="min-w-0 flex-1 space-y-2">
        <p>
          <span className="font-medium">
            {skus.length === 1 ? '1 SKU no está' : `${skus.length} SKUs no están`} en el catálogo ni en el mapa de SKUs.
          </span>{' '}
          <span className="text-muted-foreground">Salen tal cual en el stock y las etiquetas. Si es un SKU de plataforma, añádelo al mapa.</span>
        </p>
        <div className="flex flex-wrap gap-1.5">
          {shown.map((s) =>
            inDraft(s) ? (
              <span key={s} className="rounded-md border px-2 py-1 font-mono text-xs text-muted-foreground" title="Añadido al borrador: falta guardar">
                {s} ✓
              </span>
            ) : (
              <Button key={s} variant="outline" size="sm" className="h-7 font-mono text-xs" onClick={() => setAdding(s)}>
                <Plus /> {s}
              </Button>
            ),
          )}
          {skus.length > max && (
            <Button variant="link" size="sm" className="h-7" onClick={() => setAll((a) => !a)}>
              {all ? 'Ver menos' : `y ${skus.length - max} más`}
            </Button>
          )}
        </div>
      </div>
      <SkuMapForm open={adding !== null} onOpenChange={(o) => !o && setAdding(null)} entry={null} initial={{ platformSku: adding ?? '' }} />
    </div>
  )
}
