import { Upload } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'

/** Botón para elegir otros .xlsx sin zona de arrastre. */
/** Con `iconOnly`, solo el icono (el texto va de tooltip). */
export function FilePickerButton({
  label,
  onFiles,
  iconOnly = false,
}: {
  label: string
  onFiles: (files: File[]) => void
  iconOnly?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      {iconOnly ? (
        <Button variant="outline" size="icon" aria-label={label} title={label} onClick={() => input.current?.click()}>
          <Upload />
        </Button>
      ) : (
        <Button variant="outline" onClick={() => input.current?.click()}>
          <Upload /> {label}
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept=".xlsx,.xlsm"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
    </>
  )
}
