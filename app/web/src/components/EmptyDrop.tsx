import { FileSpreadsheet } from 'lucide-react'
import { FilePickerButton } from '@/components/FilePicker'

/** Estado vacío de una pestaña: los ficheros se sueltan en cualquier parte del contenido o se eligen con el botón. */
export function EmptyDrop({ label, onFiles }: { label: string; onFiles: (files: File[]) => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl bg-muted/20 px-6 py-16 text-center text-sm text-muted-foreground">
      <FileSpreadsheet className="size-8" />
      <p>
        Arrastra {label} (<strong>.xlsx</strong>, uno o varios) a cualquier parte de esta pantalla.
      </p>
      <FilePickerButton label="Elegir ficheros" onFiles={onFiles} />
    </div>
  )
}
