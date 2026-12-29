import { isEmail, type MissingField } from '@jowy/shared'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

// "❌ Solucionar errores" al exportar etiquetas: el email que falta se escribe (o se pone el de Datos), una vez por pedido;
// para los demás datos se elige otra columna de la que copiarlo.

export type MissingFix = { rowIndex: number; column: string } & (
  | { /** Columna de la que copiar el valor. */ from: string }
  | { /** Valor escrito. */ value: string }
)

interface EmailEntry {
  text: string
  useDefault: boolean
}

const NO_EMAIL: EmailEntry = { text: '', useDefault: false }
const keyOf = (m: MissingField) => `${m.rowIndex}|${m.column}`

export function LabelsMissingDialog({
  missing,
  columns,
  emailColumn,
  defaultEmail,
  onIgnore,
  onExport,
  onClose,
}: {
  missing: MissingField[]
  columns: string[]
  emailColumn?: string
  /** Email por defecto de Ajustes → Datos. */
  defaultEmail: string
  onIgnore: () => void
  onExport: (fixes: MissingFix[]) => void
  onClose: () => void
}) {
  // Lo que falta al abrir: si tras aplicar sigue faltando algo, lo ya puesto no se pierde ni cambia de pedido
  const [all] = useState(missing)
  const [copies, setCopies] = useState<Record<string, string>>({})
  const [emails, setEmails] = useState<Record<string, EmailEntry>>({})

  const emailFields = all.filter((m) => m.column === emailColumn)
  const others = all.filter((m) => m.column !== emailColumn)
  const orders = [...new Set(emailFields.map((m) => String(m.order)))]
  const entryOf = (order: string) => emails[order] ?? NO_EMAIL
  const emailOf = (order: string) => (entryOf(order).useDefault ? defaultEmail : entryOf(order).text.trim())
  const setEmail = (order: string, change: Partial<EmailEntry>) =>
    setEmails((prev) => ({ ...prev, [order]: { ...(prev[order] ?? NO_EMAIL), ...change } }))

  const complete = orders.every((o) => isEmail(emailOf(o))) && others.every((m) => copies[keyOf(m)])
  // Solo vuelven a faltar datos si la columna elegida también está vacía en ese pedido
  const stillMissing = new Set(missing === all ? [] : missing.map(keyOf))

  const apply = () =>
    onExport([
      ...emailFields.map((m) => ({ rowIndex: m.rowIndex, column: m.column, value: emailOf(String(m.order)) })),
      ...others.map((m) => ({ rowIndex: m.rowIndex, column: m.column, from: copies[keyOf(m)]! })),
    ])

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Faltan datos para las etiquetas</DialogTitle>
          <DialogDescription>
            {orders.length > 0 && 'Escribe el email de cada pedido o usa el de por defecto. '}
            {others.length > 0 && 'Elige de qué columna copiar cada dato que falta. '}
            También puedes exportar dejándolos vacíos.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-3 overflow-auto p-1 pr-2">
          {orders.map((order) => {
            const { text, useDefault } = entryOf(order)
            return (
              <div key={order} className="space-y-1.5">
                <Label htmlFor={`email-${order}`} className="font-normal">
                  <span>
                    Falta el <strong>email</strong> ({order})
                  </span>
                </Label>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <Input
                    id={`email-${order}`}
                    type="email"
                    className="min-w-48 flex-1"
                    placeholder="Email del cliente"
                    disabled={useDefault}
                    aria-invalid={!useDefault && !!text.trim() && !isEmail(text.trim())}
                    value={useDefault ? defaultEmail : text}
                    onChange={(e) => setEmail(order, { text: e.target.value })}
                  />
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox checked={useDefault} onCheckedChange={(on) => setEmail(order, { useDefault: on })} />
                    Usar por defecto
                  </label>
                </div>
              </div>
            )
          })}
          {others.map((m) => (
            <div key={keyOf(m)} className="flex items-center justify-between gap-3">
              <Label className="font-normal">
                <span>
                  Falta <strong>{m.column}</strong> ({String(m.order)})
                  {stillMissing.has(keyOf(m)) && <span className="block text-xs text-destructive">Esa columna también está vacía.</span>}
                </span>
              </Label>
              <Select value={copies[keyOf(m)] ?? ''} onValueChange={(v) => setCopies((c) => ({ ...c, [keyOf(m)]: String(v) }))}>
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
          <Button disabled={!complete} onClick={apply}>
            Aplicar y exportar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
