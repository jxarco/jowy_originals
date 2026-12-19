import type { MessageRecord } from '@jowy/shared'
import { Check, CircleOff, Coins, Copy, Info, MessageSquare, Pencil, Plus, Search, X } from 'lucide-react'
import { type ComponentType, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { MessageForm } from '@/components/data/MessageForm'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Skeleton } from '@/components/ui/skeleton'
import { useDraft } from '@/lib/draft'
import { copyToClipboard } from '@/lib/files'
import { useMasterData } from '@/lib/master-data'
import { findTool } from '@/lib/tools'
import { cn } from '@/lib/utils'

// Respuestas rápidas (antes Mensajes AC): respuestas tipo de atención al cliente (hoja MENSAJES de products.xlsx). A la izquierda, buscador,
// filtro por tipo y lista; a la derecha, el mensaje entero listo para copiar. Se ven con los cambios sin guardar
// (como el catálogo) y se pueden editar ahí mismo: va al borrador, igual que en Ajustes → Datos → Mensajes.

interface TypeStyle {
  label: string
  icon: ComponentType<{ className?: string }>
  className: string
  /** Color del icono en la lista. */
  text: string
}

// Los cuatro tipos de la app actual (mismos iconos); otro tipo sale con su nombre y en gris
const TYPES: Record<string, TypeStyle> = {
  info: { label: 'Información', icon: Info, className: 'border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300', text: 'text-blue-600 dark:text-blue-400' },
  failed: { label: 'Fallido', icon: X, className: 'border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300', text: 'text-red-600 dark:text-red-400' },
  refund: { label: 'Reembolso', icon: Coins, className: 'border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300', text: 'text-fuchsia-600 dark:text-fuchsia-400' },
  out_of_stock: { label: 'Sin stock', icon: CircleOff, className: 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300', text: 'text-orange-600 dark:text-orange-400' },
}

const typeOf = (m: MessageRecord) => m.type ?? 'info'
const styleOf = (type: string): TypeStyle => TYPES[type] ?? { label: type, icon: MessageSquare, className: 'text-muted-foreground', text: 'text-muted-foreground' }

/** Minúsculas y sin acentos, para buscar. */
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function TypeBadge({ type }: { type: string }) {
  const s = styleOf(type)
  return (
    <Badge variant="outline" className={s.className}>
      <s.icon />
      {s.label}
    </Badge>
  )
}

async function copyMessage(m: MessageRecord): Promise<boolean> {
  try {
    await copyToClipboard(m.message)
    toast.success(`"${m.title}" copiado al portapapeles.`)
    return true
  } catch {
    toast.error('No se pudo copiar.')
    return false
  }
}

export function AcMessagesPage() {
  const data = useMasterData()
  const draft = useDraft()
  const tool = findTool('/otros/respuestas')
  const messages = useMemo(() => draft.next?.messages ?? [], [draft.next])
  const [query, setQuery] = useState('')
  const [type, setType] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [edit, setEdit] = useState<{ message: MessageRecord | null } | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const types = useMemo(() => {
    const count = new Map<string, number>()
    for (const m of messages) count.set(typeOf(m), (count.get(typeOf(m)) ?? 0) + 1)
    return [...count].sort(([a], [b]) => styleOf(a).label.localeCompare(styleOf(b).label, 'es'))
  }, [messages])

  // Busca en el título y en el texto
  const shown = useMemo(() => {
    const q = norm(query.trim())
    return messages.filter((m) => (!type || typeOf(m) === type) && (!q || norm(`${m.title}\n${m.message}`).includes(q)))
  }, [messages, query, type])

  // El elegido, o el primero de la lista si el elegido no se ve (filtro, búsqueda o se ha quitado)
  const current = shown.find((m) => m.title === selected) ?? shown[0] ?? null
  const pending = (title: string) => draft.overrides.messages?.[title] !== undefined

  const copy = (m: MessageRecord) =>
    void copyMessage(m).then((ok) => {
      if (!ok) return
      setCopied(m.title)
      setTimeout(() => setCopied((c) => (c === m.title ? null : c)), 1500)
    })

  // Flechas: cambiar de mensaje; Intro: copiar (desde el buscador o la lista)
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!current) return
    const i = shown.indexOf(current)
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const next = shown[Math.min(shown.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))]!
      setSelected(next.title)
      listRef.current?.querySelector(`[data-title="${CSS.escape(next.title)}"]`)?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      copy(current)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Respuestas rápidas"
        icon={tool?.icon}
        meta={
          <p className="text-muted-foreground">
            Lo que más se repite en atención al cliente, listo para pegar{data.status === 'ready' && ` · ${messages.length} respuestas`}.
          </p>
        }
        right={
          <Button variant="outline" onClick={() => setEdit({ message: null })} disabled={!draft.next}>
            <Plus /> Nueva respuesta
          </Button>
        }
      />

      {data.status === 'error' ? (
        <p className="text-destructive">{data.error}</p>
      ) : !draft.next ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="@container">
          <div className="grid gap-6 @3xl:grid-cols-[22rem_1fr]">
            {/* Lista */}
            <div className="min-w-0 space-y-3" onKeyDown={onKeyDown}>
              <InputGroup>
                <InputGroupAddon>
                  <Search />
                </InputGroupAddon>
                <InputGroupInput
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar en títulos y textos…"
                  aria-label="Buscar respuestas"
                />
                {query && (
                  <InputGroupAddon align="inline-end">
                    <Button variant="ghost" size="icon-xs" aria-label="Borrar búsqueda" onClick={() => setQuery('')}>
                      <X />
                    </Button>
                  </InputGroupAddon>
                )}
              </InputGroup>

              {types.length > 1 && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo">
                  <FilterChip on={type === null} onClick={() => setType(null)}>
                    Todos <span className="text-muted-foreground">{messages.length}</span>
                  </FilterChip>
                  {types.map(([t, n]) => {
                    const s = styleOf(t)
                    return (
                      <FilterChip key={t} on={type === t} onClick={() => setType(type === t ? null : t)}>
                        <s.icon className="size-3.5" />
                        {s.label} <span className="text-muted-foreground">{n}</span>
                      </FilterChip>
                    )
                  })}
                </div>
              )}

              <div ref={listRef} className="space-y-1.5" role="listbox" aria-label="Respuestas">
                {shown.length === 0 && (
                  <p className="rounded-lg border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">Ninguna respuesta coincide.</p>
                )}
                {shown.map((m) => {
                  const on = m === current
                  const s = styleOf(typeOf(m))
                  return (
                    <div
                      key={m.title}
                      data-title={m.title}
                      role="option"
                      aria-selected={on}
                      tabIndex={on ? 0 : -1}
                      onClick={() => setSelected(m.title)}
                      onDoubleClick={() => copy(m)}
                      className={cn(
                        'group relative cursor-pointer rounded-lg border px-3 py-2.5 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring',
                        on && 'border-primary/50 bg-muted/60 hover:bg-muted/60',
                      )}
                    >
                      <div className="flex items-center gap-2 pr-7">
                        <s.icon className={cn('size-3.5 shrink-0', s.text)} />
                        <p className="min-w-0 truncate text-sm font-medium">{m.title}</p>
                        {pending(m.title) && <span className="shrink-0 text-xs text-amber-600 dark:text-amber-400">sin guardar</span>}
                      </div>
                      <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{m.message}</p>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        aria-label={`Copiar ${m.title}`}
                        title="Copiar"
                        onClick={(e) => {
                          e.stopPropagation()
                          copy(m)
                        }}
                      >
                        {copied === m.title ? <Check /> : <Copy />}
                      </Button>
                    </div>
                  )
                })}
              </div>
              <p className="text-xs text-muted-foreground">↑ ↓ para moverte · Intro o doble clic para copiar</p>
            </div>

            {/* Mensaje elegido */}
            {current ? (
              <Card className="min-w-0 self-start @3xl:sticky @3xl:top-0">
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <TypeBadge type={typeOf(current)} />
                        {pending(current.title) && (
                          <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400">
                            Sin guardar
                          </Badge>
                        )}
                      </div>
                      <h2 className="text-xl font-semibold tracking-tight break-words">{current.title}</h2>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" onClick={() => setEdit({ message: current })}>
                        <Pencil /> Editar
                      </Button>
                      <Button onClick={() => copy(current)}>
                        {copied === current.title ? <Check /> : <Copy />}
                        {copied === current.title ? 'Copiado' : 'Copiar'}
                      </Button>
                    </div>
                  </div>

                  {/* El texto tal cual se pegará: saltos de línea y emojis incluidos */}
                  <div className="rounded-xl rounded-tl-sm bg-muted/60 px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap break-words select-text">
                    {current.message}
                  </div>

                  {current.image && (
                    <img src={current.image} alt={`Imagen de ${current.title}`} className="max-h-48 rounded-lg border object-contain" />
                  )}

                  <p className="text-xs text-muted-foreground">
                    {current.message.length.toLocaleString('es-ES')} caracteres · {current.message.split('\n').length} líneas
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <MessageSquare />
                  </EmptyMedia>
                  <EmptyTitle>Sin respuestas</EmptyTitle>
                  <EmptyDescription>{messages.length ? 'Cambia la búsqueda o el filtro.' : 'Añade la primera con "Nueva respuesta".'}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </div>
      )}

      <MessageForm open={!!edit} onOpenChange={(o) => !o && setEdit(null)} message={edit?.message ?? null} />
    </div>
  )
}

function FilterChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button variant={on ? 'secondary' : 'outline'} size="sm" aria-pressed={on} onClick={onClick} className={cn('h-7 gap-1.5 px-2.5', on && 'border-transparent')}>
      {children}
    </Button>
  )
}
