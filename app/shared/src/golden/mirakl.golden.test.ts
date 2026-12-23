import type { PlatformConfig } from '../engine/types'
import { carrefour, decathlon, leroyMerlin, mediamarkt, planetaHuerto, sprinter, worten } from '../platforms/mirakl'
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
    expectedNames: { labels: `ETIQUETAS_SEUR_${file}_21_12_2026.xlsx`, iva: `IVA_${file}_SEMANA_52.xlsx` },
  })
}
