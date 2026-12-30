// R2 de mentira para los tests: un Map en memoria. Solo lo que usa la API: get (json, body, etag), head, delete y put con
// `onlyIf.etagMatches` (devuelve null si no se cumple, como R2).

export function testR2(): { bucket: R2Bucket; objects: Map<string, { text: string; etag: string }> } {
  const objects = new Map<string, { text: string; etag: string }>()
  let n = 0

  const bucket = {
    async get(key: string) {
      const o = objects.get(key)
      if (!o) return null
      return {
        etag: o.etag,
        json: async () => JSON.parse(o.text),
        text: async () => o.text,
        body: new Response(o.text).body,
      }
    },
    async head(key: string) {
      const o = objects.get(key)
      return o ? { etag: o.etag } : null
    },
    async put(key: string, value: string, opts?: { onlyIf?: { etagMatches?: string } }) {
      const want = opts?.onlyIf?.etagMatches
      if (want !== undefined && objects.get(key)?.etag !== want) return null
      const o = { text: value, etag: `e${++n}` }
      objects.set(key, o)
      return { key, etag: o.etag }
    },
    async delete(key: string) {
      objects.delete(key)
    },
  }
  return { bucket: bucket as unknown as R2Bucket, objects }
}
