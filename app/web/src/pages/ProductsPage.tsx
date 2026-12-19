import { skuFamily, transportForItem } from '@jowy/shared'
import { Package } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { DataTable } from '@/components/data-table/data-table'
import { FavStar } from '@/components/FavStar'
import { PageHeader } from '@/components/PageHeader'
import { Skeleton } from '@/components/ui/skeleton'
import { useMaster } from '@/lib/master'
import { productPath } from '@/lib/products'
import { useSkuPrefs } from '@/lib/sku-prefs'

// Catálogo: todos los productos de data/products.xlsx. Cada uno abre su ficha.

// La primera, sin título: la estrella de favorito. FAVORITO (oculta) queda para el filtro
const HEADER = ['', 'PRODUCTO', 'FAMILIA', 'MEDIDAS (cm)', 'PESO (kg)', 'UDS./BULTO', 'TRANSPORTE', 'FAVORITO']
const num = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

export function ProductsPage() {
  const state = useMaster()
  const prefs = useSkuPrefs()

  const rows = useMemo(() => {
    if (state.status !== 'ready') return []
    const { master } = state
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
  }, [state, prefs.favorites])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Productos"
        icon={Package}
        meta={
          <p className="text-muted-foreground">
            Catálogo de data/products.xlsx{state.status === 'ready' && ` · ${rows.length} productos`}. Pulsa uno para ver su ficha.
          </p>
        }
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
