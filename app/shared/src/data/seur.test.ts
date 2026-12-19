import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { describe, expect, it } from 'vitest'
import { writeTariffWorkbook } from './workbook'
import { DEFAULT_SEUR_COLUMNS, isSeurTitleWorkbook, parseSeurTitleWorkbook, parseSeurWorkbook, writeSeurTitleWorkbook } from './seur'

// La tarifa de SEUR de 2026 tal como sale en el PDF (dos tablas, precios como texto "3,4 €", última fila con el
// €/kg en el texto), comparada con app/data/seur.xlsx (sacado del mismo PDF).

const seurXlsx = readFileSync(fileURLToPath(new URL('../../../data/seur.xlsx', import.meta.url)))
const seur = parseSeurWorkbook(seurXlsx, DEFAULT_SEUR_COLUMNS)
const KG = ['Hasta 1 kg', 'Hasta 3 kg', 'Hasta 5 kg', 'Hasta 7 kg', 'Hasta 10 kg', 'Hasta 15 kg', 'Hasta 20 kg', 'Hasta 25 kg', 'Hasta 30 kg', 'Hasta 40 kg', 'Hasta 60 kg']
const LAST = 'Hasta 99.999,999 kg'

// Columnas del PDF 2026: [título, precios hasta 60 kg, última celda]
type Col = [string, string[], string]
const P1 = ['3,4', '3,6', '4,44', '4,95', '5,34', '7,63', '9,28', '10,96', '13', '16,64', '36,64']
const P2 = ['3,4', '3,6', '4,44', '5,34', '6,24', '7,63', '9,28', '10,96', '13', '16,64', '36,64']
const P4 = ['3,91', '4,14', '5,11', '6,14', '7,17', '8,77', '10,67', '12,6', '14,95', '19,14', '42,14']
const P5 = ['4,84', '5,88', '6,84', '8,46', '9,76', '12,31', '14,84', '17,38', '19,92', '24,81', '44,81']
const P6 = ['8,21', '13,32', '18,32', '24,6', '30,87', '43,42', '55,97', '68,51', '81,06', '106,16', '106,16']
const P7 = ['15,3', '17,36', '19,34', '21,81', '24,27', '29,21', '34,14', '39,08', '44,01', '53,91', '53,91']
const last = (base: string, perKg: string, from: number) => `${base} €\n${perKg} €/kg\nDesde ${from} kg`
const TABLE1: Col[] = [
  ['Area BCN', P1, last('36,64', '0,44', 60)],
  ['Corto España Penínsular', P2, last('36,64', '0,44', 60)],
  ['Largo España Penínsular', P2, last('36,64', '0,44', 60)],
  ['Largo España Pen Portugal', P4, last('42,14', '0,51', 60)],
  ['Medio Baleares', P5, last('44,81', '0,52', 60)],
]
const TABLE2: Col[] = [
  ['Medio España Penínsular', P2, last('36,64', '0,44', 60)],
  ['Pen con Canarias Menores', P6, last('106,16', '2,51', 40)],
  ['Península Ceuta', P7, last('53,91', '0,99', 40)],
  ['Península con Canarias Mayores', P6, last('106,16', '2,51', 40)],
  ['Península Meilla', P7, last('53,91', '0,99', 40)],
]

const table = (cols: Col[]) => [
  ['ENTREGA PARTICULARES [P,L]'],
  ['Kilos', ...cols.map((c) => c[0])],
  ...KG.map((kg, i) => [kg, ...cols.map((c) => `${c[1][i]} €`)]),
  [LAST, ...cols.map((c) => c[2])],
]

function workbook(rows: unknown[][]): Uint8Array {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Hoja1')
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as Uint8Array
}

const pdf2026 = workbook([...table(TABLE1), [], ...table(TABLE2), [], ['Reembolso 2.20% Mínimo 2.49 € Máximo 122.22 €']])

