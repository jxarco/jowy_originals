import { type CompanyProfile, defaultProfile } from './profile'
import { readWorkbook, sheetRows, type Row } from './xlsx'

// Datos maestros de data/products.xlsx (equivale a Data.load de src/data.js).

export interface Product extends Row {
  'CÓDIGO': string
  'DESCRIPCIÓN'?: string
  ANCHO: number
  GROSOR: number
  LARGO: number
  PESO: number
  'UDS./BULTO': number
  EXCLUIR: boolean
}

export interface SkuMapEntry {
  /** SKUs internos. Más de uno = pack que se reparte en varios productos. */
  skus: string[] | undefined
  /** Parte del precio que corresponde a cada SKU (suman 1). */
  prices: number[] | undefined
  /** Unidades del pack (p. ej. "pack de 2"). */
  quantity: number
}

export interface AcMessage {
  title: string
  message: string
  type: string
  image?: string
}

export interface MasterData {
  /** Productos por código interno. */
  products: Record<string, Product>
  /** SKU de plataforma → SKU(s) interno(s). */
  skuMap: Record<string, SkuMapEntry>
  acMessages: Record<string, AcMessage>
  /** Códigos de contabilidad, % de transporte y reglas de CBL. */
  profile: CompanyProfile
}

/** Datos maestros a partir de products.xlsx, con el perfil de empresa inicial (no está en el Excel). */
export function parseProductsWorkbook(data: ArrayBuffer | Uint8Array): MasterData {
  const workbook = readWorkbook(data)
  const products: Record<string, Product> = {}
  const skuMap: Record<string, SkuMapEntry> = {}
  const acMessages: Record<string, AcMessage> = {}

  // Hoja 0: productos. Las filas sin GROSOR se ignoran (como en la app actual).
  for (const p of sheetRows(workbook, 0, false)) {
    if (!p['GROSOR']) continue
    p['ANCHO'] = Number.parseFloat(p['ANCHO'] ?? 0) / 100
    p['GROSOR'] = Number.parseFloat(p['GROSOR'] ?? 0) / 100
    p['LARGO'] = Number.parseFloat(p['LARGO'] ?? 0) / 100
    p['PESO'] = Number.parseFloat(p['PESO'] ?? 0)
    p['UDS./BULTO'] = Number.parseFloat(p['UDS./BULTO'] ?? 1)
    p['EXCLUIR'] = !!Number.parseFloat(p['EXCLUIR'] ?? 0)
    products[p['CÓDIGO']] = p as Product
  }

  // Hoja 1: mapa de SKUs (leída en bruto).
  for (const p of sheetRows(workbook, 1, true)) {
    const oldSku = p['platform_sku']
    if (!oldSku) continue
    const newSkuText = p['excel_sku']
    const skus: string[] | undefined = newSkuText ? String(newSkuText).trim().split(',').map((s) => s.trim()) : undefined
    const distr = p['price_distr']
    skuMap[String(oldSku).trim()] = {
      skus,
      prices: distr
        ? String(distr).trim().split(',').map((s) => Number.parseFloat(s.trim()))
        : skus?.length
          ? skus.map(() => 1.0 / skus.length)
          : undefined,
      quantity: Number.parseInt(p['quantity'] ?? 1),
    }
  }

  // Hoja 2: mensajes de atención al cliente.
  for (const p of sheetRows(workbook, 2, false)) {
    if (!p['title'] || !p['message']) continue
    if (acMessages[p['title']]) continue
    acMessages[p['title']] = { title: p['title'], message: p['message'], type: p['type'] ?? 'info', image: p['image'] }
  }

  return { products, skuMap, acMessages, profile: defaultProfile() }
}

/** SKU de plataforma → SKU interno y unidades del pack (como core.mapSku). Los packs de varios productos no se cambian. */
export function mapSku(master: MasterData, sku: string): { sku: string; quantity: number } {
  const entry = master.skuMap[sku]
  const skus = entry?.skus
  if (!skus || skus.length > 1) return { sku, quantity: entry?.quantity ?? 1 }
  return { sku: skus[0]!, quantity: entry.quantity ?? 1 }
}

/**
 * Si las partes de un pack suman 1 (100 %), con margen para los decimales: 1/6 seis veces, o 33 % tres veces.
 * Es el mismo criterio al guardar el mapa de SKUs (validate.ts) y al hacer el albarán.
 */
export const sharesAddUp = (sum: number) => Math.abs(sum - 1) <= 0.011

/** Productos de un pack con su parte del precio (como core.getIndividualSkusPerPack). */
export function packComponents(master: MasterData, sku: string): { sku: string; price: number }[] {
  const entry = master.skuMap[sku]
  if (!entry?.skus) return [{ sku, price: 1 }]
  return entry.skus.map((s, i) => ({ sku: s, price: entry.prices?.[i] as number }))
}

/**
 * SKUs de plataforma que la app no sabe a qué producto corresponden: no están en el mapa ni son un producto.
 * (Los packs de varios productos del mapa sí se conocen.) Hoy pasan sin avisar: salen con su SKU tal cual.
 */
export function unknownSkus(master: MasterData, platformSkus: Iterable<string>): string[] {
  const out = new Set<string>()
  for (const raw of platformSkus) {
    const sku = String(raw ?? '').trim()
    if (!sku) continue
    const entry = master.skuMap[sku]
    if (entry?.skus && entry.skus.length > 1) continue
    if (!master.products[entry?.skus?.[0] ?? sku]) out.add(sku)
  }
  return [...out].sort()
}
