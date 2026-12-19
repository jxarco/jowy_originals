// Utilidades copiadas tal cual de la app actual (lexgui y src/utils.js): el resultado tiene que ser idéntico.

/** Igual que LX.round: redondeo a `precision` decimales (2 por defecto); con 0, trunca hacia abajo. */
export function round(value: number, precision?: number): number {
  return precision === 0 ? Math.floor(value) : +value.toFixed(precision ?? 2)
}

/** Igual que LX.toTitleCase: "SHEIN" → "Shein", "leroy-merlin" → "Leroy Merlin". */
export function toTitleCase(str: string): string {
  return str.replace(/-/g, ' ').toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
}

export function removeWhiteSpaces(str: string): string {
  return str.replace(/\s+/g, '')
}

/** Quita las etiquetas HTML de un texto (como LX.stripTags). */
export function stripTags(str: string): string {
  return str.replace(/<[^>]*>/g, '')
}
