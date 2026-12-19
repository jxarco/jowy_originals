/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `access` en el build de Cloudflare (sesión de Cloudflare Access); sin él, usuario local. */
  readonly VITE_AUTH?: 'access'
  readonly VITE_WOO_JOWY_CK?: string
  readonly VITE_WOO_JOWY_CS?: string
  readonly VITE_WOO_HXG_CK?: string
  readonly VITE_WOO_HXG_CS?: string
  readonly VITE_WOO_BATHBY_CK?: string
  readonly VITE_WOO_BATHBY_CS?: string
}
