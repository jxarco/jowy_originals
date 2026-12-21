import { describe, expect, it } from 'vitest'
import { isSeurLabelsFile, labelsToRows, packerFile, packSeurLabels, SEUR_PACKER_COLUMNS } from './packer'

describe('packSeurLabels', () => {
  it('ordena por SKU, respeta el orden de carga en empates y pone "?" en lo que falta', () => {
    const out = packSeurLabels([
      { 'Número del pedido': 'A', 'SKU del vendedor': 'JW-B' },
      { 'Número del pedido': 'B', 'SKU del vendedor': 'BY-A' },
      { 'Número del pedido': 'C', 'SKU del vendedor': 'JW-B' },
      { 'Número del pedido': 'D' },
    ])
    expect(out[0]).toEqual([...SEUR_PACKER_COLUMNS])
    expect(out.slice(1).map((r) => r[0])).toEqual(['D', 'B', 'A', 'C'])
    expect(out[4]![3]).toBe('?')
  })

  it('las etiquetas generadas pasan a texto, como al exportarlas y volverlas a cargar', () => {
    const rows = labelsToRows([['SKU del vendedor', 'Bultos', 'Código Postal'], ['JW-A', 2, '08001']])
    expect(rows).toEqual([{ 'SKU del vendedor': 'JW-A', Bultos: '2', 'Código Postal': '08001' }])
  })

  it('reconoce un fichero de etiquetas SEUR por sus columnas', () => {
    expect(isSeurLabelsFile([{ 'Número del pedido': 'A', Bultos: '1', 'SKU del vendedor': 'X', 'Código Postal': '1' }])).toBe(true)
    expect(isSeurLabelsFile([{ 'Número del pedido': 'A', 'SKU del vendedor': 'X', 'Código Postal': '1' }])).toBe(false)
  })

  it('nombre del fichero', () => {
    expect(packerFile([], new Date(2026, 11, 21)).filename).toBe('ETIQUETAS_SEUR_TODOS_21_12_2026.xlsx')
  })
})
