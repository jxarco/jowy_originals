import { type OutputFile, readFirstSheetRows, type ReadOptions, type Row } from '@jowy/shared'

/** Lee varios xlsx, cada uno por separado. */
export async function readXlsxFiles(files: File[], options: ReadOptions): Promise<{ name: string; rows: Row[] }[]> {
  const out: { name: string; rows: Row[] }[] = []
  for (const file of files) {
    const lower = file.name.toLowerCase()
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.xlsm')) {
      throw new Error(`"${file.name}" no es un .xlsx`)
    }
    try {
      out.push({ name: file.name, rows: readFirstSheetRows(await file.arrayBuffer(), options) })
    } catch (e) {
      throw new Error(`No se pudo leer "${file.name}": ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  return out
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
