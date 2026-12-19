# Jowy Originals: versión nueva (en desarrollo)

Reescritura de la app de la raíz del repo en TypeScript + React + shadcn/ui. La app actual sigue funcionando sin cambios hasta que esta esté validada. El plan está en `../docs/FEATURES.md`.

## Estructura

- `shared/`: lógica pura, sin interfaz: parseo, normalización, reglas y cálculos. Con tests (vitest).
- `web/`: interfaz (Vite + React + shadcn/ui + Tailwind 4 + react-router).

## Comandos (desde `app/`)

```sh
npm install
npm run dev        # http://localhost:5174
npm test           # tests de shared
npm run typecheck
npm run lint
npm run build      # genera web/dist
```

## Despliegue

Pendiente: Cloudflare Pages con el directorio raíz `app/web` (el build se lanza con `npm run build`), en el dominio de la empresa.
