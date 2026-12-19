import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { shipmentOrderIds, shipmentOrderNumber, shipmentRefBase, splitShipments } from '../woo/shipments'
import { readFirstSheetRows, type Row } from '../xlsx'
import { golden, hasGoldenDir, missingGolden } from './helpers'

// Seguimiento/Facturas: listados de envíos reales (export_tests/WEB). Se comparan con la lógica de la app actual
// (core.processData + cbl_tracking_app.js), copiada aquí tal cual. Lo que cruza con WooCommerce se prueba a mano.

const FILES = ['WEB/listadoenvios (11).xlsx', 'WEB/listadoenvios (19).xlsx', 'WEB/listadoenvios (21).xlsx']

/** core.processData. La app actual fallaba con filas sin REFERENCIA (ref[0] de undefined): aquí van a otros. */
function oldSplit(rows: Row[]) {
  const data: Record<string, Row[]> = { jowy: [], hxg: [], bathby: [], otros: [] }
  for (const row of rows) {
    const ref = row['REFERENCIA']
    switch (ref?.[0]) {
      case '2':
        data.jowy!.push(row)
        break
      case '3':
        data.hxg!.push(row)
        break
      case '4':
        data.bathby!.push(row)
        break
      default:
        data.otros!.push(row)
        break
    }
  }
  return data
}

/** getCompOrders: ids que se piden a WooCommerce (la app actual también mandaba NaN). */
const oldIds = (list: Row[]) =>
  list
    .map((row) => {
      const ref = row['REFERENCIA']
      const idx = ref.indexOf('/')
      if (idx != -1) return Number.parseInt(ref.substring(idx + 1))
      return undefined
    })
    .filter((v) => v !== undefined)

describe.skipIf(!hasGoldenDir())('golden Web: listado de envíos', () => {
  it('existen los listados', () => {
    expect(missingGolden(...FILES)).toEqual([])
  })

  for (const file of FILES) {
    it(file, () => {
      // Igual que la app actual: valores con formato, cabecera en la primera fila
      const rows = readFirstSheetRows(readFileSync(golden(file)), { raw: false, startRow: 0 })
      const old = oldSplit(rows)
      const { groups } = splitShipments(rows)
      expect(groups).toEqual(old)

      for (const g of ['jowy', 'hxg', 'bathby'] as const) {
        const list = groups[g]
        expect(shipmentOrderIds(list)).toEqual(oldIds(list).filter((n) => !Number.isNaN(n)))
        for (const row of list) {
          const ref: string = row['REFERENCIA']
          const idx = ref.indexOf('/')
          expect(shipmentOrderNumber(row)).toBe(idx === -1 ? null : ref.substring(idx + 1))
          expect(shipmentRefBase(row)).toBe(idx === -1 ? ref : ref.substring(0, idx))
        }
      }
    })
  }
})
