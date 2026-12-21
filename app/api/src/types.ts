// Lo que Cloudflare le da al Worker (bindings) y los tipos comunes de la API.

export interface Env {
  /** La web (web/dist). Solo llega aquí lo que empieza por /api/ (run_worker_first en wrangler.jsonc). */
  ASSETS: Fetcher
}

export type HonoEnv = { Bindings: Env }
