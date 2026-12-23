import { calculateShipping, carriersFor, mainOption, type MasterData, type Product, type Tariffs } from '@jowy/shared'

// Ayudas para el catálogo y la ficha de producto (datos de app/data/products.xlsx y las tarifas).

export const productPath = (sku: string) => `/productos/${encodeURIComponent(sku)}`
export const transportPath = (sku: string) => `/otros/transporte?sku=${encodeURIComponent(sku)}`

/** SKUs de plataforma que acaban en este producto, con su parte del precio si es un pack. */
export function platformSkusOf(master: MasterData, sku: string) {
  return Object.entries(master.skuMap)
    .filter(([, e]) => e.skus?.includes(sku))
    .map(([platformSku, e]) => ({ platformSku, ...e, share: e.skus && e.prices ? e.prices[e.skus.indexOf(sku)] : undefined }))
}

/** Destino de referencia de la estimación rápida de la ficha (decidido: Barcelona). */
export const REFERENCE_DESTINATION = { postalCode: '08001', city: 'Barcelona', country: 'España' } as const

export interface QuickQuote {
  carrier: string
  /** Precio final con combustible de su opción principal (la más barata; en CTT, la de 48 h). null = sin tarifa. */
  price: number | null
}

/** Coste de enviar `units` unidades al destino de referencia con cada transportista (como la calculadora). */
export function quickQuotes(tariffs: Tariffs, p: Product, units = 1): QuickQuote[] {
  const { postalCode, country } = REFERENCE_DESTINATION
  return carriersFor(country).map((carrier) => {
    const options = calculateShipping(tariffs, carrier, {
      dims: { width: p.ANCHO, height: p.GROSOR, depth: p.LARGO, weight: p.PESO },
      units,
      unitsPerPackage: p['UDS./BULTO'],
      postalCode,
      country,
    })
    const main = mainOption(options)
    return { carrier: main?.service ? `${carrier} ${main.service}` : carrier, price: main?.finalPrice ?? null }
  })
}
