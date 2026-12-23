import { Upload } from 'lucide-react'
import { useRef } from 'react'
import { Button } from '@/components/ui/button'

/** Botón para elegir otros .xlsx sin zona de arrastre. */
/** Con `iconOnly`, solo el icono (el texto va de tooltip). */
export function FilePickerButton({
  label,
  onFiles,
  iconOnly = false,
  accept = '.xlsx,.xlsm',
  multiple = true,
  disabled,
}: {
  label: string
  onFiles: (files: File[]) => void
  iconOnly?: boolean
  accept?: string
  multiple?: boolean
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      {iconOnly ? (
        <Button variant="outline" size="icon" disabled={disabled} aria-label={label} title={label} onClick={() => input.current?.click()}>
          <Upload />
        </Button>
      ) : (
        <Button variant="outline" disabled={disabled} onClick={() => input.current?.click()}>
          <Upload /> {label}
        </Button>
      )}
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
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
