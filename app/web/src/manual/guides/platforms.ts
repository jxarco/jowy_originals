import { getPlatform, type PlatformId } from '@jowy/shared'
import { Download, FileDown, Trash2 } from 'lucide-react'
import type { Guide } from '../types'

// Guía común de las plataformas con export (en la app actual, la misma para Shein y TikTok). El transportista
// sale de la plataforma: la app actual ponía SEUR también en TikTok, que va por CTT.

const MARKETPLACE_URLS: Partial<Record<PlatformId, string>> = {
  shein: 'shein.com',
  tiktok: 'tiktok.com',
  temu: 'temu.com',
}

const CARRIER_URLS: Record<string, string> = { SEUR: 'seur.com', CTT: 'cttexpress.com' }

export function platformGuide(id: PlatformId): Guide {
  const { title: name, carrier } = getPlatform(id)
  const site = MARKETPLACE_URLS[id] ?? 'la web de la plataforma'
  const c = carrier ?? 'SEUR'
  const carrierSite = CARRIER_URLS[c] ?? `la web de ${c}`
  return {
    id,
    label: name,
    title: name,
    paths: [`/plataformas/${id}`],
    chapters: [
      {
        title: name,
        intro: [
          {
            type: 'p',
            text: `La aplicación de ${name} agrupa todos los procesos necesarios para la gestión diaria y semanal de pedidos: el control de stock, la generación de etiquetas de ${c}, la incorporación del seguimiento y la documentación fiscal (IVA) y de albaranes, que luego se pasan a Factusol. **Todo se hace a partir de archivos Excel generados por plataformas externas y por la propia aplicación.**`,
          },
          { type: 'p', text: `Para completar todos los procesos necesitarás acceso al marketplace de ${name} (\`${site}\`) y a la web de ${c} (\`${carrierSite}\`).` },
        ],
        sections: [
          {
            title: 'Carga del listado de pedidos',
            blocks: [
              { type: 'p', text: `El primer paso es obtener un archivo \`.xlsx\` con los pedidos desde el marketplace (\`${site}\`).` },
              { type: 'todo', text: `Pasos dentro del marketplace de ${name} para exportar los pedidos.` },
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
              { type: 'shot', caption: `Pestañas de ${name}` },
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
              { type: 'p', text: `Las acciones de las etiquetas de ${c} están justo después del encabezado:` },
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
                  { type: 'p', text: `A partir de los pedidos importados, descarga el fichero de etiquetas de ${c} (\`ETIQUETAS_${c}_${name}_[FECHA].xlsx\`), con los datos para generarlas en \`${carrierSite}\`.` },
                  { type: 'todo', text: `Pasos en la web de ${c} para generar las etiquetas con ese fichero.` },
                ],
              },
              {
                type: 'action',
                icon: FileDown,
                title: 'Exportar seguimiento',
                blocks: [
                  {
                    type: 'p',
                    text: `Para asignar los números de seguimiento a los pedidos de ${name}, primero hay que haber generado las etiquetas y descargar de la web de ${c} un \`.xlsx\` con ellas, que trae el número de seguimiento de cada pedido.`,
                  },
                  { type: 'todo', text: `Cómo descargar ese listado desde la web de ${c}.` },
                  {
                    type: 'p',
                    text: `Con la lista de seguimientos, abre la pestaña **Seguimiento** y arrástrala a la zona de carga para cruzarla con los pedidos. Si todo está bien, descarga el fichero de seguimiento (\`NUMERODEGUIA_${c}_${name}_[FECHA].xlsx\`) y súbelo a ${name} (\`${site}\`).`,
                  },
                  { type: 'todo', text: `Pasos en ${name} para subir los números de seguimiento.` },
                ],
              },
            ],
          },
          {
            title: 'IVA/Albaranes',
            blocks: [
              {
                type: 'p',
                text: `La pestaña de IVA y albaranes reúne la información fiscal de los pedidos: los datos de **IVA**, el listado **LAL** con el detalle agregado de artículos y el listado **ALB** con la información por albarán. Desde aquí se descarga el **documento de IVA** (\`IVA_${name}_SEMANA_[N].xlsx\`) y un **ZIP con todos los albaranes por país** (\`ALBARANES.zip\`).`,
              },
              {
                type: 'p',
                text: 'Para generarlo, arrastra uno o varios `.xlsx` de pedidos a la zona de carga de esta pestaña. Se pueden combinar ficheros diarios, semanales o mensuales según haga falta.',
              },
              { type: 'todo', text: 'Cada cuánto se hace, a quién se envía y cómo se pasa a Factusol.' },
            ],
          },
        ],
      },
    ],
  }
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
        { type: 'p', text: 'Calcula el coste de envío con CBL, SALVAT (Francia) y SEUR para un producto o unas medidas, por destino.' },
        { type: 'todo', text: 'Cómo elegir producto y destino, cómo leer el resultado y cuándo conviene cada transportista.' },
      ],
    },
  ],
}
