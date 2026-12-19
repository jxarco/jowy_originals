import {
  type Detection,
  detectedPlatforms,
  detectFile,
  getPlatform,
  PLATFORM_CONFIGS,
  type PlatformId,
  prepareRows,
} from '@jowy/shared'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { readXlsxFiles } from '@/lib/files'
import { loadMaster } from '@/lib/master'
import { TRACKING_VERIFIED } from '@/lib/tools'
import { type FileGroup, fileSignature, useWorkspace, withAddedFiles } from '@/lib/workspace'

// Carga de ficheros en una plataforma, desde cualquier sitio. Antes de cargar mira de qué es cada fichero
// (shared/detect): si parece de otra plataforma o de otro tipo, no lo carga y avisa con dos salidas:
// llevarlo a donde toca o cargarlo aquí igualmente. Si es de esta plataforma pero de otra pestaña, se carga en esa pestaña. Lo que no se reconoce se carga como siempre.
// Es la base de una futura zona de carga única que reparta cada fichero a su plataforma.

const TAB_FOR_GROUP: Record<FileGroup, string> = { orders: 'pedidos', tracking: 'seguimiento', albaran: 'albaran' }
const GROUP_TAB_LABEL: Record<FileGroup, string> = { orders: 'Pedidos', tracking: 'Seguimiento', albaran: 'IVA/Albarán' }

const title = (id: PlatformId) => getPlatform(id).title
/** Los marketplaces Mirakl tienen el mismo export: si son varios, se dice "un marketplace Mirakl" en vez de la lista. */
const list = (ids: PlatformId[]) =>
  ids.length > 1 && ids.every((p) => getPlatform(p).group === 'mirakl') ? 'un marketplace Mirakl' : ids.map(title).join(', ')

/** A dónde iría el fichero si no es de aquí; null si cuadra con la plataforma y el grupo (o no se reconoce). */
function misplaced(
  detections: Detection[],
  id: PlatformId,
  group: FileGroup,
): { message: string; target?: { id: PlatformId; group: FileGroup } } | null {
  const best = detections[0]
  if (!best) return null
  const platforms = detectedPlatforms(detections)
  const here = platforms.includes(id)

  if (best.kind === 'tracking') {
    const what = `un listado de seguimiento de ${best.carrier}`
    if (group === 'tracking') {
      if (here) return null
      return {
        message: `parece ${what} (${list(platforms)}), no de ${title(id)}`,
        target: platforms.length === 1 ? { id: platforms[0]!, group: 'tracking' } : undefined,
      }
    }
    // Un listado de seguimiento en Pedidos o IVA/Albarán
    return {
      message: `parece ${what}, no ${group === 'orders' ? 'un export de pedidos' : 'un export para IVA/Albarán'}`,
      target: here ? { id, group: 'tracking' } : platforms.length === 1 ? { id: platforms[0]!, group: 'tracking' } : undefined,
    }
  }

  // Export de pedidos (también vale para IVA/Albarán)
  if (group === 'tracking') {
    return {
      message: `parece un export de pedidos de ${list(platforms)}, no un listado de seguimiento`,
      target: here || platforms.length === 1 ? { id: here ? id : platforms[0]!, group: 'orders' } : undefined,
    }
  }
  if (here) return null
  return {
    message: `parece de ${list(platforms)}, no de ${title(id)}`,
    target: platforms.length === 1 ? { id: platforms[0]!, group } : undefined,
  }
}

export function useFileLoader() {
  const { peek, update } = useWorkspace()
  const navigate = useNavigate()

  const load = async (id: PlatformId, group: FileGroup, files: File[], checkPlatform = true): Promise<void> => {
    const config = PLATFORM_CONFIGS[id as keyof typeof PLATFORM_CONFIGS]
    if (!config) {
      toast.error(`${title(id)} todavía no está en la app nueva.`)
      return
    }
    try {
      // 1. Ficheros que no son de aquí: se apartan y se avisa
      const accepted: File[] = []
      for (const file of files) {
        const where = checkPlatform ? misplaced(detectFile(await file.arrayBuffer()), id, group) : null
        if (!where) {
          accepted.push(file)
          continue
        }
        const target = where.target
        // Misma plataforma, otra pestaña (p. ej. un listado de seguimiento soltado en Pedidos): está claro a dónde va,
        // así que se carga allí y se cambia de pestaña. Si esa pestaña está desactivada, solo se avisa.
        if (target && target.id === id) {
          const tabOff = target.group === 'tracking' && (!config.tracking || !TRACKING_VERIFIED.includes(id))
          if (tabOff) {
            toast.warning(`Este fichero ${where.message}, pero el Seguimiento de ${title(id)} todavía no está disponible aquí.`, {
              description: file.name,
              cancel: { label: 'Cargar aquí', onClick: () => void load(id, group, [file], false) },
            })
            continue
          }
          toast.info(`Este fichero ${where.message}: se carga en ${GROUP_TAB_LABEL[target.group]}.`, { description: file.name })
          update(id, { tab: TAB_FOR_GROUP[target.group] })
          void load(id, target.group, [file])
          continue
        }
        toast.warning(`Este fichero ${where.message}.`, {
          description: file.name,
          duration: Infinity,
          action: target && {
            label: `Llevar a ${title(target.id)}`,
            onClick: () => {
              navigate(`/plataformas/${target.id}`)
              update(target.id, { tab: TAB_FOR_GROUP[target.group] })
              void load(target.id, target.group, [file])
            },
          },
          cancel: { label: 'Cargar aquí', onClick: () => void load(id, group, [file], false) },
        })
      }
      if (!accepted.length) return

      // 2. Leer con las opciones de la plataforma
      const read = await readXlsxFiles(accepted, group === 'tracking' ? { raw: config.read.raw } : config.read)
      for (const f of read.filter((f) => f.rows.length === 0)) {
        toast.error(`"${f.name}" no tiene filas: ¿es el fichero correcto?`)
      }

      // 3. Duplicados: un fichero con las mismas filas que otro ya cargado (o que otro de esta tanda) no se añade.
      // Mismo nombre con otro contenido: se sustituye, como hasta ahora, pero se avisa.
      const current = peek(id).files[group]
      const seen = new Map(current.map((f) => [fileSignature(f.rows), f.name]))
      const loaded: typeof read = []
      for (const f of read.filter((f) => f.rows.length > 0)) {
        const sig = fileSignature(f.rows)
        const twin = seen.get(sig)
        if (twin !== undefined) {
          toast.warning(
            twin === f.name ? `"${f.name}" ya estaba cargado.` : `"${f.name}" es igual que "${twin}": no se añade.`,
          )
          continue
        }
        if (current.some((c) => c.name === f.name)) toast.info(`"${f.name}" sustituye al fichero con el mismo nombre.`)
        seen.set(sig, f.name)
        loaded.push(f)
      }
      if (!loaded.length) return

      update(id, withAddedFiles(group, loaded))
      if (group === 'orders') {
        const master = await loadMaster()
        const warnings = prepareRows(loaded.flatMap((f) => f.rows), config, master, 'pedidos').warnings
        warnings.forEach((w) => toast.warning(w, { duration: Infinity }))
      }
      toast.success(`Cargado en ${title(id)}: ${loaded.map((f) => f.name).join(', ')}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  return load
}
