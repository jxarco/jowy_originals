import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'
import { describe, expect, it } from 'vitest'
import { applyOverrides, backupFiles, backupIsExact, BACKUP_FILES, contentOf, type DatasetContent, datasetFromFiles, diffDatasets, isEmptyDiff, overridesBetween, readBackup, zipFiles } from './index'

const file = (name: string) => readFileSync(fileURLToPath(new URL(`../../../data/${name}`, import.meta.url)))
const products = file('products.xlsx')
const initial = contentOf(datasetFromFiles({ products, tariffs: { CBL: file('cbl.xlsx'), SEUR: file('seur.xlsx'), SALVAT: file('salvat.xlsx'), CTT: file('ctt.xlsx') } }, { createdAt: '', author: null, note: null }))

/** Datos con un cambio, un alta y una baja de cada cosa. */
function edited(): DatasetContent {
  const c = structuredClone(initial)
  c.products[0]!.weight = 99.55
  c.products.splice(3, 1)
  c.products.push({ ...c.products[1]!, sku: 'PRUEBA-1', description: 'Ñandú "10 kg"', exclude: true, unitsPerPackage: 0.5 })
  c.skuMap.splice(2, 1)
  c.skuMap.push({ platformSku: '0012345', skus: [c.products[0]!.sku, 'PRUEBA-1'], prices: [0.3, 0.7], quantity: 2 })
  c.messages[0]!.message = 'Hola\nsegunda línea'
  c.messages.push({ title: 'Prueba', message: 'Texto', type: null, image: null })
  c.tariffs.CBL[1]!.max = 0.77
  c.tariffs.SEUR[3]!.max = 0.88
  c.tariffs.SALVAT[1]![Object.keys(c.tariffs.SALVAT[1]!).pop()!] = 1234.56
  c.profile.agentCodes.shein = '777'
  c.profile.alwaysCbl.push('PRUEBA-1')
  c.profile.defaultEmail = { address: 'otro@example.com', platforms: ['shein'] }
  return c
}
const zipOf = async (c: DatasetContent) => (await zipFiles('x.zip', backupFiles(products, c))).bytes as Uint8Array
const same = (a: DatasetContent, b: DatasetContent) => expect(isEmptyDiff(diffDatasets(a, b))).toBe(true)

/** El mismo ZIP con algún fichero cambiado (null = quitarlo). */
async function altered(zip: Uint8Array, changes: Record<string, string | Uint8Array | null>, folder = '') {
  const from = await JSZip.loadAsync(zip)
  const to = new JSZip()
  for (const f of Object.values(from.files)) if (!(f.name in changes)) to.file(folder + f.name, await f.async('uint8array'))
  for (const [n, b] of Object.entries(changes)) if (b !== null) to.file(folder + n, b)
  return to.generateAsync({ type: 'uint8array' })
}

describe('copia de seguridad', () => {
  it('lleva siempre todos los ficheros y se lee igual', async () => {
    for (const c of [initial, edited()]) {
      const zip = await zipOf(c)
      expect(Object.keys((await JSZip.loadAsync(zip)).files)).toEqual(BACKUP_FILES)
      const r = await readBackup(zip, initial)
      expect(r.missing).toEqual([])
      same(r.content, c)
      expect(await backupIsExact(zip, c)).toBe(true)
    }
  })

  it('subirla deja los datos como estaban, también lo añadido y quitado después', async () => {
    const zip = await zipOf(initial)
    const now = edited()
    const ov = overridesBetween(now, (await readBackup(zip, now)).content)
    same(applyOverrides(now, ov), initial)
    expect(overridesBetween(initial, (await readBackup(zip, initial)).content)).toEqual({})
  })

  it('el orden de los campos no cuenta como cambio', () => {
    const c = structuredClone(initial)
    c.products[0] = Object.fromEntries(Object.entries(c.products[0]!).reverse()) as never
    expect(overridesBetween(initial, c)).toEqual({})
  })

  it('si falta un fichero, esa parte se queda como está', async () => {
    const now = edited()
    const zip = await altered(await zipOf(initial), { 'perfil.json': null, 'seur.xlsx': null })
    const r = await readBackup(zip, now)
    expect(r.missing).toEqual(['seur.xlsx', 'perfil.json'])
    expect(r.content.profile).toEqual(now.profile)
    expect(r.content.tariffs.SEUR).toEqual(now.tariffs.SEUR)
    expect(r.content.tariffs.CBL).toEqual(initial.tariffs.CBL)
  })

  it('una copia de antes de CTT sigue valiendo', async () => {
    const r = await readBackup(await altered(await zipOf(edited()), { 'ctt.xlsx': null }), initial)
    expect(r.missing).toEqual(['ctt.xlsx'])
    expect(r.content.tariffs.CTT).toEqual(initial.tariffs.CTT)
  })

  it('vale dentro de una carpeta y con la marca del Bloc de notas', async () => {
    const zip = await altered(await zipOf(initial), { 'perfil.json': `\uFEFF${JSON.stringify(initial.profile)}` }, 'copia/')
    same((await readBackup(zip, edited())).content, initial)
  })

  it('una copia rota da error con el fichero', async () => {
    const zip = await zipOf(initial)
    const fails = async (z: Uint8Array | Promise<Uint8Array>, msg: RegExp) => expect(readBackup(await z, initial)).rejects.toThrow(msg)
    await fails(new Uint8Array([1, 2, 3]), /no es un ZIP/)
    await fails(new JSZip().file('otro.txt', 'x').generateAsync({ type: 'uint8array' }), /no es una copia/)
    await fails(altered(zip, { 'perfil.json': '{ roto' }), /^perfil\.json: no se puede leer/)
    await fails(altered(zip, { 'perfil.json': JSON.stringify({ ...initial.profile, agentCodes: { shein: 5 } }) }), /agentCodes/)
    // Otro Excel con el nombre de products.xlsx: no puede pasar por "borrar todos los productos"
    await fails(altered(zip, { 'products.xlsx': file('cbl.xlsx') }), /^products\.xlsx: en la hoja 1 faltan/)
    await fails(altered(zip, { 'cbl.xlsx': products }), /^cbl\.xlsx: /)
  })

  it('al descargar, detecta si algo no se conserva', async () => {
    const c = edited()
    // Una zona de SEUR sin ninguna columna no se puede escribir en el Excel
    c.profile.seurColumns = c.profile.seurColumns!.map((x) => (x.zone === 5 ? { ...x, zone: null } : x))
    expect(await backupIsExact(await zipOf(c), c)).toBe(false)
  })
})
