import { Database, Package, Search, Settings, Sparkles } from 'lucide-react'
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
import { productPath, transportPath } from '@/lib/products'
import { isPorted, TOOL_SECTIONS } from '@/lib/tools'
import type { MasterData } from '@jowy/shared'

// Buscador rápido (Ctrl+K / ⌘K): herramientas, plataformas y SKUs. Un SKU abre su ficha (Ctrl+Enter, la calculadora).

// Los valores de los SKUs llevan delante este prefijo para reconocerlos (cmdk usa el valor como texto de búsqueda)
const SKU_PREFIX = 'sku:'
const skuOfValue = (v: string) => (v.toLowerCase().startsWith(SKU_PREFIX) ? v.slice(SKU_PREFIX.length).split(' ')[0] : null)

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

export function CommandPalette() {
  const [open, setOpen] = useState(false)
  const [master, setMaster] = useState<MasterData | null>(null)
  // Elemento resaltado: con Ctrl+Enter un SKU va directo a la calculadora en vez de a su ficha
  const [highlighted, setHighlighted] = useState('')
  const [search, setSearch] = useState('')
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
    // La próxima vez se abre vacío
    setSearch('')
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
      {/* En móvil, arriba del todo: si no, el teclado tapa los últimos resultados */}
      <CommandDialog className="max-sm:top-4 sm:max-w-xl" open={open} onOpenChange={setOpen} title="Buscar" description="Herramientas, plataformas y productos">
        <Command
          value={highlighted}
          onValueChange={setHighlighted}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
            // cmdk puede pasar el valor a minúsculas: se busca el código real
            const v = skuOfValue(highlighted)?.toLowerCase()
            const sku = v && products.find((p) => p['CÓDIGO'].toLowerCase() === v)?.['CÓDIGO']
            if (!sku) return
            e.preventDefault()
            go(transportPath(sku))
          }}
        >
          <CommandInput placeholder="Herramienta, plataforma o SKU…" value={search} onValueChange={setSearch} />
          <CommandList>
            <CommandEmpty>Sin resultados.</CommandEmpty>
            {TOOL_SECTIONS.map((g) => {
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
              <CommandItem value="Datos maestros productos mapa tarifas mensajes perfil" onSelect={() => go('/ajustes/datos')}>
                <Database />
                Datos
              </CommandItem>
              <CommandItem value="Ajustes" onSelect={() => go('/ajustes')}>
                <Settings />
                Ajustes
              </CommandItem>
              <CommandItem value="Novedades versión cambios" onSelect={() => go('/novedades')}>
                <Sparkles />
                Novedades
              </CommandItem>
            </CommandGroup>
            {products.length > 0 && (
              <CommandGroup heading="Productos">
                {products.map((p) => (
                  <CommandItem
                    key={p['CÓDIGO']}
                    value={`${SKU_PREFIX}${p['CÓDIGO']} ${p['DESCRIPCIÓN'] ?? ''}`}
                    keywords={[p['CÓDIGO']]}
                    onSelect={() => go(productPath(p['CÓDIGO']))}
                  >
                    <Package />
                    <span className="font-medium whitespace-nowrap">{p['CÓDIGO']}</span>
                    <span className="truncate text-muted-foreground">{p['DESCRIPCIÓN']}</span>
                    <CommandShortcut className="max-sm:hidden">Ficha · {isMac ? '⌘' : 'Ctrl'}↵ transporte</CommandShortcut>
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
