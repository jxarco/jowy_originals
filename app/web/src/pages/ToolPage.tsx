import { useLocation } from 'react-router-dom'
import { PageHeader } from '@/components/PageHeader'
import { Pending } from '@/components/Pending'
import { findTool } from '@/lib/tools'

/** Herramientas que aún no tienen página propia. */
export function ToolPage() {
  const tool = findTool(useLocation().pathname)
  return (
    <>
      <PageHeader title={tool?.title ?? ''} />
      <Pending description={tool?.description} />
    </>
  )
}
