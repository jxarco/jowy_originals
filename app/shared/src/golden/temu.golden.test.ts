import { temu } from '../platforms/temu'
import { goldenSuite } from './suite'

// Generados con la app actual el 19/12/2026, albarán nº 10 (v1.9; IVA y albaranes regenerados con la v1.10 tras arreglar B21).
// El seguimiento, en tracking.golden.test.ts.
goldenSuite({
  config: temu,
  date: new Date(2026, 11, 19),
  albNumber: 10,
  stock: [
    ['TEMU/INPUT_PEDIDOS_TEMU_1.xlsx', 'TEMU/OUTPUT_STOCK_TEMU_1.txt'],
    ['TEMU/INPUT_PEDIDOS_TEMU_2.xlsx', 'TEMU/OUTPUT_STOCK_TEMU_2.txt'],
  ],
  labels: [
    ['TEMU/INPUT_PEDIDOS_TEMU_1.xlsx', 'TEMU/OUTPUT_ETIQUETAS_TEMU_1.xlsx'],
    ['TEMU/INPUT_PEDIDOS_TEMU_2.xlsx', 'TEMU/OUTPUT_ETIQUETAS_TEMU_2.xlsx'],
  ],
  albaran: {
    inputs: ['TEMU/INPUT_PEDIDOS_TEMU_1.xlsx', 'TEMU/INPUT_PEDIDOS_TEMU_2.xlsx'],
    iva: 'TEMU/OUTPUT_IVA_TEMU.xlsx',
    zip: 'TEMU/OUTPUT_ALBARANES_TEMU.zip',
  },
  expectedNames: { labels: 'ETIQUETAS_CTT_Temu_19_12_2026.xlsx', iva: 'IVA_Temu_SEMANA_51.xlsx' },
})
