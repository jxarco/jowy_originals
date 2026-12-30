import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { buildAlbaran } from '../engine/albaran'
import { albaranesZip, ivaFile, labelsFile, trackingFile } from '../engine/files'
import { buildTracking } from '../engine/tracking'
import { buildLabels } from '../engine/labels'
import { prepareRows } from '../engine/prepare'
import { buildStockList, stockToTsv } from '../engine/stock'
import type { PlatformConfig } from '../engine/types'
import type { TransportLine } from '../profile'
import { formatDateDMYPadded } from '../util/dates'
import { readPlatformRows } from '../detect'
import type { Row } from '../xlsx'
import { golden, hasGoldenDir, loadMaster, missingGolden, readBytes, sheetsOf } from './helpers'

// Suite golden común a todas las plataformas: misma entrada que en la app actual → mismos ficheros.

export interface GoldenSpec {
  config: PlatformConfig
  /** Fecha con la que se generaron los ficheros de referencia (listado de stock, etiquetas y albarán). */
  date: Date
  albNumber: number
  /** [input, listado de stock copiado (.txt)]. `fichero.txt#TITULO`: solo la sección TITULO de un .txt con varias. */
  stock?: [string, string][]
  /** [input, fichero de etiquetas] */
  labels?: [string, string][]
  /** [input de pedidos, listado de trackings del transportista, fichero de seguimiento] */
  tracking?: [string, string, string][]
  /** Filas (0 = primera) que no están en el listado del transportista y salen sin tracking. */
  trackingMissing?: number[]
  /** Inputs que se arrastraron juntos a IVA/Albarán y sus salidas. */
  albaran?: { inputs: string[]; iva?: string; zip?: string }
  expectedNames?: { labels?: string; iva?: string; tracking?: string }
  /** Descuadre LAL/ALB conocido por país, mayor que el de B17 (p. ej. B34). */
  lalAlbGap?: Partial<Record<string, number>>
  /** Total con IVA bueno por país donde la app actual declara mal: esos países no se comparan con sus ficheros. */
  fixedGross?: Partial<Record<string, number>>
  /** Líneas de transporte de la app actual, cuando las del perfil ya no dan lo mismo. */
  transportLines?: TransportLine[]
  /** Cambia las filas del albarán para dar lo mismo que un fallo ya corregido de la app actual (lo bueno, en otro test). */
  asOldApp?: (rows: Row[]) => Row[]
}

/** Un .txt con varios listados (TITULO, línea vacía, filas, líneas vacías...): las filas de una sección. */
function stockSection(text: string, title: string): string {
  const all = text.replace(/\r/g, '').split('\n')
  const start = all.indexOf(title)
  if (start < 0) throw new Error(`No está la sección ${title}`)
  const rows: string[] = []
  for (const line of all.slice(start + 1)) {
    if ((line === '' && rows.length) || (line !== '' && !line.includes('\t'))) break // fin o siguiente título
    if (line !== '') rows.push(line)
  }
  return rows.join('\n')
}

const readStock = (ref: string) => {
  const [file, title] = ref.split('#') as [string, string?]
  const text = readFileSync(golden(file), 'utf8')
  return title ? stockSection(text, title) : text
}

const lines = (text: string) => text.replace(/\r/g, '').split('\n').filter((l, i, a) => l !== '' || i < a.length - 1)

