import {
  classifyFile,
  getPlatform,
  isWebName,
  ordersPlatform,
  PLATFORM_CONFIGS,
  PLATFORMS,
  platformFromName,
  type PlatformId,
  readFirstSheetRows,
  readPlatformRows,
  type Row,
  trackingPlatforms,
} from '@jowy/shared'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { readXlsxFiles } from '@/lib/files'
import { useAddFiles } from '@/lib/loader'
import { loadMaster } from '@/lib/master'
import { loadShipments } from '@/lib/shipments'
import { enabledRows, type FileGroup, PACKER_LOOSE, useWorkspace, withAddedFiles } from '@/lib/workspace'

// Carga única (Inicio): se sueltan todos los ficheros del día y cada uno va a su herramienta, sin salir de Inicio.
// 1. Pedidos: por su contenido y, si varias plataformas tienen ese formato (Mirakl), por el nombre del fichero.
// 2. Listados del transportista, después de los pedidos: a la plataforma que diga el nombre o, si no dice ninguna,
//    a todas las que tengan cargado algún pedido que venga en el listado.
// 3. Lo que siga sin saberse se pregunta, todo en un mismo diálogo.

export interface Question {
  file: File
  /** Qué parece el fichero. */
  what: string
  options: { value: string; label: string }[]
}

type Tracking = { file: File; rows: Row[]; carrier: string; platforms: PlatformId[]; web: boolean }

export const SKIP = 'none'
const ALL = 'all'
const WEB = 'web'
const SKIP_OPTION = { value: SKIP, label: 'No cargar' }
const platformOption = (id: PlatformId) => ({ value: id as string, label: getPlatform(id).title })

