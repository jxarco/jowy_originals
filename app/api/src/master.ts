import { contentHash } from '@jowy/shared/src/data/hash'
import { Hono } from 'hono'
import type { HonoEnv } from './types'

// Datos maestros en R2 (README §8.9): productos, mapa de SKUs, mensajes, tarifas y perfil de empresa. Cada versión es
// un JSON entero; la web la descarga una vez y la guarda en el navegador. No usa D1.
//
// Objetos del bucket (todos bajo `<empresa>/`):
//   versions/<id>.json  cada versión (Dataset). El id es la huella del contenido.
//   index.json          lista de guardados (id, fecha, autor, nota), el más nuevo primero. Un id sale dos veces si
//                       se vuelve a un contenido anterior
//   current.json        la versión actual (id, fecha, autor, nota)
//
// Guardar: la web manda el contenido, la nota y la versión sobre la que ha trabajado (`base`). Si ya no es la actual
// (otra persona ha guardado antes), 409 y no se escribe nada. El autor es el email de Access, nunca lo que diga la web.

export const master = new Hono<HonoEnv>()

export interface VersionMeta {
  id: string
  createdAt: string
  author: string | null
  note: string | null
}

const KEYS = ['products', 'skuMap', 'messages', 'tariffs', 'profile'] as const
const MAX_NOTE = 500

const key = (company: string, name: string) => `${company}/${name}`

async function readJson<T>(bucket: R2Bucket, k: string): Promise<{ value: T; etag: string } | null> {
  const obj = await bucket.get(k)
  if (!obj) return null
  return { value: (await obj.json()) as T, etag: obj.etag }
}

/** Contenido con las claves siempre en el mismo orden (el de datasetFromFiles), para que la huella no dependa del orden. */
function canonical(body: unknown): Record<(typeof KEYS)[number], unknown> | null {
  if (!body || typeof body !== 'object') return null
  const c = body as Record<string, unknown>
  if (!Array.isArray(c.products) || !Array.isArray(c.skuMap) || !Array.isArray(c.messages)) return null
  if (!c.tariffs || typeof c.tariffs !== 'object' || !c.profile || typeof c.profile !== 'object') return null
  return Object.fromEntries(KEYS.map((k) => [k, c[k]])) as Record<(typeof KEYS)[number], unknown>
}

/** Versión actual: `{ id: null }` si todavía no se ha guardado ninguna (la web usa entonces los ficheros de app/data/). */
master.get('/master/current', async (c) => {
  const cur = await readJson<VersionMeta>(c.env.DATA, key(c.env.COMPANY_ID, 'current.json'))
  return c.json(cur?.value ?? { id: null }, 200, { 'cache-control': 'no-store' })
})

master.get('/master/index', async (c) => {
  const idx = await readJson<VersionMeta[]>(c.env.DATA, key(c.env.COMPANY_ID, 'index.json'))
  return c.json(idx?.value ?? [], 200, { 'cache-control': 'no-store' })
})

