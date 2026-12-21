/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `access` en el build de Cloudflare (sesión de Cloudflare Access); sin él, usuario local. */
  readonly VITE_AUTH?: 'access'
  /** `worker` en el build de Cloudflare: datos maestros en el servidor (R2); sin él, en este navegador. */
  readonly VITE_MASTER?: 'worker'
}