export function goldenSuite(spec: GoldenSpec) {
  const { config } = spec
  const files = [...(spec.stock ?? []), ...(spec.labels ?? []), ...(spec.tracking ?? [])]
    .flat()
    .map((f) => f.split('#')[0]!)
    .concat(spec.albaran?.inputs ?? [], spec.albaran?.iva ?? [], spec.albaran?.zip ?? [])

  describe.skipIf(!hasGoldenDir())(`${config.name} (golden)`, () => {
    it('están todos los ficheros de referencia', () => {
      expect(missingGolden(...files)).toEqual([])
    })

    const base = loadMaster()
    const master = spec.transportLines ? { ...base, profile: { ...base.profile, transportLines: spec.transportLines } } : base
    const readInput = (name: string) => readPlatformRows(readBytes(golden(name)), config, 'orders')

    for (const [input, output] of spec.stock ?? []) {
      it(`stock: ${input} → ${output}`, () => {
        const prepared = prepareRows(readInput(input), config, master, 'pedidos')
        const tsv = stockToTsv(buildStockList(prepared, config, formatDateDMYPadded(spec.date)))
        expect(lines(tsv)).toEqual(lines(readStock(output)))
      })
    }

    for (const [input, output] of spec.labels ?? []) {
      it(`etiquetas: ${input} → ${output}`, () => {
        const prepared = prepareRows(readInput(input), config, master, 'pedidos')
        const result = buildLabels(prepared, config)
        expect(result.ok, JSON.stringify(result)).toBe(true)
        if (!result.ok) return
        const file = labelsFile(config, result.data, spec.date)
        if (spec.expectedNames?.labels) expect(file.filename).toBe(spec.expectedNames.labels)
        expect(sheetsOf(file.bytes)).toEqual(sheetsOf(readBytes(golden(output))))
      })
    }

    for (const [input, trackingInput, output] of spec.tracking ?? []) {
      it(`seguimiento: ${input} + ${trackingInput} → ${output}`, () => {
        const prepared = prepareRows(readInput(input), config, master, 'pedidos')
        const trackingRows = readPlatformRows(readBytes(golden(trackingInput)), config, 'tracking')
        const result = buildTracking(prepared, config, trackingRows)
        expect(result.errors.map((e) => e.row)).toEqual(spec.trackingMissing ?? [])
        const file = trackingFile(config, result.data, spec.date)
        if (spec.expectedNames?.tracking) expect(file.filename).toBe(spec.expectedNames.tracking)
        expect(sheetsOf(file.bytes)).toEqual(sheetsOf(readBytes(golden(output))))
      })
    }

    const alb = spec.albaran
    const fixed = spec.fixedGross ?? {}
    if (alb) {
      const load = () => {
        const input = alb.inputs.flatMap(readInput)
        const rows = spec.asOldApp?.(input) ?? input
        return buildAlbaran(prepareRows(rows, config, master, 'albaran'), config, {
          date: spec.date,
          albNumber: spec.albNumber,
        })
      }

      if (alb.iva) {
        const iva = alb.iva
        it(`IVA → ${iva}`, () => {
          const file = ivaFile(config, load())
          if (spec.expectedNames?.iva) expect(file.filename).toBe(spec.expectedNames.iva)
          const same = (sheets: Record<string, unknown>) => Object.entries(sheets).filter(([country]) => !(country in fixed))
          expect(same(sheetsOf(file.bytes))).toEqual(same(sheetsOf(readBytes(golden(iva)))))
        })
      }

      if (alb.zip) {
        const zipName = alb.zip
        it(`albaranes → ${zipName}`, async () => {
          const expected = await JSZip.loadAsync(readBytes(golden(zipName)))
          const actual = await JSZip.loadAsync((await albaranesZip(load())).bytes)
          const files = (zip: JSZip) => Object.keys(zip.files).filter((f) => !zip.files[f]!.dir).sort()
          expect(files(actual)).toEqual(files(expected))
          for (const name of files(expected)) {
            if (name.split('/')[0]! in fixed) continue
            const a = sheetsOf(await actual.file(name)!.async('uint8array'))
            const e = sheetsOf(await expected.file(name)!.async('uint8array'))
            expect(a, name).toEqual(e)
          }
        })
      }

      for (const [country, gross] of Object.entries(fixed)) {
        it(`${country}: total corregido`, () => expect(load().income[country]!.gross).toBe(gross))
      }

      // B17: el neto del LAL y la base del ALB pueden diferir unos céntimos (igual que la app actual)
      it('neto del LAL y base del ALB difieren como mucho en unos céntimos (B17)', () => {
        const result = load()
        for (const country of config.countries) {
          const lal = result.lal[country]!
          if (lal.length < 2) continue
          const totalIdx = lal[0]!.indexOf('Total')
          const lalNet = lal.slice(1).reduce((acc: number, row) => acc + (row[totalIdx] as number), 0)
          const albRows = result.alb[country]!
          const albBase = albRows[1]![albRows[0]!.indexOf('Base')] as number
          expect(Math.abs(lalNet - albBase)).toBeLessThan(spec.lalAlbGap?.[country] ?? 0.05)
        }
      })
    }
  })
}