master.get('/master/versions/:id', async (c) => {
  const id = c.req.param('id')
  if (!/^[0-9a-f]{16}$/.test(id)) return c.json({ error: 'Id no válido' }, 400)
  const obj = await c.env.DATA.get(key(c.env.COMPANY_ID, `versions/${id}.json`))
  if (!obj) return c.json({ error: 'No existe esa versión' }, 404)
  return new Response(obj.body, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
})

/**
 * Guarda una versión nueva. Cuerpo: `{ content, note, base }` (`base` = id de la versión actual que tenía la web, o
 * null si no había ninguna). Respuestas:
 * - 200 la versión guardada (Dataset)
 * - 409 `{ error, current }`: la versión actual ya no es `base`
 * - 400 cuerpo no válido
 */
master.post('/master', async (c) => {
  const body = await c.req.json().catch(() => null)
  const content = canonical(body?.content)
  if (!content) return c.json({ error: 'Datos no válidos' }, 400)
  const base: string | null = typeof body.base === 'string' ? body.base : null
  const note = typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, MAX_NOTE) : null

  const bucket = c.env.DATA
  const company = c.env.COMPANY_ID
  const [cur, idx] = await Promise.all([
    readJson<VersionMeta>(bucket, key(company, 'current.json')),
    readJson<VersionMeta[]>(bucket, key(company, 'index.json')),
  ])
  const currentId = cur?.value.id ?? null
  if (currentId !== base) return c.json({ error: 'Otra persona ha guardado antes', current: cur?.value ?? null }, 409)

  const version: VersionMeta = { id: contentHash(content), createdAt: new Date().toISOString(), author: c.var.user.email, note }
  const dataset = { version, ...content }

  // Una versión nunca se modifica: con el mismo contenido que una anterior (p. ej. al volver atrás) el fichero ya
  // está, y la lista y el puntero llevan la fecha, el autor y la nota de esta vez
  const versionKey = key(company, `versions/${version.id}.json`)
  if (!(await bucket.head(versionKey))) {
    await bucket.put(versionKey, JSON.stringify(dataset), { httpMetadata: { contentType: 'application/json' } })
  }

  // La lista y el puntero, solo si nadie los ha cambiado mientras tanto (si no, 409: la web recarga y lo reintenta)
  const list = [version, ...(idx?.value ?? [])]
  const idxOk = await bucket.put(key(company, 'index.json'), JSON.stringify(list), idx ? { onlyIf: { etagMatches: idx.etag } } : {})
  if (!idxOk) return c.json({ error: 'Otra persona ha guardado antes', current: null }, 409)
  const curOk = await bucket.put(key(company, 'current.json'), JSON.stringify(version), cur ? { onlyIf: { etagMatches: cur.etag } } : {})
  if (!curOk) return c.json({ error: 'Otra persona ha guardado antes', current: null }, 409)

  return c.json(dataset)
})

/**
 * Borra un guardado del historial. Cuerpo: `{ createdAt, latest }`: la fecha del guardado (un id puede salir varias
 * veces) y la del más nuevo que veía la web. Si se borra el actual, pasa a serlo el anterior. El fichero de la versión
 * se borra también, salvo que otro guardado tenga el mismo contenido. No se puede recuperar. Respuestas:
 * - 200 `{ current }` la versión que queda como actual
 * - 409 alguien ha guardado o borrado mientras tanto (no se borra nada), o es la única que queda
 * - 404 ese guardado ya no está
 */
master.delete('/master/versions/:id', async (c) => {
  const id = c.req.param('id')
  const body = await c.req.json().catch(() => null)
  if (!/^[0-9a-f]{16}$/.test(id) || typeof body?.createdAt !== 'string' || typeof body?.latest !== 'string') return c.json({ error: 'Datos no válidos' }, 400)

  const bucket = c.env.DATA
  const company = c.env.COMPANY_ID
  const indexKey = key(company, 'index.json')
  const currentKey = key(company, 'current.json')
  const [cur, idx] = await Promise.all([readJson<VersionMeta>(bucket, currentKey), readJson<VersionMeta[]>(bucket, indexKey)])
  const list = idx?.value ?? []
  const at = list.findIndex((v) => v.id === id && v.createdAt === body.createdAt)
  if (!idx || !cur || at < 0) return c.json({ error: 'Esa versión ya no está en el historial' }, 404)
  if (list[0]!.createdAt !== body.latest) return c.json({ error: 'El historial ha cambiado mientras tanto. No se ha borrado nada.' }, 409)
  if (list.length === 1) return c.json({ error: 'Es la única versión guardada: no se puede borrar' }, 409)

  const rest = list.filter((_, i) => i !== at)
  // Primero la lista (condicional, como al guardar), luego el puntero y, cuando ya nada lo usa, el fichero
  const idxOk = await bucket.put(indexKey, JSON.stringify(rest), { onlyIf: { etagMatches: idx.etag } })
  if (!idxOk) return c.json({ error: 'El historial ha cambiado mientras tanto. No se ha borrado nada.' }, 409)
  if (at === 0) await bucket.put(currentKey, JSON.stringify(rest[0]), { onlyIf: { etagMatches: cur.etag } })
  if (!rest.some((v) => v.id === id)) await bucket.delete(key(company, `versions/${id}.json`))

  return c.json({ current: rest[0] })
})
