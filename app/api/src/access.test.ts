import { describe, expect, it } from 'vitest'
import { AccessError, remoteKeys, tokenFromRequest, verifyAccessJwt, type KeyStore } from './access'

const TEAM = 'equipo.cloudflareaccess.com'
const AUD = 'aud-de-prueba'
const NOW = 1_800_000_000_000

const b64url = (b: ArrayBuffer | Uint8Array) =>
  Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const enc = (o: unknown) => b64url(new TextEncoder().encode(JSON.stringify(o)))

async function keyPair() {
  const kp = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair
  const pub = (await crypto.subtle.exportKey('jwk', kp.publicKey)) as JsonWebKey
  return { priv: kp.privateKey, pub }
}

const good = await keyPair()
const other = await keyPair()

async function sign(payload: Record<string, unknown>, priv = good.priv, header: Record<string, unknown> = { alg: 'RS256', kid: 'k1' }) {
  const data = `${enc(header)}.${enc(payload)}`
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', priv, new TextEncoder().encode(data))
  return `${data}.${b64url(sig)}`
}

const claims = (over: Record<string, unknown> = {}) => ({
  iss: `https://${TEAM}`,
  aud: [AUD],
  email: 'Ana@Example.com',
  exp: NOW / 1000 + 3600,
  ...over,
})

const keys: KeyStore = async (kid) => (kid === 'k1' ? good.pub : null)
const cfg = { teamDomain: TEAM, aud: AUD }
const verify = (t: string, ks = keys) => verifyAccessJwt(t, cfg, ks, NOW)

describe('verifyAccessJwt', () => {
  it('acepta un token bueno y devuelve el email en minúsculas', async () => {
    expect(await verify(await sign(claims()))).toEqual({ email: 'ana@example.com' })
  })

  it('acepta aud como texto suelto', async () => {
    expect(await verify(await sign(claims({ aud: AUD })))).toEqual({ email: 'ana@example.com' })
  })

  const bad: [string, () => Promise<string>][] = [
    ['firmado con otra clave', () => sign(claims(), other.priv)],
    ['caducado', () => sign(claims({ exp: NOW / 1000 - 120 }))],
    ['aún no válido', () => sign(claims({ nbf: NOW / 1000 + 600 }))],
    ['de otro equipo', () => sign(claims({ iss: 'https://otro.cloudflareaccess.com' }))],
    ['de otra aplicación', () => sign(claims({ aud: ['otra'] }))],
    ['sin email', () => sign(claims({ email: undefined }))],
    ['con otro algoritmo', () => sign(claims(), good.priv, { alg: 'none', kid: 'k1' })],
    ['con una clave desconocida', () => sign(claims(), good.priv, { alg: 'RS256', kid: 'k9' })],
  ]
  for (const [name, make] of bad) {
    it(`rechaza un token ${name}`, async () => {
      await expect(verify(await make())).rejects.toBeInstanceOf(AccessError)
    })
  }

  it('rechaza un token con el contenido cambiado', async () => {
    const [h, , s] = (await sign(claims())).split('.')
    await expect(verify(`${h}.${enc(claims({ email: 'jefe@example.com' }))}.${s}`)).rejects.toBeInstanceOf(AccessError)
  })

  it('rechaza basura', async () => {
    await expect(verify('no.es.jwt')).rejects.toBeInstanceOf(AccessError)
    await expect(verify('nada')).rejects.toBeInstanceOf(AccessError)
  })

  it('si la clave ha rotado, vuelve a pedir las claves una vez', async () => {
    const calls: boolean[] = []
    const rotating: KeyStore = async (kid, refresh) => {
      calls.push(refresh)
      return refresh && kid === 'k1' ? good.pub : null
    }
    expect(await verify(await sign(claims()), rotating)).toEqual({ email: 'ana@example.com' })
    expect(calls).toEqual([false, true])
  })
})

describe('remoteKeys', () => {
  it('pide las claves al equipo y las guarda en memoria', async () => {
    const urls: string[] = []
    const fetcher = (async (url: string) => {
      urls.push(url)
      return Response.json({ keys: [{ ...good.pub, kid: 'k1' }] })
    }) as unknown as typeof fetch
    const ks = remoteKeys('cache.cloudflareaccess.com', fetcher)
    expect(await ks('k1', false)).toMatchObject({ kid: 'k1' })
    expect(await ks('k1', false)).toMatchObject({ kid: 'k1' })
    expect(urls).toEqual(['https://cache.cloudflareaccess.com/cdn-cgi/access/certs'])
    expect(await ks('k2', true)).toBeNull()
    expect(urls).toHaveLength(2)
  })
})

describe('tokenFromRequest', () => {
  it('lee la cabecera de Access o, si no, su cookie', () => {
    expect(tokenFromRequest(new Request('https://x/', { headers: { 'Cf-Access-Jwt-Assertion': 'a.b.c' } }))).toBe('a.b.c')
    expect(tokenFromRequest(new Request('https://x/', { headers: { cookie: 'x=1; CF_Authorization=d.e.f' } }))).toBe('d.e.f')
    expect(tokenFromRequest(new Request('https://x/'))).toBeNull()
  })
})
