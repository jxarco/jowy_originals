// Fechas con los mismos formatos que la app actual.

/** "19/12/2026" sin ceros a la izquierda en día y mes ("5/1/2027"): el formato del albarán. */
export function formatDateDMY(date: Date): string {
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`
}

/** "05/01/2027", con ceros: la columna FECHA del listado de stock. */
export function formatDateDMYPadded(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${date.getFullYear()}`
}

/** "05_01_2027": la fecha en los nombres de fichero. */
export function formatFileDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0')
  const mm = String(date.getMonth() + 1).padStart(2, '0')
  return `${dd}_${mm}_${date.getFullYear()}`
}

/** "d/m/yyyy" → Date (hora local). Devuelve null si no es una fecha válida. */
export function parseDateDMY(str: string): Date | null {
  const [d, m, y] = str.split('/').map((s) => Number.parseInt(s, 10))
  if (!d || !m || !y) return null
  const date = new Date(y, m - 1, d)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Semana ISO (lunes = primer día), igual que Utils.getWeekNumber. */
export function getWeekNumber(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
}
