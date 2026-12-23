import type { ClientCodeTable } from '../clientCodes'
import type { Country } from '../countries'
import type { PlatformId } from '../platforms'

// Datos de contabilidad por plataforma, copiados de src/constants.js de la app actual
// (PLATFORM_TRANSPORT_COST_PCT, PLATFORM_CLIENT_CODES, PLATFORM_AGENT_CODES), con ids de plataforma explícitos.
//
// ⚠️ DATOS DE BASE (LEGACY): los códigos y los % de este fichero son solo el punto de partida. En cuanto la empresa guarda
// sus datos en Ajustes → Datos (R2), manda el perfil guardado (profile.ts) y cambiar algo aquí ya no tiene efecto.

/** Parte del precio sin IVA que se descuenta como transporte en el LAL, por plataforma y país. */
export const TRANSPORT_COST_PCT: Partial<Record<PlatformId, Partial<Record<Country, number>>>> = {
  miravia: { ESPAÑA: 0.167, PORTUGAL: 0.184, FRANCIA: 0.32, ITALIA: 0.32 }, // FRANCIA e ITALIA: pendiente de confirmar
  shein: { ESPAÑA: 0.303, PORTUGAL: 0.32 },
  'leroy-merlin': { ESPAÑA: 0.19, PORTUGAL: 0.27, FRANCIA: 0.32 },
  worten: { ESPAÑA: 0.194, PORTUGAL: 0.215 },
  decathlon: { ESPAÑA: 0.19, PORTUGAL: 0.215 },
  carrefour: { ESPAÑA: 0.216 },
  tiktok: { ESPAÑA: 0.29 },
  temu: { ESPAÑA: 0.1 },
  'planeta-huerto': { ESPAÑA: 0.1, PORTUGAL: 0.27 },
  mediamarkt: { ESPAÑA: 0.19 },
  sprinter: { ESPAÑA: 0.19, PORTUGAL: 0.27 },
}

/** Si una plataforma/país no tiene %, la app actual usa 1e10 (el LAL sale absurdo a propósito). No es un dato de base: no está en el perfil. */
export const MISSING_TRANSPORT_PCT = 1e10

/** Códigos de cliente por plataforma, país y año. Si un año no tiene, se usa el último anterior (ver getClientCode). */
export const CLIENT_CODES: ClientCodeTable = {
  shein: { ESPAÑA: { 2025: '504', 2026: '131' }, PORTUGAL: { 2025: '505', 2026: '132' } },
  miravia: {
    ESPAÑA: { 2025: '497', 2026: '121' },
    PORTUGAL: { 2025: '597', 2026: '122' },
    FRANCIA: { 2025: '497', 2026: '123' }, // 2025: código de España
    ITALIA: { 2025: '598', 2026: '124' },
  },
  tiktok: { ESPAÑA: { 2025: '502', 2026: '163' } },
  decathlon: { ESPAÑA: { 2025: '600', 2026: '161' }, PORTUGAL: { 2025: '160', 2026: '160' } },
  worten: { ESPAÑA: { 2025: '596', 2026: '151' }, PORTUGAL: { 2025: '496', 2026: '152' } },
  carrefour: { ESPAÑA: { 2025: '495', 2026: '162' } },
  temu: { ESPAÑA: { 2025: '498', 2026: '166' } },
  'leroy-merlin': {
    ESPAÑA: { 2025: '499', 2026: '141' },
    PORTUGAL: { 2025: '501', 2026: '142' },
    FRANCIA: { 2025: '500', 2026: '143' },
  },
  'planeta-huerto': { ESPAÑA: { 2025: '503', 2026: '164' }, PORTUGAL: { 2025: '168', 2026: '168' } },
  sprinter: { ESPAÑA: { 2025: '165', 2026: '165' }, PORTUGAL: { 2025: '167', 2026: '167' } },
  mediamarkt: { ESPAÑA: { 2026: '169' } }, // en 2025 no hay código (ver B14)
}

/** Códigos de agente por plataforma (no dependen del año). */
export const AGENT_CODES: Partial<Record<PlatformId, string>> = {
  carrefour: '10',
  worten: '11',
  miravia: '12',
  temu: '15',
  'leroy-merlin': '17',
  tiktok: '19',
  'planeta-huerto': '20',
  shein: '21',
  sprinter: '22',
  decathlon: '23',
  mediamarkt: '24',
}
