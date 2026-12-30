# INOUT Tools: herramientas internas (versión nueva)

Herramientas de trabajo diario de INOUT ORIENT ATTRACTION SL (marcas **Jowy**, **HxG/HomeXGym** y **Bathby**): pedidos de las tiendas web y de los marketplaces, listados de stock, etiquetas de transporte, seguimiento, IVA y albaranes para contabilidad, calculadora de transporte, catálogo de productos, estadísticas y manual de uso.

Es la reescritura en **TypeScript + React + shadcn/ui** de la app que está en la raíz del repo. Las dos conviven: la app de la raíz sigue en producción y esta se valida herramienta a herramienta antes de sustituirla. Cada una tiene sus ficheros de datos: la de la raíz, `data/`; esta, `app/data/`.

Este documento es el manual técnico: cómo está hecha, cómo se usa cada parte y cómo se despliega.

---

## Índice

1. [Puesta en marcha](#1-puesta-en-marcha)
2. [Estructura](#2-estructura)
3. [Arquitectura](#3-arquitectura)
4. [Herramientas y rutas](#4-herramientas-y-rutas)
5. [Marketplaces (plataformas con export)](#5-marketplaces-plataformas-con-export)
6. [Carga de ficheros](#6-carga-de-ficheros)
7. [Tiendas web (WooCommerce)](#7-tiendas-web-woocommerce)
8. [Datos maestros](#8-datos-maestros)
9. [Perfil de empresa](#9-perfil-de-empresa)
10. [Catálogo y ficha de producto](#10-catálogo-y-ficha-de-producto)
11. [Calculadora de transporte](#11-calculadora-de-transporte) (y Respuestas rápidas, §11.1, y Packer SEUR, §11.2)
12. [Dashboard](#12-dashboard)
13. [Manual](#13-manual)
14. [Interfaz](#14-interfaz)
15. [Almacenamiento en el navegador](#15-almacenamiento-en-el-navegador)
16. [Tests](#16-tests)
17. [Despliegue y backend](#17-despliegue-y-backend)
18. [Seguridad y datos personales](#18-seguridad-y-datos-personales)
19. [Convenciones](#19-convenciones)
20. [Historial de pedidos (D1)](#20-historial-de-pedidos-d1)
21. [WooCommerce por el Worker](#21-woocommerce-por-el-worker-apisrcwoots)
22. [Facturación de Cloudflare](#22-facturación-de-cloudflare-límites-y-qué-hacer-si-llega-un-aviso)
23. [Gestión de los datos: fallos y copias de seguridad](#23-gestión-de-los-datos-fallos-y-copias-de-seguridad)
24. [Versiones y novedades](#24-versiones-y-novedades)

---

## 1. Puesta en marcha

Requisitos: Node 22.19 o superior (probado con 22.24; `app/.node-version`) y npm.

Todo se lanza desde `app/`:

```sh
npm install
npm run dev        # servidor de desarrollo en http://localhost:5174
npm test           # tests de shared y api (vitest)
npm run typecheck  # TypeScript en shared, api y web
npm run lint       # oxlint en web
npm run build      # build de producción en web/dist
npm run dev:api    # web + API juntas como en Cloudflare (wrangler dev, http://localhost:8787)
```

Antes de dar por bueno un cambio se pasan los cuatro: `test`, `typecheck`, `lint` y `build`.

El puerto es fijo (5174, `strictPort`) para no chocar con otros proyectos en 5173. Vite tiene permiso para leer `app/` entera (`server.fs.allow`) porque los datos maestros están en `app/data/`, fuera de `web/`.

### Variables de entorno

La web no tiene claves: las de WooCommerce son del Worker (§21). En local van en `app/.dev.vars` (ignorado por git; plantilla en `app/.dev.vars.example`) y hace falta `npm run dev:api`:

| Variable (`app/.dev.vars`) | Para qué |
|---|---|
| `DEV_USER_EMAIL` | Usuario de prueba sin Access (solo en localhost, §17.2). |
| `WOO_JOWY_CK`, `WOO_JOWY_CS` | Claves de la API de WooCommerce de Jowy (cliente y secreta). |
| `WOO_HXG_CK`, `WOO_HXG_CS` | Las de HxG. |
| `WOO_BATHBY_CK`, `WOO_BATHBY_CS` | Las de Bathby. |

En la web solo hay `VITE_AUTH` (`web/.env.cloudflare`); los tipos, en `web/src/vite-env.d.ts`.

### Cuenta de Cloudflare (wrangler)

Estar dentro de Cloudflare en el navegador no le sirve a wrangler: guarda su propia sesión. Para no ir cambiando de cuenta si en el mismo ordenador hay proyectos de otra, la de la empresa va en un **perfil ligado a `app/`**. Una sola vez por ordenador, desde `app/`:

```sh
npx wrangler auth create jowy     # abre el navegador: autorizar con la cuenta de la empresa
npx wrangler auth activate jowy   # liga el perfil a esta carpeta
npx wrangler whoami               # comprobar la cuenta
```

- **No usar `wrangler login` para esta cuenta.** Cambia la sesión general, la que usan las demás carpetas. Si ya se ha hecho, entrar en el navegador con la otra cuenta y repetir `npx wrangler login` fuera de `app/`; el perfil `jowy` no se toca.
- Si caduca la sesión, repetir `npx wrangler auth create jowy`.
- `account_id` está fijado en `wrangler.jsonc` (no es un secreto): con la sesión de otra cuenta, el despliegue falla en vez de subirse a la que no es.
- Los perfiles son experimentales en wrangler 4.176.

---

## 2. Estructura

```
app/
├── data/                   Datos maestros de esta versión (products.xlsx, cbl.xlsx, seur.xlsx por columnas del PDF, salvat.xlsx, ctt.xlsx). Se versionan.
├── shared/                 Lógica pura, sin interfaz. Con tests.
│   └── src/
│       ├── platforms.ts        Lista de plataformas (ids, transportista, países)
│       ├── platforms/          Configuración de cada marketplace (Shein, TikTok, Temu, Miravia, Mirakl)
│       ├── engine/             Motor común de las plataformas (preparar, tablas, stock, etiquetas, seguimiento, albarán, ficheros)
│       ├── detect.ts           Qué plataforma y qué tipo de fichero es un xlsx (por cabeceras)
│       ├── master.ts           Lectura de products.xlsx (productos, mapa de SKUs, mensajes) y mapeo de SKUs
│       ├── data/               Datos maestros como dataset versionado (formato, comprobación, diff, borrador, escritura de xlsx)
│       ├── calculator.ts       Calculadora de transporte (tarifas, zonas por CP, bultos)
│       ├── transport.ts        Qué transportista lleva cada SKU (reglas de CBL)
│       ├── accounting/codes.ts Códigos de cliente y agente, % de transporte: valores iniciales del perfil
│       ├── profile.ts          Perfil de empresa (§9)
│       ├── clientCodes.ts      Código de cliente por plataforma, país y año
│       ├── countries.ts        Países y sus alias en los exports
│       ├── normalize.ts        Normalización de CP, nombres y direcciones
│       ├── woo/                Cliente de WooCommerce (lectura y cambio de estado), pedidos, listado de envíos, mensajes de seguimiento
│       ├── stats/              Agregaciones del Dashboard
│       ├── history/            Lote del historial de pedidos (formato, comprobación, importe sin IVA) (§20)
│       ├── xlsx.ts             Lectura y escritura de xlsx (SheetJS)
│       ├── util/               Fechas y formato
│       └── golden/             Tests golden contra exports reales
├── api/                    API: Worker de Cloudflare con Hono (§17). Solo atiende /api/*.
│   ├── migrations/         Tablas de D1 (§20)
│   └── src/                index.ts (rutas), access.ts + auth.ts (sesión de Access), history.ts (historial), types.ts (bindings)
└── web/                    Interfaz: Vite + React 19 + shadcn/ui (base-nova) + Tailwind 4 + react-router 7
    └── src/
        ├── App.tsx             Rutas
        ├── pages/              Una página por pantalla
        ├── components/         Piezas de la interfaz (ui/ = shadcn)
        ├── lib/                Estado, fuentes de datos y utilidades de la interfaz
        └── manual/             Texto del manual (como datos)
```

Fuera de `app/`, en la raíz del repo:

- `data/`: datos de la app actual. Esta versión no los lee: tiene los suyos en `app/data/`, que salieron de ahí (el mismo contenido, salvo `seur.xlsx`, que aquí va con las columnas del PDF). Los cambios de una no llegan a la otra.
- `export_tests/`: exports reales de las plataformas para los tests golden. **Tienen datos personales**: están en `.gitignore` y no se suben nunca.
- `src/`, `index.html`, `build/`: la app actual (LexGUI). Esta versión no la toca.

---

## 3. Arquitectura

Toda la lógica que no es interfaz vive en `shared`: funciones puras (entrada → salida), sin React ni navegador, para poder probarlas con tests y reutilizarlas en el backend. `web` solo pinta, guarda el estado de la sesión y descarga ficheros.

Principios que se siguen en todo el código:

- **Paridad con la app actual.** Cada herramienta portada da los mismos ficheros que la actual. Se comprueba con tests golden sobre exports reales. Si la actual tiene una rareza, se copia y se documenta en el código.
- **Configuración declarativa.** Las plataformas no son clases copiadas unas de otras: cada una es un objeto de configuración (columnas, transformaciones, hooks) y el motor común hace el resto.
- **Ids explícitos.** Las plataformas se identifican por id (`shein`, `leroy-merlin`…), nunca por su título. Los códigos de contabilidad se buscan por id.
- **Nada bloquea por el backend.** Lo básico (cargar exports, etiquetas, seguimiento, IVA/albaranes, calculadora) funciona sin servidor. Lo que necesita servidor se apaga con un aviso si no está.
- **Solo lectura donde aún no se ha probado escribir.** En WooCommerce ya se cambian estados, se mandan notas al cliente y se factura (§21), todo con confirmación.
- **Ordenar y filtrar no cambia los datos.** Los ficheros se generan siempre a partir de los datos originales, no de lo que se ve en la tabla.

---

## 4. Herramientas y rutas

El menú lateral y el buscador (Ctrl+K) salen de una sola lista: `web/src/lib/tools.ts` (`TOOL_GROUPS`, `FOOTER_TOOLS`). Las herramientas sin portar salen en el menú pero desactivadas.

| Grupo | Herramienta | Ruta | Página |
|---|---|---|---|
| Tiendas web | Gestión de pedidos | `/web/seguimiento` | `WebTrackingPage` |
| | Pedidos pendientes | `/web/pedidos` | `WebOrdersPage` |
| Marketplaces | Shein, TikTok, Temu, Miravia | `/plataformas/:id` | `PlatformPage` |
| Marketplaces › Mirakl | Decathlon, Carrefour, Leroy Merlin, Sprinter, Planeta Huerto, Worten, MediaMarkt | `/plataformas/:id` | `PlatformPage` |
| Herramientas | Productos (catálogo) | `/productos`, `/productos/:sku` | `ProductsPage`, `ProductPage` |
| | Transporte | `/otros/transporte` | `TransportPage` |
| | Respuestas rápidas | `/otros/respuestas` | `AcMessagesPage` |
| | Packer SEUR | `/otros/packer-seur` | `PackerPage` (§11.2) |
| Análisis | Dashboard | `/dashboard` | `DashboardPage` (se carga aparte) |
| Pie | Manual | `/manual`, `/manual/:guia` | `ManualPage` |
| | Datos | `/datos`, `/datos/:pestaña` | `DataPage` |
| | Ajustes | `/ajustes` | `SettingsPage` |
| | Novedades | `/novedades` | `ReleasesPage` (§24) |

- **Sin portar:** `isPorted()` decide qué se puede abrir. Una herramienta está portada si tiene página propia (`TOOL_PAGES`) o, si es una plataforma, configuración en `PLATFORM_CONFIGS`.
- **Desplegable Mirakl:** se abre solo si estás en una de esas plataformas o si alguna tiene ficheros cargados. Si no, se queda como lo dejaste (`jowy.sidebarSubOpen`). Con la barra plegada, sus plataformas salen como iconos sueltos.
- **Orden de las categorías:** se cambia en Ajustes arrastrando (`components/SidebarOrder.tsx`). Se guarda por `id` de categoría (`jowy.sidebarOrder`); una categoría nueva sale detrás (`orderedToolGroups`).
- **Inicio** (`/`, `HomePage`): las 4 últimas herramientas abiertas (`jowy.recentTools`) y la carga única de ficheros (§6.1).
- **Abrir donde se dejó:** al arrancar en `/`, la app pasa a la última pantalla (`restoreLastPath` en `lib/prefs.ts`, antes de pintar). Un enlace a otra pantalla se respeta. Se apaga en Ajustes.

---

## 5. Marketplaces (plataformas con export)

Shein, TikTok, Temu, Miravia, Decathlon y los marketplaces Mirakl (Carrefour, Leroy Merlin, Sprinter, Planeta Huerto, Worten, MediaMarkt) funcionan igual: se arrastra el export de pedidos de la plataforma y la app saca de él todo lo demás.

### 5.1 Plataformas

| Id | Plataforma | Grupo | Transportista | Países | Verificada con exports reales |
|---|---|---|---|---|---|
| `shein` | Shein | marketplace | SEUR | ES, PT | Sí |
| `tiktok` | TikTok | marketplace | CTT | ES | Sí (también el seguimiento) |
| `temu` | Temu | marketplace | CTT | ES | Sí |
| `miravia` | Miravia | marketplace | (sin etiquetas) | ES, PT, FR, IT | Sí (IVA/Albarán) |
| `decathlon` | Decathlon | mirakl | SEUR | ES, PT | Sí |
| `carrefour`, `leroy-merlin`, `sprinter`, `planeta-huerto`, `worten`, `mediamarkt` | Mirakl | mirakl | SEUR | ES, PT, FR | Sí (el seguimiento de MediaMarkt, sin golden) |

- **Sin verificar:** las plataformas que no están en `GOLDEN_VERIFIED` (`shared/src/platforms/index.ts`) llevan un aviso "Sin probar con exports reales" en la cabecera.
- **Seguimiento:** la pestaña solo se activa en las que están en `TRACKING_VERIFIED` (`web/src/lib/tools.ts`): todas. MediaMarkt está activada sin golden propio (no hay datos), porque usa el mismo código que los demás Mirakl. Golden con los pedidos y los listados de SEUR y CTT del 22/12/2026 (`golden/tracking.golden.test.ts`; TikTok, en el suyo).
- **Miravia** no genera etiquetas ni seguimiento, porque los gestiona la propia plataforma.
- **Mirakl:** golden con un export real de cada marketplace (21/12/2026): stock, etiquetas, IVA y albaranes (`golden/mirakl.golden.test.ts`; los listados de stock, en un solo .txt por secciones: `fichero.txt#TITULO`). Los 7 comparten cabeceras, así que la detección no distingue un marketplace Mirakl de otro: al cargar un export en cualquiera de ellos no avisa.
- **Importe en los 6 Mirakl** (`priceKind: 'lineGross'`): `Importe` + `Precio del envío` de cada línea, que es el total de la línea con IVA. **Aquí no se imita a la app actual**, que usa el total del pedido: viene repetido en cada línea y lo divide entre las unidades del pack, así que declara mal los pedidos de varias líneas y los packs. En el golden, Portugal de Planeta Huerto se compara con el total bueno (`fixedGross`) y no con el fichero de la app actual. Decathlon usa el precio por unidad.
- **Importe en Shein y Miravia** (`priceKind: 'lineGross'`): el export trae una fila por unidad y `combineUnits` (`engine/combine.ts`) las junta por pedido y SKU, sumando sus precios. **Tampoco aquí se imita a la app actual**, que cobra todas al precio de la primera. El golden de Shein iguala antes esos precios (`asOldApp`) para poder comparar con sus ficheros; el importe bueno se comprueba aparte.

### 5.2 Pestañas de cada plataforma

| Pestaña | Qué hace | Fichero que genera |
|---|---|---|
| **Pedidos** | Tabla con los pedidos del export, ya normalizados. | `ETIQUETAS_<TRANSPORTISTA>_<Plataforma>_<FECHA>.xlsx`, para generar las etiquetas en la web del transportista. |
| **Listado Stock** | Una fila por SKU y país, lista para copiar al Excel de Control de Stock. Marca "Mismo pedido" cuando un pedido tiene varias líneas. | Texto copiable (TSV). |
| **Seguimiento** | Se arrastra el listado del transportista y se cruza con los pedidos, por nombre de destinatario. | `NUMERODEGUIA_<TRANSPORTISTA>_<Plataforma>_<FECHA>.xlsx`, para subir los números de seguimiento a la plataforma. |
| **IVA/Albarán** | Se arrastran uno o varios exports (día, semana o mes) y se calculan IVA, LAL y ALB. | `IVA_<Plataforma>_SEMANA_<N>.xlsx` y `ALBARANES.zip` (una carpeta por país con `LAL.xlsx` y `ALB.xlsx`). |

- **Etiquetas con datos que faltan:** antes de exportar se comprueba que estén todos los campos obligatorios. Si falta alguno, un diálogo deja completarlo o exportar igualmente.
- **SKUs desconocidos:** si el export trae SKUs que no están en el catálogo ni en el mapa de SKUs, las pestañas Pedidos y Stock enseñan un aviso con un botón por SKU para **añadirlo al mapa** ahí mismo (ver §8.6). No bloquea nada: esos SKUs salen tal cual, como en la app actual.

### 5.3 Motor (`shared/src/engine/`)

Cada plataforma es un `PlatformConfig` (`engine/types.ts`):

- `columns`: los nombres de las columnas del export (SKU, pedido, país, CP, teléfono, precio, fecha, cantidad…).
- Las definiciones de columnas de salida de cada tabla (`orders`, etiquetas, seguimiento), como `[origen, nombre, transformación]`. Son las mismas que las de la app actual.
- Hooks: `preparePedidos` / `prepareAlbaran` (filtrar o combinar filas), `onRow` (normalizar por fila).
- `tracking` (opcional): cómo reconocer y cruzar el listado de seguimiento.
- Datos de lectura: fila de cabecera y si se leen los valores sin formato.

El flujo:

1. `prepareRows`: copia las filas, aplica el hook, mapea cada SKU de plataforma al interno (`mapSku`, con las unidades del pack), normaliza país, CP, teléfono y precio, y ejecuta `onRow`.
2. `buildTable`: la tabla de pedidos.
3. `buildStockList`: el listado de stock.
4. `findMissingLabelFields` / `buildLabels`: las etiquetas.
5. `buildTracking`: el cruce con el listado de seguimiento.
6. `buildAlbaran`: IVA, LAL y ALB. Es la parte fiscal más delicada: cualquier cambio se valida con un export real.
7. `files.ts`: los ficheros con los nombres de la app actual.

### 5.4 Añadir una plataforma

1. Añadir el id a `PLATFORM_IDS` y su entrada a `PLATFORMS` (`shared/src/platforms.ts`).
2. Crear su configuración en `shared/src/platforms/` copiando la más parecida: Shein para SEUR, TikTok o Temu para CTT. Si usa el formato estándar de Mirakl, basta con una línea más en `platforms/mirakl.ts`.
3. Registrarla en `PLATFORM_CONFIGS`.
4. Añadir sus códigos de contabilidad en `accounting/codes.ts`: % de transporte, códigos de cliente por año y código de agente. Son solo los valores iniciales: si ya hay datos guardados en el servidor, hay que ponerlos también en Datos → Perfil de empresa (§9).
5. Añadir su icono en `PLATFORM_ICONS` (`web/src/lib/tools.ts`).
6. Añadir su export real a `detect.test.ts` y, con exports reales, un test golden. Después, añadirla a `GOLDEN_VERIFIED`.

---

## 6. Carga de ficheros

`web/src/lib/loader.ts` (`useFileLoader`) es común a todas las plataformas.

- **Detección:** cada xlsx se identifica por sus cabeceras (`shared/src/detect.ts`), que dicen de qué plataforma y de qué tipo es (pedidos, seguimiento). Las firmas salen solas de cada configuración. También dicen en qué fila está la cabecera, y el fichero se lee desde ahí (`readPlatformRows`); la fila de la configuración (`read.startRow`) solo se usa si no se reconoce.
- **Mismo tipo, otra pestaña:** si sueltas en Pedidos un listado de seguimiento de la misma plataforma, se carga en su pestaña. La app cambia a esa pestaña solo si todos los ficheros soltados son del mismo tipo.
- **Otra plataforma:** se avisa, con las opciones "Llevar a X" y "Cargar aquí".
- **Duplicados:** un fichero ya cargado se rechaza.
- **Estado:** los ficheros cargados viven en memoria (`lib/workspace.tsx`), por plataforma, mientras la pestaña del navegador esté abierta. El menú marca con un punto las plataformas que tienen ficheros.
- **Formas de cargar:** se puede arrastrar sobre cualquier parte de la pantalla (`lib/drop.tsx`) o usar los botones de elegir fichero.
- **Aviso al recargar o cerrar:** con ficheros cargados (plataformas, Packer o listado de la web), el navegador pregunta antes (`beforeunload` en `AppShell`).

### 6.1 Carga única (Inicio)

Se sueltan todos los ficheros a la vez y cada uno va a su herramienta, sin salir de Inicio. Las reglas están en `shared/src/route.ts` y el proceso en `web/src/lib/dispatch.ts`:

1. **Pedidos:** manda el contenido. Si encajan varias plataformas (los Mirakl), decide el nombre del fichero con los `aliases` de `platforms.ts`. Si el nombre contradice al contenido, se pregunta.
2. **Listados de SEUR y CTT**, después de los pedidos: a la plataforma que diga el nombre; si no dice ninguna, a todas las que tengan cargado algún pedido del listado (se cruzan por destinatario, igual que en Seguimiento: mismo límite que B6). Con `web` en el nombre, a Gestión de pedidos.
3. **Listado de envíos de la web** (`REFERENCIA` y `NENVIO`): a Gestión de pedidos (`lib/shipments.ts`), todos los que haya.
4. **Etiquetas SEUR:** al Packer.
5. **Lo que no se sabe:** un solo diálogo con un selector por fichero (`components/home/DispatchDialog.tsx`). Si después de cargar los pedidos queda algún listado sin destino, se pregunta aparte.

Los exports van siempre a Pedidos; IVA/Albarán ya los usa por defecto.

---

## 7. Tiendas web (WooCommerce)

Código en `shared/src/woo/` y en `web/src/pages/WebOrdersPage.tsx` y `WebTrackingPage.tsx`.

### 7.1 Tiendas

`WOO_STORES` (`woo/stores.ts`) guarda, de cada tienda:

- la URL de la API y de wp-admin;
- la primera cifra de la referencia en el listado de envíos (2 Jowy, 3 HxG, 4 Bathby);
- el prefijo de factura (`2-`, `3-`, `4-`).

### 7.2 Cliente

`WooClient` (`woo/client.ts`) usa la API REST `wc/v3`, con las claves como parámetros de la URL, y **solo hace peticiones GET**: `ping`, `ordersByFilter` (por fechas y estado) y `ordersByIds`. Pagina de 100 en 100 hasta `X-WP-TotalPages`.

Lo usa el Worker, que es quien tiene las claves; la web lee por `/api/woo` con un `WooReader` (`web/src/lib/woo.ts`). Detalle en §21.

### 7.3 Pedidos pendientes

Pedidos "Procesando" y "En espera" de los últimos N días (`jowy.webOrdersDays`), con una fila por producto. Cada fila se puede copiar al Excel de stock (8 columnas, `webOrderLineTsv`).

El transportista sale de `webTransport`:

| Pedido | Transportista |
|---|---|
| Sin líneas de envío | `ERROR_TRANSPORTE` |
| Recogida en tienda | `PENDIENTE DE RECOGIDA` |
| Lo que digan las reglas de CBL del perfil de empresa (§9), las mismas que en las plataformas | CBL |
| El resto | SEUR |

### 7.4 Gestión de pedidos

1. Se cargan uno o varios listados de envíos de CBL o SEUR (`useAddShipments`). Van al mismo panel de ficheros que los de las plataformas (`components/FilesManager.tsx`, estado `WEB_SHIPMENTS` en `lib/workspace.tsx`): la tabla junta los que estén marcados.
2. `splitShipments` lo reparte por tienda según la primera cifra de `REFERENCIA`. Lo que no es de ninguna tienda va a "Otros", como lista informativa.
3. Cada envío se cruza con su pedido de WooCommerce, porque `REFERENCIA` es `xxx/NUMPEDIDO`.

Al añadir o marcar un listado solo se piden a WooCommerce los pedidos que faltan; el botón de actualizar los vuelve a pedir todos. Al cambiar los listados se quita la selección de la tabla.

**Repetidos:** un listado con las mismas filas que otro no se añade, y uno con el mismo nombre y otro contenido lo sustituye (los dos casos se avisan, igual que en las plataformas: `newFiles` en `lib/loader.ts`). Un pedido que está en varios listados marcados (`shipmentKey`: tienda y nº de pedido o, sin él, nº de envío) sale en todas sus filas, como en la app actual, con un aviso al cargar, en el panel y junto a su número. No se quita nada.

El transporte del mensaje es uno para toda la tabla, también con varios listados.

**Teclas en el mensaje** (`ShipmentMessage`): ← → cambian de mensaje y Mayús + → va al siguiente con nº de pedido. No actúan al escribir en un campo, en un desplegable ni con un diálogo abierto (`keysTaken`). En el número de factura, Enter abre la confirmación de Facturar, como en la app actual.

Por pedido se ven el estado, la factura (meta de WP Overnight PDF Invoices: `_wcpdf_invoice_number`, `_wcpdf_invoice_date`…) y el mensaje de seguimiento. Los mensajes salen de 3 plantillas HTML por marca (`trackingMessage`), las mismas que la app actual, y se muestran aislados en un iframe sin permisos.

"Abrir pedidos" abre los seleccionados en wp-admin, y pide confirmación si son varios. Facturar, enviar la nota de seguimiento y cambiar estados van por el Worker (§21).

---

## 8. Datos maestros

Son los datos de la empresa que usan las herramientas: **productos**, **mapa de SKUs**, **mensajes** de atención al cliente, **tarifas** de transporte y **perfil de empresa**. En Cloudflare se guardan en el servidor (R2), donde cada versión es un único fichero (§8.9). En local (`npm run dev`) salen de los xlsx de `app/data/` y lo guardado se queda en el navegador.

Qué pasa si el servidor falla y cómo hacer copias de seguridad: §23.

### 8.1 Formato (`shared/src/data/dataset.ts`)

Un `Dataset` es un JSON con:

| Campo | Contenido | Origen hoy |
|---|---|---|
| `version` | `id` (huella del contenido), `createdAt`, `author`, `note` | — |
| `products` | `ProductRecord[]`: sku, descripción, ancho, grosor y largo (**cm**), peso (kg), unidades por bulto, excluir | `products.xlsx`, hoja PRODUCTOS |
| `skuMap` | `SkuMapRecord[]`: SKU de plataforma, SKUs internos (varios = pack), reparto del precio (`null` = a partes iguales; si no suma 1 exacto por los decimales, `sharesAddUp` admite ±0,011 y el albarán lo ajusta), unidades | `products.xlsx`, hoja SKU MAP |
| `messages` | `MessageRecord[]`: título, texto, tipo, imagen | `products.xlsx`, hoja MENSAJES |
| `tariffs` | Precio por transportista, zona y tramo de kg | `cbl.xlsx`, `seur.xlsx`, `salvat.xlsx`, `ctt.xlsx` |
| `profile` | `CompanyProfile` (§9) | El código |

- **Versión:** el `id` es una huella FNV-1a de 64 bits sobre el contenido. Dos versiones con los mismos datos tienen el mismo id, y sirve para saber si hay que volver a descargar.
- **Conversión desde los xlsx:** `datasetFromFiles` construye el dataset con las mismas reglas que la lectura de la app actual. Se ignoran las filas sin GROSOR. Si un SKU se repite, gana la última fila; si un título de mensaje se repite, gana el primero.
- **Conversión a lo que usa el resto de la app:** `toMasterData` y `toTariffs`. Un test comprueba que el resultado es idéntico a leer los xlsx directamente.

### 8.2 Fuente y estado (`web/src/lib/master-data.ts`)

La app pide los datos a una `MasterSource`, que expone `currentVersion`, `load`, `save`, `history`, `get`, `restore` y `remove`. Hay dos fuentes y la elige el build: `workerSource` con `VITE_MASTER=worker` (`web/.env.cloudflare` y `web/.env.api`, es decir, en Cloudflare y con `npm run dev:api`) y `localSource` en el resto (`npm run dev`).

`localSource`:

- **Base:** los xlsx de `app/data/`. Se descargan como ficheros estáticos del propio build.
- **Versiones guardadas:** en este navegador (IndexedDB), las 30 últimas, con un puntero a la actual.
- **Ficheros del repo más nuevos:** si `app/data/` cambia después de guardar una versión local, la pantalla Datos avisa (`repoChanged`).
- **Sin fuente:** la app sigue funcionando y solo se desactiva el guardado. `offline` dice qué se está usando:
  - `copy`: lo que había la última vez que este navegador conectó (lo ya cargado o `master.cache`). Si la empresa aún no había guardado nada, son los ficheros de `app/data/`, que entonces eran los buenos. Aviso **naranja**.
  - `base`: los ficheros de `app/data/` y los valores del código, sin saber si son los buenos: este navegador nunca ha conectado. Aviso **rojo**: no generar IVA ni albaranes.

**Aviso** (`components/data/MasterNotice.tsx`): lo pinta `AppShell` encima de las páginas que usan estos datos (lista `PATHS`: plataformas, pedidos web, transporte, productos, Packer, respuestas y Datos), con un botón para reintentar. Una herramienta nueva que use datos maestros se añade a `PATHS`.

`workerSource` habla con `/api/master` (§8.9). La copia del navegador y el guardado desactivado sin conexión funcionan igual.

El estado se comparte con `useMasterData()`. `useMaster()` (productos, mapa y mensajes) y `useTariffs()` salen de él, así que todas las herramientas leen la versión actual.

### 8.3 Comprobación (`shared/src/data/validate.ts`)

`validateDataset` devuelve `Issue[]`. Cada uno tiene un nivel (`error` o `warning`), el área, la clave (SKU, SKU de plataforma, título o transportista), el campo y el mensaje.

| Área | Errores (impiden guardar) | Avisos |
|---|---|---|
| Productos | SKU vacío o con espacios en los extremos; SKU repetido; medidas no numéricas o ≤ 0; peso < 0; unidades por bulto ≤ 0 | Medida < 0,5 cm (¿en metros?) o > 500 cm; peso 0; peso > 1000 kg; unidades por bulto no enteras > 1; sin descripción; SKU con caracteres raros |
| Mapa de SKUs | SKU de plataforma vacío o repetido; SKU interno vacío; reparto que no coincide en número, con negativos o que no suma 1 (±1 %); unidades no enteras o < 1 | SKU interno que no está en los productos |
| Mensajes | Título o texto vacío; título repetido | — |
| Tarifas | Sin tarifa; zonas con tramos distintos de los de la zona 1; precios no numéricos; tramos que no van de menor a mayor | — |
| Perfil | Regla de CBL sin prefijo o con máximo no válido; % de transporte fuera de [0, 1); plataforma y país con código de cliente pero sin % (o al revés); plataforma en uso sin código de agente; email por defecto no válido | — |

Algunos valores de los datos reales salen como aviso y no como error porque la app los acepta: unidades por bulto de 0,5 (una unidad en 2 bultos) y peso 0 (se cobra solo por volumen).

### 8.4 Diferencias (`shared/src/data/diff.ts`)

`diffDatasets(antes, después)` da, por área, lo que se añade, se quita o cambia, campo a campo. Para las tarifas da cada precio que cambia, y para el perfil cada valor que cambia (con su ruta, p. ej. `clientCodes.shein.ESPAÑA.2027`).

Se usa en el cajón de cambios, en el historial y para decidir qué ficheros cambian.

### 8.5 Borrador (`shared/src/data/overrides.ts`, `web/src/lib/draft.ts`)

Lo que se edita no se aplica en el momento: va a un **borrador**. El borrador se guarda como "cambios por clave" encima de la versión actual (`DatasetOverrides`, con `null` = quitar):

- **Descartar suelto:** cada cambio se puede descartar por separado.
- **Limpieza automática:** si un cambio vuelve a dejar el valor como estaba, desaparece del borrador (`pruneOverrides`).
- **Persistencia:** se guarda en el navegador (`jowy.dataDraft`), así que no se pierde al recargar.
- **Vista previa:** el catálogo y la ficha de producto enseñan ya lo editado, marcado como "sin guardar" (`useDraftMaster`). El resto de herramientas siguen usando la versión guardada.

**Cajón de cambios** (`components/data/ChangesDrawer.tsx`): cuando hay cambios sin guardar, en la cabecera aparece "Cambios sin guardar (N)". Al abrirlo se ve:

- el diff de todo lo tocado, con "descartar" en cada cambio;
- los errores y avisos, solo de lo tocado;
- una nota opcional;
- "Descartar todo" y "Guardar".

Solo bloquean el guardado los errores **nuevos**: los que ya tenían los datos no impiden guardar otros cambios.

**Guardar** (`saveDraft`):

- **Hoy:** guarda una versión nueva en el navegador y descarga `datos_<fecha>.zip` con los ficheros de `app/data/` que cambian respecto al repo, para subirlos.
- **Con el servidor:** guardará la versión para todos, sin descarga.

### 8.6 Pantallas de edición

| Qué | Dónde |
|---|---|
| Alta, cambio y baja de productos | Catálogo ("Nuevo producto") y ficha ("Editar"). Cambiar el SKU crea el nuevo y quita el viejo. |
| Mapa de SKUs | Datos → Mapa de SKUs; la ficha de producto ("En plataformas" → Añadir o editar); y el aviso de SKUs desconocidos de cada plataforma. Un SKU interno es un cambio de nombre; varios, un pack con su reparto del precio en %. |
| Mensajes | Respuestas rápidas (§11.1). |
| Tarifas | Datos → Tarifas: se sube el xlsx nuevo del transportista, con el mismo formato que el de `app/data/` (SEUR, con las columnas del PDF: §8.8). Se comprueba y se ve qué precios cambian (antes → después y %) antes de pasarlo al borrador. También se puede descargar la tarifa actual. |
| Perfil de empresa | Datos → Perfil de empresa (§9). |
| Historial | Datos → Historial: las versiones, con fecha, autor, nota e id. "Ver" enseña qué cambió respecto a la anterior. "Volver a esta" pide confirmación y crea una versión nueva con su contenido, así que nada se pierde; no sale en las vueltas atrás (son copias) mientras siga la original. La papelera elimina una versión para siempre: hay que escribir los 8 primeros caracteres de su id (§8.9). |

Datos → Resumen enseña:

- la versión actual y su origen;
- el contenido (cuántos productos, mapas y mensajes hay);
- la comprobación completa de los datos;
- acciones: "Recargar", "Descargar copia" y "Subir copia" (§23); en local, también "Volver a los datos del repo".

### 8.7 Escritura de los xlsx (`shared/src/data/workbook.ts`, `files.ts`)

`products.xlsx` tiene más cosas de las que lee la app:

- las hojas "Hoja 3" y "PRECIOS";
- la columna `sku_fact`;
- notas en columnas sin título.

Por eso **no se regenera**. `patchProductsWorkbook` parte del fichero original y solo toca las celdas de lo que ha cambiado:

- un cambio sobrescribe la fila que vale al leer;
- una baja vacía todas las filas de esa clave, para que no reaparezca una repetida;
- un alta se añade al final.

El resto queda igual, y lo comprueba un test.

`writeTariffWorkbook` escribe las tarifas de CBL, SALVAT y CTT con el formato de `app/data/` (`KG` y una columna por zona; en CTT, por servicio y zona: "48 h Provincial"…); SEUR se escribe con `writeSeurTitleWorkbook` (§8.8). `changedDataFiles` devuelve solo los ficheros que cambian. El perfil se entrega como `perfil.json`. SEUR también sale si solo cambia la relación de columnas.

### 8.8 Tarifa de SEUR por columnas del PDF (`shared/src/data/seur.ts`)

El PDF de SEUR no numera las zonas: cada columna lleva un título, varias columnas pueden ser la misma tarifa y los títulos cambian de un año a otro (en 2024/25 había "Largo Baleares" y "Provinciales"; en 2026, "Medio Baleares" y no hay "Provinciales"). Por dentro la tarifa es por zonas, que es lo que usa la calculadora; pero el formato por zonas no se sube ni se descarga: `app/data/seur.xlsx`, la subida y la descarga van siempre con las columnas del PDF.

**Relación título → zona:** `profile.seurColumns` (`SeurColumn[]`: `title`, `zone`; `zone: null` = la columna no se usa). Se guarda con los datos, así que tiene versiones y diff como el resto. Los perfiles guardados antes de existir no la tienen: se lee siempre con `seurColumnsOf`, que da `DEFAULT_SEUR_COLUMNS` (el PDF de 2026). Los títulos se comparan sin tildes, mayúsculas ni espacios de más (`normTitle`).

| Zona | Columnas del PDF 2026 |
|---|---|
| 1 | Area BCN |
| 2 | Corto España Penínsular, Medio España Penínsular |
| 3 | Largo España Penínsular |
| 4 | Largo España Pen Portugal |
| 5 | Medio Baleares |
| 6 | Pen con Canarias Menores, Península con Canarias Mayores |
| 7 | Península Ceuta, Península Meilla (así en el PDF) |

**Lectura** (`parseSeurTitleWorkbook`):

- **Tablas:** cada fila cuya primera celda es "Kilos" abre una tabla con sus títulos. Vale una tabla con todas las columnas o las dos del PDF una debajo de otra. Las filas que no son de precios (el título "ENTREGA PARTICULARES", el reembolso…) se ignoran.
- **Tramos:** "Hasta N kg" → `N`; "Hasta 99.999,999 kg" o "€/kg" → `max`.
- **Precios:** números o texto con formato español ("3,4 €", "1.327,51 €"). En la fila `max` se coge el número que va delante de "€/kg", así que vale el texto del PDF tal cual ("36,64 € 0,44 €/kg Desde 60 kg").
- **Errores:** título que no está en la relación (la pantalla deja elegir su zona en el momento, y se guarda en el perfil), título repetido, zona sin ninguna columna, precio que no es un número.
- **Aviso:** dos columnas de la misma zona con precios distintos. Se usa la primera.

Al arrancar se lee `app/data/seur.xlsx` con `parseSeurWorkbook` (si no se puede leer, da error con el motivo). Al subir, un Excel sin títulos (`isSeurTitleWorkbook`; p. ej. el `seur.xlsx` por zonas de la app actual) se rechaza y se pide usar el que se descarga. La descarga (`writeSeurTitleWorkbook`, `seur.xlsx`) escribe una sola tabla con las columnas que tienen zona, en el orden de la relación, con formato de moneda. Un test comprueba que el PDF de 2026 da lo mismo que `app/data/seur.xlsx`, y que descargar y volver a subir no cambia nada.

### 8.9 Datos en el servidor (R2: `api/src/master.ts`)

En Cloudflare los datos maestros están en el bucket R2 `tools-data` (Europa occidental, binding `DATA` en `wrangler.jsonc`; creado el 21/12/2026 con `wrangler r2 bucket create tools-data --location weur`). La interfaz de edición (§8.5 y §8.6) es la misma que en local: lo que cambia es dónde se guarda y de dónde se lee. En local, `npm run dev:api` usa un R2 de wrangler en `app/.wrangler/`, nunca el real.

**API:**

| Ruta | Qué hace |
|---|---|
| `GET /api/master/current` | Versión actual (id, fecha, autor, nota), o `{ id: null }` si todavía no hay ninguna. |
| `GET /api/master/index` | Lista de guardados, el más nuevo primero. |
| `GET /api/master/versions/:id` | Una versión entera (`Dataset`). |
| `POST /api/master` | Guarda `{ content, note, base }`. 409 si `base` ya no es la versión actual. |
| `DELETE /api/master/versions/:id` | Elimina un guardado: `{ createdAt, latest }`. 409 si `latest` ya no es el más nuevo o si es el único que queda. |

**Quién es la verdad en cada momento:**

| Momento | Fuente de verdad | Papel de los xlsx de `app/data/` |
|---|---|---|
| En local, `npm run dev` (fuente `local`) | Los xlsx de `app/data/` del repo. Lo guardado solo vive en el navegador de quien lo guarda. | Son los datos. Para que un cambio llegue a todos, se suben al repo los del ZIP. |
| R2 vacío | Los xlsx de `app/data/`. Al primer guardado, la web sube antes esa versión de partida con la nota "Datos iniciales de la app", así queda en el Historial. | Origen de la primera versión. |
| Con el servidor | La versión actual de R2 (un JSON, §8.1). | Copia de seguridad legible: se descargan con "Descargar copia" y se pueden volver a subir (§23). Los del repo ya no se usan. |

Las **tarifas** son la excepción: su forma de entrada es siempre el xlsx (§8.6), porque los transportistas las mandan en PDF y alguien las pasa a Excel. El flujo es: descargar la tarifa actual desde Tarifas, cambiar los precios en ese mismo fichero y subirlo. Como la app enseña el diff contra la tarifa en uso, se nota si se sube un Excel antiguo.

**Organización en R2** (todo bajo `<empresa>/`, p. ej. `inout/`):

| Objeto | Contenido |
|---|---|
| `versions/<id>.json` | Cada versión entera (`Dataset`). Nunca se modifica; solo se borra al eliminarla. |
| `current.json` | Puntero a la versión actual: `id`, fecha y autor. |
| `index.json` | Lista de guardados (id, fecha, autor, nota) para el Historial. Si se vuelve a un contenido anterior, ese id sale otra vez arriba con la fecha, el autor y la nota nuevos; el fichero de la versión no se toca. |

**Lectura:**

1. Al abrir la app se pide `currentVersion` (un fichero pequeño).
2. Si coincide con la copia del navegador (`master.cache`), no se descarga nada más.
3. Si no coincide, se descarga `versions/<id>.json` y se guarda como nueva copia.
4. Si el servidor falla, tarda más de 10 s en responder (30 s más para terminar de llegar) o responde a medias, se sigue con la copia del navegador o los datos de base y se desactiva el guardado (§8.2). Al guardar no hay límite de tiempo.

Leer datos maestros no usa D1.

**Indicador** (`components/data/DataDot.tsx`): punto junto al título de Datos. Verde = los datos vienen del servidor; rojo = no responde y se usa la copia del navegador o los datos de base (§8.2); gris = comprobando, o sin servidor (`npm run dev`). Al pulsarlo se vuelven a pedir los datos.

**Guardado** (`save` de la `MasterSource`):

1. La app envía el dataset nuevo, la nota y el id de la versión sobre la que se ha trabajado.
2. El Worker pone como autor el email de Cloudflare Access, nunca uno que diga el navegador.
3. Si la versión actual ya no es esa (otra persona ha guardado antes), rechaza el guardado. La app recarga la versión nueva y el borrador se vuelve a aplicar encima: como son cambios por clave (§8.5), solo se pisan las claves que hayan tocado los dos. Se revisa el cajón y se guarda otra vez.
4. Si todo cuadra, escribe `versions/<id>.json` (si no existía), actualiza `index.json` y, por último, `current.json`. Las dos últimas escrituras son condicionales (etag de R2): si otra persona ha escrito entre medias, también da 409.

No se descarga ningún ZIP: el resto de personas reciben la versión nueva la próxima vez que la app compruebe `currentVersion`.

**Volver atrás** (`restore`): crea una versión nueva con el contenido de la elegida. Ninguna versión se borra.

**Eliminar** (`remove`): quita un guardado de `index.json` y borra su `versions/<id>.json`, sin recuperación posible y sin apuntar quién lo hizo. Lo puede hacer cualquiera.

- Se identifica por id y fecha, porque un id puede salir varias veces. Si otro guardado tiene el mismo contenido, el fichero se conserva.
- Si es el actual, `current.json` pasa al anterior. El único que quede no se puede eliminar.
- Escribe primero la lista (condicional por etag), luego el puntero y al final borra el fichero. Si alguien ha guardado o eliminado entre medias, 409 y no se borra nada.
- En local se quita de IndexedDB; los datos del repo no se pueden eliminar.

**Qué entra y qué sale:**

| Entra | Sale |
|---|---|
| Formularios de la app (productos, mapa, mensajes, perfil) | Versión nueva en R2 |
| xlsx de tarifa (`cbl.xlsx`, `seur.xlsx`, `salvat.xlsx`, `ctt.xlsx`), con el formato de `app/data/` | xlsx de tarifa actual, para editarla |
| Copia entera (ZIP con los xlsx y `perfil.json`), que pasa al borrador (§23.4) | La misma copia (§23.3) |

---

## 9. Perfil de empresa

Son los datos de contabilidad y transporte que son de la empresa (`CompanyProfile`, `shared/src/profile.ts`). Van dentro de los datos maestros y **el cálculo los lee de ahí** (`MasterData.profile`):

| Dato | Valores iniciales | Para qué |
|---|---|---|
| Códigos de cliente por plataforma, país y año | `shared/src/accounting/codes.ts` (`CLIENT_CODES`) | ALB y LAL. Si un año no tiene código, se usa el del último año anterior (`getClientCode`). |
| Códigos de agente por plataforma | `AGENT_CODES` | ALB. |
| % de transporte por plataforma y país | `TRANSPORT_COST_PCT` | Lo que se descuenta como transporte en el LAL. Sin valor: `MISSING_TRANSPORT_PCT`, y no se deja sacar el albarán. |
| Líneas de transporte: marca, código y nombre | `shared/src/profile.ts` (`DEFAULT_TRANSPORT_LINES`: P01 Jowy, P02 HxG, P03 Pets, P04 Bathby) | En qué línea del LAL va el transporte de cada marca (lo que va antes del guion del SKU). La última absorbe el redondeo. Una marca sin línea sale con un aviso. Se lee con `transportLinesOf`. La app antigua usa P03 para Fucklook. |
| Reglas de CBL y SKUs siempre por CBL | `shared/src/transport.ts` (`CBL_RULES`, `ALWAYS_CBL`) | Qué transportista lleva cada SKU, en las plataformas y en la web. |
| Email por defecto y plataformas que lo ponen solas | `shared/src/profile.ts` (`DEFAULT_EMAIL`: las 10 con etiquetas) | Etiquetas de los pedidos sin email del cliente. Se lee con `defaultEmailOf`, porque los perfiles antiguos no lo tienen. |
| Columnas del PDF de SEUR → zona | `shared/src/data/seur.ts` (`DEFAULT_SEUR_COLUMNS`) | Leer la tarifa de SEUR (§8.8). Se edita en Tarifas, no en Perfil de empresa. |

`defaultProfile()` reúne los valores iniciales. Se usan mientras no haya ninguna versión guardada. **Desde el primer guardado manda el perfil guardado**: cambiar `codes.ts` o `transport.ts` ya no cambia nada en la app, hay que editarlo en la pantalla.

**Si falta algo** (código de cliente de ese año o de los 5 anteriores, código de agente o % de transporte) en un país con ventas, `buildAlbaran` lo apunta en `missing`: IVA/Albarán lo avisa, y `lalFile`, `albFile` y `albaranesZip` dan error en vez de sacar un `-1` o un LAL absurdo. El IVA sí sale, porque no usa esos datos.

**Email por defecto:** si el pedido no trae email, `prepareRows` pone el del perfil en las plataformas marcadas. En las no marcadas el dato queda como que falta: `LabelsMissingDialog` lo pide al exportar las etiquetas, una vez por pedido (escribirlo, usar el de por defecto o exportar sin rellenar). El Packer SEUR deja fuera la plataforma hasta entonces.

En Datos → Perfil de empresa se pueden editar: la tabla de códigos de cliente (con "Año N+1", que copia el año anterior), los % de transporte, las líneas de transporte, los códigos de agente, el email por defecto y las reglas de CBL.

**Afecta a la contabilidad:** al guardar, los códigos y los % salen en el LAL y el ALB, y las reglas de CBL cambian el transportista de los pedidos de las plataformas (stock, etiquetas y seguimiento) y de la web (Pedidos pendientes, §7.3). El fichero del IVA no usa nada del perfil. La pantalla lo avisa en naranja. En local, al guardar se descarga además `perfil.json`.

Los golden usan el perfil tal como se guarda (pasado por JSON), y `engine/albaran.test.ts` y `transport.test.ts` comprueban que un perfil editado cambia el resultado.

---

## 10. Catálogo y ficha de producto

**Catálogo** (`/productos`):

- Columnas: producto (SKU y descripción), familia, medidas, peso, unidades por bulto, transportista con 1 unidad y favorito.
- Buscador por SKU o descripción, y filtros por familia, transportista y favorito.
- La estrella de la primera columna marca o quita el favorito.
- Botón "Nuevo producto".

**Ficha** (`/productos/:sku`):

- **Datos:** medidas, peso, unidades por bulto, volumen y peso volumétrico (×220 CBL, ×200 SEUR, ×167 CTT).
- **Transporte:**
  - Precio a Barcelona (08001) con CBL, SEUR y CTT (48 h), combustible incluido, marcando el más barato. Por defecto 1 unidad; se puede ver con 5 o 20 (`PREVIEW_UNITS`), con el precio por unidad. Para otro destino o cantidad, el botón "Calcular transporte" de la cabecera.
  - La regla con la que lo envía la app en los pedidos.
- **En plataformas:** los SKUs de plataforma y packs que acaban en este producto, con sus unidades y su parte del precio. Se pueden añadir y editar.
- **Ventas:** con la misma fuente que el Dashboard (§12).
- **Edición:** botón "Editar" y la estrella de favorito.

Desde Ctrl+K, elegir un SKU abre su ficha y Ctrl+Enter abre la calculadora.

---

## 11. Calculadora de transporte

Lógica en `shared/src/calculator.ts` y página en `web/src/pages/TransportPage.tsx`. Compara CBL, SEUR y CTT (en Francia, SALVAT y SEUR) para un producto del catálogo, o para medidas puestas a mano, y para un número de unidades y un código postal.

- **Zona por CP:** `cityZone`, con `ZONE_RULES` por país y transportista. Se aplica la regla con el prefijo más largo.
- **Bultos:** las planchas de 1,06 × 1,06 m se reparten en palés o sacas según el grosor (`packagingOptions`).
- **Kg cobrados:** el mayor entre el peso real y el volumétrico. El factor es 200 para SEUR, 300 para Francia, 333 para Baleares y Portugal, 167 para CTT y 220 en el resto.
- **Precio:** el tramo de la tarifa por zona, más combustible (×1,09; ×1,065 en Francia).
  - CBL desde 300 kg: €/kg.
  - SEUR (`seurPrice`): el tramo hasta 60 kg; por encima, el de 60 kg más €/kg extra. Si los últimos tramos repiten precio (Canarias, Ceuta y Melilla), el €/kg cuenta desde el primero de ellos, 40 kg, como dice el PDF. La app actual suma el €/kg desde 30 kg, porque su fórmula es de la tarifa anterior al 12/02/2026.
- **IVA y devolución** (`shownPrice`): el cálculo va siempre sin IVA. La página lo enseña con o sin el 21 % (`TRANSPORT_VAT`) y, con "Ver devolución", también a ×1,30 (`RETURN_FACTOR`): solo la vuelta e igual para todos los transportistas (INOUT, 29/12/2026).

**CTT** (solo en esta versión; oferta del 28/9/2026):

- **Dos servicios en la misma tarifa**, 48 h y 24 h (`CTT_SERVICES`). El de 48 h es el de por defecto: es el que cuenta para "Más barato" y el que sale en la ficha. `ctt.xlsx` lleva las 5 zonas de cada uno (columnas 1-5 y 6-10).
- **Zonas saliendo de Barcelona** (`cttZone`): Provincial = Barcelona; Regional = resto de Cataluña; Peninsular+ = Asturias, Galicia, Extremadura y Andalucía; Peninsular = el resto; y Portugal. Sin tarifa: Baleares, Canarias, Ceuta, Melilla, Andorra e islas de Portugal: la empresa no envía ahí con CTT (confirmado el 29/12/2026).
- **Precio:** el tramo hasta 10 kg; por encima, el de 10 kg más el kg adicional **con decimales** (la oferta no dice cómo se redondea: confirmar con una factura).
- **Bultos:** como mucho las uds. por bulto del producto (con medidas a mano, todas), juntas de la forma más compacta (`compactBox`). Si así se pasan de medidas y por separado no, se reparten en más bultos (`unitsThatFit`: los que den menos recargo por medidas). Las planchas, en sacas. No se calculan palés.
- **Medida del bulto:** la altura total apilada (`height`) solo sirve para el volumen, como en los demás transportistas; los límites miran la de cada bulto (`packageSizes`).

**Límites por bulto** (`shared/src/limits.ts`): recargos por peso, medidas y nº de bultos, y máximos. Son opcionales: un transportista sin entrada en `PACKAGE_LIMITS` se calcula sin límites (hoy solo los tiene CTT). Los recargos se suman aparte, **sin combustible**. El bulto de varias unidades es una estimación: si ha contado (más bultos que los del catálogo, o recargo por medidas en un bulto de varias), sale una nota naranja. Si una unidad va en varios bultos (uds. por bulto menor que 1), no se cobran medidas: no se saben.

**Añadir un transportista a los datos:** una versión guardada antes no trae su tarifa, así que `withBaseTariffs` la completa con la de `app/data/` hasta que se vuelva a guardar. Una copia de seguridad antigua también vale: esa tarifa se queda como está.

**Favoritos y recientes** (`jowy.transportSkus`): como mucho 10, primero los favoritos. Se marcan con la estrella. El último cálculo se recuerda en `jowy.transportCalc`.

La paridad con la app actual se comprueba con `shared/src/golden/calculator.fixture.json`, generado ejecutando el cálculo de la app actual en el navegador. En SEUR por encima de 30 kg no se compara el precio, que allí está mal: tiene su propio test con los precios del PDF.

### 11.1 Respuestas rápidas

Ruta `/otros/respuestas` (`pages/AcMessagesPage.tsx`; en la app actual, Mensajes AC). Respuestas tipo de atención al cliente: la hoja MENSAJES de `products.xlsx`.

- **Lista**, a la izquierda: buscador por título y texto (sin acentos) y filtro por tipo con su número. Cada mensaje enseña las dos primeras líneas.
- **Mensaje elegido**, a la derecha: el texto entero tal cual se pegará (saltos de línea y emojis), la imagen si tiene, y los botones **Copiar** y **Editar**.
- **Teclado:** ↑ ↓ cambian de mensaje e Intro copia. El doble clic también copia.
- **Tipos:** `info`, `failed`, `refund` y `out_of_stock` salen con el icono de la app actual, en castellano y con color. Otro tipo sale con su nombre y en gris.
- **Datos:** se ven con los cambios sin guardar, como el catálogo. Es el único sitio donde se editan: Editar y Nuevo usan `MessageForm` y van al borrador, como el resto de datos (Datos ya no tiene pestaña de mensajes; su Resumen lleva aquí).

### 11.2 Packer SEUR

Ruta `/otros/packer-seur` (`pages/PackerPage.tsx`, lógica en `shared/src/engine/packer.ts`). Junta en un solo fichero (`ETIQUETAS_SEUR_TODOS_<fecha>.xlsx`) las etiquetas SEUR de todas las plataformas que van por SEUR: Shein, Decathlon y los 6 Mirakl. Es el paso "un fichero de etiquetas por transportista" del flujo unificado (docs/MEJORAS.md §8, fase 2).

- **Sin volver a soltar nada:** lee los pedidos ya cargados en cada plataforma (el mismo espacio de trabajo) y saca sus etiquetas igual que su "Exportar etiquetas". Una fila por plataforma con su nº de ficheros y etiquetas, una casilla para dejarla fuera, un botón para cargar pedidos en ella y otro para quitarlos.
- **Faltan datos:** si una plataforma tiene etiquetas con datos que faltan, se queda fuera con un aviso. Se corrigen al exportar en su pantalla (diálogo de errores) y ese fichero se suelta aquí.
- **Ficheros sueltos:** como en la app actual, se pueden soltar ficheros de etiquetas SEUR ya exportados (se reconocen por sus columnas: `isSeurLabelsFile`). Se guardan en el espacio de trabajo como `packer-seur`. Un export de pedidos que solo puede ser de una plataforma SEUR (Shein) va a su plataforma; uno de Mirakl avisa, porque no se sabe de qué marketplace es (se carga con el botón de su fila).
- **Fichero:** columnas `SEUR_PACKER_COLUMNS`, filas ordenadas por SKU (las del mismo SKU, en orden de carga) y todo como texto, igual que la app actual (que lee los ficheros de etiquetas con formato). La tabla enseña además la columna Origen, que no sale en el fichero.
- **Historial:** al exportar, las líneas de cada plataforma incluida pasan a enviadas, como al exportar sus etiquetas. Si ya se guardaron esas mismas etiquetas en esta pestaña del navegador (desde la plataforma o desde aquí), no se crea otro lote.
- **Golden** (`golden/packer.golden.test.ts`): con los 7 ficheros de etiquetas SEUR de Mirakl, la hoja sale idéntica a la del Packer de la app actual (huella SHA-256 sacada en el navegador, sin copiar datos personales), tanto desde los ficheros de etiquetas como desde los exports de pedidos.

---

## 12. Dashboard

Ruta `/dashboard`. Se carga aparte (`React.lazy`) porque incluye Recharts.

- **Agregaciones:** funciones puras en `shared/src/stats/`, con tests: `filterLines`, `kpis`, `timeSeries`, `ranking`, `breakdown`, `productDetail` y `previousRange`. Trabajan sobre `SaleLine`: una línea de pedido **anónima**, con canal, pedido, fecha, SKU interno, unidades, importe, país, provincia (2 dígitos del CP), transportista, clave anónima de cliente y estado.
- **Fuente:** la página lee de `dashboardSource` (`web/src/lib/dashboard.ts`, hook `useSaleLines`), que desde el 21/12/2026 es el **historial de D1** (§20): `GET /api/history/lines` y `saleLinesFromHistory` (`shared/src/stats/history.ts`) convierte cada línea en `SaleLine`: packs desglosados como en el LAL, importe **sin IVA** (`amount_net`), país por nombre, cancelado y devuelto fuera. D1 no guarda clientes, así que la cifra "Clientes distintos" no sale. Los canales usan los ids de D1 (`web-jowy`…, `aliexpress`). Solo cuenta lo que ha pasado por la app nueva. Sin aviso cuando todo va bien; si D1 no responde, sale un aviso de error. Los datos de ejemplo (`demoSource`, semilla fija) siguen en el mismo fichero, sin usar.
- **Contenido:**
  - Filtros: periodo, canal o tipo de canal, país, familia de SKU y métrica (facturación o unidades).
  - Las 5 cifras clave comparadas con el periodo anterior.
  - Evolución diaria con su propio rango (7 días, último mes o 3 meses), en total o por tipo de canal.
  - Ranking de productos con su variación, y ficha lateral del producto.
  - Reparto por canal, país o transportista.
- **Colores:** los de la paleta categórica validada (`components/dashboard/format.ts`), siempre en el mismo orden por tipo de canal.

---

## 13. Manual

Ruta `/manual/:guia`. El texto vive en `web/src/manual/guides/*.ts` **como datos**, no en la página. Cada guía (`Guide`) tiene capítulos y secciones desplegables, formados por bloques:

| Bloque | Qué es |
|---|---|
| `p` | Párrafo. Admite `**negrita**` y `` `código` ``. |
| `list` | Lista. |
| `action` | Un botón de la herramienta, con su icono. |
| `shot` | Hueco reservado para una captura. |
| `todo` | Parte por escribir («Por completar»). Con `confirm: true`, recomendación o dato sin confirmar («Por confirmar»). |

Una guía con `draft: true` sale como "En construcción".

**Índice y navegación** (`pages/ManualPage.tsx`):

- **Índice** en el panel derecho, con ancho fijo de 280 px y sin borde para arrastrar. Se abre y se cierra con su botón, aparte del panel de ficheros de las plataformas, y recuerda cómo lo dejaste (`jowy.manualIndex`; abierto la primera vez).
  - Tiene dos niveles: guía → capítulos. Las guías van en grupos (`GUIDE_GROUPS` en `manual/index.ts`): Empezar, Pedidos de la web, Marketplaces, Herramientas y datos (Transporte, Respuestas rápidas, Datos).
  - La guía abierta sale desplegada y marca el capítulo que se está leyendo según el scroll. Las demás se despliegan con la flecha.
- **Ancla por capítulo:** `/manual/<guía>#capitulo-N`.
- **Anterior / Siguiente**, arriba: van de capítulo en capítulo (`MANUAL_STOPS`) y, al acabar una guía, pasan a la siguiente. El botón dice en una línea el capítulo al que va; la guía, si cambia, sale al pasar el ratón. Así se puede recorrer el manual con el índice cerrado.
- Un capítulo que se llama igual que su guía no repite el título.

Los `paths` de cada guía ponen un botón "?" junto al título de esas herramientas (`PageHeader`), que abre su guía; con `pathChapters`, el capítulo de esa herramienta. La guía "Datos" (`guides/data.ts`) explica a quien no es técnico cómo cambiar productos, mapa, mensajes y tarifas, con el flujo del servidor (§8.9) y un capítulo aparte para mientras no exista. La guía "Shein, TikTok y Temu" (`exportPlatformsGuide`, `/manual/plataformas`) tiene un capítulo con lo común y uno por plataforma con lo suyo (web, transportista, nombres de fichero), sacado de la configuración. Miravia y los Mirakl están en `guides/marketplaces.ts` y la calculadora en `guides/transport.ts`; lo que depende de la empresa va en bloques `todo`.

---

## 14. Interfaz

- **shadcn/ui con estilo `base-nova`** sobre `@base-ui/react`:
  - Los componentes usan `render` en lugar de `asChild`.
  - Con `render={<Link/>}` hay que poner `nativeButton={false}`.
  - Se añaden con `npx shadcn@latest add <componente>` desde `web/`. El CLI a veces escribe `import { cn } from "cn"` e instala un paquete npm llamado `cn`: hay que cambiarlo a `@/lib/utils` y desinstalar ese paquete cada vez.
- **Tailwind 4, lucide e iconos de marca:** los iconos de marca de las plataformas, los mismos SVG que la app actual, están en `components/icons/brand-icons.tsx`. Los logos de las tiendas, en claro y oscuro, en `components/icons/StoreLogo.tsx`.
- **`DataTable`** (`components/data-table/`): TanStack Table v8. Sus opciones imitan las de `LX.Table` de la app actual (`filter`, `facets`, `hiddenColumns`, `selectable`, `centered`, `copyColumns`, `cell`, `rowActions`). Una columna con título vacío no tiene cabecera, no se ordena y no se oculta.
- **`PageHeader`:** título, icono, contexto y zonas para pestañas y acciones. Se adapta al ancho del contenido (container queries).
- **Panel derecho** (`lib/side-panel.tsx`): las páginas lo rellenan con `<SidePanelContent>`. Se puede redimensionar. Una página puede pasarle su propio `open` y un `width` fijo (sin borde arrastrable): lo usa el índice del Manual. En móvil va encima del contenido y se cierra al tocar fuera.
- **Buscador** (Ctrl+K / ⌘K): herramientas, Datos, Ajustes, Novedades y todos los SKUs.
- **Tema:** claro, oscuro o sistema, y color de acento (`jowy.theme`, `jowy.accent`).
- **Avisos:** con `sonner`.

---

## 15. Almacenamiento en el navegador

**localStorage:**

| Clave | Contenido |
|---|---|
| `jowy.theme`, `jowy.accent` | Tema y color. |
| `jowy.sidebarSubOpen` | Desplegables del menú abiertos a mano. |
| `jowy.sidebarOrder` | Orden de las categorías del menú. |
| `jowy.reopenLast`, `jowy.lastPath` | Si se abre donde se dejó, y la última pantalla. |
| `jowy.recentTools` | Últimas herramientas abiertas (Inicio). |
| `jowy.seenRelease` | Última versión cuyas novedades se han visto (§24). |
| `jowy.transportCalc` | Último cálculo de la calculadora. |
| `jowy.transportSkus` | SKUs favoritos y recientes. |
| `jowy.webOrdersDays` | Días de Pedidos pendientes. |
| `jowy.dataDraft` | Borrador de cambios en los datos maestros. |
| `jowy.manualIndex` | Índice del Manual abierto (`1`) o cerrado (`0`). |

**IndexedDB** (base `jowy`, almacén `kv`, en `lib/idb.ts`):

| Clave | Contenido |
|---|---|
| `master.versions` | Lista de versiones guardadas (la más nueva primero). |
| `master.v.<id>` | Cada versión. |
| `master.current` | Versión actual (vacío = la del repo). |
| `master.base` | Versión del repo cuando se guardó la última versión local. |
| `master.cache` | Última copia buena, para trabajar sin conexión con la fuente. |
| `history-outbox` | Lotes del historial pendientes de mandar a la API (sin conexión o sin D1). Se mandan solos al volver (§20.5). |

Los ficheros cargados en las plataformas no se guardan: viven en memoria.

---

## 16. Tests

`npm test` lanza vitest sobre `shared` y `api`.

- **API** (`api/src/*.test.ts`): las rutas con `app.request()` de Hono, sin Cloudflare. El historial se prueba contra SQLite de Node (`node:sqlite`) con las migraciones de verdad (`api/src/test/d1.ts`).

- **Unitarios:** junto a cada módulo (`*.test.ts`). Cubren normalización, países, códigos de cliente, transporte, calculadora, detección, Mirakl, Miravia, seguimiento, WooCommerce, estadísticas y datos maestros.
- **Golden** (`shared/src/golden/`): comparan los ficheros de la app nueva con los de la app actual sobre exports reales de `export_tests/<PLATAFORMA>/`, en la raíz del repo, o de `JOWY_GOLDEN_DIR`.
  - Hay golden de Shein, TikTok, Temu, Miravia (solo IVA/Albarán) y del listado de envíos de las tiendas web.
  - Si no existe la carpeta, se saltan; si existe y falta un fichero, fallan.
- **Datos maestros:** `shared/src/data/data.test.ts` trabaja con los ficheros reales de `data/` y comprueba cuatro cosas:
  - que el dataset da lo mismo que leer los xlsx;
  - que los datos actuales no tienen errores;
  - que reescribir `products.xlsx` solo toca lo cambiado y deja igual el resto de hojas;
  - que las tarifas se escriben con el mismo formato.
- **Calculadora:** paridad con `calculator.fixture.json`.

---

## 17. Despliegue y backend

**Despliegue:** un Worker de Cloudflare con ficheros estáticos (`app/wrangler.jsonc`, nombre `tools`) sirve `web/dist`. Las rutas de la app devuelven `index.html` (`not_found_handling: single-page-application`). La API (`api/`, `/api/*`) va en este mismo Worker: así web y API comparten dominio y sesión de Access. Gracias a `run_worker_first: ["/api/*"]`, el código del Worker solo se ejecuta para la API; la web la sirve Cloudflare directamente (no gasta peticiones del Worker).

- **En local:** `npm run dev:api` hace el build (modo `api`: datos maestros contra la API) y arranca `wrangler dev` con la web y la API juntas. Para trabajar en la interfaz se sigue usando `npm run dev`.
- **API:** `GET /api/health` (sin sesión), `/api/me`, historial (§20), datos maestros (§8.9) y WooCommerce (§21). Cualquier otra ruta de `/api` es un 404 en JSON, nunca la web.
- **No publicar la API antes que Access:** sin Access delante, cualquiera podría llamarla. La app actual se sigue sirviendo desde GitHub Pages (raíz del repo).

- **Antes de publicar:** comprobar que los cambios que se noten están en `web/src/changelog.ts`, con la fecha del último (§24).
- A mano, desde `app/`: `npm run deploy` (con el perfil de wrangler de la empresa, §1). Hace `npm run build:cloudflare` (con sesión de Access, §17.1; **no** desplegar un `npm run build` normal) y `wrangler deploy`. Wrangler va fijado como dependencia de `app/`.
- Con el repo conectado (Workers Builds): directorio raíz `app`, build `npm run build:cloudflare`, despliegue `npx wrangler deploy`.

**Arquitectura prevista:**

| Pieza | Uso |
|---|---|
| **Worker con ficheros estáticos** | Sirve `web/dist` (`app/wrangler.jsonc`), en el dominio de la empresa. |
| **Cloudflare Access** | Login delante de la web: **Google** como forma principal y un **código por email** de reserva. Solo entran los emails de la lista (Gmail personales, uno a uno). La app no tiene pantalla de login propia: ver §17.1. |
| **Worker** (`api/`) | API de la app. Hace de intermediario con WooCommerce y Mirakl (las claves pasan a ser secretos del servidor) y lee y escribe los datos maestros (`/api/master`, §8.9). |
| **R2** | Bucket `tools-data`. Datos maestros: una versión por fichero JSON (§8.1), con su autor, que se descarga una vez y se guarda en el navegador. Leer los datos no gasta D1. Organización, lectura y guardado en §8.9. |
| **D1** | Pedidos, estadísticas e historial, siempre anónimos (§12). |

### 17.1 Sesión (Cloudflare Access)

El login no lo hace la app: Cloudflare Access va delante de la web y, antes de enseñarla, pide entrar con Google (o con un código por email). Solo deja pasar los emails de su lista. Cuando alguien llega a la app, ya ha entrado. Configuración en el panel de Cloudflare (Zero Trust → Access); las claves de Google van ahí, nunca en el repo.

Lo de la app (`web/src/lib/auth.ts`), con dos fuentes como los datos maestros:

| Fuente | Cuándo | Quién es | Cerrar sesión |
|---|---|---|---|
| `local` | Hoy y en desarrollo (por defecto) | "Usuario local", de prueba | No hay sesión: el botón sale desactivado |
| `access` | Build de Cloudflare (`npm run build:cloudflare`: modo `cloudflare`, `web/.env.cloudflare` pone `VITE_AUTH=access`) | `/cdn-cgi/access/get-identity`: email, nombre y cómo entró (Google o código) | `/cdn-cgi/access/logout` |

- **Menú de usuario** (`components/UserMenu.tsx`), en la cabecera del menú lateral: avatar con las iniciales de quien ha entrado, la marca ("INOUT Tools") y debajo su nombre o email; al pulsarlo, cómo entró, **Administrar webs** (el wp-admin de Jowy, HxG y Bathby en otra pestaña, como los logos de la app actual) y **Cerrar sesión**. La pantalla de Inicio es el primer ítem del menú, suelto, sin grupo.
- **Sesión caducada** (`components/SessionExpired.tsx`): si Access ya no reconoce la sesión, sale un aviso que no se puede cerrar con "Volver a entrar" (recarga y lleva al login de Access). Dice que el borrador de datos se conserva y que los ficheros cargados se pierden. Se comprueba al arrancar y al volver a la pestaña tras 5 minutos o más. El cliente del Worker llamará a `reportSessionExpired()` cuando una respuesta cumpla `isSessionResponse` (401, 403 o la redirección de Access).
- **El autor de los cambios de datos no sale de aquí:** lo pone el Worker con el email de Access (§8.9). En local sigue siendo "Este navegador".
- En desarrollo, `__jowyExpireSession()` en la consola enseña el aviso.

Reglas del plan gratuito, que se respetan desde el diseño:

- índices desde la primera versión;
- tabla resumen diaria para el Dashboard;
- caché en el Worker y en el navegador;
- un límite de peticiones por usuario;
- vigilancia de las filas leídas.

Y la app funciona sin D1: si se agota el límite del día o no responde, todo lo básico sigue igual y solo se apaga lo que depende de él, con un aviso.

Para conectar los datos maestros al Worker basta con una `MasterSource` de tipo `worker` y elegirla en `masterSource` (`web/src/lib/master-data.ts`). El resto de la app no cambia.

### 17.2 Sesión en la API (`api/src/access.ts`, `auth.ts`)

Access va delante del Worker, pero la API no se fía solo de eso: comprueba en cada petición el token que Access añade (cabecera `Cf-Access-Jwt-Assertion` o cookie `CF_Authorization`). Mira la firma con las claves públicas del equipo (`https://<equipo>/cdn-cgi/access/certs`, en memoria una hora y se vuelven a pedir si la clave ha rotado), la caducidad, el emisor (el equipo) y la audiencia (la aplicación). El email que usa la API sale de ahí, nunca de lo que diga el navegador.

| Ruta | Sesión |
|---|---|
| `GET /api/health` | No hace falta. Devuelve `{ ok: true }` |
| Todo lo demás (`/api/me` devuelve el email) | Obligatoria |

| Respuesta | Cuándo |
|---|---|
| **401** | Sin token, o el token no vale (caducado, firma, otra aplicación…). La web lo trata como sesión caducada (`isSessionResponse`). |
| **503** | Access sin configurar en el Worker, o no se han podido pedir las claves. |

**Configuración** (`app/wrangler.jsonc`, `vars`; no son secretos):

- `ACCESS_TEAM_DOMAIN`: dominio del equipo, `<equipo>.cloudflareaccess.com`.
- `ACCESS_AUD`: "Application Audience (AUD) Tag" de la aplicación de Access.
- **Por defecto cierra:** mientras estén vacíos, solo responde `/api/health`.
- **Activo desde el 21/12/2026:** aplicación self-hosted de Access sobre `tools.comercialhxg.workers.dev` (toda la URL, web y API), con política de emails y login por One-time PIN. `preview_urls: false` en `wrangler.jsonc`: las URLs de previsualización por versión no pasan por Access.

**En local** (`npm run dev:api`): copiar `app/.dev.vars.example` como `app/.dev.vars` (ignorado por git). `DEV_USER_EMAIL` hace de usuario sin Access, pero solo si la petición llega a localhost: en Cloudflare no se pone nunca y, aunque se pusiera, no valdría.

---

## 18. Seguridad y datos personales

- **El repo es público.** No se suben claves, secretos ni datos personales: ni en el código, ni en este README, ni en los commits.
- **Datos personales:** `export_tests/` y los `.xlsx`/`.xls` de la raíz tienen datos personales de clientes y están en `.gitignore`. Los tests no citan campos personales.
- **Claves de WooCommerce:** secretos del Worker (`wrangler secret put`), nunca en el navegador ni en el build (§21). En local, en `app/.dev.vars` (ignorado por git).
- **Escrituras:** en WooCommerce, cambio de estado, nota de seguimiento al cliente y factura, a través del Worker, con confirmación y registro de quién lo hizo (§21). En Mirakl, nada.
- **Backend:** lo que se guarda en D1 es anónimo (país, provincia, fechas, SKUs, cantidades e importes), sin nombres, direcciones ni contacto. `checkImport` rechaza cualquier campo que no esté en su lista (§20). El único email que se guarda es el del empleado que hizo la carga.
- **Mensajes:** los mensajes HTML de seguimiento se pintan en un iframe con `sandbox=""`.

---

## 19. Convenciones

- **Estilo de código:** TypeScript (`strict` en shared; `noUnusedLocals`, `noUnusedParameters` y `erasableSyntaxOnly` en web, así que nada de propiedades en el constructor). Se comprueba con oxlint.
- **Idioma:** comentarios y textos de la interfaz en español; identificadores en inglés.
- **Datos maestros:** los xlsx de `app/data/` los cambia la empresa. Desde la app, a través de §8, nunca a mano en el código.
- **Paridad:** cualquier diferencia de comportamiento con la app actual se decide y se documenta. Lo que afecta a IVA, LAL o ALB se valida con un export real antes de darlo por bueno.
- **No quitar funciones:** la reescritura no quita ninguna función de la app actual: solo añade.

---

## 20. Historial de pedidos (D1)

Cada pedido que pasa por la app se guarda **línea a línea, anónimo y solo** (sin botón ni confirmación: decidido). Sirve para el Dashboard, para buscar por nº de pedido o tracking, para avisar de "ya cargado" o "ya enviado" y, más adelante, para la contabilidad con memoria.

**Estado:** servidor hecho (tablas, `POST/GET /api/imports`, tests). En la web están conectadas **Shein, TikTok, Temu, Miravia, Decathlon y los 6 Mirakl** (pedidos y etiquetas; Miravia, con AliExpress aparte; en Mirakl la clave de línea es el "N.º de asiento de pedido"). Faltan las tiendas web.

### 20.1 Cuándo se guarda

Cada paso que ya existe manda un **lote** con las líneas que ha tocado. Todos escriben sobre la misma línea (clave única: empresa + canal + nº de pedido + clave de línea), así que repetir un paso **actualiza**, nunca duplica.

| Paso | `kind` | Qué añade |
|---|---|---|
| Cargar el export de pedidos | `orders` | La línea: fecha, país, provincia, SKU de plataforma e interno, cantidad e importes. Estado `received`. |
| Descargar el fichero de etiquetas | `labels` | `shipped`, fecha de envío y transportista. |
| Cargar el listado de seguimiento | `tracking` | El tracking. |
| WooCommerce (previsto) | — | El Worker cada noche (solo el día a día). El histórico no se carga hasta que se pida, en las fechas que se decidan. |

- **El estado solo avanza:** `received` → `shipped`; `cancelled` y `returned` son finales. Volver a cargar el export de pedidos no "desenvía" nada.
- **Lo que no viene no borra:** si un lote trae un campo vacío (importe, tracking…), se conserva el que había.
- **Mismo fichero:** si el lote trae la huella (SHA-256) de un fichero ya guardado en ese paso y canal, la API responde 409 con quién y cuándo, y no hace nada.
- **Todo o nada:** las líneas de un lote van en un solo `batch` (una transacción). Si falla, no queda ni el lote.

### 20.2 Qué se guarda (`shared/src/history/import.ts`)

`HistoryLine`: `orderId`, `lineKey`, `orderDate` (AAAA-MM-DD), `country` (ES, PT, FR, IT: `COUNTRY_CODES`), `province` (2 primeros dígitos del CP: `provinceFromZip`), `platformSku`, `sku` (interno; los packs, separados por comas), `quantity`, `amountNet`, `amountGross` y, según el paso, `status`, `shippedAt`, `carrier` y `tracking`.

- **Importe (decidido):** `amountNet` es el **sin IVA del albarán**: `cantidad × PVP / IVA del país`, redondeado igual (`netAmount`, misma fórmula que "PRECIO SIN IVA" en `engine/albaran.ts`). En Temu (`priceKind: 'lineNet'`), la columna tal cual; en los 6 Mirakl, Shein y Miravia (`lineGross`), el total de la línea sin multiplicar. `amountGross` es el importe tal como viene (con IVA). Si se decide otra cifra para el Dashboard, se calcula a partir de estas dos.
- **Clave de línea:** el id de línea de la plataforma si lo trae; si no, uno estable que calcula la web (p. ej. SKU de plataforma + posición en el pedido). Se decide plataforma a plataforma con exports reales.
- **Canales:** los ids de plataforma (`shein`, `leroy-merlin`…), `aliexpress` (sus pedidos vienen en el export de Miravia) y `web-jowy`, `web-hxg`, `web-bathby` (`HISTORY_CHANNELS`).
- **Comprobación** (`checkImport`): la usan la web y la API. Rechaza cualquier campo que no esté en la lista (así no se cuela un dato personal), fechas, países o cantidades no válidos, líneas repetidas y lotes de más de `MAX_IMPORT_LINES` (1.000; la web los parte).

### 20.3 Tablas (`api/migrations/`)

- `imports`: un lote por fila (canal, paso, huella y nombre del fichero, email de quien lo hizo, cuántas líneas y cuántas nuevas, `undone_at` y `undone_by` si se deshizo).
- `order_lines`: una línea de pedido por fila, con `first_import_id` (quién la creó: para deshacer un lote) y `last_import_id` (el último que la tocó: para la regla de orden).
- `import_changes` (migración 0002): cómo estaba cada línea **antes** de que un lote la modificara (JSON de los campos que puede cambiar un lote, `TRACKED` en `api/src/history.ts`). Se guarda con una sola consulta al principio del batch del lote (las claves van en un parámetro JSON), no una por línea.
- Todas las filas llevan `company_id` (`COMPANY_ID` en `wrangler.jsonc`, hoy `inout`).
- **Índices** (cada uno es una escritura más por fila en el plan gratuito, así que solo los necesarios): por fecha, por nº de pedido, por tracking y por lote.
- **Límite de escrituras:** el plan gratuito permite unas 100.000 filas escritas al día, y cada línea nueva gasta unas 6 (fila e índices). El día a día va sobrado, pero **el histórico (WooCommerce y exports antiguos) solo se carga cuando se pida, en las fechas que se digan y repartido en varios días**.

### 20.4 API

| Ruta | Qué hace |
|---|---|
| `POST /api/imports` | Guarda un lote. 200 `{ importId, total, new, updated }`; 409 `{ duplicate: { importId, at, by } }`; 400 `{ errors }`; **503 `{ retry: true }` si D1 no está disponible**. |
| `GET /api/imports?limit=50&before=<id>&channel=&kind=&mine=1&undone=` | Lotes de la empresa, del más nuevo al más viejo (máx. 100): `{ imports, more }`. `before` = página siguiente; `mine=1`, solo los de quien pregunta; `undone=1`, solo los deshechos, y `undone=0`, solo los activos. |
| `GET /api/imports/:id` | Un lote con sus líneas (las que creó y las que modificó, con su estado de ahora), cuántas se borrarían y restaurarían al deshacerlo y `blockedBy` (lotes posteriores que tocaron sus líneas). |
| `POST /api/imports/:id/undo` | Deshace el lote: borra las líneas que creó y devuelve a como estaban las que modificó, en una transacción; queda marcado con quién y cuándo, y el registro del Worker lo apunta. 409 si ya está deshecho o si un lote posterior tocó sus líneas (`blockedBy`: hay que deshacerlos antes, **en orden**). Lo puede deshacer cualquiera con acceso, sin límite de tiempo (decidido). Un fichero de un lote deshecho se puede volver a guardar. |
| `DELETE /api/imports/:id` | Elimina del todo el registro de un lote **ya deshecho** (no se puede recuperar; sus líneas se quitaron al deshacerlo). 409 si está activo: antes hay que deshacerlo. Lo puede hacer cualquiera con acceso; el registro del Worker lo apunta. |
| `GET /api/history/status` | ¿Responde D1? (`SELECT 1`, no lee filas). Para el indicador de la web. |
| `GET /api/history/lines?from=&to=` | Líneas de pedido entre dos fechas (AAAA-MM-DD, incluidas), anónimas: `{ lines, truncated }` (tope 100.000). Para el Dashboard y las fichas de producto; la web las guarda 5 min. |

**Sin D1** (límite del día agotado o caído): la API responde 503 y la web guardará lo pendiente en el navegador para reintentarlo, sin bloquear nada (MEJORAS §1.1).

**En local:** `npm run dev:api` aplica las migraciones a la base local de wrangler (`app/.wrangler/`, ignorada) y arranca. Solo migraciones: `npm run db:migrate:local`. La base de Cloudflare (`tools`, Europa occidental) se creó con `npx wrangler d1 create tools`; su `database_id` está en `wrangler.jsonc`. Cada migración nueva se aplica con `npx wrangler d1 migrations apply tools --remote` **antes** de desplegar el código que la usa.

### 20.5 En la web (`web/src/lib/history.ts`)

- **Qué plataformas guardan:** las que declaran `history` en su config (`PlatformConfig.history.lineKey`). Opcional: `dateOrder: 'mdy'` si las fechas con barras vienen como mes/día; `rows` (qué filas del export se guardan, en lugar de las de Pedidos; el fichero se guarda también al cargarlo en IVA/Albarán), `status` (estado sacado del export) y `channel` (canal por fila, cuando el export mezcla varios: un lote por canal; null = no se guarda).
  - **Shein:** el export trae una fila por unidad y el motor las junta por pedido y SKU, así que la clave es el SKU de plataforma (decidido: si se renombra el SKU de un pedido ya cargado, sale otra fila, y se acepta).
  - **Temu:** clave `ID del artículo del pedido` (id de la línea). Su precio ya es el total de la línea sin IVA (`priceKind: 'lineNet'`, B21): neto = la columna tal cual, bruto = neto × IVA.
  - **TikTok:** clave `SKU ID` (id de TikTok de la variante, no cambia aunque se renombre el Seller SKU). Fechas mes/día ("10/14/2026 4:09:54 PM").
  - **Miravia:** los envíos los hace Miravia, así que se guardan **todas** las filas (no solo las `pending` de Pedidos), con el estado del export (`shipped`/`delivered` → enviado, `canceled` → cancelado, `returned` → devuelto, lo demás recibido). Se juntan por pedido y SKU como en Pedidos: clave = SKU de plataforma (como Shein). Los pedidos de 16 cifras son de AliExpress y van al canal `aliexpress` (decidido); los de 13, a `miravia`; los demás se apartan con aviso. Fechas en inglés ("23 Jul 2026 21:55"). Si las unidades de una línea vienen con estados distintos, manda el de la primera.
  - Al conectar otra: si el export trae un id de línea o de variante estable, se usa ese; el SKU, solo como último recurso. Y se añade al test golden de importes (`history/lines.test.ts`).
- **Cuándo:**
  - Al cargar un export de pedidos (`lib/loader.ts`): un lote por fichero, con la huella de sus filas (no se guarda dos veces el mismo fichero).
  - Al descargar el fichero de etiquetas (`PlatformWorkspace`): esas líneas pasan a `shipped`, con la fecha de hoy y el transportista.
  - El Seguimiento todavía no guarda los trackings en el historial (el tipo de lote `tracking` existe, pero la web no lo manda).
- **De filas a líneas** (`shared/src/history/lines.ts`): `historyLines` copia solo los campos de `HistoryLine`. `toIsoDate` entiende "10 julio 2026 16:34" (Shein), "3 nov 2026, 10:12 pm" (Temu), "23 Jul 2026 21:55" (Miravia), ISO y DD/MM/AAAA o MM/DD/AAAA. Las filas que no se pueden guardar (sin fecha, país desconocido…) se apartan con un aviso y el resto se guarda igual. Test golden: con exports reales de Shein, TikTok, Temu, Miravia y los 7 Mirakl, el importe sin IVA de cada línea es igual que el "PRECIO SIN IVA" del albarán.
- **Nunca bloquea:** se manda en segundo plano y en orden (una cola). Si la API o D1 no responden, el lote se guarda en IndexedDB (`history-outbox`) y se reintenta al volver la conexión, cada 5 minutos o al pulsar el indicador. Un 400 (no debería pasar) se descarta con un aviso para no atascar la cola. Un 401 enseña "sesión caducada".
- **Indicador** (`components/platform/HistoryDot.tsx`, sobre `components/StatusDot.tsx`): punto junto al título de las plataformas conectadas, del Historial y, con `sales` (texto sobre las ventas), de Productos, su ficha y el Dashboard. Verde = conectado; rojo = sin conexión o sin sesión; gris = comprobando. El tooltip dice si hay lotes pendientes y cuál fue el último guardado (o "ya estaba guardado", con quién y cuándo). Al pulsarlo, se vuelve a comprobar. Un solo aviso al perder la conexión, y otro al guardar lo pendiente.
- **Historial** (`/historial`, `pages/HistoryPage.tsx`, `lib/imports.ts`): los lotes con filtros (canal, paso, solo los míos) y "Cargar más". Al pulsar una fila salen sus líneas (Nueva / Modificada). "Deshacer" pide confirmación con lo que va a pasar (lo calcula el servidor en ese momento) o, si no se puede, con los lotes que hay que deshacer antes (enlazados). Los deshechos salen aparte, debajo (`components/history/UndoneLots.tsx`), con un botón para eliminarlos del todo. En las dos listas se pueden marcar varios: se deshacen (del más nuevo al más viejo, `UndoDialog.tsx`) o se eliminan de uno en uno, con las mismas llamadas a la API; si falta un lote posterior, el diálogo deja añadirlo. El tooltip del punto de cada plataforma enlaza al historial de ese canal.
- **Empezar de cero (21/12/2026):** la D1 remota se vació (solo tenía el export de Miravia de prueba) para cargar los datos de verdad con lotes y deshacer ya funcionando.
- **En local:** Vite manda `/api` a `wrangler dev` (puerto 8787, `server.proxy` en `vite.config.ts`). Con `npm run dev:api` en otra terminal, el punto sale verde. Sin él, rojo, y la app funciona igual.

---

## 21. WooCommerce por el Worker (`api/src/woo.ts`)

Las tiendas web (Jowy, HxG, Bathby) se leen **a través de la API**: la web llama a `/api/woo/…` (con sesión de Access) y el Worker llama a WooCommerce con sus claves. El navegador nunca ve las claves.

- **Claves:** secretos del Worker, uno por tienda y clave: `WOO_JOWY_CK`, `WOO_JOWY_CS`, `WOO_HXG_CK`, `WOO_HXG_CS`, `WOO_BATHBY_CK`, `WOO_BATHBY_CS`. Se ponen con `npx wrangler secret put WOO_JOWY_CK` (pide el valor; no queda en ningún fichero). En local, en `app/.dev.vars`.
- **Rutas** (solo estas; no es un proxy genérico):

| Ruta | Qué hace |
|---|---|
| `GET /api/woo/stores` | Qué tiendas tienen claves (`{ jowy: true, … }`), sin enseñarlas. |
| `GET /api/woo/:tienda/ping` | Comprueba tienda y claves. |
| `GET /api/woo/:tienda/orders?ids=1,2` | Pedidos por id (hasta 500 por llamada; la web parte). |
| `GET /api/woo/:tienda/orders?after=&before=&status=a,b` | Pedidos por fecha de creación (ISO) y estado. |

- **Errores:** tienda sin claves → 503; tienda desconocida → 404; filtro raro → 400; error de WooCommerce (claves, tienda caída) → **502** con su mensaje. Nunca 401: la web lo tomaría por sesión caducada.
- **Web** (`web/src/lib/woo.ts`, `components/web/WooGate.tsx`): al abrir una tienda se conecta sola (`ping`); si falla, el motivo y "Reintentar". Mientras conecta y mientras llegan los pedidos se ve el mismo `TableSkeleton` (`components/data-table/table-skeleton.tsx`). Las claves que guardaba antes la app nueva en el navegador (`<tienda>_wooc_ck/cs`) se borran al cargar.
- **Cambio de estado** (`POST /api/woo/:tienda/orders/status`, `{ ids, status }`): solo a `enviado`, `recordatorio-rese` (1a Reseña) o `completed` (`WOO_WRITABLE_STATUSES`). Un pedido: `PUT orders/<id>`; varios: `POST orders/batch` de 100 en 100. Responde `{ updated, failed }` (los fallidos, con el motivo de WooCommerce). Por **id** del pedido, no por su número.
  - En la web (Gestión de pedidos): "Marcar como…" en cada pedido y "Marcar seleccionados", con las mismas condiciones que la app actual (`STATUS_RULES` en `WebTrackingPage.tsx`: Enviado si está Procesando o En espera y tiene factura; 1a Reseña y Completado si el envío está Entregado) y un diálogo de confirmación con la lista de pedidos.
  - **Registro:** cada cambio queda en Workers Logs (`observability` en `wrangler.jsonc`) con el email de quien lo hizo, la tienda, el estado y los pedidos.
  - **Para probar:** `WOO_WRITE_ALLOW=bathby:59422` (en `app/.dev.vars`) solo deja escribir en esos pedidos; cualquier otro, 403. En producción no se pone. Pedido de prueba: el 59422 de Bathby (probado el 21/12/2026: Procesando → Enviado → 1a Reseña → Completado).
- **Nota de seguimiento** (`POST /api/woo/:tienda/orders/:id/tracking-note`, `{ tracking, transport }`): el texto lo monta el Worker con la plantilla de la marca (`trackingMessage`), así que la API no manda a los clientes un texto cualquiera. Localizador `[A-Za-z0-9 ./-]`, transporte CBL, SEUR, CTT o GLS. Responde `{ noteId }`. Probada en el 59422 el 21/12/2026, desde producción.
- **Factura** (`POST /api/woo/:tienda/orders/:id/invoice`, `{ number, timestamp }`): los mismos metadatos que `updateInvoice` de la app actual (`invoicePayload` en `shared/src/woo/client.ts`), con el prefijo de la tienda (`WOO_STORES[...].invoicePrefix`) y 6 cifras. `timestamp` = fecha elegida con la hora y minuto actuales, en hora local (la calcula la web, `invoiceTimestamp`); solo de un año atrás a un mes adelante. El Worker lee antes el pedido y **no factura dos veces**: si ya tiene factura, 409 con la que tiene (en "Seguimiento por pedido" la app actual sí la sobrescribía). Responde el pedido tal como queda. Probada en el 59422 el 21/12/2026 desde producción (factura de prueba 4-999999).
  - En la web: "Facturar" en el mensaje de cada envío (con "Añadir nota de seguimiento", marcado por defecto: primero la nota y luego la factura, como la app actual) y en "Seguimiento por pedido" (solo la factura). Diálogo de confirmación con número, prefijo y fecha (`components/web/InvoiceDialog.tsx`).
- **Guardar estado** del pedido suelto ("Seguimiento por pedido"): como la app actual, **cualquier** estado de `WOO_ORDER_STATUS` (también Cancelado, Reembolsado…), con confirmación. El Worker lo permite solo para un pedido; en lote, solo los 3 de arriba (`statusAllowed`).

---

## 22. Facturación de Cloudflare (límites y qué hacer si llega un aviso)

Comprobado el 21/12/2026 en la documentación de Cloudflare: [Workers](https://developers.cloudflare.com/workers/platform/pricing/) y sus [límites](https://developers.cloudflare.com/workers/platform/limits/), [ficheros estáticos](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/), [registros](https://developers.cloudflare.com/observability/pricing/) y [Zero Trust](https://www.cloudflare.com/plans/zero-trust-services/). Los precios cambian: ante la duda, mirar esas páginas.

### 22.1 Resumen

**Hoy no se paga nada.** La cuenta está en el plan **Workers Free**, sin el plan de pago (Workers Paid, 5 $/mes), y Zero Trust en el plan **Free**. Lo único que costaría dinero:

| Qué | Cuándo se paga | Cuánto |
|---|---|---|
| **Dominio** (cuando se compre, MEJORAS §1) | Siempre: es una compra anual, con renovación automática. | Precio de coste del registro, sin margen de Cloudflare: un `.com` ronda los 10-11 $ al año. |
| **R2** (datos maestros, §8.9) | **Solo si se pasa de lo gratis del mes.** Es el único servicio de la cuenta que cobra por uso: por eso pidió un método de pago (PayPal) al activarlo. | Ver §22.3. Con el uso de esta app, muy lejos de pasarse. |

Todo lo demás (Worker, ficheros estáticos, D1, Access, registros) **no puede generar cargos** en el plan gratis: al llegar al límite **deja de funcionar** hasta que se reinicia el contador, no cobra. Solo se cobraría si alguien contrata el plan Workers Paid o pasa Zero Trust a un plan de pago. **No hacerlo sin decidirlo antes.**

### 22.2 Límites de cada cosa y qué pasa al pasarlos

Los contadores diarios se reinician a las **00:00 UTC** (la 1:00 en España en invierno, las 2:00 en verano).

**Worker `tools` (web + API)**

| Límite (gratis) | Qué cuenta | Qué pasa al pasarlo | Uso esperado |
|---|---|---|---|
| **100.000 peticiones al día** | Solo las de `/api/*` (`run_worker_first`). Las páginas, el JS, el CSS y los xlsx de `app/data/` son ficheros estáticos: **gratis e ilimitados**, no cuentan. | Hasta las 00:00 UTC, `/api/*` responde 429. La web sigue abriendo y las herramientas de ficheros funcionan; fallan WooCommerce y la sesión de la API; el historial guarda los lotes en el navegador y los manda después (§20); los datos maestros salen de la copia del navegador, sin poder guardar (§8.2). | Unos cientos o pocos miles al día (cada pestaña: comprobar sesión y versión de datos al abrir, el historial cada 5 min solo si tiene algo pendiente, y lo que se use de WooCommerce). |
| **10 ms de CPU por petición** | Cálculo del Worker. Esperar a D1, R2 o WooCommerce no cuenta. | Esa petición da error; las demás siguen. | Muy por debajo: el Worker solo valida y reenvía. |
| 20.000 ficheros y 25 MiB por fichero en los estáticos | El build de `web/dist`. | El despliegue falla (no se rompe lo que ya está). | Unos pocos ficheros. |

**D1 `tools` (historial de pedidos, §20)**

| Límite (gratis) | Qué pasa al pasarlo | Uso esperado |
|---|---|---|
| **5 millones de filas leídas al día** (una consulta que recorre la tabla cuenta todas sus filas) | Hasta las 00:00 UTC, las consultas dan error: la API responde 503, el Dashboard y las fichas no tienen ventas y los lotes esperan en el navegador. Nada más se para. | El Dashboard lee las líneas del periodo elegido; con miles de líneas al año, lejos del límite. Por eso MEJORAS §2 habla de tabla resumen y caché si crece. |
| **100.000 filas escritas al día** | Igual: no se guardan lotes hasta el reinicio (se quedan en el navegador). | Una fila por línea de pedido y lote, más el "antes" de cada línea que cambia. |
| **500 MB por base** (5 GB entre todas, 10 bases) | No se puede escribir hasta borrar datos. Leer sigue funcionando. | Las líneas son pequeñas y anónimas: años de margen. |

**R2 `tools-data` (datos maestros, §8.9)**: ver §22.3; aquí no se para nada: se cobra.

**Cloudflare Access (Zero Trust Free)**

| Límite (gratis) | Qué pasa al pasarlo |
|---|---|
| **50 usuarios** | No se puede pasar de 50 en el plan gratis: para más, habría que contratar el de pago (por usuario y mes). Hoy son unos pocos. |

**Registros del Worker (Workers Logs, `observability` en `wrangler.jsonc`)**

| Límite (gratis) | Qué pasa al pasarlo |
|---|---|
| Cupo diario de ingestión (0,5 GB al día desde el 1/12/2026), 7 días de retención | Se dejan de guardar registros nuevos hasta las 00:00 UTC. La app no se entera. Ojo: es donde queda quién escribe en WooCommerce (§21). |

### 22.3 R2: lo único que puede cobrar

Gratis **cada mes**, en la clase de almacenamiento Standard (la del bucket; la "Infrequent Access" no tiene parte gratis y no se usa):

| Concepto | Gratis al mes | Precio por encima | Uso de la app |
|---|---|---|---|
| Almacenamiento | 10 GB-mes | 0,015 $ por GB-mes | Cada versión ocupa unos 90 KB: 10 GB son más de 100.000 guardados. |
| Operaciones de clase A (escrituras: `put`, listados) | 1 millón | 4,50 $ por millón | 3 por cada guardado de datos (versión, lista y puntero). |
| Operaciones de clase B (lecturas: `get`, `head`) | 10 millones | 0,36 $ por millón | 1 o 2 cada vez que alguien abre la app (versión actual y, si ha cambiado, la versión) y 1 por guardado. |
| Salida de datos (descargas) | Gratis siempre | — | — |

Las operaciones se redondean hacia arriba al millón (1.000.001 se cobra como 2 millones). Para que R2 costase algo, alguien tendría que abrir la app millones de veces al mes o guardar cientos de miles de veces: solo pasaría con un error que llamase a la API en bucle, o con un uso de R2 que no es el de esta app (por ejemplo, subir copias de todos los ficheros generados, MEJORAS §1, que habría que calcular antes).

### 22.4 Vigilarlo

- **Uso:** panel de Cloudflare → *Workers & Pages* → `tools` (peticiones y errores); *Storage & databases* → *D1* → `tools` → *Metrics* (filas leídas y escritas); *R2* → `tools-data` → *Metrics* (operaciones y tamaño).
- **Lo que se va a cobrar:** *Billing* (Facturación) → uso facturable (*Billable usage*), por días.
- **Aviso por email:** *Billing* → alertas de presupuesto (*Budget alerts*), con un importe bajo (p. ej. 1 $). Recomendado tenerla puesta: es lo que avisa antes de que haya una factura.

### 22.5 Si llega un aviso de facturación (!)

Lo primero, ver qué lo genera en *Billing* → *Billable usage*. Según lo que sea:

**R2 (lo más probable, porque es lo único que cobra por uso):**

1. Mirar en *R2* → `tools-data` → *Metrics* si son operaciones (un bucle) o tamaño. Si es un bucle, el registro del Worker (*Workers & Pages* → `tools` → *Logs*) dice qué ruta se llama.
2. **Cortar ya** (la app sigue funcionando con la copia de los datos de cada navegador o con `app/data/`; solo no se puede guardar):
   - Quitar el binding: borrar `r2_buckets` de `wrangler.jsonc` y desplegar. El Worker deja de tocar R2 y la web sigue con la copia del navegador (o, en uno nuevo, con los ficheros de `app/data/` del último despliegue), sin poder guardar. **Antes**, descargar una copia: Datos → "Descargar copia".
   - O vaciar y borrar el bucket: *R2* → `tools-data` → *Settings* → *Empty bucket* y luego *Delete bucket* (hay que vaciarlo antes). Se pierden las versiones: descargar antes la copia.
3. **Darse de baja de R2:** *Billing* → *Subscriptions* → R2 → *Cancel*, con un motivo y *Confirm*. La baja es al final del periodo de facturación y no devuelve lo ya cobrado. Si no deja cancelar, desactivar antes R2 (pasos de arriba).
4. **Quitar el PayPal:** *Billing* → *Payment info*. Cloudflare no deja quitarlo mientras haya suscripciones activas, y lo usado en los últimos 30 días se puede cobrar todavía: esperar 30 días desde la baja.

**Workers o D1:** en el plan gratis no cobran. Si aparecen en la factura, es que alguien contrató **Workers Paid**: *Billing* → *Subscriptions* → Workers Paid → *Cancel* (mismas reglas que arriba). Para pararlos del todo sin borrar nada: *Workers & Pages* → `tools` → *Settings* → *Domains & Routes* → desactivar `workers.dev` (la web y la API dejan de responder; se vuelve a activar igual). Borrarlos: `npx wrangler delete` (Worker) y `npx wrangler d1 delete tools` (base: **se pierde el historial**, exportarlo antes con `npx wrangler d1 export tools --remote --output historial.sql`, fichero con datos de pedidos: no subirlo al repo).

**Zero Trust (Access):** solo cobra si se pasó a un plan de pago. *Zero Trust* → *Settings* → *Account* → *Plan* (o *Billing* → *Subscriptions*) → volver a Free. Si hay más de 50 usuarios, quitar los que sobran antes.

**Dominio:** es una compra anual, no un aviso raro. Para no renovarlo: *Domain Registration* → el dominio → desactivar la renovación automática (*Auto-renew*). Si caduca, la web deja de verse en ese dominio (`tools.comercialhxg.workers.dev` sigue).

**Nunca** contratar un plan de pago "para que vuelva a funcionar" al llegar a un límite diario: basta esperar a las 00:00 UTC, y la app sigue funcionando sin la API mientras tanto.

---

## 23. Gestión de los datos: fallos y copias de seguridad

Resumen práctico: dónde está cada dato, qué pasa si algo falla y cómo tener una copia fuera de la app. El detalle técnico está en §8 y §20.

> **Recomendación:** cada vez que se guarde un cambio en los datos de la empresa, descargar una copia (Datos → Resumen → **Descargar copia**) y guardar el ZIP en el propio PC, fuera de la app. Ver §23.3.

### 23.1 Dónde está cada cosa

| Datos | Dónde se guardan | ¿Se pueden perder? |
|---|---|---|
| **Datos de la empresa:** productos, mapa de SKUs, mensajes, tarifas y perfil | R2 (almacén de ficheros de Cloudflare), con todas las versiones. Cada navegador tiene además una copia de la última que cargó. | Solo si se borra el almacén o la cuenta de Cloudflare. Por eso conviene la copia en el PC. |
| **Datos iniciales:** los de partida, de antes del primer guardado | Dentro de la propia app: `app/data/*.xlsx` y los valores del código (perfil) | No: están en el repo. Pero **no se actualizan** con lo que se guarda en la app. |
| **Historial de pedidos** (Dashboard y ventas de cada producto) | D1 (base de datos de Cloudflare), sin datos personales | Solo si se borra la base. Copia: §23.5. |
| **Pedidos de las tiendas web** | WooCommerce. La app los lee, no los guarda. | No dependen de la app. |
| **Ficheros cargados** (exports, listados) | En la memoria de la pestaña | Sí: al recargar o cerrar hay que volver a cargarlos (el navegador pregunta antes). |
| **Cambios sin guardar** y preferencias | En ese navegador | Sí, si se borran los datos del navegador. |

### 23.2 Qué pasa si algo falla

**R2 (almacén de ficheros de Cloudflare) no funciona.** Las herramientas siguen, pero no se pueden guardar cambios en los datos. La app usa lo primero que tenga:

| Situación | Qué datos usa | Aviso |
|---|---|---|
| Todo bien | Los últimos guardados por la empresa | Ninguno |
| Todo bien, y nadie ha guardado nunca | Los datos iniciales, que son los correctos | Ninguno |
| Falla, y ese navegador ya había conectado antes | Los de la última vez que conectó | **Naranja:** pueden faltar los cambios guardados después |
| Falla, y ese navegador no ha conectado nunca | Los datos iniciales, que pueden estar anticuados | **Rojo:** no generar IVA ni albaranes hasta que vuelva |

- Cuenta como fallo que dé error, que la respuesta llegue cortada o que tarde más de 10 segundos en responder.
- El botón **Reintentar** del aviso vuelve a pedir los datos. Al recuperar la conexión, el aviso no se quita solo: hay que pulsarlo o recargar la página (al recargar hay que volver a cargar los ficheros).
- Los avisos no bloquean nada: con el rojo se puede generar un albarán, pero podría llevar códigos o % antiguos.
- **Si el almacén funciona pero está vacío** (alguien lo ha borrado), no sale ningún aviso: la app entiende que nunca se ha guardado nada y usa los datos iniciales. Hay que restaurar la copia cuanto antes (§23.4) y, mientras, no generar IVA ni albaranes.

**D1 (base de datos de Cloudflare) no funciona.** El Dashboard y las ventas de cada producto no cargan. Las plataformas funcionan igual: lo que toque guardar en el historial espera en ese navegador y se manda solo cuando vuelve (§20.5). No borrar los datos del navegador mientras haya algo pendiente.

**WooCommerce no responde.** Fallan las pantallas de las tiendas web. Lo demás no se entera.

**Cloudflare entero no funciona.** La web no abre. Si ya estaba abierta en una pestaña, no cerrarla ni recargarla: las herramientas de ficheros siguen funcionando.

### 23.3 Copia de seguridad de los datos de la empresa

**Datos → Resumen → Descargar copia.** Baja `copia_datos_<fecha>_<hora>.zip`, siempre con todo:

| Fichero | Qué lleva |
|---|---|
| `products.xlsx` | Productos, mapa de SKUs y mensajes |
| `cbl.xlsx`, `seur.xlsx`, `salvat.xlsx`, `ctt.xlsx` | Tarifas de los transportistas |
| `perfil.json` | Códigos de cliente y agente, % de transporte, email por defecto, reglas de CBL y relación de columnas de SEUR. No es un Excel: se abre con el Bloc de notas. |

Qué hay que saber:

- **Lleva lo guardado, no el borrador:** primero guardar, después descargar.
- En la app publicada, al guardar **no** se descarga nada solo.
- No entran el historial de pedidos ni el Dashboard (§23.5).
- Al descargarla, la app la vuelve a leer y avisa si algo no se podría recuperar igual.
- Con el aviso rojo (§23.2) no se puede descargar: serían unos datos que quizá no son los de la empresa.

Cuándo y cómo:

1. Después de cada cambio guardado, sobre todo de tarifas o del perfil.
2. Guardar el ZIP en el PC o en la carpeta compartida de la empresa, **fuera de la app** y sin borrar los anteriores.
3. No subirlo al repo, que es público.

**Copia exacta (técnica).** El ZIP no lleva el historial de versiones. Para copiar lo guardado tal cual, desde `app/` (el `id` sale en Datos → Resumen y en `current.json`):

```sh
mkdir -p ~/copia-jowy
npx wrangler r2 object get tools-data/inout/current.json --remote --file ~/copia-jowy/current.json
npx wrangler r2 object get tools-data/inout/index.json --remote --file ~/copia-jowy/index.json
npx wrangler r2 object get tools-data/inout/versions/<id>.json --remote --file ~/copia-jowy/<id>.json
```

### 23.4 Recuperar los datos

**Alguien ha guardado algo mal.** No hace falta la copia: Datos → **Historial** → **Volver a esta** en la versión buena. Se guarda como versión nueva y no se pierde nada.

**Hay que volver a una copia descargada:** Datos → Resumen → **Subir copia**.

1. Elegir el ZIP. Si no es una copia o tiene algo mal, la app lo dice y no cambia nada.
2. Se abre **Cambios en los datos** con las diferencias entre lo de ahora y la copia. De momento está solo en ese navegador.
3. Revisarlas y descartar lo que no se quiera. **Una copia antigua también deshace lo que se haya cambiado después de descargarla.**
4. Pulsar **Guardar**: se guarda como versión nueva para todos. La anterior sigue en el Historial.

- Con cambios sin guardar no deja subirla: hay que guardarlos o descartarlos antes.
- Si al ZIP le falta un fichero, esa parte se queda como está y la app lo dice.
- Sin conexión se puede revisar, pero no guardar.
- Sirve también si el almacén se ha quedado vacío. Antes de volver a hacer albaranes, repasar los códigos y los %.
- Los Excel de la copia se pueden cambiar a mano antes de subirla, sin tocar las hojas ni los títulos de las columnas.

En el código: `shared/src/data/backup.ts` (`backupFiles`, `readBackup`, `overridesBetween`; tests en `backup.test.ts`) y `downloadBackup` / `loadBackup` en `web/src/lib/draft.ts`.

Con la copia exacta se vuelve al mismo punto: subir los tres ficheros con `npx wrangler r2 object put <ruta> --remote --file <fichero>`, `current.json` el último. **Sobrescribe lo que haya:** solo con el almacén vacío o estropeado. En el Historial, las versiones que no se copiaron saldrán en la lista, pero no se podrán abrir.

### 23.5 Copia del historial de pedidos

Es la base de datos D1. Se exporta desde `app/`:

```sh
mkdir -p ~/copia-jowy
npx wrangler d1 export tools --remote --output ~/copia-jowy/historial.sql
```

No lleva nombres ni direcciones, pero sí números de pedido e importes: guardarla fuera del repo. No hace falta tras cada cambio; basta de vez en cuando y siempre antes de tocar la base (migraciones o borrados).

---

## 24. Versiones y novedades

La versión de la app y sus novedades salen de una sola lista, `web/src/changelog.ts`, la más nueva primero. No hay otro número de versión que cambiar (el `version` de los `package.json` no se usa).

- **Nombres:** `Beta 1`, `Beta 2`… mientras convivan las dos apps; `1.0` cuando la nueva sustituya a la actual. Sube con cada publicación que cambie algo que se note al usarla; los arreglos internos no cuentan.
- **Mientras se trabaja:** los cambios se apuntan en la versión que está sin publicar, la primera de la lista, con la fecha del último cambio: cada día que se añade algo, se actualiza. Así se ve en local como quedará. Si la primera ya está publicada, se añade otra.
- **Al publicar:** se queda la fecha del último cambio. En la app publicada pasa a ser la versión actual y sale el aviso. Una versión sin `date` no se enseña.
- **Cada cambio** es `nuevo`, `mejorado` o `corregido`, con un título y una frase para quien usa la app, y si acaso la pantalla (`to`). Los que llevan `highlight` (3 como mucho) salen en el aviso.

**Dónde se ve:**

| Sitio | Qué enseña |
|---|---|
| Aviso (`components/WhatsNew.tsx`) | Tarjeta abajo a la derecha, en cualquier pantalla, hasta que se cierra o se abre Novedades. |
| Barra superior, junto al buscador (`AppShell`) | Un botón con la versión, con un punto si hay novedades sin leer: lleva a Novedades. |
| `/novedades` (`ReleasesPage`) | Todas las versiones. Abrirla las da por leídas. |

Lo leído se guarda en cada navegador (`jowy.seenRelease`, `lib/release.ts`).
