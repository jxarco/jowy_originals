// Lo que Cloudflare le da al Worker (bindings y variables) y los tipos comunes de la API.

import type { AccessUser } from './access'

export interface Env {
  /** La web (web/dist). Solo llega aquí lo que empieza por /api/ (run_worker_first en wrangler.jsonc). */
  ASSETS: Fetcher
  /** Historial de pedidos (README §20). */
  DB: D1Database
  /** Datos maestros (README §8.9): bucket R2 `tools-data`. */
  DATA: R2Bucket
  /** Empresa de este despliegue (todas las tablas llevan company_id: multiempresa desde el principio). */
  COMPANY_ID: string
  /** Dominio del equipo de Access (`<equipo>.cloudflareaccess.com`). Vacío = Access sin configurar: la API no deja pasar a nadie. */
  ACCESS_TEAM_DOMAIN?: string
  /** "Application Audience (AUD) Tag" de la aplicación de Access. */
  ACCESS_AUD?: string
  /** Solo en local (`app/.dev.vars`): usuario de prueba sin Access. Se ignora si la petición no llega a localhost. */
  DEV_USER_EMAIL?: string
  /** Claves de la API REST de cada tienda WooCommerce (secretos: `wrangler secret put`; en local, `.dev.vars`). */
  WOO_JOWY_CK?: string
  WOO_JOWY_CS?: string
  WOO_HXG_CK?: string
  WOO_HXG_CS?: string
  WOO_BATHBY_CK?: string
  WOO_BATHBY_CS?: string
  /** Solo para probar: si está, solo se escribe en estos pedidos ("bathby:59422,…"). En producción, vacío. */
  WOO_WRITE_ALLOW?: string
}

export type HonoEnv = { Bindings: Env; Variables: { user: AccessUser } }
