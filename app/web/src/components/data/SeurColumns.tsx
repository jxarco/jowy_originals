import { type CompanyProfile, SEUR_ZONES, seurColumnsOf } from '@jowy/shared'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { setSeurColumn } from '@/lib/draft'

// Relación columna del PDF de SEUR → zona de seur.xlsx. Se guarda en el perfil (borrador), como el resto de datos.

const NONE = 'none'
const ZONE_ITEMS = [
  ...Array.from({ length: SEUR_ZONES }, (_, i) => ({ value: String(i + 1), label: `Zona ${i + 1}` })),
  { value: NONE, label: 'No se usa' },
]

export function ZoneSelect({ value, onChange }: { value: number | null | undefined; onChange: (zone: number | null) => void }) {
  return (
    <Select
      items={ZONE_ITEMS}
      value={value === undefined ? null : value === null ? NONE : String(value)}
      onValueChange={(v) => v && onChange(v === NONE ? null : Number(v))}
    >
      <SelectTrigger size="sm" className="w-32">
        <SelectValue placeholder="Elegir zona" />
      </SelectTrigger>
      <SelectContent>
        {ZONE_ITEMS.map((z) => (
          <SelectItem key={z.value} value={z.value}>
            {z.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Lista de columnas del PDF con su zona, editable. Plegada al empezar. */
export function SeurColumnsList({ profile }: { profile: CompanyProfile }) {
  const [open, setOpen] = useState(false)
  const columns = seurColumnsOf(profile)
  return (
    <div className="space-y-2">
      <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setOpen((o) => !o)}>
        {open ? 'Ocultar' : 'Ver'} las columnas del PDF y su zona ({columns.length})
      </Button>
      {open && (
        <ul className="space-y-1 text-sm">
          {columns.map((c) => (
            <li key={c.title} className="flex items-center justify-between gap-2">
              <span className="min-w-0 break-words">{c.title}</span>
              <ZoneSelect value={c.zone} onChange={(z) => setSeurColumn(profile, c.title, z)} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
