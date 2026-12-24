// Listado de envíos (xlsx de CBL/SEUR) para "Seguimiento/Facturas" (cbl_tracking_app.js + core.processData).

import type { Row } from '../xlsx'
import { WOO_STORE_IDS, WOO_STORES, type WooStoreId } from './stores'

export type ShipmentGroup = WooStoreId | 'otros'

export interface SplitShipments {
  groups: Record<ShipmentGroup, Row[]>
  /** Filas sin REFERENCIA (la app actual daba error). Van a "otros". */
  missingRef: number
}

/** Reparte el listado por marca según la primera cifra de REFERENCIA (2 Jowy, 3 HxG, 4 Bathby, resto otros). */
export function splitShipments(rows: Row[]): SplitShipments {
  const groups: Record<ShipmentGroup, Row[]> = { jowy: [], hxg: [], bathby: [], otros: [] }
  let missingRef = 0
  for (const row of rows) {
    const ref = String(row['REFERENCIA'] ?? '')
    if (!ref) missingRef++
    const id = WOO_STORE_IDS.find((s) => WOO_STORES[s].refDigit === ref[0])
    groups[id ?? 'otros'].push(row)
  }
  return { groups, missingRef }
}

/** Nº de pedido de REFERENCIA ("xxx/NUMPEDIDO"), o null si no lleva barra. */
export function shipmentOrderNumber(row: Row): string | null {
  const ref = String(row['REFERENCIA'] ?? '')
  const idx = ref.indexOf('/')
  return idx === -1 ? null : ref.substring(idx + 1)
}

/** REFERENCIA sin el nº de pedido. */
export function shipmentRefBase(row: Row): string {
  const ref = String(row['REFERENCIA'] ?? '')
  const idx = ref.indexOf('/')
  return idx === -1 ? ref : ref.substring(0, idx)
}

/** Nº de pedido como número, o null si no lo hay o no es un número. */
export function shipmentOrderId(row: Row): number | null {
  const n = Number.parseInt(shipmentOrderNumber(row) ?? '', 10)
  return Number.isNaN(n) ? null : n
}

/** Ids de pedido del listado, para pedirlos a WooCommerce (getCompOrders). */
export function shipmentOrderIds(rows: Row[]): number[] {
  return rows.map(shipmentOrderId).filter((n): n is number => n !== null)
}

/**
 * Clave para saber si un pedido está en varios listados: tienda (primera cifra de REFERENCIA) y nº de pedido o, si no
 * lleva, el nº de envío. null si no hay con qué compararlo.
 */
export function shipmentKey(row: Row): string | null {
  const order = shipmentOrderNumber(row)
  if (order) return `${String(row['REFERENCIA'])[0]}/${order}`
  const shipment = String(row['NENVIO'] ?? '')
  return shipment ? `envio ${shipment}` : null
}

/** Situaciones del envío (CLAVE) con su icono y colores (core.trackStatusColors). */
export const SHIPMENT_STATUS = [
  'Documentada',
  'Entregada',
  'Incidencia',
  'En reparto',
  'En destino',
  'En tránsito',
  'En gestión',
  'Devuelta',
  'Falta',
] as const

export const SHIPMENT_TRANSPORTS = ['CBL', 'SEUR', 'CTT'] as const
export type ShipmentTransport = (typeof SHIPMENT_TRANSPORTS)[number] | 'GLS'

const TRACKING_URLS: Record<ShipmentTransport, string> = {
  CBL: 'https://clientes.cbl-logistica.com/public/consultaenvio.aspx',
  SEUR: 'https://www.seur.com/miseur/mis-envios',
  CTT: 'https://www.cttexpress.com/localizador-de-envios/',
  GLS: 'https://gls-group.com/ES/es/seguimiento-envio/',
}

export function trackingUrl(transport: string): string {
  return TRACKING_URLS[transport as ShipmentTransport] ?? TRACKING_URLS.CBL
}

/** Mensaje HTML de seguimiento de cada marca (core.data[...].template), byte a byte igual que la app actual. */
export function trackingMessage(store: WooStoreId, id: string, transport: string): string {
  const url = trackingUrl(transport)
  switch (store) {
    case 'jowy':
      return `<p><strong>Tu pedido ha sido enviado a trav&eacute;s de ${transport}:</strong></p>
<ul>
<li><strong>N&ordm; de env&iacute;o:</strong> ${id}</li>
</ul>
<p style="word-break: break-word;text-decoration: none; border-radius: 12px; font-size: 16px; font-family: Helvetica,Arial,sans-serif; padding: 12px; max-width: 300px; background-color: #e94343; text-align: center; display: flex; flex-direction: column; letter-spacing: -0.05rem;">
<a href="${url}" style="background: none;text-decoration: none;color: #e0e0e0ff;"><strong>HAZ CLIC AQUÍ PARA SEGUIR TU PEDIDO</strong></a>
<a style="border-bottom:1px solid #736060; margin-block: 0.5rem;"></a>
<a href="https://www.jowyoriginals.com/" style="background: none;text-decoration: none;color: #d8c1c1ff;">jowyoriginals.com</a>
</p>`
    case 'hxg':
      return `<p><strong>Tu pedido ha sido enviado a trav&eacute;s de ${transport}:</strong></p>
<ul>
<li><strong>N&ordm; de env&iacute;o:</strong> ${id}</li>
</ul>
<p style="word-break: break-word;text-decoration: none; border-radius: 24px; font-size: 16px; font-family: Helvetica,Arial,sans-serif; padding: 12px; max-width: 300px; background-color: #FFC844; text-align: center; display: flex; flex-direction: column; letter-spacing: -0.05rem;">
<a href="${url}" style="background: none;text-decoration: none;color: #222;"><strong>HAZ CLIC AQUÍ PARA SEGUIR TU PEDIDO</strong></a>
<a style="border-bottom:1px solid #927124; margin-block: 0.5rem;"></a>
<a href="https://homexgym.com/" style="background: none;text-decoration: none;color: #927124;">homexgym.com</a>
</p>`
    case 'bathby':
      return `<p><strong>Tu pedido ha sido enviado a trav&eacute;s de ${transport}:</strong></p>
<ul>
<li><strong>N&ordm; de env&iacute;o:</strong> ${id}</li>
</ul>
<p style="word-break: break-word;text-decoration: none; border-radius: 24px; font-size: 16px; font-family: Helvetica,Arial,sans-serif; padding: 12px; max-width: 300px; background-color: #e7c5d2ff; text-align: center; display: flex; flex-direction: column; letter-spacing: -0.05rem;">
<a href="${url}" style="background: none;text-decoration: none;color: #222;"><strong>HAZ CLIC AQUÍ PARA SEGUIR TU PEDIDO</strong></a>
<a style="border-bottom:1px solid #736060; margin-block: 0.5rem;"></a>
<a href="https://bathby.com/" style="background: none;text-decoration: none;color: #83596bff;">bathby.com</a>
</p>`
  }
}