describe('tarifa de SEUR por títulos', () => {
  it('el PDF de 2026 da lo mismo que app/data/seur.xlsx', () => {
    expect(isSeurTitleWorkbook(pdf2026)).toBe(true)
    expect(isSeurTitleWorkbook(seurXlsx)).toBe(true)
    // Algunos precios a mano, por zona (PDF 2026)
    expect([seur[1]!['1'], seur[4]!['60'], seur[5]!['max'], seur[6]!['40'], seur[7]!['1']]).toEqual([3.4, 42.14, 0.52, 106.16, 15.3])
    const r = parseSeurTitleWorkbook(pdf2026, DEFAULT_SEUR_COLUMNS)
    expect(r.issues).toEqual([])
    expect(r.prices).toEqual(seur)
  })

  it('descargar y volver a subir no cambia nada', () => {
    const prices = seur
    // El formato antiguo por zonas (columnas 1 a 7) no se toma por uno de títulos
    expect(isSeurTitleWorkbook(writeTariffWorkbook('SEUR', prices))).toBe(false)
    const out = writeSeurTitleWorkbook(prices, DEFAULT_SEUR_COLUMNS)
    expect(isSeurTitleWorkbook(out)).toBe(true)
    const r = parseSeurTitleWorkbook(out, DEFAULT_SEUR_COLUMNS)
    expect(r.issues).toEqual([])
    expect(r.prices).toEqual(prices)
  })

  it('una sola tabla con todas las columnas, sin tildes ni mayúsculas', () => {
    const cols = [...TABLE1, ...TABLE2].map(([t, p, l]) => [t.toUpperCase().replace('Í', 'I'), p, l] as Col)
    const r = parseSeurTitleWorkbook(workbook(table(cols)), DEFAULT_SEUR_COLUMNS)
    expect(r.prices).toEqual(seur)
  })

  it('título que no está en la relación: error y se dice cuál', () => {
    const cols = TABLE1.map((c) => (c[0] === 'Medio Baleares' ? (['Largo Baleares', c[1], c[2]] as Col) : c))
    const r = parseSeurTitleWorkbook(workbook([...table(cols), ...table(TABLE2)]), DEFAULT_SEUR_COLUMNS)
    expect(r.prices).toBeNull()
    expect(r.unknown).toEqual(['Largo Baleares'])
    // Asignada a la zona 5, ya se lee
    const ok = parseSeurTitleWorkbook(workbook([...table(cols), ...table(TABLE2)]), [...DEFAULT_SEUR_COLUMNS, { title: 'Largo Baleares', zone: 5 }])
    expect(ok.prices).toEqual(seur)
  })

  it('columnas de la misma zona con precios distintos: aviso; zona sin columna: error', () => {
    const cols = TABLE2.map((c) => (c[0] === 'Península Meilla' ? ([c[0], c[1].map((p, i) => (i === 0 ? '16' : p)), c[2]] as Col) : c))
    const r = parseSeurTitleWorkbook(workbook([...table(TABLE1), ...table(cols)]), DEFAULT_SEUR_COLUMNS)
    expect(r.issues.map((i) => i.level)).toEqual(['warning'])
    expect(r.prices?.[7]?.['1']).toBe(15.3)

    const noPortugal = parseSeurTitleWorkbook(workbook([...table(TABLE1.filter((c) => !c[0].includes('Portugal'))), ...table(TABLE2)]), DEFAULT_SEUR_COLUMNS)
    expect(noPortugal.prices).toBeNull()
    expect(noPortugal.issues[0]!.message).toContain('zona 4')
  })

  it('precio que no es un número: error', () => {
    const cols = TABLE1.map((c, i) => (i === 0 ? ([c[0], c[1].map((p, j) => (j === 2 ? 'consultar' : p)), c[2]] as Col) : c))
    const r = parseSeurTitleWorkbook(workbook([...table(cols), ...table(TABLE2)]), DEFAULT_SEUR_COLUMNS)
    expect(r.prices).toBeNull()
    expect(r.issues[0]!.message).toContain('Hasta 5 kg')
  })
})
