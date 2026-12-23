import { FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { type Question, SKIP } from '@/lib/dispatch'

/** Ficheros que no se sabe de dónde son: un selector por fichero. Cerrarlo es no cargarlos. */
export function DispatchDialog({ questions, onAnswer }: { questions: Question[]; onAnswer: (values: string[]) => void }) {
  const [values, setValues] = useState<string[]>(() => questions.map(() => ''))
  const many = questions.length > 1

  return (
    <Dialog open onOpenChange={(open) => !open && onAnswer(questions.map(() => SKIP))}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{many ? '¿De dónde son estos ficheros?' : '¿De dónde es este fichero?'}</DialogTitle>
          <DialogDescription>
            Ni el contenido ni el nombre lo aclaran. Si el nombre lleva la plataforma (p. ej. «Carrefour 22-12»), no hace falta elegirla.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] divide-y overflow-auto">
          {questions.map((q, i) => (
            <div key={i} className="flex items-center gap-3 py-3 max-sm:flex-wrap">
              <FileSpreadsheet className="size-5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium" title={q.file.name}>
                  {q.file.name}
                </p>
                <p className="text-xs text-muted-foreground">{q.what}</p>
              </div>
              <Select items={q.options} value={values[i] || null} onValueChange={(v) => setValues((all) => all.map((x, j) => (j === i ? String(v) : x)))}>
                <SelectTrigger className="w-44 max-sm:w-full" aria-label={`Destino de ${q.file.name}`}>
                  <SelectValue placeholder="Elegir…" />
                </SelectTrigger>
                <SelectContent>
                  {q.options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onAnswer(questions.map(() => SKIP))}>
            {many ? 'No cargar ninguno' : 'No cargar'}
          </Button>
          <Button disabled={values.some((v) => !v)} onClick={() => onAnswer(values)}>
            Cargar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
