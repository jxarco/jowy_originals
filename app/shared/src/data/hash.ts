// Huella de una versión de datos maestros. Aparte de dataset.ts para que el Worker (api/src/master.ts) la use sin
// cargar SheetJS.

/** Huella corta del contenido (FNV-1a de 64 bits sobre el JSON, en hex). */
export function contentHash(content: unknown): string {
  const s = JSON.stringify(content)
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 16777619)
    h2 = Math.imul(h2 ^ c, 2246822519)
  }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0')
}
