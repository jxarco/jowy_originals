import { getPlatform, type PlatformId } from '@jowy/shared'
import { Download, FileDown, Trash2 } from 'lucide-react'
import type { Chapter, Guide } from '../types'

// Guía de Shein, TikTok y Temu (en la app actual, una guía igual para Shein y TikTok): primero lo que comparten,
// luego un capítulo por plataforma con lo suyo (web, transportista, ficheros). El transportista sale de la
// plataforma: la app actual ponía SEUR también en TikTok, que va por CTT.

/** Plataformas de esta guía, en orden; cada una tiene su capítulo (el 2.º, 3.º y 4.º). */
export const EXPORT_PLATFORMS = ['shein', 'tiktok', 'temu'] as const satisfies readonly PlatformId[]

const MARKETPLACE_URLS: Partial<Record<PlatformId, string>> = {
  shein: 'shein.com',
  tiktok: 'tiktok.com',
  temu: 'temu.com',
}

const CARRIER_URLS: Record<string, string> = { SEUR: 'seur.com', CTT: 'cttexpress.com' }

function info(id: PlatformId) {
  const { title: name, carrier } = getPlatform(id)
  const c = carrier ?? 'SEUR'
  return { name, c, site: MARKETPLACE_URLS[id] ?? 'la web de la plataforma', carrierSite: CARRIER_URLS[c] ?? `la web de ${c}` }
}

/** "a, b y c". */
const joinEs = (parts: string[]) => (parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} y ${parts.at(-1)}`)

/** "Shein (SEUR), TikTok (CTT) y Temu (CTT)": sale de la lista, vale aunque se añada otra plataforma. */
const carriersText = () => joinEs(EXPORT_PLATFORMS.map((id) => `${info(id).name} (${info(id).c})`))

/** Nombre de la guía: las plataformas de la lista. */
const guideName = () => joinEs(EXPORT_PLATFORMS.map((id) => info(id).name))

const commonChapter = (): Chapter => ({
  title: 'Proceso común',
  intro: [
    {
      type: 'p',
      text: 'Todas estas plataformas funcionan igual. Cada una agrupa los procesos de la gestión diaria y semanal de pedidos: el control de stock, la generación de etiquetas del transportista, la incorporación del seguimiento y la documentación fiscal (IVA) y de albaranes, que luego se pasan a Factusol. **Todo se hace a partir de archivos Excel generados por plataformas externas y por la propia aplicación.**',
    },
    {
      type: 'p',
      text: `Lo que cambia es la web de cada marketplace y el transportista: ${carriersText()}. Lo propio de cada una está en su capítulo, más abajo.`,
    },
  ],
  sections: [
    {
      title: 'Carga del listado de pedidos',
      blocks: [
        { type: 'p', text: 'El primer paso es obtener un archivo `.xlsx` con los pedidos desde el marketplace (cómo se exporta en cada uno, en su capítulo).' },
        {
          type: 'p',
          text: 'Con el listado descargado, arrástralo al área de carga de la parte superior de la aplicación. Esos datos son la base de los pasos siguientes. Si arrastras un fichero de otro tipo (por ejemplo, el de seguimiento), la aplicación lo reconoce y lo lleva a su pestaña.',
        },
      ],
    },
    {
      title: 'Ver datos importados',
      blocks: [
        {
          type: 'p',
          text: 'Justo después del encabezado está el selector de datos, en pestañas, donde se ve la información importada y los pasos intermedios del proceso. Revísalos siempre que puedas para comprobar que no hay ningún error.',
        },
        { type: 'shot', caption: 'Pestañas de una plataforma' },
        { type: 'todo', text: 'Qué revisar en cada pestaña.' },
      ],
    },
    {
      title: 'Listado stock',
      blocks: [
        { type: 'p', text: 'En **Listado stock** hay una tabla con la información lista para pasar al Excel interno de **control de stock**. Actualiza ese archivo así:' },
        { type: 'todo', text: 'Dónde está `CONTROL STOCK [AÑO].xls` en Google Drive, en qué pestaña se pega y en qué orden van las columnas.' },
      ],
    },
    {
      title: 'Etiquetas y seguimiento',
      blocks: [
        { type: 'p', text: 'Las acciones de las etiquetas del transportista están justo después del encabezado:' },
        {
          type: 'action',
          icon: Trash2,
          title: 'Limpiar datos anteriores',
          blocks: [{ type: 'p', text: 'Quita los datos cargados y vacía la tabla, para cargar un listado `.xlsx` nuevo y empezar de cero.' }],
        },
        {
          type: 'action',
          icon: Download,
          title: 'Exportar etiquetas',
          blocks: [
            {
              type: 'p',
              text: 'A partir de los pedidos importados, descarga el fichero de etiquetas del transportista, con los datos para generarlas en su web. El nombre del fichero y la web, en el capítulo de cada plataforma.',
            },
          ],
        },
        {
          type: 'action',
          icon: FileDown,
          title: 'Exportar seguimiento',
          blocks: [
            {
              type: 'p',
              text: 'Para asignar los números de seguimiento a los pedidos, primero hay que haber generado las etiquetas y descargar de la web del transportista un `.xlsx` con ellas, que trae el número de seguimiento de cada pedido.',
            },
            {
              type: 'p',
              text: 'Con la lista de seguimientos, abre la pestaña **Seguimiento** y arrástrala a la zona de carga para cruzarla con los pedidos. Si todo está bien, descarga el fichero de seguimiento y súbelo al marketplace.',
            },
          ],
        },
      ],
    },
    {
      title: 'IVA/Albaranes',
      blocks: [
        {
          type: 'p',
          text: 'La pestaña de IVA y albaranes reúne la información fiscal de los pedidos: los datos de **IVA**, el listado **LAL** con el detalle agregado de artículos y el listado **ALB** con la información por albarán. Desde aquí se descarga el **documento de IVA** y un **ZIP con todos los albaranes por país** (`ALBARANES.zip`).',
        },
        {
          type: 'p',
          text: 'Para generarlo, arrastra uno o varios `.xlsx` de pedidos a la zona de carga de esta pestaña. Se pueden combinar ficheros diarios, semanales o mensuales según haga falta.',
        },
        { type: 'todo', text: 'Cada cuánto se hace, a quién se envía y cómo se pasa a Factusol.' },
      ],
    },
  ],
})

/** Lo propio de una plataforma: su web, su transportista y sus ficheros. */
function platformChapter(id: PlatformId): Chapter {
  const { name, c, site, carrierSite } = info(id)
  return {
    title: name,
    intro: [
      {
        type: 'p',
        text: `Necesitarás acceso al marketplace de ${name} (\`${site}\`) y a la web de ${c} (\`${carrierSite}\`), que es su transportista.`,
      },
    ],
    sections: [
      {
        title: 'Exportar los pedidos',
        blocks: [{ type: 'todo', text: `Pasos dentro del marketplace de ${name} (\`${site}\`) para exportar los pedidos.` }],
      },
      {
        title: `Etiquetas de ${c}`,
        blocks: [
          { type: 'p', text: `**Exportar etiquetas** descarga \`ETIQUETAS_${c}_${name}_[FECHA].xlsx\`, con los datos para generarlas en \`${carrierSite}\`.` },
          { type: 'todo', text: `Pasos en la web de ${c} para generar las etiquetas con ese fichero.` },
        ],
      },
      {
        title: 'Seguimiento',
        blocks: [
          { type: 'todo', text: `Cómo descargar de la web de ${c} el listado con los números de seguimiento.` },
          { type: 'p', text: `Después de cruzarlo en la pestaña **Seguimiento**, se descarga \`NUMERODEGUIA_${c}_${name}_[FECHA].xlsx\` y se sube a ${name} (\`${site}\`).` },
          { type: 'todo', text: `Pasos en ${name} para subir los números de seguimiento.` },
        ],
      },
      {
        title: 'IVA/Albaranes',
        blocks: [{ type: 'p', text: `El documento de IVA se descarga como \`IVA_${name}_SEMANA_[N].xlsx\`.` }],
      },
    ],
  }
}

