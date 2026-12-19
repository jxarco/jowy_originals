import { shein } from '../platforms/shein'
import { goldenSuite } from './suite'

// Generados con la app actual (v1.9) el 19/12/2026, albarán nº 10. IVA y ZIP: los dos inputs juntos.
goldenSuite({
  config: shein,
  date: new Date(2026, 11, 19),
  albNumber: 10,
  stock: [
    ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/OUTPUT_STOCK_SHEIN.txt'],
    ['SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx', 'SHEIN/OUTPUT_STOCK_SHEIN_2.txt'],
  ],
  labels: [
    ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/OUTPUT_ETIQUETAS_SHEIN_1.xlsx'],
    ['SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx', 'SHEIN/OUTPUT_ETIQUETAS_SHEIN_2.xlsx'],
  ],
  albaran: {
    inputs: ['SHEIN/INPUT_PEDIDOS_SHEIN.xlsx', 'SHEIN/INPUT_PEDIDOS_SHEIN_2.xlsx'],
    iva: 'SHEIN/OUTPUT_IVA_SHEIN.xlsx',
    zip: 'SHEIN/OUTPUT_ALBARANES_SHEIN.zip',
  },
  expectedNames: { labels: 'ETIQUETAS_SEUR_SHEIN_19_12_2026.xlsx', iva: 'IVA_SHEIN_SEMANA_51.xlsx' },
})
