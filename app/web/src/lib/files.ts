import { type OutputFile, readFirstSheetRows, type ReadOptions, type Row } from '@jowy/shared'

/** Lee uno o varios xlsx y junta sus filas (como al arrastrar varios ficheros en la app actual). */
export async function readXlsxFiles(files: File[], options: ReadOptions): Promise<{ rows: Row[]; names: string[] }> {
  const rows: Row[] = []
  for (const file of files) {
    const name = file.name.toLowerCase()
    if (!name.endsWith('.xlsx') && !name.endsWith('.xlsm')) {
      throw new Error(`"${file.name}" no es un .xlsx`)
    }
    try {
      rows.push(...readFirstSheetRows(await file.arrayBuffer(), options))
    } catch (e) {
      throw new Error(`No se pudo leer "${file.name}": ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return { rows, names: files.map((f) => f.name) }
}

export function downloadFile(file: OutputFile) {
  const blob = new Blob([file.bytes as BlobPart])
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = file.filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export async function copyToClipboard(text: string) {
  await navigator.clipboard.writeText(text)
}
