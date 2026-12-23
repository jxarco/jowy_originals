import type { PlatformConfig } from '../engine/types'
import { carrefour, decathlon, leroyMerlin, planetaHuerto, sprinter, worten } from '../platforms/mirakl'
import { shein } from '../platforms/shein'
import { temu } from '../platforms/temu'
import { goldenSuite } from './suite'

// Seguimiento: pedidos del 22/12/2026, listados reales de SEUR (uno para todas) y CTT, y los ficheros que sacó la
// app actual ese día. TikTok tiene el suyo en tiktok.golden.test.ts; MediaMarkt, sin datos (activado igualmente).
const DIR = '22_12_2026'
const cases: [PlatformConfig, input: string, file: string, listado?: string, sinTracking?: number[]][] = [
  [shein, 'Shein 22-12 Dirección de pedido de exportación.xlsx', 'SEUR_SHEIN'],
  [temu, 'Temu 22-12order_export-BE5B288D2B1175A11F27E9280DD3D3DA5D2946.xlsx', 'CTT_Temu', 'ctt_trackings_2.xlsx'],
  [decathlon, 'Decat 22-12.xlsx', 'SEUR_Decathlon'],
  [carrefour, 'Carre 22-12.xlsx', 'SEUR_Carrefour'],
  // El primer pedido no está en el listado de SEUR: la app actual también lo dejó vacío
  [leroyMerlin, 'Leroy 22-12.xlsx', 'SEUR_LeroyMerlin', undefined, [0]],
  [sprinter, 'Sprinter 22-12.xlsx', 'SEUR_Sprinter'],
  [planetaHuerto, 'Planeta 22-12.xlsx', 'SEUR_PlanetaHuerto'],
  [worten, 'Worten 22-12.xlsx', 'SEUR_Worten'],
]

for (const [config, input, file, listado = 'seur_trackings.xlsx', trackingMissing] of cases) {
  const output = `NUMERODEGUIA_${file}_22_12_2026.xlsx`
  goldenSuite({
    config,
    date: new Date(2026, 11, 22),
    albNumber: 1,
    tracking: [[`${DIR}/pedidos/${input}`, `${DIR}/trackings/${listado}`, `${DIR}/seguimientos/${output}`]],
    trackingMissing,
    expectedNames: { tracking: output },
  })
}
