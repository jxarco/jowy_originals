import { tiktok } from '../platforms/tiktok'
import { goldenSuite } from './suite'

// Generados con la app actual (v1.9) el 19/12/2026, albarán nº 10.
goldenSuite({
  config: tiktok,
  date: new Date(2026, 11, 19),
  albNumber: 10,
  stock: [['TIKTOK/INPUT_PEDIDOS_TIKTOK.xlsx', 'TIKTOK/OUTPUT_STOCK_TIKTOK.txt']],
  labels: [['TIKTOK/INPUT_PEDIDOS_TIKTOK.xlsx', 'TIKTOK/OUTPUT_ETIQUETAS_TIKTOK.xlsx']],
  tracking: [['TIKTOK/INPUT_PEDIDOS_TIKTOK.xlsx', 'TIKTOK/INPUT_SEGUIMIENTO_TIKTOK.xlsx', 'TIKTOK/OUTPUT_SEGUIMIENTO_TIKTOK.xlsx']],
  albaran: {
    inputs: ['TIKTOK/INPUT_PEDIDOS_TIKTOK.xlsx'],
    iva: 'TIKTOK/OUTPUT_IVA_TIKTOK.xlsx',
    zip: 'TIKTOK/OUTPUT_ALBARANES_TIKTOK.zip',
  },
  expectedNames: { labels: 'ETIQUETAS_CTT_TikTok_19_12_2026.xlsx', iva: 'IVA_TikTok_SEMANA_51.xlsx', tracking: 'NUMERODEGUIA_CTT_TikTok_19_12_2026.xlsx' },
})
