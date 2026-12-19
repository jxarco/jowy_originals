import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

/** Select de opciones de texto. */
export function Choice({
  value,
  options,
  onChange,
  className,
  label,
}: {
  value: string
  options: readonly { value: string; label: string }[]
  onChange: (v: string) => void
  className?: string
  label?: string
}) {
  return (
    <Select items={options} value={value} onValueChange={(v) => v && onChange(String(v))}>
      <SelectTrigger className={className} aria-label={label} title={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Vista previa del mensaje HTML aislada en un iframe (el nº de envío viene del xlsx: no se mete en la página). */
export function MessagePreview({ html }: { html: string }) {
  return (
    <iframe
      title="Vista previa del mensaje"
      sandbox=""
      srcDoc={`<!doctype html><meta charset="utf-8"><body style="font-family:Helvetica,Arial,sans-serif;font-size:14px;margin:12px;color:#222;background:#fff">${html}</body>`}
      className="h-64 w-full rounded-md border bg-white"
    />
  )
}
