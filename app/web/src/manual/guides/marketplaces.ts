import type { Block, Guide, Section } from '../types'

// Miravia y los marketplaces Mirakl (con Decathlon): sin texto en la app actual. Lo que hace cada una sale de
// shared/src/platforms/miravia.ts y mirakl.ts. Lo que depende de la empresa va en bloques `todo`.

const stockTable: Block = {
  type: 'p',
  text: 'En **Listado Stock** sale una fila por producto y país, lista para el Excel de **Control de Stock**. Pulsa **Copiar listado stock** y pégalo en el Excel. Las columnas son: fecha, referencia, descripción (sale `?`), unidades, transporte, plataforma, país y observaciones.',
}

const stockOrders: Block = {
  type: 'p',
  text: 'Un pedido con varios productos sale en una sola fila, con las referencias juntas (`REF1 x 2 + REF2`) y **Mismo pedido** en observaciones, para prepararlo junto.',
}

const stockTodo: Block = {
  type: 'todo',
  text: 'Dónde está `CONTROL STOCK [AÑO].xls` en Google Drive, en qué pestaña se pega y quién rellena la descripción.',
}

const unknownSku: Block = {
  type: 'p',
  text: 'Si sale el aviso de **SKU desconocido**, la plataforma usa un código que no sabemos a qué producto corresponde. Añádelo desde el propio aviso antes de seguir: si no, ese código sale tal cual en el stock, las etiquetas y los albaranes.',
}

/** IVA y albaranes: lo común, más lo propio de cada plataforma (qué pedidos entran). */
const albaranSection = (name: string, own: Block[]): Section => ({
  title: 'IVA/Albaranes',
  blocks: [
    {
      type: 'p',
      text: 'La pestaña **IVA/Albarán** usa los ficheros cargados en Pedidos. Si sueltas otros en ella (por ejemplo, los de toda la semana), usa esos.',
    },
    ...own,
    {
      type: 'list',
      items: [
        '**1. Fecha creación:** la del albarán. De ella salen la semana y el año.',
        '**2. Nº albarán:** el del primer país (España). Cada uno de los demás lleva el siguiente, aunque alguno no tenga pedidos.',
        '**3. Revisa los totales** de cada país: **Bruto** y **Neto + IVA** deben ser casi iguales. Lee también los avisos, si sale alguno.',
        `**4. Exportar IVA** descarga \`IVA_${name}_SEMANA_[N].xlsx\`.`,
        '**5. Exportar albaranes** descarga `ALBARANES.zip`, con una carpeta por país y dentro `LAL.xlsx` y `ALB.xlsx`. Con **LAL / ALB sueltos** se baja solo uno. Si falta un código o el % de transporte de algún país con ventas, sale un aviso en rojo y no deja: se rellena en Ajustes → Datos → Perfil de empresa.',
      ],
    },
    { type: 'todo', text: 'Cada cuánto se hace, de dónde sale el número de albarán, a quién se envía y cómo se pasa a Factusol.' },
  ],
})

