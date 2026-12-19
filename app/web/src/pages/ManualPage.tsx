import { BookOpen, ChevronLeft, ChevronRight, Construction, ImageIcon, ListTree, PencilLine, X } from 'lucide-react'
import { Fragment, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { SidePanelContent } from '@/lib/side-panel'
import { cn } from '@/lib/utils'
import { type Block, chapterAnchor, findGuide, GUIDE_GROUPS, type Guide, guidePath, MANUAL_STOPS } from '@/manual'

// Manual de uso: una página por guía (/manual/:guia, capítulos con ancla #capitulo-N). El texto está en src/manual/guides.
// Índice en el panel derecho (ancho fijo, abierto/cerrado propio y recordado) y Anterior / Siguiente arriba, de capítulo
// en capítulo y de una guía a la siguiente.

const INDEX_KEY = 'jowy.manualIndex'
const INDEX_WIDTH = 280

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
  const guide = findGuide(id ?? 'general')
  if (!guide) return <Navigate to="/manual" replace />
  return <GuideView guide={guide} />
}

function GuideView({ guide }: { guide: Guide }) {
  const navigate = useNavigate()
  const { hash } = useLocation()
  const article = useRef<HTMLElement>(null)
  const fromHash = () => Math.max(0, guide.chapters.findIndex((_, n) => `#${chapterAnchor(n)}` === hash))
  const [active, setActive] = useState(fromHash)
  // Otra guía: el capítulo marcado sale del ancla (al pintar, no en un efecto)
  const [shown, setShown] = useState(guide.id)
  if (shown !== guide.id) {
    setShown(guide.id)
    setActive(fromHash())
  }
  // Tras pulsar un capítulo, el scroll suave no cambia el marcado (si no, pasaría por los de en medio)
  const pinnedUntil = useRef(0)
  const [indexOpen, setIndexOpen] = useState(() => localStorage.getItem(INDEX_KEY) !== '0')
  const toggleIndex = () => {
    localStorage.setItem(INDEX_KEY, indexOpen ? '0' : '1')
    setIndexOpen(!indexOpen)
  }

  const scroller = () => article.current?.closest('main') ?? null
  const chapterEl = (i: number) => document.getElementById(chapterAnchor(i))

  // Al cambiar de guía: al capítulo del ancla, o arriba del todo
  useEffect(() => {
    const i = fromHash()
    pinnedUntil.current = Date.now() + 300
    if (i > 0) chapterEl(i)?.scrollIntoView({ block: 'start' })
    else scroller()?.scrollTo({ top: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al cambiar de guía; los clics dentro de la guía hacen scroll ellos
  }, [guide.id])

  // Capítulo que se está leyendo: el último cuyo título ya ha pasado por arriba (o el último, al llegar al final)
  useEffect(() => {
    const main = scroller()
    if (!main) return
    const onScroll = () => {
      if (Date.now() < pinnedUntil.current) return
      const top = main.getBoundingClientRect().top + 96
      let i = 0
      guide.chapters.forEach((_, n) => {
        const el = chapterEl(n)
        if (el && el.getBoundingClientRect().top <= top) i = n
      })
      if (main.scrollTop > 0 && main.scrollTop + main.clientHeight >= main.scrollHeight - 2) i = guide.chapters.length - 1
      setActive(i)
    }
    main.addEventListener('scroll', onScroll, { passive: true })
    return () => main.removeEventListener('scroll', onScroll)
  }, [guide])

  const goTo = useCallback(
    (target: Guide, chapter: number) => {
      const anchor = `#${chapterAnchor(chapter)}`
      if (target.id !== guide.id) {
        navigate(`${guidePath(target)}${chapter > 0 ? anchor : ''}`)
        return
      }
      pinnedUntil.current = Date.now() + 900
      setActive(chapter)
      navigate({ hash: chapter > 0 ? anchor : '' }, { replace: true })
      if (chapter === 0) scroller()?.scrollTo({ top: 0, behavior: 'smooth' })
      else chapterEl(chapter)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    },
    [guide.id, navigate],
  )

  const here = MANUAL_STOPS.findIndex((s) => s.guide.id === guide.id && s.chapter === active)
  const prev = MANUAL_STOPS[here - 1]
  const next = MANUAL_STOPS[here + 1]
  const group = GUIDE_GROUPS.find((g) => g.guides.some((x) => x.id === guide.id))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Manual"
        icon={BookOpen}
        meta={<p className="text-muted-foreground">Cómo hacer el trabajo de cada día con la aplicación, paso a paso.</p>}
        right={
          <div className="flex items-center justify-end gap-2">
            <StopButton dir="prev" stop={prev} current={guide} onGo={goTo} />
            <StopButton dir="next" stop={next} current={guide} onGo={goTo} />
            <Button
              variant={indexOpen ? 'secondary' : 'outline'}
              size="icon"
              aria-label="Índice"
              aria-pressed={indexOpen}
              title={indexOpen ? 'Ocultar el índice' : 'Ver el índice'}
              onClick={toggleIndex}
            >
              <ListTree />
            </Button>
          </div>
        }
      />

      <article ref={article} className="mx-auto max-w-4xl space-y-8">
        <div className="space-y-1">
          {group && <p className="text-sm text-muted-foreground">{group.label}</p>}
          <h2 className="text-2xl font-semibold tracking-tight">{guide.title}</h2>
        </div>
        {guide.draft && (
          <div className="flex items-center gap-2 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
            <Construction className="size-4 shrink-0" />
            En construcción: esta guía todavía no tiene texto. El sitio queda reservado.
          </div>
        )}
        {guide.chapters.map((ch, i) => (
          <section key={ch.title} id={chapterAnchor(i)} className="scroll-mt-6 space-y-3">
            {/* Si el capítulo se llama como la guía (guías de un solo capítulo), el título ya está arriba */}
            {ch.title !== guide.title && <h3 className="text-xl font-semibold tracking-tight">{ch.title}</h3>}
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

      <SidePanelContent open={indexOpen} width={INDEX_WIDTH}>
        <ManualIndex guide={guide} active={active} onGo={goTo} onClose={toggleIndex} />
      </SidePanelContent>
    </div>
  )
}

/** Anterior / Siguiente: con sitio, dice a qué capítulo va (y de qué guía, si cambia). */
function StopButton({
  dir,
  stop,
  current,
  onGo,
}: {
  dir: 'prev' | 'next'
  stop: (typeof MANUAL_STOPS)[number] | undefined
  current: Guide
  onGo: (guide: Guide, chapter: number) => void
}) {
  const word = dir === 'prev' ? 'Anterior' : 'Siguiente'
  const name = stop ? stop.guide.chapters[stop.chapter].title : ''
  const other = stop && stop.guide.id !== current.id
  const full = stop ? `${word}: ${other ? `${stop.guide.label} · ` : ''}${name}` : `${word}: no hay más`
  return (
    <Button variant="outline" disabled={!stop} title={full} aria-label={full} onClick={() => stop && onGo(stop.guide, stop.chapter)}>
      {dir === 'prev' && <ChevronLeft />}
      <span className="hidden max-w-48 flex-col items-start text-left leading-tight @4xl:flex">
        <span className="text-[0.7rem] text-muted-foreground">{other ? stop.guide.label : word}</span>
        <span className="max-w-full truncate">{stop ? name : 'No hay más'}</span>
      </span>
      <span className="@4xl:hidden">{word}</span>
      {dir === 'next' && <ChevronRight />}
    </Button>
  )
}

/** Índice: grupos → guías → capítulos (los de la guía abierta, desplegados; las demás se despliegan con la flecha). */
function ManualIndex({
  guide,
  active,
  onGo,
  onClose,
}: {
  guide: Guide
  active: number
  onGo: (guide: Guide, chapter: number) => void
  onClose: () => void
}) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([guide.id]))
  // La guía que se abre se despliega sola (las que ya estaban desplegadas siguen así)
  const [seen, setSeen] = useState(guide.id)
  if (seen !== guide.id) {
    setSeen(guide.id)
    setExpanded((e) => new Set(e).add(guide.id))
  }
  const toggle = (id: string) =>
    setExpanded((e) => {
      const n = new Set(e)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <ListTree className="size-4 text-muted-foreground" />
        <p className="text-sm font-medium">Índice</p>
        <Button variant="ghost" size="icon" className="ml-auto size-7" aria-label="Cerrar" title="Cerrar" onClick={onClose}>
          <X />
        </Button>
      </div>
      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3" aria-label="Índice del manual">
        {GUIDE_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="px-1 pb-1 text-xs font-medium text-muted-foreground">{group.label}</p>
            {group.guides.map((g) => {
              const open = expanded.has(g.id)
              const current = g.id === guide.id
              return (
                <div key={g.id}>
                  <div className="flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0 text-muted-foreground"
                      aria-label={open ? `Plegar ${g.label}` : `Desplegar ${g.label}`}
                      aria-expanded={open}
                      onClick={() => toggle(g.id)}
                    >
                      <ChevronRight className={cn('transition-transform', open && 'rotate-90')} />
                    </Button>
                    <button
                      type="button"
                      onClick={() => onGo(g, 0)}
                      className={cn(
                        'flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-sm hover:bg-muted/50',
                        current && 'font-medium',
                      )}
                    >
                      <span className="truncate">{g.label}</span>
                      {g.draft && <Construction className="size-3.5 shrink-0 text-muted-foreground" aria-label="En construcción" />}
                    </button>
                  </div>
                  {open && (
                    <ul className="ml-3 border-l py-0.5 pl-2">
                      {g.chapters.map((ch, i) => {
                        const on = current && i === active
                        return (
                          <li key={ch.title}>
                            <button
                              type="button"
                              onClick={() => onGo(g, i)}
                              aria-current={on ? 'location' : undefined}
                              className={cn(
                                'w-full rounded-md px-2 py-1 text-left text-sm text-muted-foreground hover:bg-muted/50 hover:text-foreground',
                                on && 'bg-muted font-medium text-foreground',
                              )}
                            >
                              {ch.title}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
        ))}
      </nav>
    </>
  )
}
