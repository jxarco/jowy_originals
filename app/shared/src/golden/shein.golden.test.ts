import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { buildAlbaran } from '../engine/albaran'
import { albaranesZip, ivaFile, labelsFile } from '../engine/files'
import { buildLabels } from '../engine/labels'
import { prepareRows } from '../engine/prepare'
import { buildStockList, stockToTsv } from '../engine/stock'
import { shein } from '../platforms/shein'
import { readFirstSheetRows } from '../xlsx'
import { golden, hasGolden, loadMaster, readBytes, sheetsOf } from './helpers'

const INPUT_1 = 'INPUT_PEDIDOS_SHEIN.xlsx'
const INPUT_2 = 'INPUT_PEDIDOS_SHEIN_2.xlsx'

// Valores con los que se generaron los ficheros de referencia en la app actual
const FECHA = new Date(2026, 11, 19) // 19/12/2026
const ALB_NUMBER = 10

const readInput = (name: string) => readFirstSheetRows(readBytes(golden(name)), shein.read)
const lines = (text: string) => text.replace(/\r/g, '').split('\n').filter((l, i, a) => l !== '' || i < a.length - 1)

describe.skipIf(!hasGolden(INPUT_1, INPUT_2))('Shein (golden)', () => {
  const master = loadMaster()

  describe('Listado de stock', () => {
    for (const [input, output] of [
      [INPUT_1, 'OUTPUT_STOCK_SHEIN.txt'],
      [INPUT_2, 'OUTPUT_STOCK_SHEIN_2.txt'],
    ] as const) {
      it.skipIf(!hasGolden(output))(`${input} → ${output}`, () => {
        const prepared = prepareRows(readInput(input), shein, master, 'pedidos')
        const tsv = stockToTsv(buildStockList(prepared, shein, '19/12/2026'))
        expect(lines(tsv)).toEqual(lines(readFileSync(golden(output), 'utf8')))
      })
    }
  })

  describe('Etiquetas SEUR', () => {
    for (const [input, output] of [
      [INPUT_1, 'OUTPUT_ETIQUETAS_SHEIN_1.xlsx'],
      [INPUT_2, 'OUTPUT_ETIQUETAS_SHEIN_2.xlsx'],
    ] as const) {
      it.skipIf(!hasGolden(output))(`${input} → ${output}`, () => {
        const prepared = prepareRows(readInput(input), shein, master, 'pedidos')
        const result = buildLabels(prepared, shein)
        expect(result.ok, JSON.stringify(result)).toBe(true)
        if (!result.ok) return
        const file = labelsFile(shein, result.data, FECHA)
        expect(file.filename).toBe('ETIQUETAS_SEUR_SHEIN_19_12_2026.xlsx')
        expect(sheetsOf(file.bytes)).toEqual(sheetsOf(readBytes(golden(output))))
      })
    }
  })

  describe('IVA y albaranes (los dos inputs juntos)', () => {
    const rows = [...readInput(INPUT_1), ...readInput(INPUT_2)]
    const prepared = prepareRows(rows, shein, master, 'albaran')
    const result = buildAlbaran(prepared, shein, { date: FECHA, albNumber: ALB_NUMBER })

    it.skipIf(!hasGolden('OUTPUT_IVA_SHEIN.xlsx'))('IVA', () => {
      const file = ivaFile(shein, result)
      expect(file.filename).toBe('IVA_SHEIN_SEMANA_51.xlsx')
      expect(sheetsOf(file.bytes)).toEqual(sheetsOf(readBytes(golden('OUTPUT_IVA_SHEIN.xlsx'))))
    })

    it.skipIf(!hasGolden('OUTPUT_ALBARANES_SHEIN.zip'))('ALBARANES.zip (LAL y ALB por país)', async () => {
      const expected = await JSZip.loadAsync(readBytes(golden('OUTPUT_ALBARANES_SHEIN.zip')))
      const actual = await JSZip.loadAsync((await albaranesZip(result)).bytes)

      const files = (zip: JSZip) => Object.keys(zip.files).filter((f) => !zip.files[f]!.dir).sort()
      expect(files(actual)).toEqual(files(expected))

      for (const name of files(expected)) {
        const a = sheetsOf(await actual.file(name)!.async('uint8array'))
        const e = sheetsOf(await expected.file(name)!.async('uint8array'))
        expect(a, name).toEqual(e)
      }
    })

    // B17: el ajuste de redondeo suma al neto una diferencia con IVA, así que el neto del LAL
    // y la base del ALB pueden diferir en unos céntimos. Se deja igual que la app actual.
    it('el neto del LAL y la base del ALB difieren como mucho en unos céntimos (B17)', () => {
      for (const country of shein.countries) {
        const lal = result.lal[country]!
        const totalIdx = lal[0]!.indexOf('Total')
        const lalNet = lal.slice(1).reduce((acc: number, row) => acc + (row[totalIdx] as number), 0)
        const alb = result.alb[country]!
        const albBase = alb[1]![alb[0]!.indexOf('Base')] as number
        expect(Math.abs(lalNet - albBase)).toBeLessThan(0.05)
      }
    })
  })
})
