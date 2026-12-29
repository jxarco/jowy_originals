import { describe, expect, it } from 'vitest'
import { loadMaster } from '../golden/helpers'
import { PLATFORM_CONFIGS } from '../platforms/index'
import { type CompanyProfile, defaultEmailOf, defaultProfile, LABEL_PLATFORMS } from '../profile'
import { buildLabels, findMissingLabelFields } from './labels'
import { prepareRows } from './prepare'
import type { PlatformConfig } from './types'

// Email por defecto de las etiquetas (perfil de empresa): qué pasa cuando el pedido no trae el del cliente.

const base = loadMaster()
const masterWith = (defaultEmail: CompanyProfile['defaultEmail']) => ({ ...base, profile: { ...base.profile, defaultEmail } })
const emailsOf = (config: PlatformConfig, emails: unknown[], master = base) => {
  const c = config.columns
  const rows = emails.map((email, i) => ({ [c.order]: `P${i}`, [c.sku]: 'HG-AD12', [c.quantity]: '1', [c.email!]: email, 'Estado': 'Esperando envío' }))
  const { rows: out } = prepareRows(rows, config, master, 'pedidos')
  return emails.map((_, i) => out.find((r) => r[c.order] === `P${i}`)?.[c.email!])
}

describe('email por defecto', () => {
  it('todas las plataformas con etiquetas dicen cuál es su columna de email', () => {
    expect(LABEL_PLATFORMS).toHaveLength(10)
    for (const p of LABEL_PLATFORMS) expect(PLATFORM_CONFIGS[p.id]?.columns.email, p.id).toBeTruthy()
  })

  it('marcada: se pone el del perfil si falta o está en blanco, y no se toca el del cliente', () => {
    const master = masterWith({ address: 'otro@example.com', platforms: ['shein', 'decathlon'] })
    for (const id of ['shein', 'decathlon'] as const)
      expect(emailsOf(PLATFORM_CONFIGS[id]!, [undefined, '', '  ', 'cliente@example.com'], master)).toEqual([
        'otro@example.com',
        'otro@example.com',
        'otro@example.com',
        'cliente@example.com',
      ])
  })

  it('no marcada: falta el dato y se pregunta al exportar las etiquetas, también si venía en blanco', () => {
    const master = masterWith({ address: 'otro@example.com', platforms: [] })
    const config = PLATFORM_CONFIGS.carrefour!
    expect(emailsOf(config, ['', 'cliente@example.com'], master)).toEqual([undefined, 'cliente@example.com'])

    const c = config.columns
    const row = { [c.order]: 'P1', [c.sku]: 'HG-AD12', [c.quantity]: '1', [c.zip]: '08001', [c.phone]: '600000000', [c.country]: 'España', 'Estado': 'Esperando envío' }
    const prepared = prepareRows([row], config, master, 'pedidos')
    expect(findMissingLabelFields(prepared, config).map((m) => m.column)).toContain(c.email)
    expect(buildLabels(prepared, config).ok).toBe(false)
    expect(findMissingLabelFields(prepareRows([row], config, base, 'pedidos'), config).map((m) => m.column)).not.toContain(c.email)
  })

  it('un perfil guardado antes de existir usa el inicial: todas marcadas', () => {
    const { defaultEmail: _, ...old } = defaultProfile()
    expect(defaultEmailOf(old).platforms).toEqual(LABEL_PLATFORMS.map((p) => p.id))
    expect(emailsOf(PLATFORM_CONFIGS.shein!, [undefined], masterWith(undefined))).toEqual([defaultEmailOf(old).address])
  })
})
