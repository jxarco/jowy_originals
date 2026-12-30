import { miravia } from '../platforms/miravia'
import { goldenSuite } from './suite'

// Generados con la app actual (v1.10) el 21/12/2026, albarán nº 10. Solo IVA/Albarán: el export no trae pedidos
// pendientes (Pedidos y Stock salen vacíos en las dos apps). Miravia no tiene etiquetas ni seguimiento (lo hacen ellos).
goldenSuite({
  config: miravia,
  date: new Date(2026, 11, 21),
  albNumber: 10,
  albaran: {
    inputs: ['MIRAVIA/INPUT_PEDIDOS_MIRAVIA.xlsx'],
    iva: 'MIRAVIA/OUTPUT_IVA_MIRAVIA.xlsx',
    zip: 'MIRAVIA/OUTPUT_ALBARANES_MIRAVIA.zip',
  },
  expectedNames: { iva: 'IVA_Miravia_SEMANA_52.xlsx' },
  // B34: en la app actual P03 es de Fucklook y un artículo PT- (mascotas) no tiene línea; el P04 se queda su parte con IVA
  transportLines: [
    { brand: 'JW', code: 'P01', name: 'Transporte Jowy' },
    { brand: 'HG', code: 'P02', name: 'Transporte HxG' },
    { brand: 'FL', code: 'P03', name: 'Transporte Fucklook' },
    { brand: 'BY', code: 'P04', name: 'Transporte Bathby' },
  ],
  lalAlbGap: { 'ESPAÑA': 0.6 },
})
