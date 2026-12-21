import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { buildLabels } from '../engine/labels'
import { labelsToRows, packerFile, packSeurLabels } from '../engine/packer'
import { prepareRows } from '../engine/prepare'
import { carrefour, decathlon, leroyMerlin, mediamarkt, planetaHuerto, sprinter, worten } from '../platforms/mirakl'
import { readFirstSheetRows } from '../xlsx'
import { golden, hasGoldenDir, loadMaster, missingGolden, readBytes, sheetsOf } from './helpers'

// Packer SEUR de la app actual (v1.10), 21/12/2026: los 7 ficheros de etiquetas SEUR de Mirakl soltados a la vez, en
// este orden. No hay fichero de salida guardado: se comparan la huella (SHA-256) de la hoja exportada y su tamaño,
// sacados en el navegador con la app actual (sin copiar los datos personales).
const EXPECTED = { rows: 69, sha256: '19c8eef8eff4dcecddaae2a42cafb339882010208b948695cfee4a56a3ebdff2' }

const CASES = [
  [decathlon, 'Decathlon 16-09', 'Decathlon'],
  [carrefour, 'Carrefour 07-09', 'Carrefour'],
  [leroyMerlin, 'Leroy 07-09', 'LeroyMerlin'],
  [sprinter, 'Sprinter 21-09', 'Sprinter'],
  [planetaHuerto, 'Planeta 07-09', 'PlanetaHuerto'],
  [worten, 'Worten 07-09', 'Worten'],
  [mediamarkt, 'Mediamarkt 21-09', 'MediaMarkt'],
] as const
const labelFile = (name: string) => `MIRAKL/ETIQUETAS_SEUR_${name}_21_12_2026.xlsx`
const orderFile = (name: string) => `MIRAKL/${name}.xlsx`

/** Huella de la hoja tal como sale en el fichero exportado. */
const fingerprint = (bytes: Uint8Array) => {
  const sheet = Object.values(sheetsOf(bytes))[0]!
  return { rows: sheet.length - 1, sha256: createHash('sha256').update(JSON.stringify(sheet)).digest('hex') }
}

describe.skipIf(!hasGoldenDir())('Packer SEUR (golden)', () => {
  it('están todos los ficheros', () => {
    expect(missingGolden(...CASES.flatMap(([, o, l]) => [orderFile(o), labelFile(l)]))).toEqual([])
  })

  it('desde los ficheros de etiquetas (como el Packer de la app actual)', () => {
    const rows = CASES.flatMap(([, , l]) => readFirstSheetRows(readBytes(golden(labelFile(l)))))
    expect(fingerprint(packerFile(packSeurLabels(rows), new Date()).bytes)).toEqual(EXPECTED)
  })

  it('desde los pedidos cargados en cada plataforma, sin exportar sus etiquetas', () => {
    const master = loadMaster()
    const rows = CASES.flatMap(([config, o]) => {
      const prepared = prepareRows(readFirstSheetRows(readBytes(golden(orderFile(o))), config.read), config, master, 'pedidos')
      const result = buildLabels(prepared, config)
      if (!result.ok) throw new Error(`${config.name}: ${JSON.stringify(result)}`)
      return labelsToRows(result.data)
    })
    expect(fingerprint(packerFile(packSeurLabels(rows), new Date()).bytes)).toEqual(EXPECTED)
  })
})