export function useFileDispatch() {
  const { peek, update } = useWorkspace()
  const addFiles = useAddFiles()
  const [questions, setQuestions] = useState<Question[] | null>(null)
  const answer = useRef<((values: string[]) => void) | null>(null)
  const busy = useRef(false)

  /** Pregunta a dónde va cada fichero. Cerrar el diálogo es no cargar ninguno de ellos. */
  const ask = (qs: Question[]) =>
    new Promise<string[]>((resolve) => {
      answer.current = (values) => {
        answer.current = null
        setQuestions(null)
        resolve(values)
      }
      setQuestions(qs)
    })

  const run = async (files: File[]) => {
    const orders: { file: File; id: PlatformId }[] = []
    const trackings: Tracking[] = []
    const shipments: File[] = []
    const labels: File[] = []
    const pending: Question[] = []

    for (const file of files) {
      if (!/\.xls[xm]$/i.test(file.name)) {
        toast.error(`"${file.name}" no es un .xlsx`)
        continue
      }
      try {
        const data = await file.arrayBuffer()
        const kind = classifyFile(data)
        if (kind.kind === 'orders') {
          const { id, options } = ordersPlatform(file.name, kind.platforms)
          const what = kind.platforms.length > 1 ? 'Pedidos de un marketplace Mirakl' : `Parece de ${getPlatform(kind.platforms[0]!).title}, pero el nombre dice otra cosa`
          if (id) orders.push({ file, id })
          else pending.push({ file, what, options: [...options.map(platformOption), SKIP_OPTION] })
        } else if (kind.kind === 'tracking') {
          const rows = readPlatformRows(data, PLATFORM_CONFIGS[kind.platforms[0]!]!, 'tracking')
          trackings.push({ file, rows, carrier: kind.carrier, platforms: kind.platforms, web: kind.web })
        } else if (kind.kind === 'shipments') shipments.push(file)
        else if (kind.kind === 'labels') labels.push(file)
        else pending.push({ file, what: 'No se reconoce: ¿pedidos de qué plataforma son?', options: [...PLATFORMS.map((p) => platformOption(p.id)), SKIP_OPTION] })
      } catch (e) {
        toast.error(`No se pudo leer "${file.name}": ${e instanceof Error ? e.message : String(e)}`)
      }
    }

    // Lo cargado, para el resumen: "Shein · Pedidos" → ficheros
    const done: string[] = []

    const loadGroup = async (group: FileGroup, items: { file: File; id: PlatformId }[]) => {
      for (const id of new Set(items.map((i) => i.id))) {
        try {
          const added = await addFiles(id, PLATFORM_CONFIGS[id]!, group, items.filter((i) => i.id === id).map((i) => i.file))
          if (added.length) done.push(`${getPlatform(id).title} · ${group === 'orders' ? 'Pedidos' : 'Seguimiento'}`)
        } catch (e) {
          toast.error(`${getPlatform(id).title}: ${e instanceof Error ? e.message : String(e)}`)
        }
      }
    }

    // 1. Pedidos: los que se saben y los que se preguntan
    if (pending.length) {
      const values = await ask(pending)
      pending.forEach((q, i) => values[i] !== SKIP && orders.push({ file: q.file, id: values[i] as PlatformId }))
    }
    await loadGroup('orders', orders)

    // 2. Etiquetas SEUR sueltas, al Packer
    if (labels.length) {
      try {
        update(PACKER_LOOSE, withAddedFiles('orders', await readXlsxFiles(labels, (data) => readFirstSheetRows(data))))
        done.push('Packer SEUR')
      } catch (e) {
        toast.error(e instanceof Error ? e.message : String(e))
      }
    }

    // 3. Listados del transportista. Los pedidos de esta tanda se leen aquí: el estado aún puede no estar al día
    const targets: { file: File; id: PlatformId }[] = []
    if (trackings.length) {
      const master = await loadMaster()
      const batch = new Map<PlatformId, Row[]>()
      for (const { file, id } of orders) {
        const rows = readPlatformRows(await file.arrayBuffer(), PLATFORM_CONFIGS[id]!, 'orders')
        batch.set(id, [...(batch.get(id) ?? []), ...rows])
      }
      const ordersOf = (id: PlatformId) => [...(enabledRows(peek(id).files.orders) ?? []), ...(batch.get(id) ?? [])]

      const unclear: Tracking[] = []
      for (const t of trackings) {
        const named = platformFromName(t.file.name, t.platforms)
        if (named) targets.push({ file: t.file, id: named })
        else if (t.web && isWebName(t.file.name)) shipments.push(t.file)
        else {
          const ids = trackingPlatforms(t.rows, t.platforms, ordersOf, master)
          if (ids.length) targets.push(...ids.map((id) => ({ file: t.file, id })))
          else unclear.push(t)
        }
      }
      if (unclear.length) {
        const values = await ask(
          unclear.map((t) => ({
            file: t.file,
            what: `Listado de envíos de ${t.carrier}: no coincide con ningún pedido cargado`,
            options: [
              ...t.platforms.map(platformOption),
              { value: ALL, label: `Todas las de ${t.carrier}` },
              ...(t.web ? [{ value: WEB, label: 'Tiendas web' }] : []),
              SKIP_OPTION,
            ],
          })),
        )
        unclear.forEach((t, i) => {
          const v = values[i]
          if (v === WEB) shipments.push(t.file)
          else if (v === ALL) targets.push(...t.platforms.map((id) => ({ file: t.file, id })))
          else if (v !== SKIP) targets.push({ file: t.file, id: v as PlatformId })
        })
      }
      await loadGroup('tracking', targets)
    }

    // 4. Tiendas web: solo cabe un listado a la vez
    const shipment = shipments.at(-1)
    if (shipment && (await loadShipments(shipment)) !== null) {
      done.push('Gestión de pedidos (web)')
      if (shipments.length > 1) toast.warning(`En Gestión de pedidos solo cabe un listado: se ha cargado "${shipment.name}".`)
    }

    if (done.length) toast.success('Ficheros cargados', { description: done.join('\n'), descriptionClassName: 'whitespace-pre-line', duration: 8000 })
  }

  const dispatch = async (files: File[]) => {
    if (busy.current) return void toast.info('Espera a que termine la carga anterior.')
    busy.current = true
    try {
      await run(files)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      busy.current = false
    }
  }

  return { dispatch, questions, answer: (values: string[]) => answer.current?.(values) }
}