export const miraviaGuide: Guide = {
  id: 'miravia',
  label: 'Miravia',
  title: 'Miravia',
  paths: ['/plataformas/miravia'],
  chapters: [
    {
      title: 'Miravia',
      intro: [
        {
          type: 'p',
          text: 'En Miravia la aplicación se usa para el **control de stock** y para el **IVA y los albaranes**. No hay etiquetas ni seguimiento: los envíos los gestiona la propia Miravia, con Correos Exprés.',
        },
        {
          type: 'p',
          text: 'En el mismo fichero vienen también los pedidos de **AliExpress**. La aplicación los separa sola en el listado de stock.',
        },
      ],
      sections: [
        {
          title: 'Exportar los pedidos',
          blocks: [
            { type: 'todo', text: 'Pasos dentro de Miravia para exportar los pedidos, y qué fechas y estados hay que elegir.' },
            { type: 'todo', text: 'Cómo se preparan los envíos en Miravia: de dónde salen las etiquetas y cuándo los recogen.' },
          ],
        },
        {
          title: 'Carga y revisión de pedidos',
          blocks: [
            {
              type: 'p',
              text: 'Suelta el `.xlsx` en cualquier parte de la pantalla de Miravia, o en **Inicio** junto con los demás del día.',
            },
            {
              type: 'p',
              text: 'En **Pedidos** y **Listado Stock** solo salen los pedidos **pendientes** (`pending` en el fichero). Si el fichero solo trae pedidos ya enviados o entregados, esas dos pestañas salen vacías: es normal, y sirve igual para el IVA y los albaranes.',
            },
            unknownSku,
          ],
        },
        {
          title: 'Listado stock',
          blocks: [
            stockTable,
            stockOrders,
            {
              type: 'p',
              text: 'En la columna de plataforma sale **MIRAVIA** o **ALIEXPRESS**, según el número de pedido. Si pone **NO DETECTADO**, mira en Miravia de cuál es y corrígelo en el Excel.',
            },
            stockTodo,
          ],
        },
        albaranSection('Miravia', [
          {
            type: 'p',
            text: 'Aquí solo cuentan los pedidos **enviados o entregados** (`shipped` y `delivered`). Los pendientes, cancelados y devueltos no entran.',
          },
          {
            type: 'todo',
            confirm: true,
            text: 'Si los pedidos de AliExpress van en el mismo albarán que los de Miravia. Hoy salen juntos, con el código de cliente de Miravia.',
          },
        ]),
      ],
    },
  ],
}

