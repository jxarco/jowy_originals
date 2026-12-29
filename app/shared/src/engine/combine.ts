import { normalizePrice } from '../normalize'
import { round } from '../util/format'
import type { Row } from '../xlsx'

const priceOf = (row: Row, column: string) => Number.parseFloat(String(normalizePrice(row[column])))

/**
 * Exports con una fila por unidad (Shein y Miravia): junta las del mismo pedido y SKU, con las unidades en `_quantity`
 * y la suma de sus precios en la columna de precio (`priceKind: 'lineGross'`). La app antigua se quedaba con el
 * precio de la primera. Si a una unidad le falta el precio, la suma sale NaN: mejor verlo que declarar de menos.
 */
export function combineUnits(rows: Row[], keys: { order: string; sku: string; price: string }): Row[] {
  const map = new Map<string, Row>()
  for (const row of rows) {
    const k = `${row[keys.order]}|${row[keys.sku]}`
    const price = priceOf(row, keys.price)
    const existing = map.get(k)
    if (!existing) map.set(k, { ...row, _quantity: 1, [keys.price]: price })
    else {
      existing._quantity++
      existing[keys.price] = round(existing[keys.price] + price)
    }
  }
  return [...map.values()]
}
