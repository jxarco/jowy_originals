import type { Guide } from '../types'

// Texto de "General" del manual de la app actual (src/apps/manual_app.js).

export const generalGuide: Guide = {
  id: 'general',
  label: 'General',
  title: 'Manual de uso de operaciones',
  chapters: [
    {
      title: 'Objetivo del manual',
      intro: [
        {
          type: 'p',
          text: 'Este manual tiene como objetivo permitir que cualquier persona de la empresa pueda ejecutar correctamente los procesos diarios asociados a la gestión de pedidos de todas las plataformas de venta, utilizando las aplicaciones internas desarrolladas, sin necesidad de conocimientos técnicos ni apoyo del equipo de desarrollo.',
        },
        {
          type: 'p',
          text: 'El manual está orientado al **uso operativo**, por lo que no incluye explicaciones técnicas ni reglas internas de automatización.',
        },
      ],
    },
    {
      title: 'Objetivos comunes de las plataformas',
      intro: [
        {
          type: 'p',
          text: 'Independientemente de la plataforma de venta, **todas deben cumplir los mismos cinco objetivos operativos**. El proceso concreto puede variar entre plataformas, pero el resultado final siempre debe ser el mismo.',
        },
      ],
      sections: [
        {
          title: '1. Extracción y registro de pedidos',
          blocks: [
            {
              type: 'p',
              text: 'Extraer la información de los pedidos recibidos en cada plataforma y registrarla correctamente en el Excel interno de Control de Stock, que actúa como referencia operativa diaria del almacén.',
            },
          ],
        },
        {
          title: '2. Elaboración de etiquetas de transporte',
          blocks: [
            {
              type: 'p',
              text: 'Generar las etiquetas de envío necesarias para todos los pedidos del día, en el formato requerido por el transportista (SEUR o CTT, según la plataforma), a partir de la información facilitada por cada plataforma.',
            },
          ],
        },
        {
          title: '3. Incorporación de la información de seguimiento',
          blocks: [
            {
              type: 'p',
              text: 'Asignar e incorporar en cada plataforma el número y enlace de seguimiento del envío por cada etiqueta generada previamente, de manera que el cliente pueda consultar el estado de su pedido.',
            },
          ],
        },
        {
          title: '4. Extracción de datos tributarios',
          blocks: [
            {
              type: 'p',
              text: 'Extraer y organizar los datos necesarios a nivel fiscal (artículos, bases imponibles, IVA e importes totales) con fines de control y posibles inspecciones. El Excel generado se enviará al contable.',
            },
          ],
        },
        {
          title: '5. Elaboración de albaranes y documentación de facturación',
          blocks: [
            {
              type: 'p',
              text: 'Generar los dos archivos necesarios (ALB y LAL) para la facturación y contabilidad diaria mediante Factusol y Contasol, asegurando la coherencia entre pedidos, stock y fiscalidad:',
            },
            {
              type: 'list',
              items: [
                '**ALB**: se requieren los **importes totales** (bases imponibles, IVAs y totales) de todos los pedidos agregados.',
                '**LAL**: se debe detallar para cada artículo **unidades totales y bases imponibles totales**.',
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Principios generales de uso',
      intro: [
        {
          type: 'list',
          items: [
            'Todos los procesos deben realizarse **siguiendo el orden indicado**.',
            'Los archivos generados por la aplicación **no deben modificarse manualmente**.',
            'Ante cualquier error, se debe seguir el protocolo de incidencias.',
          ],
        },
      ],
    },
    {
      title: 'Entrar y salir',
      intro: [
        {
          type: 'p',
          text: 'Para entrar en la aplicación se usa la **cuenta de Google** (el Gmail de cada uno). Al abrir la dirección de la aplicación sale una pantalla de acceso: pulsa **Entrar con Google** y elige tu cuenta. Si un día Google da problemas, en esa misma pantalla se puede pedir un **código por email**: llega al correo y se escribe ahí.',
        },
        {
          type: 'list',
          items: [
            'Solo pueden entrar los emails autorizados. Si no te deja, pide que añadan tu Gmail.',
            'Durante un tiempo no se vuelve a pedir: se queda la sesión abierta en ese navegador.',
            'Arriba en el menú de la izquierda, debajo de **Jowy Originals**, sale quién ha entrado. Al pulsarlo, **Cerrar sesión** (por ejemplo, en un ordenador que no es tuyo).',
            'Si la sesión caduca mientras trabajas, sale un aviso: pulsa **Volver a entrar**. Los cambios sin guardar de los datos se conservan; los ficheros cargados en las plataformas hay que volver a soltarlos.',
          ],
        },
        { type: 'todo', text: 'Dirección de la aplicación cuando esté en el servidor, y captura de la pantalla de acceso.' },
      ],
    },
    {
      title: 'Inicio y carga de ficheros',
      intro: [
        {
          type: 'p',
          text: 'En **Inicio** salen las últimas cuatro herramientas abiertas y un recuadro para cargar ficheros. Se pueden soltar **todos los del día a la vez**, en cualquier parte de la pantalla: cada uno se carga en su herramienta y la aplicación se queda en Inicio. Las plataformas con ficheros cargados se marcan con un punto en el menú.',
        },
        {
          type: 'list',
          items: [
            '**Pedidos:** la plataforma se reconoce por el contenido. Decathlon y los demás marketplaces de Mirakl tienen el mismo formato, así que se distinguen por el **nombre del fichero**: basta con que lleve la plataforma (`Carrefour 22-12`, `Carre`, `Leroy`, `Planeta`, `Decat`…).',
            '**Listados de SEUR y CTT:** van al Seguimiento de todas las plataformas que tengan cargado algún pedido del listado. Si el nombre lleva una plataforma, solo a esa; si lleva `web`, a Gestión de pedidos.',
            '**Listado de envíos de las tiendas web** (CBL): va a Gestión de pedidos.',
            '**Etiquetas SEUR** ya exportadas: van al Packer SEUR.',
            'Si no se sabe de dónde es un fichero, la aplicación lo **pregunta**. Con **No cargar**, ese fichero se deja fuera.',
          ],
        },
        {
          type: 'p',
          text: 'Los ficheros cargados se pierden al recargar o cerrar la pestaña, así que el navegador pregunta antes. En **Ajustes** se puede cambiar el orden del menú y elegir si la aplicación se abre donde se dejó o en Inicio.',
        },
      ],
    },
    {
      title: 'Protocolo de incidencias',
      intro: [{ type: 'todo', text: 'Qué hacer ante un error: a quién avisar, qué datos enviar (captura, fichero cargado, plataforma) y cómo seguir trabajando mientras tanto.' }],
    },
  ],
}
