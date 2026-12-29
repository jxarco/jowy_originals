// Normalización de campos de los exports (equivale a mapZipCode y al saneado de teléfono y PVP
// de BaseApp.showAlbaranRelatedInfo en la app actual).

/** CP sin espacios ni guiones. A diferencia de la app actual, no rompe con números ni valores vacíos. */
export function normalizeZipCode(zip: unknown): string {
  if (zip === undefined || zip === null) return ''
  return String(zip).replaceAll(/[ -]/g, '')
}

/** Teléfono sin paréntesis. */
export function normalizePhone(phone: unknown): string {
  if (phone === undefined || phone === null) return ''
  return String(phone).replace(/[()]/g, '')
}

/**
 * Precio a número: acepta "12,50 €", "12.50", 12.5...
 * Devuelve NaN si no se puede interpretar, para que la validación lo detecte.
 */
export function parsePrice(value: unknown): number {
  if (typeof value === 'number') return value
  if (value === undefined || value === null) return Number.NaN
  const str = String(value).replace('€', '').replace(',', '.').trim()
  if (str === '') return Number.NaN
  return Number(str)
}

/** Precio de un export, listo para parseFloat: sin € y con punto decimal. Lo que no es texto se deja igual. */
export function normalizePrice(price: unknown): unknown {
  return typeof price === 'string' ? price.replace('€', '').replace(',', '.').trim() : price
}