export const exportPlatformsGuide: Guide = {
  id: 'plataformas',
  label: guideName(),
  title: guideName(),
  paths: EXPORT_PLATFORMS.map((id) => `/plataformas/${id}`),
  // El "?" de cada plataforma abre su capítulo
  pathChapters: Object.fromEntries(EXPORT_PLATFORMS.map((id, i) => [`/plataformas/${id}`, i + 1])),
  chapters: [commonChapter(), ...EXPORT_PLATFORMS.map(platformChapter)],
}

// Sin texto en la app actual: el sitio queda reservado

export const miraviaGuide: Guide = {
  id: 'miravia',
  label: 'Miravia',
  title: 'Miravia',
  draft: true,
  paths: ['/plataformas/miravia'],
  chapters: [
    {
      title: 'Miravia',
      intro: [
        { type: 'p', text: 'Pedidos, listado de stock e IVA/albaranes. Miravia no tiene etiquetas ni seguimiento en la aplicación: los gestiona la propia plataforma.' },
        { type: 'todo', text: 'Exportar pedidos de Miravia, pasarlos al control de stock e IVA/albaranes.' },
      ],
    },
  ],
}

export const miraklGuide: Guide = {
  id: 'mirakl',
  label: 'Decathlon y Mirakl',
  title: 'Decathlon y marketplaces Mirakl',
  draft: true,
  paths: ['decathlon', 'carrefour', 'leroy-merlin', 'sprinter', 'planeta-huerto', 'worten', 'mediamarkt'].map((id) => `/plataformas/${id}`),
  chapters: [
    {
      title: 'Decathlon y marketplaces Mirakl',
      intro: [
        {
          type: 'p',
          text: 'Decathlon, Carrefour, Leroy Merlin, Sprinter, Planeta Huerto, Worten y MediaMarkt funcionan igual (todos son Mirakl): pedidos, stock, etiquetas SEUR, seguimiento e IVA/albaranes.',
        },
        { type: 'todo', text: 'Exportar pedidos desde Mirakl, etiquetas SEUR, subir seguimientos y diferencias entre marketplaces.' },
      ],
    },
  ],
}

export const transportGuide: Guide = {
  id: 'transporte',
  label: 'Transporte',
  title: 'Calculadora de transporte',
  draft: true,
  paths: ['/otros/transporte'],
  chapters: [
    {
      title: 'Calculadora de transporte',
      intro: [
        { type: 'p', text: 'Calcula el coste de envío con CBL, SALVAT (Francia), SEUR y CTT para un producto o unas medidas, por destino.' },
        {
          type: 'list',
          items: [
            '**CTT** sale con sus dos servicios, **48 h** y **24 h**. Para marcar el más barato cuenta el de 48 h.',
            'En CTT, los **recargos** (bultos de más de 30 kg, bultos grandes o más de 5 bultos) salen desglosados y ya están sumados.',
            'En CTT, las unidades se juntan de la forma más compacta. Si no caben en las medidas de CTT, se reparten en más bultos.',
            'La nota naranja **Bultos estimados** quiere decir que el recargo puede cambiar según cómo se empaquete de verdad.',
            'CTT no tiene tarifa todavía para Baleares, Canarias, Ceuta, Melilla ni Andorra.',
          ],
        },
        { type: 'todo', text: 'Cómo elegir producto y destino, cómo leer el resultado y cuándo conviene cada transportista.' },
      ],
    },
  ],
}
