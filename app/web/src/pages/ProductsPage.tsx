import { skuFamily, transportForItem } from '@jowy/shared'
import { Boxes } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '@/components/data-table/data-table'
import { FavStar } from '@/components/FavStar'
import { PageHeader } from '@/components/PageHeader'
import { HistoryDot } from '@/components/platform/HistoryDot'
import { Skeleton } from '@/components/ui/skeleton'
import { useDraftMaster } from '@/lib/draft'
import { useMaster } from '@/lib/master'
import { NewProductButton } from '@/components/data/NewProductButton'
import { productPath } from '@/lib/products'
import { useSkuPrefs } from '@/lib/sku-prefs'

// Catálogo: todos los productos de app/data/products.xlsx. Cada uno abre su ficha.

// La primera, sin título: la estrella de favorito. FAVORITO (oculta) queda para el filtro
const HEADER = ['', 'PRODUCTO', 'FAMILIA', 'MEDIDAS (cm)', 'PESO (kg)', 'UDS./BULTO', 'TRANSPORTE', 'FAVORITO']
const num = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

export function ProductsPage() {
  const state = useMaster()
  // Con los cambios sin guardar: lo que se edita se ve ya en el catálogo (marcado)
  const draft = useDraftMaster()
  const prefs = useSkuPrefs()

  const rows = useMemo(() => {
    const master = draft.master
    if (!master) return []
    return Object.values(master.products).map((p) => [
      prefs.favorites.includes(p['CÓDIGO']) ? 'Sí' : 'No',
      // SKU y descripción juntos: el buscador encuentra por cualquiera de los dos
      `${p['CÓDIGO']} · ${p['DESCRIPCIÓN'] ?? ''}`,
      skuFamily(p['CÓDIGO']),
      `${num.format(p.ANCHO * 100)} × ${num.format(p.GROSOR * 100)} × ${num.format(p.LARGO * 100)}`,
      num.format(p.PESO),
      num.format(p['UDS./BULTO']),
      // Con 1 unidad (las reglas de CBL dependen de las unidades)
      transportForItem(master, p['CÓDIGO'], 1),
      prefs.favorites.includes(p['CÓDIGO']) ? 'Sí' : 'No',
    ])
  }, [draft.master, prefs.favorites])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Productos"
        icon={Boxes}
        titleExtra={<HistoryDot sales />}
        meta={
          <p className="text-muted-foreground">
            Catálogo de productos{state.status === 'ready' && ` · ${rows.length} productos`}. Pulsa uno para ver su ficha.
          </p>
        }
        right={<NewProductButton />}
      />
      {state.status === 'loading' ? (
        <Skeleton className="h-96" />
      ) : state.status === 'error' ? (
        <p className="text-destructive">{state.error}</p>
      ) : (
        <DataTable
          header={HEADER}
          rows={rows}
          filter="PRODUCTO"
          facets={[{ column: 'FAMILIA' }, { column: 'TRANSPORTE' }, { column: 'FAVORITO', options: ['Sí', 'No'] }]}
          hiddenColumns={['FAVORITO']}
          centered={['UDS./BULTO', 'TRANSPORTE']}
          cell={(title, value, row) => {
            if (title === '') {
              const sku = String(row[1]).split(' · ')[0]!
              return <FavStar sku={sku} on={value === 'Sí'} className="size-7" />
            }
            if (title === 'PRODUCTO') {
              const [sku, ...desc] = String(value).split(' · ')
              return (
                <Link to={productPath(sku!)} className="block hover:underline">
                  <span className="font-medium">{sku}</span>
                  {draft.pending('products', sku!) && <span className="ml-2 text-xs text-amber-600 dark:text-amber-400">sin guardar</span>}
                  <span className="block max-w-96 truncate text-xs text-muted-foreground">{desc.join(' · ')}</span>
                </Link>
              )
            }
            return undefined
          }}
        />
      )}
    </div>
  )
}
