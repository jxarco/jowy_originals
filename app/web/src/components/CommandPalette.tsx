import { Package, Search, Settings } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from '@/components/ui/command'
import { Command } from '@/components/ui/command'
import { loadMaster } from '@/lib/master'
import { isPorted, TOOL_GROUPS } from '@/lib/tools'
import type { MasterData } from '@jowy/shared'

// Buscador rápido (Ctrl+K / ⌘K): herramientas, plataformas y SKUs. Un SKU abre la calculadora de transporte con él.

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [master, setMaster] = useState<MasterData | null>(null)
  const navigate = useNavigate()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey) {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Los productos se cargan al abrirlo por primera vez (products.xlsx ya suele estar en caché)
  useEffect(() => {
    if (open && !master) loadMaster().then(setMaster, () => {})
  }, [open, master])

  const products = useMemo(() => (master ? Object.values(master.products) : []), [master])

  const go = (path: string) => {
    setOpen(false)
    navigate(path)
  }

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="w-56 justify-start gap-2 font-normal text-muted-foreground max-sm:w-auto"
        onClick={() => setOpen(true)}
      >
        <Search />
        <span className="max-sm:hidden">Buscar…</span>
        <kbd className="ml-auto rounded border bg-muted px-1.5 font-mono text-[10px] max-sm:hidden">{isMac ? '⌘' : 'Ctrl'} K</kbd>
      </Button>
      <CommandDialog className="sm:max-w-xl" open={open} onOpenChange={setOpen} title="Buscar" description="Herramientas, plataformas y productos">
        <Command>
          <CommandInput placeholder="Herramienta, plataforma o SKU…" />
          <CommandList>
            <CommandEmpty>Sin resultados.</CommandEmpty>
            {TOOL_GROUPS.map((g) => {
              const tools = g.tools.filter((t) => isPorted(t.path))
              if (!tools.length) return null
              return (
                <CommandGroup key={g.label} heading={g.label}>
                  {tools.map((t) => (
                    <CommandItem key={t.path} value={`${g.label} ${t.title}`} onSelect={() => go(t.path)}>
                      <t.icon className="size-4" />
                      {t.title}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )
            })}
            <CommandGroup heading="App">
              <CommandItem value="Ajustes" onSelect={() => go('/ajustes')}>
                <Settings />
                Ajustes
              </CommandItem>
            </CommandGroup>
            {products.length > 0 && (
              <CommandGroup heading="Productos (abre la calculadora)">
                {products.map((p) => (
                  <CommandItem
                    key={p['CÓDIGO']}
                    value={`${p['CÓDIGO']} ${p['DESCRIPCIÓN'] ?? ''}`}
                    onSelect={() => go(`/otros/transporte?sku=${encodeURIComponent(p['CÓDIGO'])}`)}
                  >
                    <Package />
                    <span className="font-medium whitespace-nowrap">{p['CÓDIGO']}</span>
                    <span className="truncate text-muted-foreground">{p['DESCRIPCIÓN']}</span>
                    <CommandShortcut>Transporte</CommandShortcut>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </CommandDialog>
    </>
  )
}
