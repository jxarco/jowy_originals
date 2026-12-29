import { getPlatform, isPlatformId, PLATFORM_CONFIGS } from '@jowy/shared'
import { useParams } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { PageSkeleton } from '@/components/PageSkeleton'
import { Pending } from '@/components/Pending'
import { PlatformWorkspace } from '@/components/platform/PlatformWorkspace'
import { useMaster } from '@/lib/master'
import { NotFoundPage } from '@/pages/NotFoundPage'

export function PlatformPage() {
  const { id = '' } = useParams()
  const master = useMaster()
  if (!isPlatformId(id)) return <NotFoundPage />

  const platform = getPlatform(id)
  const config = PLATFORM_CONFIGS[id]

  if (!config) {
    return (
      <>
        <PageHeader title={platform.title} />
        <Pending description={`${platform.title} todavía no está portada. Mientras tanto, usa la app actual.`} />
      </>
    )
  }
  if (master.status === 'loading') return <PageSkeleton />
  if (master.status === 'error') return <p className="text-sm text-destructive">❌ {master.error}</p>
  return <PlatformWorkspace key={id} config={config} master={master.master} />
}
