import { type Tariffs, parseTariffWorkbook } from '@jowy/shared'
import { useEffect, useState } from 'react'
// Mismos ficheros que usa la app actual
import cblUrl from '../../../../data/cbl.xlsx?url'
import salvatUrl from '../../../../data/salvat.xlsx?url'
import seurUrl from '../../../../data/seur.xlsx?url'

let cache: Promise<Tariffs> | null = null

async function fetchBytes(url: string, name: string): Promise<ArrayBuffer> {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`No se pudo descargar ${name} (${r.status})`)
  return r.arrayBuffer()
}

export function loadTariffs(): Promise<Tariffs> {
  cache ??= Promise.all([
    fetchBytes(cblUrl, 'cbl.xlsx'),
    fetchBytes(seurUrl, 'seur.xlsx'),
    fetchBytes(salvatUrl, 'salvat.xlsx'),
  ]).then(([cbl, seur, salvat]) => ({
    CBL: parseTariffWorkbook('CBL', cbl),
    SEUR: parseTariffWorkbook('SEUR', seur),
    SALVAT: parseTariffWorkbook('SALVAT', salvat),
  }))
  cache.catch(() => (cache = null))
  return cache
}

export type TariffsState = { status: 'loading' } | { status: 'ready'; tariffs: Tariffs } | { status: 'error'; error: string }

export function useTariffs(): TariffsState {
  const [state, setState] = useState<TariffsState>({ status: 'loading' })
  useEffect(() => {
    let alive = true
    loadTariffs().then(
      (tariffs) => alive && setState({ status: 'ready', tariffs }),
      (e: unknown) => alive && setState({ status: 'error', error: e instanceof Error ? e.message : String(e) }),
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}
