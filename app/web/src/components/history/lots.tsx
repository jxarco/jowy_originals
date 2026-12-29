import { TriangleAlert } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { channelLabel } from '@/lib/dashboard'
import { fmtDateTime, type ImportRow, KIND_LABEL } from '@/lib/imports'

// Piezas comunes de las dos listas de lotes (activos y deshechos) y de sus diálogos

export const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e))
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
export const lotName = (i: ImportRow) => `${channelLabel(i.channel)} · ${KIND_LABEL[i.kind] ?? i.kind} · ${fmtDateTime(i.createdAt)}`

/** Casilla de la cabecera: marca o desmarca todos los lotes cargados en la lista. */
export function SelectAll({ rows, selected, onChange }: { rows: ImportRow[]; selected: ImportRow[]; onChange: (ids: Set<number>) => void }) {
  const all = rows.length > 0 && selected.length === rows.length
  return (
    <Checkbox
      aria-label="Seleccionar todos"
      checked={all}
      indeterminate={selected.length > 0 && !all}
      onCheckedChange={(v) => onChange(new Set(v ? rows.map((r) => r.id) : []))}
    />
  )
}

export function SelectLot({ row, selected, onChange }: { row: ImportRow; selected: ReadonlySet<number>; onChange: (ids: Set<number>) => void }) {
  return (
    <Checkbox
      aria-label={`Seleccionar ${lotName(row)}`}
      checked={selected.has(row.id)}
      onCheckedChange={(v) => {
        const next = new Set(selected)
        if (v) next.add(row.id)
        else next.delete(row.id)
        onChange(next)
      }}
    />
  )
}

/** Los lotes de un diálogo, para revisarlos antes de confirmar. */
export function LotList({ rows }: { rows: ImportRow[] }) {
  return (
    <ul className="max-h-48 min-w-0 space-y-1 overflow-y-auto rounded-md border px-3 py-2 text-sm">
      {rows.map((r) => (
        <li key={r.id} className="min-w-0">
          <span className="block truncate" title={r.fileName ?? undefined}>
            {lotName(r)}
            <span className="text-muted-foreground">
              {r.fileName ? ` · ${r.fileName}` : ''} · {r.createdBy}
            </span>
          </span>
        </li>
      ))}
    </ul>
  )
}

export function BlockedNote({ blockedBy, many = false, onShowLot }: { blockedBy: ImportRow[]; many?: boolean; onShowLot?: (id: number) => void }) {
  return (
    <div className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div>
        <p>Lotes posteriores han tocado estas líneas. Para deshacer {many ? 'los seleccionados' : 'este'}, antes hay que deshacer:</p>
        <ul className="mt-1 max-h-40 list-disc overflow-y-auto pl-5">
          {blockedBy.map((b) => (
            <li key={b.id}>
              {onShowLot ? (
                <button type="button" className="underline underline-offset-2" onClick={() => onShowLot(b.id)}>
                  {lotName(b)}
                </button>
              ) : (
                lotName(b)
              )}{' '}
              <span className="text-muted-foreground">({b.createdBy})</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
