import { hasErrors, type Issue, type SkuMapRecord, validateSkuMapEntry } from '@jowy/shared'
import { Plus, Trash2, X } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { draftRemoveSkuMap, draftSkuMap, useDraft } from '@/lib/draft'
import { FormField } from './form'
import { parseDecimal, showDecimal } from './format'

// SKU de plataforma → SKU(s) internos (hoja SKU MAP). Un solo SKU = cambio de nombre; varios = pack, con el reparto
// del precio entre ellos. Va al borrador.

interface Line {
  sku: string
  /** % del precio, como texto (solo en packs). */
  share: string
}

export function SkuMapForm({
  open,
  onOpenChange,
  entry,
  initial,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** null = nuevo */
  entry: SkuMapRecord | null
  /** Para uno nuevo: SKU de plataforma y/o interno ya puestos (p. ej. desde un export o desde la ficha). */
  initial?: { platformSku?: string; sku?: string }
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open && <SkuMapFormBody entry={entry} initial={initial} onClose={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function SkuMapFormBody({ entry, initial, onClose }: { entry: SkuMapRecord | null; initial?: { platformSku?: string; sku?: string }; onClose: () => void }) {
  const draft = useDraft()
  const listId = useId()
  const [platformSku, setPlatformSku] = useState(entry?.platformSku ?? initial?.platformSku ?? '')
  const [quantity, setQuantity] = useState(String(entry?.quantity ?? 1))
  const [lines, setLines] = useState<Line[]>(() =>
    entry?.skus.length
      ? entry.skus.map((sku, i) => ({ sku, share: entry.prices ? showDecimal(Math.round(entry.prices[i]! * 10000) / 100) : '' }))
      : [{ sku: initial?.sku ?? '', share: '' }],
  )
  const products = useMemo(() => draft.next?.products ?? [], [draft.next])
  const productSkus = useMemo(() => new Set(products.map((p) => p.sku)), [products])

  const isPack = lines.length > 1
  const anyShare = lines.some((l) => l.share.trim() !== '')
  const record: SkuMapRecord = {
    platformSku: platformSku.trim(),
    skus: lines.map((l) => l.sku.trim()).filter(Boolean),
    // Sin reparto escrito: a partes iguales (como deja la celda vacía la app actual)
    prices: isPack && anyShare ? lines.map((l) => parseDecimal(l.share) / 100) : null,
    quantity: Number(quantity),
  }
  const taken = record.platformSku !== entry?.platformSku && !!draft.next?.skuMap.some((r) => r.platformSku === record.platformSku)
  const issues: Issue[] = [
    ...validateSkuMapEntry(record, productSkus),
    ...(record.skus.length ? [] : [{ level: 'error' as const, area: 'skuMap' as const, key: record.platformSku, field: 'skus', message: 'Pon al menos un SKU interno.' }]),
    ...(taken ? [{ level: 'error' as const, area: 'skuMap' as const, key: record.platformSku, field: 'platformSku', message: 'Ese SKU de plataforma ya está en el mapa.' }] : []),
  ]

  const setLine = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))
  const equalSplit = () => setLines((ls) => ls.map((l) => ({ ...l, share: showDecimal(Math.round(10000 / ls.length) / 100) })))

  const submit = () => {
    draftSkuMap(record, entry?.platformSku)
    toast.success(`${record.platformSku}: cambio añadido. Guárdalo desde "Cambios sin guardar".`)
    onClose()
  }

  const remove = () => {
    if (!entry) return
    draftRemoveSkuMap(entry.platformSku)
    toast.success(`${entry.platformSku}: se quitará del mapa al guardar.`)
    onClose()
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{entry ? `Mapa de ${entry.platformSku}` : 'Añadir al mapa de SKUs'}</DialogTitle>
        <DialogDescription>El SKU que sale en el export de la plataforma y el producto (o productos, si es un pack) al que corresponde.</DialogDescription>
      </DialogHeader>
      <datalist id={listId}>
        {products.map((p) => (
          <option key={p.sku} value={p.sku}>
            {p.description ?? ''}
          </option>
        ))}
      </datalist>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
          <FormField label="SKU de plataforma" issues={issues} field="platformSku">
            <Input value={platformSku} onChange={(e) => setPlatformSku(e.target.value)} className="font-mono" autoFocus={!entry && !initial?.platformSku} />
          </FormField>
          <FormField label="Unidades" issues={issues} field="quantity" hint="Pack de 2 = 2">
            <Input inputMode="numeric" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
          </FormField>
        </div>

        <FormField label={isPack ? 'Productos del pack y parte del precio (%)' : 'Producto'} issues={issues} field={record.prices ? 'prices' : 'skus'}>
          <div className="space-y-2">
            {lines.map((l, i) => (
              <div key={i} className="flex gap-2">
                <Input list={listId} value={l.sku} placeholder="SKU interno" onChange={(e) => setLine(i, { sku: e.target.value.toUpperCase() })} autoFocus={!!initial?.platformSku && i === 0} />
                {isPack && <Input inputMode="decimal" className="w-24" value={l.share} placeholder="%" onChange={(e) => setLine(i, { share: e.target.value })} />}
                {isPack && (
                  <Button variant="ghost" size="icon" aria-label="Quitar del pack" onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}>
                    <X />
                  </Button>
                )}
              </div>
            ))}
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { sku: '', share: '' }])}>
                <Plus /> {isPack ? 'Otro producto' : 'Hacerlo pack'}
              </Button>
              {isPack && (
                <Button variant="ghost" size="sm" onClick={equalSplit}>
                  Repartir a partes iguales
                </Button>
              )}
            </div>
            {isPack && !anyShare && <p className="text-xs text-muted-foreground">Sin %: el precio se reparte a partes iguales.</p>}
          </div>
        </FormField>
        {/* Con reparto, el campo enseña los problemas del %; los de los SKUs van aquí */}
        {record.prices &&
          issues
            .filter((i) => i.field === 'skus')
            .map((i, n) => (
              <p key={n} className={i.level === 'error' ? 'text-xs text-destructive' : 'text-xs text-amber-600 dark:text-amber-400'}>
                {i.message}
              </p>
            ))}
      </div>
      <DialogFooter className="gap-2">
        {entry && (
          <Button variant="ghost" className="mr-auto text-destructive" onClick={remove}>
            <Trash2 /> Quitar del mapa
          </Button>
        )}
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button disabled={hasErrors(issues)} onClick={submit}>
          {entry ? 'Guardar cambio' : 'Añadir'}
        </Button>
      </DialogFooter>
    </>
  )
}
