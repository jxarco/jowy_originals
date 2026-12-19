import JSZip from 'jszip'
import { CALC_CARRIERS } from '../calculator'
import type { OutputFile } from '../engine/files'
import type { DatasetContent } from './dataset'
import { diffDatasets } from './diff'
import { patchProductsWorkbook, writeTariffWorkbook } from './workbook'

// Ficheros para sustituir en data/ (mientras no exista R2): solo los que cambian respecto a los del repo.

const TARIFF_FILE = { CBL: 'cbl.xlsx', SEUR: 'seur.xlsx', SALVAT: 'salvat.xlsx' } as const

export function changedDataFiles(repoProducts: ArrayBuffer | Uint8Array, repo: DatasetContent, next: DatasetContent): OutputFile[] {
  const d = diffDatasets(repo, next)
  const out: OutputFile[] = []
  if (d.products.length || d.skuMap.length || d.messages.length) out.push({ filename: 'products.xlsx', bytes: patchProductsWorkbook(repoProducts, next) })
  for (const c of CALC_CARRIERS) {
    if (d.tariffs.some((t) => t.carrier === c)) out.push({ filename: TARIFF_FILE[c], bytes: writeTariffWorkbook(c, next.tariffs[c]) })
  }
  // El perfil todavía vive en el código: se entrega como JSON para pasarlo a mano (accounting/codes.ts, transport.ts)
  if (d.profile.length) out.push({ filename: 'perfil.json', bytes: new TextEncoder().encode(JSON.stringify(next.profile, null, 2)) })
  return out
}

export async function zipFiles(name: string, files: readonly OutputFile[]): Promise<OutputFile> {
  const zip = new JSZip()
  for (const f of files) zip.file(f.filename, f.bytes)
  return { filename: name, bytes: await zip.generateAsync({ type: 'uint8array' }) }
}
