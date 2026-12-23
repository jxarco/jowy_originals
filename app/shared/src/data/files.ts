import JSZip from 'jszip'
import { CALC_CARRIERS } from '../calculator'
import type { OutputFile } from '../engine/files'
import type { DatasetContent } from './dataset'
import { diffDatasets } from './diff'
import { seurColumnsOf, writeSeurTitleWorkbook } from './seur'
import { patchProductsWorkbook, writeTariffWorkbook } from './workbook'

// Ficheros para sustituir en app/data/ (en local, al guardar): solo los que cambian respecto a los del repo. La copia
// de seguridad, con todos, está en backup.ts.

export const TARIFF_FILE = { CBL: 'cbl.xlsx', SEUR: 'seur.xlsx', SALVAT: 'salvat.xlsx', CTT: 'ctt.xlsx' } as const

export function changedDataFiles(repoProducts: ArrayBuffer | Uint8Array, repo: DatasetContent, next: DatasetContent): OutputFile[] {
  const d = diffDatasets(repo, next)
  const out: OutputFile[] = []
  if (d.products.length || d.skuMap.length || d.messages.length) out.push({ filename: 'products.xlsx', bytes: patchProductsWorkbook(repoProducts, next) })
  // SEUR también cambia si cambian los títulos de sus columnas
  const seurColumns = JSON.stringify(seurColumnsOf(repo.profile)) !== JSON.stringify(seurColumnsOf(next.profile))
  for (const c of CALC_CARRIERS) {
    if (!d.tariffs.some((t) => t.carrier === c) && !(c === 'SEUR' && seurColumns)) continue
    const bytes = c === 'SEUR' ? writeSeurTitleWorkbook(next.tariffs.SEUR, seurColumnsOf(next.profile)) : writeTariffWorkbook(c, next.tariffs[c])
    out.push({ filename: TARIFF_FILE[c], bytes })
  }
  // Los valores iniciales del perfil viven en el código: se entrega como JSON para pasarlo a mano (accounting/codes.ts, transport.ts)
  if (d.profile.length) out.push({ filename: 'perfil.json', bytes: new TextEncoder().encode(JSON.stringify(next.profile, null, 2)) })
  return out
}

export async function zipFiles(name: string, files: readonly OutputFile[]): Promise<OutputFile> {
  const zip = new JSZip()
  for (const f of files) zip.file(f.filename, f.bytes)
  return { filename: name, bytes: await zip.generateAsync({ type: 'uint8array' }) }
}
