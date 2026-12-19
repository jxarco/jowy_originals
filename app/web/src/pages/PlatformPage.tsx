import { getPlatform, isPlatformId } from '@jowy/shared'
import { useParams } from 'react-router-dom'
import { Pending } from '@/components/Pending'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { NotFoundPage } from '@/pages/NotFoundPage'

// Página genérica de plataforma: las mismas 4 pestañas para todas, montadas a partir de su configuración.

export function PlatformPage() {
  const { id = '' } = useParams()
  if (!isPlatformId(id)) return <NotFoundPage />

  const platform = getPlatform(id)
  const tabs = [
    { value: 'pedidos', label: 'Pedidos' },
    { value: 'stock', label: 'Listado Stock' },
    ...(platform.carrier ? [{ value: 'seguimiento', label: 'Seguimiento' }] : []),
    { value: 'albaran', label: 'IVA/Albarán' },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {platform.carrier && <Badge variant="secondary">{platform.carrier}</Badge>}
        {platform.countries.map((c) => (
          <Badge key={c} variant="outline">
            {c}
          </Badge>
        ))}
      </div>

      <Tabs defaultValue="pedidos">
        <TabsList>
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
        {tabs.map((t) => (
          <TabsContent key={t.value} value={t.value} className="pt-4">
            <Pending description={`${t.label} de ${platform.title}.`} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}
