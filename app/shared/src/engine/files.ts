import JSZip from 'jszip'
import { formatFileDate } from '../util/dates'
import { removeWhiteSpaces } from '../util/format'
import { type AoA, writeSingleSheet, writeWorkbook } from '../xlsx'
import { AlbaranError, type AlbaranResult, countriesWithAlbaran } from './albaran'
import type { PlatformConfig } from './types'

// Ficheros que se descargan, con los mismos nombres que la app actual.

export interface OutputFile {
  filename: string
  bytes: Uint8Array
}

export function labelsFile(config: PlatformConfig, data: AoA, today: Date): OutputFile {
  const carrier = config.labels?.carrier ?? 'SEUR'
  return { filename: `ETIQUETAS_${carrier}_${removeWhiteSpaces(config.name)}_${formatFileDate(today)}.xlsx`, bytes: writeSingleSheet(data) }
}

export function trackingFile(config: PlatformConfig, data: AoA, today: Date): OutputFile {
  const carrier = config.tracking?.carrier ?? 'SEUR'
  return { filename: `NUMERODEGUIA_${carrier}_${removeWhiteSpaces(config.name)}_${formatFileDate(today)}.xlsx`, bytes: writeSingleSheet(data) }
}

export function ivaFile(config: PlatformConfig, result: AlbaranResult): OutputFile {
  const sheets = config.countries.map((country) => ({ name: country, data: result.iva[country] ?? [] }))
  return { filename: `IVA_${removeWhiteSpaces(config.name)}_SEMANA_${result.week}.xlsx`, bytes: writeWorkbook(sheets) }
}

/** Sin los códigos o el % de transporte, el fichero saldría mal: no se genera. */
function requireData(result: AlbaranResult, country: string) {
  const missing = result.missing[country]
  if (missing) throw new AlbaranError(`${country}: falta ${missing.join(', ')}.`)
}

export function lalFile(result: AlbaranResult, country: string): OutputFile {
  requireData(result, country)
  return { filename: 'LAL.xlsx', bytes: writeSingleSheet(result.lal[country] ?? []) }
}

export function albFile(result: AlbaranResult, country: string): OutputFile {
  requireData(result, country)
  return { filename: 'ALB.xlsx', bytes: writeSingleSheet(result.alb[country] ?? []) }
}

/** ALBARANES.zip: una carpeta por país con LAL.xlsx y ALB.xlsx (se saltan los países sin líneas). */
export async function albaranesZip(result: AlbaranResult): Promise<OutputFile> {
  const zip = new JSZip()
  for (const country of countriesWithAlbaran(result)) {
    const folder = zip.folder(country)!
    folder.file('LAL.xlsx', lalFile(result, country).bytes)
    folder.file('ALB.xlsx', albFile(result, country).bytes)
  }
  return { filename: 'ALBARANES.zip', bytes: await zip.generateAsync({ type: 'uint8array' }) }
}