export const miraklGuide: Guide = {
  id: 'mirakl',
  label: 'Decathlon y Mirakl',
  title: 'Decathlon y marketplaces Mirakl',
  paths: ['decathlon', 'carrefour', 'leroy-merlin', 'sprinter', 'planeta-huerto', 'worten', 'mediamarkt'].map((id) => `/plataformas/${id}`),
  chapters: [
    {
      title: 'Proceso común',
      intro: [
        {
          type: 'p',
          text: 'Decathlon, Carrefour, Leroy Merlin, Sprinter, Planeta Huerto, Worten y MediaMarkt usan el mismo sistema, **Mirakl**, así que se trabajan igual: pedidos, stock, etiquetas de SEUR, seguimiento e IVA/albaranes. Cada uno tiene su apartado en el menú.',
        },
      ],
      sections: [
        {
          title: 'Exportar los pedidos',
          blocks: [
            { type: 'todo', text: 'La web de acceso de cada marketplace y los pasos para exportar los pedidos.' },
            {
              type: 'p',
              text: 'La aplicación solo usa los pedidos que están en **Esperando envío**. Los demás del fichero no salen. El fichero tiene que estar **en español**: se reconoce por los nombres de las columnas.',
            },
            {
              type: 'todo',
              confirm: true,
              text: 'Recomendación: al descargarlo, poner el marketplace en el nombre del fichero (`Carrefour 22-12`). Los siete tienen el mismo formato, y es lo único que los distingue.',
            },
          ],
        },
        {
          title: 'Carga y revisión de pedidos',
          blocks: [
            {
              type: 'p',
              text: 'Suelta el `.xlsx` en la pantalla de su marketplace, o en **Inicio** junto con los demás del día. En Inicio, el nombre del fichero dice de cuál es; si no lo dice, la aplicación lo pregunta.',
            },
            {
              type: 'p',
              text: '**Dentro de un marketplace, comprueba que el fichero es el suyo.** Si sueltas en Carrefour el de Worten, la aplicación no puede notarlo, y saldrían mal el stock, el seguimiento y los albaranes. Si te equivocas, quítalo con **Limpiar todo** y deshaz su lote en **Historial**.',
            },
            unknownSku,
          ],
        },
        {
          title: 'Listado stock',
          blocks: [
            stockTable,
            stockOrders,
            {
              type: 'p',
              text: 'En la columna de transporte sale **SEUR** o **CBL**. Van por CBL los productos grandes y los que pasan de cierto número de unidades, según las reglas de **Ajustes → Datos → Perfil de empresa**.',
            },
            stockTodo,
          ],
        },
        {
          title: 'Etiquetas de SEUR',
          blocks: [
            {
              type: 'p',
              text: '**Exportar etiquetas** descarga `ETIQUETAS_SEUR_[Marketplace]_[FECHA].xlsx`, con los datos para generarlas en la web de SEUR (`seur.com`). **Los pedidos que van por CBL no están en ese fichero.**',
            },
            {
              type: 'p',
              text: 'Si falta algún dato obligatorio, antes de descargar sale una ventana con los pedidos afectados. Se puede elegir otra columna de la que sacar el dato, o exportar igualmente.',
            },
            {
              type: 'p',
              text: 'Para no hacer un fichero por marketplace está el **Packer SEUR**, en el menú: junta en uno solo las etiquetas de todos los que tengan pedidos cargados, y también las de Shein.',
            },
            { type: 'todo', text: 'Pasos en la web de SEUR para generar las etiquetas con ese fichero, y si se sube uno por marketplace o el del Packer.' },
            { type: 'todo', text: 'Cómo se preparan los pedidos que van por CBL.' },
          ],
        },
        {
          title: 'Seguimiento',
          blocks: [
            { type: 'todo', text: 'Cómo descargar de la web de SEUR el listado con los números de seguimiento.' },
            {
              type: 'p',
              text: 'Con los pedidos cargados, abre la pestaña **Seguimiento** y suelta el listado de SEUR. Cada pedido se busca por el **nombre del destinatario**.',
            },
            {
              type: 'list',
              items: [
                'Los pedidos que no se encuentran salen en un recuadro, para **escribir su número a mano**. Si se exporta sin rellenarlos, se quedan vacíos.',
                'Si un cliente tiene **dos envíos el mismo día**, los dos salen con el mismo número. Compruébalo en el listado de SEUR.',
                'Los pedidos que van por CBL no salen aquí.',
              ],
            },
            {
              type: 'p',
              text: '**Exportar seguimiento** descarga `NUMERODEGUIA_SEUR_[Marketplace]_[FECHA].xlsx`, que se sube al marketplace. Cada uno espera el nombre de SEUR escrito de una forma, y la aplicación ya lo pone: **no subas a uno el fichero de otro**.',
            },
            { type: 'todo', text: 'Pasos en cada marketplace para subir los números de seguimiento, y cómo se pone el de los pedidos que van por CBL.' },
          ],
        },
        albaranSection('[Marketplace]', [
          {
            type: 'p',
            text: '**Aquí también cuentan solo los pedidos en Esperando envío.** Con un fichero de pedidos ya enviados o recibidos, el IVA y los albaranes salen vacíos o incompletos, sin avisar.',
          },
          {
            type: 'todo',
            confirm: true,
            text: 'En qué estado están los pedidos de los ficheros que se usan para contabilidad. Si se exportan cuando ya están enviados, hay que cambiarlo en la aplicación.',
          },
        ]),
      ],
    },
    {
      title: 'Diferencias entre marketplaces',
      intro: [
        { type: 'p', text: 'El proceso es el mismo en todos. La aplicación ya tiene en cuenta estas diferencias:' },
        {
          type: 'list',
          items: [
            '**Países:** Decathlon trabaja con España y Portugal. Los demás, también con Francia.',
            '**Precio:** en Decathlon, el fichero trae el precio de cada unidad. En los demás, el total del pedido con los gastos de envío, que se divide entre las unidades.',
            '**Etiquetas:** las de Decathlon llevan la ciudad. En los demás esa columna sale vacía, y si falta el email del cliente se pone uno de la empresa.',
          ],
        },
        {
          type: 'p',
          text: 'Nombres que reconoce Inicio en el fichero. Da igual en mayúsculas o minúsculas:',
        },
        {
          type: 'list',
          items: [
            '**Decathlon:** `deca`',
            '**Carrefour:** `carre` o `crf`',
            '**Leroy Merlin:** `leroy`, `merlin` o `lm`',
            '**Sprinter:** `sprin`',
            '**Planeta Huerto:** `planeta`, `huerto` o `ph`',
            '**Worten:** `wort`',
            '**MediaMarkt:** `mediam`, `media markt` o `mm`',
          ],
        },
        {
          type: 'todo',
          confirm: true,
          text: 'El seguimiento de MediaMarkt no se ha probado con un listado real. La primera vez, revisa el fichero antes de subirlo.',
        },
        { type: 'todo', text: 'Particularidades de cada marketplace: plazos de envío, devoluciones y avisos a tener en cuenta.' },
      ],
    },
  ],
}
