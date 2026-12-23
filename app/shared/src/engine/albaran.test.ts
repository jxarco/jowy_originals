import { describe, expect, it } from 'vitest'
import type { MasterData } from '../master'
import { shein } from '../platforms/shein'
import { type CompanyProfile, defaultProfile } from '../profile'
import type { Row } from '../xlsx'
import { buildAlbaran } from './albaran'

// Que los albaranes salen con los códigos y % del perfil de empresa (los importes, en los golden).

const c = shein.columns
const row: Row = { [c.sku]: 'JW-T1', [c.oldSku]: 'JW-T1', [c.country]: 'ESPAÑA', [c.order]: 'P1', [c.quantity]: '1', [c.price]: '121' }

function run(edit: (p: CompanyProfile) => void = () => {}) {
  const profile = defaultProfile()
  edit(profile)
  const master: MasterData = { products: {}, skuMap: {}, acMessages: {}, profile }
  const r = buildAlbaran({ rows: [row], ctx: { master, packUnits: {} }, warnings: [] }, shein, { date: new Date(2026, 5, 15), albNumber: 1 })
  const cell = (aoa: unknown[][], i: number, title: string) => aoa[i]![(aoa[0] as string[]).indexOf(title)]
  const alb = r.alb['ESPAÑA']!
  const lal = r.lal['ESPAÑA']!
  return { agent: cell(alb, 1, 'Agente'), client: cell(alb, 1, 'Cliente'), net: cell(lal, 1, 'Total'), transport: cell(lal, 2, 'Total'), iva: r.iva }
}

describe('buildAlbaran con el perfil de empresa', () => {
  it('valores iniciales', () => {
    expect(run()).toMatchObject({ agent: '21', client: '131', net: 69.7, transport: 30.3 })
  })

  it('usa los códigos y el % editados, y el IVA no cambia', () => {
    const edited = run((p) => {
      p.agentCodes.shein = '99'
      p.clientCodes.shein!['ESPAÑA']![2026] = '777'
      p.transportPct.shein!['ESPAÑA'] = 0.2
    })
    expect(edited).toMatchObject({ agent: '99', client: '777', net: 80, transport: 20 })
    expect(edited.iva).toEqual(run().iva)
  })
})
