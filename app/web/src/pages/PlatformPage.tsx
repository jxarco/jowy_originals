import { getPlatform, isPlatformId, PLATFORM_CONFIGS } from '@jowy/shared'
import { useParams } from 'react-router-dom'
import { Pending } from '@/components/Pending'
import { PlatformWorkspace } from '@/components/platform/PlatformWorkspace'
import { Badge } from '@/components/ui/badge'
import { useMaster } from '@/lib/master'
import { NotFoundPage } from '@/pages/NotFoundPage'

export function PlatformPage() {
  const { id = '' } = useParams()
  const master = useMaster()
  if (!isPlatformId(id)) return <NotFoundPage />

  const platform = getPlatform(id)
  const config = PLATFORM_CONFIGS[id]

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

      {!config ? (
        <Pending description={`${platform.title} todavía no está portada. Mientras tanto, usa la app actual.`} />
      ) : master.status === 'loading' ? (
        <p className="text-sm text-muted-foreground">Cargando productos…</p>
      ) : master.status === 'error' ? (
        <p className="text-sm text-destructive">❌ {master.error}</p>
      ) : (
        <PlatformWorkspace key={id} config={config} master={master.master} />
      )}
    </div>
  )
}
