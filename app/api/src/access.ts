// Quién llama a la API: Cloudflare Access va delante del Worker y, si la persona ha entrado, añade a cada petición
// un token firmado (JWT) en la cabecera `Cf-Access-Jwt-Assertion`. Aquí se comprueba de verdad: firma con las claves
// públicas del equipo de Access, caducidad, emisor (el equipo) y audiencia (la aplicación). Sin esto, bastaría con
// llegar al Worker por otro camino para saltarse el login. README §17.2.

export interface AccessConfig {
  /** Dominio del equipo de Access, p. ej. `inout.cloudflareaccess.com` (sin https://). */
  teamDomain: string
  /** "Application Audience (AUD) Tag" de la aplicación de Access. */
  aud: string
}

export interface AccessUser {
  email: string
}

/** Claves públicas del equipo (JWKS), por `kid`. */
export type KeyStore = (kid: string, refresh: boolean) => Promise<JsonWebKey | null>

export class AccessError extends Error {}

const LEEWAY_S = 60

function b64urlToBytes(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function parseJson(part: string): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(new TextDecoder().decode(b64urlToBytes(part)))
    if (v && typeof v === 'object') return v as Record<string, unknown>
  } catch {
    // abajo
  }
  throw new AccessError('Token mal formado')
}

/** Comprueba el token y devuelve quién es. Lanza AccessError si no vale. */
export async function verifyAccessJwt(token: string, cfg: AccessConfig, keys: KeyStore, now = Date.now()): Promise<AccessUser> {
  const parts = token.split('.')
  if (parts.length !== 3) throw new AccessError('Token mal formado')
  const [h, p, sig] = parts as [string, string, string]
  const header = parseJson(h)
  const payload = parseJson(p)

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw new AccessError('Algoritmo no admitido')

  // La clave puede haber rotado: si no está, se vuelven a pedir las claves una vez
  const jwk = (await keys(header.kid, false)) ?? (await keys(header.kid, true))
  if (!jwk) throw new AccessError('Clave desconocida')
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(sig), new TextEncoder().encode(`${h}.${p}`))
  if (!ok) throw new AccessError('Firma no válida')

  const t = Math.floor(now / 1000)
  if (typeof payload.exp !== 'number' || payload.exp + LEEWAY_S < t) throw new AccessError('Sesión caducada')
  if (typeof payload.nbf === 'number' && payload.nbf - LEEWAY_S > t) throw new AccessError('Token aún no válido')
  if (payload.iss !== `https://${cfg.teamDomain}`) throw new AccessError('Emisor incorrecto')
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
  if (!aud.includes(cfg.aud)) throw new AccessError('Aplicación incorrecta')
  if (typeof payload.email !== 'string' || !payload.email) throw new AccessError('Sin email')

  return { email: payload.email.toLowerCase() }
}

// Claves del equipo: se piden a Access y se guardan en memoria del Worker una hora
const KEYS_TTL_MS = 60 * 60_000
let cached: { team: string; at: number; keys: Map<string, JsonWebKey> } | null = null

/** KeyStore que lee `https://<equipo>/cdn-cgi/access/certs`. */
export function remoteKeys(teamDomain: string, fetcher: typeof fetch = fetch): KeyStore {
  return async (kid, refresh) => {
    const fresh = cached && cached.team === teamDomain && Date.now() - cached.at < KEYS_TTL_MS
    if (!fresh || refresh) {
      const r = await fetcher(`https://${teamDomain}/cdn-cgi/access/certs`)
      if (!r.ok) throw new Error(`Access certs: HTTP ${r.status}`)
      const j = (await r.json()) as { keys?: (JsonWebKey & { kid?: string })[] }
      cached = { team: teamDomain, at: Date.now(), keys: new Map((j.keys ?? []).filter((k) => k.kid).map((k) => [k.kid!, k])) }
    }
    return cached!.keys.get(kid) ?? null
  }
}

/** Token de la petición: cabecera que pone Access, o su cookie si no viene. */
export function tokenFromRequest(req: Request): string | null {
  const h = req.headers.get('cf-access-jwt-assertion')
  if (h) return h
  const cookie = req.headers.get('cookie') ?? ''
  const m = /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(cookie)
  return m?.[1] ?? null
}
