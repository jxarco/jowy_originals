import { hasErrors, type Issue, type ProductRecord, validateProduct } from '@jowy/shared'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { draftProduct, draftRemoveProduct, useDraft } from '@/lib/draft'
import { FormField } from './form'
import { parseDecimal, showDecimal } from './format'

// Alta o cambio de un producto (hoja PRODUCTOS). Va al borrador: se guarda desde "Cambios sin guardar".

type Fields = Record<'sku' | 'description' | 'width' | 'thickness' | 'length' | 'weight' | 'unitsPerPackage', string> & { exclude: boolean }

const toFields = (p: ProductRecord | null, sku = ''): Fields => ({
  sku: p?.sku ?? sku,
  description: p?.description ?? '',
  width: showDecimal(p?.width),
  thickness: showDecimal(p?.thickness),
  length: showDecimal(p?.length),
  weight: showDecimal(p?.weight),
  unitsPerPackage: showDecimal(p?.unitsPerPackage ?? 1),
  exclude: p?.exclude ?? false,
})

const toRecord = (f: Fields): ProductRecord => ({
  sku: f.sku,
  description: f.description.trim() || null,
  width: parseDecimal(f.width),
  thickness: parseDecimal(f.thickness),
  length: parseDecimal(f.length),
  weight: parseDecimal(f.weight),
  unitsPerPackage: parseDecimal(f.unitsPerPackage),
  exclude: f.exclude,
})

export function ProductForm({
  open,
  onOpenChange,
  product,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** null = producto nuevo */
  product: ProductRecord | null
  onSaved?: (sku: string | null) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Se monta de nuevo cada vez que se abre: empieza con los datos del producto */}
        {open && <ProductFormBody product={product} onClose={() => onOpenChange(false)} onSaved={onSaved} />}
      </DialogContent>
    </Dialog>
  )
}

function ProductFormBody({ product, onClose, onSaved }: { product: ProductRecord | null; onClose: () => void; onSaved?: (sku: string | null) => void }) {
  const draft = useDraft()
  const [f, setF] = useState<Fields>(() => toFields(product))
  const set = (patch: Partial<Fields>) => setF((x) => ({ ...x, ...patch }))
  const record = toRecord(f)
  const taken = record.sku !== product?.sku && !!draft.next?.products.some((p) => p.sku === record.sku)
  const issues: Issue[] = [
    ...validateProduct(record),
    ...(taken ? [{ level: 'error' as const, area: 'products' as const, key: record.sku, field: 'sku', message: 'Ya hay un producto con ese SKU.' }] : []),
  ]

  const submit = () => {
    draftProduct(record, product?.sku)
    toast.success(`${record.sku}: cambio añadido. Guárdalo desde "Cambios sin guardar".`)
    onSaved?.(record.sku)
    onClose()
  }

  const remove = () => {
    if (!product) return
    draftRemoveProduct(product.sku)
    toast.success(`${product.sku}: se quitará al guardar.`)
    onSaved?.(null)
    onClose()
  }

  const dim = (key: 'width' | 'thickness' | 'length', label: string) => (
    <FormField label={label} issues={issues} field={key}>
      <Input inputMode="decimal" value={f[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </FormField>
  )

  return (
    <>
      <DialogHeader>
        <DialogTitle>{product ? `Editar ${product.sku}` : 'Nuevo producto'}</DialogTitle>
        <DialogDescription>Medidas en cm y peso en kg, por unidad (como en la hoja PRODUCTOS).</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="SKU" issues={issues} field="sku" className="sm:col-span-1" hint={product ? 'Cambiarlo crea el nuevo y quita el viejo.' : undefined}>
          <Input value={f.sku} onChange={(e) => set({ sku: e.target.value.toUpperCase() })} autoFocus={!product} />
        </FormField>
        <FormField label="Descripción" issues={issues} field="description" className="sm:col-span-2">
          <Input value={f.description} onChange={(e) => set({ description: e.target.value })} />
        </FormField>
        {dim('width', 'Ancho (cm)')}
        {dim('thickness', 'Grosor (cm)')}
        {dim('length', 'Largo (cm)')}
        <FormField label="Peso (kg)" issues={issues} field="weight">
          <Input inputMode="decimal" value={f.weight} onChange={(e) => set({ weight: e.target.value })} />
        </FormField>
        <FormField label="Uds./bulto" issues={issues} field="unitsPerPackage" hint="0,5 = una unidad va en 2 bultos">
          <Input inputMode="decimal" value={f.unitsPerPackage} onChange={(e) => set({ unitsPerPackage: e.target.value })} />
        </FormField>
        <FormField label="Excluir" hint="Marca de la hoja: ahora mismo ninguna herramienta la usa">
          <div className="flex h-9 items-center">
            <Switch checked={f.exclude} onCheckedChange={(v) => set({ exclude: v })} />
          </div>
        </FormField>
      </div>
      <DialogFooter className="gap-2">
        {product && (
          <Button variant="ghost" className="mr-auto text-destructive" onClick={remove}>
            <Trash2 /> Quitar producto
          </Button>
        )}
        <Button variant="outline" onClick={onClose}>
          Cancelar
        </Button>
        <Button disabled={hasErrors(issues)} onClick={submit}>
          {product ? 'Guardar cambio' : 'Añadir'}
        </Button>
      </DialogFooter>
    </>
  )
}
