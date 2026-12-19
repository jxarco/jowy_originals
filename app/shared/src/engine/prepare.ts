import { normalizeCountry } from '../countries'
import { mapSku } from '../master'
import { normalizeZipCode } from '../normalize'
import type { Row } from '../xlsx'
import { COL, DEFAULT_EMAIL, type EngineContext, type PlatformConfig } from './types'

// Normalización de las filas de un export (BaseApp.parseData y el principio de showAlbaranRelatedInfo).

export interface PreparedRows {
  rows: Row[]
  ctx: EngineContext
  warnings: string[]
}

export type PrepareMode = 'pedidos' | 'albaran'

export function prepareRows(
  input: Row[],
  config: PlatformConfig,
  master: EngineContext['master'],
  mode: PrepareMode,
): PreparedRows {
  const c = config.columns
  const ctx: EngineContext = { master, packUnits: {} }
  const warnings: string[] = []

  let rows = structuredClone(input)
  const prepare = mode === 'albaran' ? (config.prepareAlbaran ?? config.preparePedidos) : config.preparePedidos
  if (prepare) rows = prepare(rows)

  for (const r of rows) {
    const ogSku = r[c.sku]
    if (!ogSku || ogSku === '') {
      warnings.push(`Falta SKU para el pedido ${r[c.order]}.`)
    } else {
      r[c.oldSku] = ogSku
      const skuData = mapSku(master, ogSku)
      r[c.sku] = skuData.sku
      ctx.packUnits[ogSku] = skuData.quantity
      r[COL.PACK_UNITS] = skuData.quantity
    }

    const ogCountry = r[c.country] || r[COL.COUNTRY]
    r[c.country] = ogCountry === undefined ? undefined : normalizeCountry(ogCountry)

    r[c.zip] = normalizeZipCode(r[c.zip])

    const ogPhone = r[c.phone]
    if (ogPhone) {
      let phone = String(ogPhone).replace(/[()]/g, '')
      if (mode === 'pedidos') {
        // Sin prefijo de España; con prefijo de Portugal si falta (solo en pedidos/etiquetas, ver B15)
        phone = phone.replace(/^\+34/, '')
        if (r[c.country] === 'PORTUGAL' && !phone.startsWith('351') && phone.length < 12) phone = `351${phone}`
      }
      r[c.phone] = phone
    }

    const ogPrice = r[c.price]
    if (ogPrice) {
      r[c.price] = typeof ogPrice === 'string' ? ogPrice.replace('€', '').replace(',', '.').trim() : ogPrice
    }

    if (mode === 'pedidos' && c.email) {
      const email = r[c.email]
      if (!email || email === '') r[c.email] = DEFAULT_EMAIL
    }

    config.onRow?.(r, ctx)
  }

  rows.sort((a, b) => (a[c.sku] ?? '?').localeCompare(b[c.sku] ?? '?'))

  return { rows, ctx, warnings }
}

export function packUnitsOf(ctx: EngineContext, platformSku: string): number {
  return ctx.packUnits[platformSku] ?? 1
}
