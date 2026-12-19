import type { Row } from '../xlsx'

/** Junta las filas con la misma pareja de claves contando cuántas había en `_quantity` (Utils.combineRowsByKeys). */
export function combineRowsByKeys(rows: Row[], keyA: string, keyB: string): Row[] {
  const map = new Map<string, Row>()
  for (const row of rows) {
    const k = `${row[keyA]}|${row[keyB]}`
    const existing = map.get(k)
    if (!existing) map.set(k, { ...row, _quantity: 1 })
    else existing._quantity++
  }
  return [...map.values()]
}
