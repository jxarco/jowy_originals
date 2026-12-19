import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import * as XLSX from 'xlsx'
import { type MasterData, parseProductsWorkbook } from '../master'

// Tests golden: comparan la salida de la app nueva con exports reales de la app actual.
// Los ficheros tienen datos personales: viven fuera de git (export_tests/ está en .gitignore).
// Si no existe la carpeta (p. ej. en otro ordenador), los tests se saltan; si existe y falta un fichero, fallan.

export const REPO_ROOT = path.resolve(__dirname, '../../../..')
export const GOLDEN_DIR = process.env.JOWY_GOLDEN_DIR ?? path.join(REPO_ROOT, 'export_tests')

export const golden = (name: string) => path.join(GOLDEN_DIR, name)
export const hasGoldenDir = () => existsSync(GOLDEN_DIR)
export const missingGolden = (...names: string[]) => names.filter((n) => !existsSync(golden(n)))

export function loadMaster(): MasterData {
  return parseProductsWorkbook(readFileSync(path.join(REPO_ROOT, 'app/data/products.xlsx')))
}

export const readBytes = (file: string) => new Uint8Array(readFileSync(file))

/** Todas las hojas de un xlsx como matrices de valores (tal cual, sin formatear), para comparar. */
export function sheetsOf(bytes: Uint8Array): Record<string, unknown[][]> {
  const wb = XLSX.read(bytes, { type: 'array' })
  const out: Record<string, unknown[][]> = {}
  for (const name of wb.SheetNames) {
    out[name] = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name]!, { header: 1, raw: true, defval: null })
  }
  return out
}
