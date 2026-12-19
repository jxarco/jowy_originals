import type { MissingField } from '@jowy/shared'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

// "❌ Solucionar errores" al exportar etiquetas: para cada dato que falta se puede elegir otra columna de la que copiarlo.

export interface MissingFix {
  rowIndex: number
  column: string
  /** Columna de la que copiar el valor. */
  from: string
}

export function LabelsMissingDialog({
  missing,
  columns,
  onIgnore,
  onExport,
  onClose,
}: {
  missing: MissingField[]
  columns: string[]
  onIgnore: () => void
  onExport: (fixes: MissingFix[]) => void
  onClose: () => void
}) {
  const [fixes, setFixes] = useState<Record<number, string>>({})

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Faltan datos para las etiquetas</DialogTitle>
          <DialogDescription>
            Elige de qué columna copiar cada dato que falta, o exporta igualmente dejándolos vacíos.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-3 overflow-auto pr-1">
          {missing.map((m, i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <Label className="font-normal">
                Falta <strong>{m.column}</strong> ({String(m.order)})
              </Label>
              <Select value={fixes[i] ?? ''} onValueChange={(v) => setFixes((f) => ({ ...f, [i]: String(v) }))}>
                <SelectTrigger className="w-56">
                  <SelectValue placeholder="Copiar de…" />
                </SelectTrigger>
                <SelectContent>
                  {columns.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onIgnore}>
            Exportar sin rellenar
          </Button>
          <Button
            onClick={() =>
              onExport(
                missing.flatMap((m, i) => (fixes[i] ? [{ rowIndex: m.rowIndex, column: m.column, from: fixes[i]! }] : [])),
              )
            }
          >
            Aplicar y exportar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
