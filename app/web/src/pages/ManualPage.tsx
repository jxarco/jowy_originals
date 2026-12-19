import { BookOpen, Construction, ImageIcon, PencilLine } from 'lucide-react'
import { Fragment, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { type Block, findGuide, GUIDES } from '@/manual'

// Manual de uso: una pestaña por guía (/manual/:guia). El texto está en src/manual/guides.

/** **negrita** y `código`; el resto, texto tal cual (nada de HTML). */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('**') ? (
          <strong key={i} className="font-semibold text-foreground">
            {p.slice(2, -2)}
          </strong>
        ) : p.startsWith('`') ? (
          <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">
            {p.slice(1, -1)}
          </code>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

function Blocks({ blocks }: { blocks: Block[] }): ReactNode {
  return blocks.map((b, i) => {
    switch (b.type) {
      case 'p':
        return (
          <p key={i} className="leading-relaxed text-muted-foreground">
            <Rich text={b.text} />
          </p>
        )
      case 'list':
        return (
          <ul key={i} className="ml-5 list-disc space-y-1 text-muted-foreground marker:text-muted-foreground/60">
            {b.items.map((it, j) => (
              <li key={j}>
                <Rich text={it} />
              </li>
            ))}
          </ul>
        )
      case 'action':
        return (
          <div key={i} className="space-y-2">
            <h4 className="flex items-center gap-2 font-medium">
              <span className="flex size-8 items-center justify-center rounded-md border">
                <b.icon className="size-4" />
              </span>
              {b.title}
            </h4>
            <div className="space-y-2 pl-10">
              <Blocks blocks={b.blocks} />
            </div>
          </div>
        )
      case 'shot':
        return (
          <div key={i} className="flex h-32 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-sm text-muted-foreground">
            <ImageIcon className="size-5" />
            Captura pendiente: {b.caption}
          </div>
        )
      case 'todo':
        return (
          <div key={i} className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            <PencilLine className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              <span className="font-medium">Por completar:</span> <Rich text={b.text} />
            </span>
          </div>
        )
    }
  })
}

export function ManualPage() {
  const { guide: id } = useParams()
  const navigate = useNavigate()
  const guide = findGuide(id ?? 'general')
  if (!guide) return <Navigate to="/manual" replace />

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manual"
        icon={BookOpen}
        meta={<p className="text-muted-foreground">Cómo hacer el trabajo de cada día con la aplicación, paso a paso.</p>}
        // Las pestañas, arriba a la derecha: una fila menos
        right={
          <Tabs value={guide.id} onValueChange={(v) => navigate(v === 'general' ? '/manual' : `/manual/${v}`)}>
            <TabsList className="h-auto max-w-lg flex-wrap justify-end @5xl:max-w-none">
              {GUIDES.map((g) => (
                <TabsTrigger key={g.id} value={g.id} className="flex-none">
                  {g.label}
                  {g.draft && <Construction className="size-3.5 text-muted-foreground" />}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        }
      />

      <article className="mx-auto max-w-4xl space-y-8">
        {guide.draft && (
          <div className="flex items-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
            <Construction className="size-4 shrink-0" />
            En construcción: esta guía todavía no tiene texto. El sitio queda reservado.
          </div>
        )}
        {guide.chapters.map((ch) => (
          <section key={ch.title} className="space-y-3">
            <h2 className="text-xl font-semibold tracking-tight">{ch.title}</h2>
            {ch.intro && <Blocks blocks={ch.intro} />}
            {ch.sections && (
              <Accordion multiple className="rounded-xl border">
                {ch.sections.map((s) => (
                  <AccordionItem key={s.title} value={s.title} className="px-4">
                    <AccordionTrigger className="text-base">{s.title}</AccordionTrigger>
                    <AccordionContent className="space-y-3">
                      <Blocks blocks={s.blocks} />
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            )}
          </section>
        ))}
      </article>
    </div>
  )
}
