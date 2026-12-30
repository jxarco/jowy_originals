import { describe, expect, it } from 'vitest'
import { createApp } from './index'
import { testR2 } from './test/r2'
import type { Env } from './types'

const ASSETS = { fetch: async () => new Response('web') } as unknown as Fetcher
const app = createApp()

function setup(email = 'ana@example.com') {
  const { bucket, objects } = testR2()
  const env: Env = { ASSETS, DB: {} as D1Database, DATA: bucket, COMPANY_ID: 'inout', DEV_USER_EMAIL: email }
  return { env, objects }
}

const content = (n = 1) => ({
  // Orden cambiado a propósito: la huella no debe depender de él
  profile: { clientCodes: {} },
  products: [{ sku: `JW-${n}` }],
  skuMap: [],
  messages: [],
  tariffs: { CBL: {} },
})

const get = (env: Env, path: string) => app.request(`http://localhost/api/master${path}`, {}, env)
const save = (env: Env, body: unknown) =>
  app.request('http://localhost/api/master', { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, env)

describe('datos maestros (R2)', () => {
  it('sin nada guardado: current es null y la lista está vacía', async () => {
    const { env } = setup()
    expect(await (await get(env, '/current')).json()).toEqual({ id: null })
    expect(await (await get(env, '/index')).json()).toEqual([])
  })

  it('guarda la primera versión con el autor de la sesión', async () => {
    const { env, objects } = setup()
    const r = await save(env, { content: content(), note: ' Importado de app/data/ ', base: null, author: 'otro@x.com' })
    expect(r.status).toBe(200)
    const ds = (await r.json()) as { version: { id: string; author: string; note: string } }
    expect(ds.version).toMatchObject({ author: 'ana@example.com', note: 'Importado de app/data/' })
    expect(ds.version.id).toMatch(/^[0-9a-f]{16}$/)
    expect(Object.keys(ds)).toEqual(['version', 'products', 'skuMap', 'messages', 'tariffs', 'profile'])
    expect([...objects.keys()].sort()).toEqual(['inout/current.json', 'inout/index.json', `inout/versions/${ds.version.id}.json`])

    expect(await (await get(env, '/current')).json()).toEqual(ds.version)
    expect(await (await get(env, `/versions/${ds.version.id}`)).json()).toEqual(ds)
  })

  it('rechaza guardar sobre una versión que ya no es la actual (otra persona guardó antes)', async () => {
    const { env } = setup()
    const first = (await (await save(env, { content: content(1), base: null })).json()) as { version: { id: string } }
    await save(env, { content: content(2), base: first.version.id })
    const r = await save(env, { content: content(3), base: first.version.id })
    expect(r.status).toBe(409)
    const r2 = await save(env, { content: content(3), base: null })
    expect(r2.status).toBe(409)
  })

  it('la lista va de más nueva a más antigua; volver a un contenido anterior no borra nada', async () => {
    const { env } = setup()
    const a = (await (await save(env, { content: content(1), base: null })).json()) as { version: { id: string } }
    const b = (await (await save(env, { content: content(2), base: a.version.id })).json()) as { version: { id: string } }
    const c = (await (await save(env, { content: content(1), note: 'Vuelta', base: b.version.id })).json()) as { version: { id: string } }
    expect(c.version.id).toBe(a.version.id)
    const list = (await (await get(env, '/index')).json()) as { id: string; note: string | null }[]
    expect(list.map((v) => v.id)).toEqual([a.version.id, b.version.id, a.version.id])
    expect(list.map((v) => v.note)).toEqual(['Vuelta', null, null])
    // El fichero de la versión no cambia; el puntero sí lleva la nota nueva
    expect(((await (await get(env, `/versions/${a.version.id}`)).json()) as { version: { note: null } }).version.note).toBeNull()
    expect(((await (await get(env, '/current')).json()) as { note: string }).note).toBe('Vuelta')
  })

  describe('borrar', () => {
    type V = { id: string; createdAt: string }
    const list = async (env: Env) => (await (await get(env, '/index')).json()) as V[]
    const del = (env: Env, id: string, body: unknown) =>
      app.request(`http://localhost/api/master/versions/${id}`, { method: 'DELETE', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, env)
    // Fechas distintas aunque se guarden en el mismo milisegundo
    async function seed(env: Env, ...ns: number[]) {
      let base: string | null = null
      for (const n of ns) {
        base = ((await (await save(env, { content: content(n), base })).json()) as { version: V }).version.id
        await new Promise((r) => setTimeout(r, 2))
      }
      return list(env)
    }

    it('la actual: pasa a serlo la anterior y su fichero desaparece', async () => {
      const { env, objects } = setup()
      const [b, a] = await seed(env, 1, 2)
      const r = await del(env, b!.id, { createdAt: b!.createdAt, latest: b!.createdAt })
      expect(r.status).toBe(200)
      expect(await r.json()).toEqual({ current: a })
      expect(await list(env)).toEqual([a])
      expect(await (await get(env, '/current')).json()).toEqual(a)
      expect(objects.has(`inout/versions/${b!.id}.json`)).toBe(false)
      expect(objects.has(`inout/versions/${a!.id}.json`)).toBe(true)
    })

    it('una antigua: la actual no cambia', async () => {
      const { env, objects } = setup()
      const [b, a] = await seed(env, 1, 2)
      expect((await del(env, a!.id, { createdAt: a!.createdAt, latest: b!.createdAt })).status).toBe(200)
      expect(await list(env)).toEqual([b])
      expect(await (await get(env, '/current')).json()).toEqual(b)
      expect(objects.has(`inout/versions/${a!.id}.json`)).toBe(false)
    })

    it('con el mismo contenido en otro guardado, solo se quita la línea', async () => {
      const { env, objects } = setup()
      const [again, b, a] = await seed(env, 1, 2, 1)
      expect(again!.id).toBe(a!.id)
      expect((await del(env, again!.id, { createdAt: again!.createdAt, latest: again!.createdAt })).status).toBe(200)
      expect(await list(env)).toEqual([b, a])
      expect(objects.has(`inout/versions/${a!.id}.json`)).toBe(true)
    })

    it('no borra la única, ni si alguien ha guardado mientras tanto, ni algo que no está', async () => {
      const { env, objects } = setup()
      const [a] = await seed(env, 1)
      expect((await del(env, a!.id, { createdAt: a!.createdAt, latest: a!.createdAt })).status).toBe(409)
      await save(env, { content: content(2), base: a!.id })
      const before = new Map(objects)
      expect((await del(env, a!.id, { createdAt: a!.createdAt, latest: a!.createdAt })).status).toBe(409)
      const latest = (await list(env))[0]!.createdAt
      expect((await del(env, a!.id, { createdAt: 'otra', latest })).status).toBe(404)
      expect((await del(env, a!.id, {})).status).toBe(400)
      expect([...objects.keys()]).toEqual([...before.keys()])
      expect(await list(env)).toHaveLength(2)
    })
  })

  it('cada empresa tiene lo suyo', async () => {
    const { env, objects } = setup()
    await save({ ...env, COMPANY_ID: 'otra' }, { content: content(), base: null })
    expect(await (await get(env, '/current')).json()).toEqual({ id: null })
    expect([...objects.keys()].every((k) => k.startsWith('otra/'))).toBe(true)
  })

  it('cuerpo o id no válidos', async () => {
    const { env } = setup()
    expect((await save(env, { content: { products: 'x' }, base: null })).status).toBe(400)
    expect((await save(env, 'nada')).status).toBe(400)
    expect((await get(env, '/versions/../../x')).status).toBe(404)
    expect((await get(env, '/versions/zz')).status).toBe(400)
    expect((await get(env, `/versions/${'a'.repeat(16)}`)).status).toBe(404)
  })
})
