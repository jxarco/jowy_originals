import { readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { readPlatformRows } from '../detect'
import { buildAlbaran } from '../engine/albaran'
import { prepareRows } from '../engine/prepare'
import type { PlatformConfig } from '../engine/types'
import { carrefour, decathlon, leroyMerlin, mediamarkt, planetaHuerto, sprinter, worten } from '../platforms/mirakl'
import { golden, hasGoldenDir, loadMaster, readBytes } from './helpers'
import { goldenSuite } from './suite'

// Generados con la app actual el 21/12/2026, albarán nº 1. Un export de pedidos por marketplace, su fichero de
// etiquetas, IVA y albaranes; los listados de stock, copiados todos en un .txt (una sección por marketplace).
// El seguimiento, en tracking.golden.test.ts.
const cases: [PlatformConfig, input: string, file: string, stock: string, zip: string][] = [
  [decathlon, 'Decathlon 16-09.xlsx', 'Decathlon', 'DECATLON', 'DECATHLON'],
  [carrefour, 'Carrefour 07-09.xlsx', 'Carrefour', 'CARREFOUR', 'CARREFOUR'],
  [leroyMerlin, 'Leroy 07-09.xlsx', 'LeroyMerlin', 'LEROY', 'LEROY'],
  [sprinter, 'Sprinter 21-09.xlsx', 'Sprinter', 'SPRINTER', 'SPRINTER'],
  [planetaHuerto, 'Planeta 07-09.xlsx', 'PlanetaHuerto', 'PLANETA', 'PLANETA'],
  [worten, 'Worten 07-09.xlsx', 'Worten', 'WORTEN', 'WORTEN'],
  [mediamarkt, 'Mediamarkt 21-09.xlsx', 'MediaMarkt', 'MEDIAMARKT', 'MEDIAMARKT'],
]

for (const [config, input, file, stock, zip] of cases) {
  const inp = `MIRAKL/${input}`
  goldenSuite({
    config,
    date: new Date(2026, 11, 21),
    albNumber: 1,
    stock: [[inp, `MIRAKL/LISTADOS_STOCK_MIRAKL.txt#${stock}`]],
    labels: [[inp, `MIRAKL/ETIQUETAS_SEUR_${file}_21_12_2026.xlsx`]],
    albaran: { inputs: [inp], iva: `MIRAKL/IVA_${file}_SEMANA_52.xlsx`, zip: `MIRAKL/ALBARANES_${zip}.zip` },
    // Un pedido de 2 líneas: la app actual declara su total (40,98) dos veces
    ...(config === planetaHuerto ? { fixedGross: { PORTUGAL: 40.98 } } : {}),
    expectedNames: { labels: `ETIQUETAS_SEUR_${file}_21_12_2026.xlsx`, iva: `IVA_${file}_SEMANA_52.xlsx` },
  })
}

// Lo declarado tiene que ser la suma de los totales de los pedidos, contando cada pedido una vez
describe.skipIf(!hasGoldenDir())('Mirakl: lo declarado es lo que pagan los clientes', () => {
  const TOTAL = 'Importe total del pedido con IVA (gastos de envío incluidos)'
  const DAY = '22_12_2026/pedidos'
  const ofDay = (prefix: string) => `${DAY}/${readdirSync(golden(DAY)).find((f) => f.startsWith(prefix))}`
  const files: [PlatformConfig, () => string][] = [
    ...cases.filter(([c]) => c !== decathlon).map(([c, input]): [PlatformConfig, () => string] => [c, () => `MIRAKL/${input}`]),
    [carrefour, () => ofDay('Carre')],
    [leroyMerlin, () => ofDay('Leroy')],
    [sprinter, () => ofDay('Sprinter')],
    [planetaHuerto, () => ofDay('Planeta')],
    [worten, () => ofDay('Worten')],
  ]
  it.each(files.map(([c, f], i) => [`${c.name} ${i < 6 ? 'septiembre' : '22/12'}`, c, f] as const))('%s', (_, config, file) => {
    const rows = readPlatformRows(readBytes(golden(file())), config, 'orders')
    const totals = new Map(rows.map((r) => [r['Número de pedido'], Number(r[TOTAL])]))
    const { income } = buildAlbaran(prepareRows(rows, config, loadMaster(), 'albaran'), config, { date: new Date(2026, 11, 22), albNumber: 1 })
    const declared = Object.values(income).reduce((t, i) => t + i.gross, 0)
    expect(declared).toBeCloseTo([...totals.values()].reduce((t, n) => t + n, 0), 2)
  })
})
