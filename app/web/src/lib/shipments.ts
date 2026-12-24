import { readFirstSheetRows, type Row, shipmentKey, splitShipments } from '@jowy/shared'
import { toast } from 'sonner'
import { readXlsxFiles } from '@/lib/files'
import { newFiles } from '@/lib/loader'
import { repeatedKeys, useWorkspace, WEB_SHIPMENTS, withAddedFiles } from '@/lib/workspace'

// Listados de envíos de las tiendas web (Gestión de pedidos). Se guardan como los ficheros de una plataforma
// (lib/workspace): caben varios, se marcan y desmarcan, y se quedan al cambiar de pantalla. Se cargan desde esa
// pantalla o desde Inicio, con esta misma función.

/** Añade listados a los que ya hubiera. Devuelve los añadidos; lo que no vale o está repetido lo avisa aquí. */
export function useAddShipments() {
  const { peek, update } = useWorkspace()
  return async (files: File[]): Promise<{ name: string; rows: Row[] }[]> => {
    const read: { name: string; rows: Row[] }[] = []
    for (const file of files) {
      try {
        const [f] = await readXlsxFiles([file], (data) => readFirstSheetRows(data))
        if (f!.rows.length && !('REFERENCIA' in f!.rows[0]!)) {
          toast.error(`"${f!.name}" no parece un listado de envíos (no tiene REFERENCIA).`)
        } else read.push(f!)
      } catch (e) {
        toast.error(e instanceof Error ? e.message : String(e))
      }
    }

    const current = peek(WEB_SHIPMENTS).files.tracking
    const added = newFiles(current, read)
    if (!added.length) return []
    update(WEB_SHIPMENTS, withAddedFiles('tracking', added))

    const { missingRef } = splitShipments(added.flatMap((f) => f.rows))
    if (missingRef) toast.warning(`${missingRef} fila/s sin REFERENCIA: van a "Otros".`)
    // Pedidos de lo recién añadido que están también en otro listado (de los marcados)
    const inUse = withAddedFiles('tracking', added)(peek(WEB_SHIPMENTS)).files!.tracking.filter((f) => f.enabled)
    const repeated = repeatedKeys(inUse, shipmentKey)
    const n = new Set(added.flatMap((f) => f.rows.map(shipmentKey)).filter((k) => k !== null && repeated.has(k))).size
    if (n) {
      toast.warning(n === 1 ? 'Hay 1 pedido repetido en varios listados.' : `Hay ${n} pedidos repetidos en varios listados.`, {
        description: 'Llevan un aviso junto al número de pedido.',
        duration: 10000,
      })
    }
    return added
  }
}
