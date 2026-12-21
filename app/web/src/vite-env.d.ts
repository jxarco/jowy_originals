/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `access` en el build de Cloudflare (sesión de Cloudflare Access); sin él, usuario local. */
  readonly VITE_AUTH?: 'access'
}
