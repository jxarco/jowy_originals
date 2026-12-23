import { readFirstSheetRows, type Row, splitShipments } from '@jowy/shared'
import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { readXlsxFiles } from '@/lib/files'

// Listado de envíos de las tiendas web (Gestión de pedidos). Se queda al cambiar de pantalla, y se puede cargar
// desde esa pantalla o desde Inicio. Solo hay uno a la vez.

export interface ShipmentsFile {
  name: string
  rows: Row[]
}

let loaded: ShipmentsFile | null = null
const listeners = new Set<() => void>()

export function useShipments(): ShipmentsFile | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => loaded,
  )
}

/** Carga el listado (sustituye al que hubiera). Devuelve cuántos envíos trae, o null si no se ha cargado (lo avisa aquí). */
export async function loadShipments(file: File): Promise<number | null> {
  try {
    const [first] = await readXlsxFiles([file], (data) => readFirstSheetRows(data))
    if (!first) return null
    if (first.rows.length && !('REFERENCIA' in first.rows[0]!)) {
      toast.error(`"${first.name}" no parece un listado de envíos (no tiene REFERENCIA).`)
      return null
    }
    loaded = first
    for (const l of listeners) l()
    const { missingRef } = splitShipments(first.rows)
    if (missingRef) toast.warning(`${missingRef} fila/s sin REFERENCIA: van a "Otros".`)
    return first.rows.length
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e))
    return null
  }
}
