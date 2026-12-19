import { useLocation } from 'react-router-dom'
import { Pending } from '@/components/Pending'
import { findTool } from '@/lib/tools'

/** Herramientas que aún no tienen página propia. */
export function ToolPage() {
  const tool = findTool(useLocation().pathname)
  return <Pending description={tool?.description} />
}
