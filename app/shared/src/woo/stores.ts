// Tiendas WooCommerce de la empresa (core.data jowy/hxg/bathby de la app actual).
// Sin claves: son secretos del Worker (WOO_<TIENDA>_CK/CS, README §21), nunca llegan al navegador.

export const WOO_STORE_IDS = ['jowy', 'hxg', 'bathby'] as const
export type WooStoreId = (typeof WOO_STORE_IDS)[number]

export interface WooStore {
  id: WooStoreId
  name: string
  /** Base de la API REST (sin barra final). */
  store: string
  /** wp-admin, para abrir pedidos. */
  admin: string
  /** Primera cifra de REFERENCIA en el listado de envíos. */
  refDigit: string
  /** Prefijo de factura de WP Overnight PDF Invoices (core.data[...].prefix). */
  invoicePrefix: string
}

export const WOO_STORES: Record<WooStoreId, WooStore> = {
  jowy: { id: 'jowy', name: 'Jowy', store: 'https://jowyoriginals.com', admin: 'https://www.jowyoriginals.com/wp-admin/', refDigit: '2', invoicePrefix: '2-' },
  hxg: { id: 'hxg', name: 'HxG', store: 'https://homexgym.com', admin: 'https://www.homexgym.com/wp-admin/', refDigit: '3', invoicePrefix: '3-' },
  bathby: { id: 'bathby', name: 'Bathby', store: 'https://bathby.com', admin: 'https://www.bathby.com/wp-admin/', refDigit: '4', invoicePrefix: '4-' },
}

/** Enlace al pedido en wp-admin (como "Abrir pedido"). */
export function wooOrderUrl(store: WooStore, orderNumber: string | number): string {
  return `${store.admin}post.php?post=${orderNumber}&action=edit`
}
