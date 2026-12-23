import { Upload } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { DispatchDialog } from '@/components/home/DispatchDialog'
import { PageHeader } from '@/components/PageHeader'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useFileDispatch } from '@/lib/dispatch'
import { useFileDrop } from '@/lib/drop'
import { recentTools } from '@/lib/prefs'
import { findTool, type Tool } from '@/lib/tools'

// Inicio: a la izquierda, las últimas herramientas abiertas; a la derecha, la carga única de ficheros. Se pueden
// soltar en cualquier parte de la pantalla: el recuadro solo lo indica (y al pulsarlo se eligen a mano).

export function HomePage() {
  const recents = recentTools.use().map(findTool).filter((t): t is Tool => !!t)
  const { dispatch, questions, answer } = useFileDispatch()
  const input = useRef<HTMLInputElement>(null)
  useFileDrop({ label: 'los ficheros: cada uno va a su sitio', onFiles: (f) => void dispatch(f) })

  return (
    <div className="@container space-y-6">
      <PageHeader title="Inicio" />
      <div className="grid gap-8 @3xl:grid-cols-2">
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">Recientes</h2>
          {recents.length ? (
            <div className="grid flex-1 gap-3 @md:grid-cols-2 @md:grid-rows-2">
              {recents.map((tool) => (
                <Link key={tool.path} to={tool.path}>
                  <Card className="h-full transition-colors hover:bg-accent">
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2">
                        <tool.icon className="size-4" />
                        {tool.title}
                      </CardTitle>
                      <CardDescription>{tool.description}</CardDescription>
                    </CardHeader>
                  </Card>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Aquí saldrán las últimas herramientas que abras.</p>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">Cargar ficheros</h2>
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="group flex min-h-72 flex-1 cursor-pointer flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed bg-muted/20 px-6 py-10 text-center transition-colors outline-none hover:border-primary/50 hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary transition-transform group-hover:-translate-y-0.5">
              <Upload className="size-6" />
            </span>
            <span className="space-y-1">
              <span className="block font-medium">Suelta aquí todos los ficheros del día</span>
              <span className="block max-w-sm text-sm text-muted-foreground">
                Pedidos, listados de envíos y etiquetas SEUR, todos a la vez. Cada uno se carga en su herramienta.
              </span>
            </span>
            <span className="text-xs text-muted-foreground">.xlsx · o pulsa para elegirlos</span>
          </button>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.xlsm"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) void dispatch(files)
            }}
          />
        </section>
      </div>
      {questions && <DispatchDialog key={questions.map((q) => q.what + q.file.name).join('|')} questions={questions} onAnswer={answer} />}
    </div>
  )
}
