import {
  type Detection,
  detectedPlatforms,
  detectFile,
  getPlatform,
  PLATFORM_CONFIGS,
  type PlatformConfig,
  type PlatformId,
  prepareRows,
  readPlatformRows,
  type Row,
} from '@jowy/shared'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { readXlsxFiles } from '@/lib/files'
import { saveOrdersHistory } from '@/lib/history'
import { loadMaster } from '@/lib/master'
import { TRACKING_VERIFIED } from '@/lib/tools'
import { type FileGroup, fileSignature, type LoadedFile, useWorkspace, withAddedFiles } from '@/lib/workspace'

// Carga de ficheros en una plataforma, desde cualquier sitio. Antes de cargar mira de qué es cada fichero
// (shared/detect): si parece de otra plataforma o de otro tipo, no lo carga y avisa con dos salidas:
// llevarlo a donde toca o cargarlo aquí igualmente. Si es de esta plataforma pero de otra pestaña, se carga en esa
// pestaña (y se cambia a ella si todo lo soltado es de ese tipo). Lo que no se reconoce se carga como siempre.
// La zona de carga única de Inicio (lib/dispatch) reparte los ficheros y los añade con useAddFiles.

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
  const { update } = useWorkspace()
  const addFiles = useAddFiles()
  const navigate = useNavigate()

  const load = async (id: PlatformId, group: FileGroup, files: File[], checkPlatform = true): Promise<void> => {
    const config = PLATFORM_CONFIGS[id as keyof typeof PLATFORM_CONFIGS]
    if (!config) {
      toast.error(`${title(id)} todavía no está en la app nueva.`)
      return
    }
    try {
      // 1. Cada fichero, a su tipo. Si es de esta plataforma pero de otra pestaña (p. ej. un listado de seguimiento
      // soltado en Pedidos), se carga en esa pestaña. Los de otra plataforma se apartan y se avisa.
      const byGroup = new Map<FileGroup, File[]>()
      const add = (g: FileGroup, f: File) => byGroup.set(g, [...(byGroup.get(g) ?? []), f])
      for (const file of files) {
        const where = checkPlatform ? misplaced(detectFile(await file.arrayBuffer()), id, group) : null
        if (!where) {
          add(group, file)
          continue
        }
        const target = where.target
        if (target && target.id === id) {
          // Si esa pestaña está desactivada, solo se avisa
          if (target.group === 'tracking' && (!config.tracking || !TRACKING_VERIFIED.includes(id))) {
            toast.warning(`Este fichero ${where.message}, pero el Seguimiento de ${title(id)} todavía no está disponible aquí.`, {
              description: file.name,
              cancel: { label: 'Cargar aquí', onClick: () => void load(id, group, [file], false) },
            })
            continue
          }
          add(target.group, file)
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
      if (!byGroup.size) return

      // 2. Si todo es de un solo tipo y no es el de esta pestaña, se cambia a su pestaña para verlo.
      // Con varios tipos a la vez (pedidos y seguimiento de golpe) se queda donde está.
      const groups = [...byGroup.keys()]
      if (groups.length === 1 && groups[0] !== group) update(id, { tab: TAB_FOR_GROUP[groups[0]!] })

      for (const [g, groupFiles] of byGroup) {
        const loaded = await addFiles(id, config, g, groupFiles)
        if (loaded.length) toast.success(`Cargado en ${title(id)} · ${GROUP_TAB_LABEL[g]}: ${loaded.join(', ')}`)
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  return load
}

/**
 * De los ficheros leídos, los que hay que añadir. Avisa y descarta los vacíos y los duplicados (las mismas filas que
 * otro ya cargado o que otro de esta tanda). Mismo nombre con otro contenido: se sustituye, pero se avisa.
 */
export function newFiles(current: LoadedFile[], read: { name: string; rows: Row[] }[]): { name: string; rows: Row[] }[] {
  const seen = new Map(current.map((f) => [fileSignature(f.rows), f.name]))
  const loaded: typeof read = []
  for (const f of read) {
    if (!f.rows.length) {
      toast.error(`"${f.name}" no tiene filas: ¿es el fichero correcto?`)
      continue
    }
    const sig = fileSignature(f.rows)
    const twin = seen.get(sig)
    if (twin !== undefined) {
      toast.warning(twin === f.name ? `"${f.name}" ya estaba cargado.` : `"${f.name}" es igual que "${twin}": no se añade.`)
      continue
    }
    if (current.some((c) => c.name === f.name)) toast.info(`"${f.name}" sustituye al fichero con el mismo nombre.`)
    seen.set(sig, f.name)
    loaded.push(f)
  }
  return loaded
}

/** Lee los ficheros de un tipo, descarta duplicados y los añade a la plataforma. Devuelve los nombres de los añadidos. */
export function useAddFiles() {
  const { peek, update } = useWorkspace()
  return async (id: PlatformId, config: PlatformConfig, group: FileGroup, files: File[]): Promise<string[]> => {
    const read = await readXlsxFiles(files, (data) => readPlatformRows(data, config, group === 'tracking' ? 'tracking' : 'orders'))
    const loaded = newFiles(peek(id).files[group], read)
    if (!loaded.length) return []

    update(id, withAddedFiles(group, loaded))
    if (group === 'orders') {
      const master = await loadMaster()
      const warnings = prepareRows(loaded.flatMap((f) => f.rows), config, master, 'pedidos').warnings
      warnings.forEach((w) => toast.warning(w, { description: title(id), duration: Infinity }))
      // Historial (solo las plataformas conectadas): se guarda solo, sin esperar ni bloquear la carga
      void saveOrdersHistory(config, master, loaded).catch((e) => console.error('Historial', e))
    } else if (group === 'albaran' && config.history?.rows) {
      // Plataformas que guardan todas las filas del export (Miravia): el mismo fichero vale en IVA/Albarán
      const master = await loadMaster()
      void saveOrdersHistory(config, master, loaded).catch((e) => console.error('Historial', e))
    }
    return loaded.map((f) => f.name)
  }
}
