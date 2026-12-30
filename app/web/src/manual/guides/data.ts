import { Download, Eye, Pencil, Plus, RotateCcw, Trash2, Upload } from 'lucide-react'
import type { Guide } from '../types'

// Cómo se cambian los datos de la empresa (productos, mapa de SKUs, mensajes, tarifas).
// Describe el método con el servidor (Cloudflare R2, README de app/ §8.9). En local (npm run dev) guardar también
// descarga un ZIP, pero eso no lo ve la empresa y no sale aquí.

export const dataGuide: Guide = {
  id: 'datos',
  label: 'Datos',
  title: 'Datos de la empresa: productos, mapa de SKUs, mensajes y tarifas',
  paths: [
    '/productos',
    '/datos',
    '/datos/resumen',
    '/datos/mapa',
    '/datos/tarifas',
    '/datos/perfil',
    '/datos/historial',
  ],
  chapters: [
    {
      title: 'Qué son y dónde están',
      intro: [
        {
          type: 'p',
          text: 'Las herramientas usan unos datos de la empresa que cambian de vez en cuando. **Los cambia cualquier persona de la empresa desde la propia app**, sin tocar ficheros a mano ni pedírselo a nadie.',
        },
        {
          type: 'list',
          items: [
            '**Productos**: SKU, descripción, medidas (cm), peso (kg) y unidades por bulto. Sirven para el transporte, las etiquetas y el stock.',
            '**Mapa de SKUs**: traduce el SKU que usa cada plataforma al SKU interno. Un pack apunta a varios SKUs internos, con el reparto del precio.',
            '**Mensajes**: las respuestas de atención al cliente.',
            '**Tarifas**: los precios de CBL, SEUR, SALVAT y CTT por zona y kg.',
            '**Perfil de empresa**: códigos de cliente y de agente, % de transporte, líneas de transporte del LAL (P01, P02…), email por defecto de las etiquetas y reglas de CBL. **Cuidado:** afecta a la contabilidad. Lo que se guarda aquí es lo que sale en los albaranes (LAL y ALB) y lo que decide qué pedidos van por CBL, en las plataformas y en la web.',
          ],
        },
        {
          type: 'p',
          text: 'Todo está en **Datos**, abajo en el menú. Los productos también se cambian desde el **catálogo** (menú Herramientas → Productos) y desde la **ficha** de cada producto.',
        },
        {
          type: 'p',
          text: 'Los datos se guardan en el servidor de la empresa. Cuando alguien guarda un cambio, **todo el mundo pasa a usar la versión nueva**. Cada guardado es una versión con fecha, autor y nota, así que siempre se puede ver qué cambió y volver atrás.',
        },
        {
          type: 'p',
          text: 'Si no se pueden cargar esos datos, sale un aviso encima de las herramientas. **Naranja**: se usan los datos de la última vez que hubo conexión, a los que les pueden faltar los últimos cambios. **Rojo**: este navegador no tiene copia y se usan los datos de base de la app, que pueden estar anticuados; **no generes IVA ni albaranes** hasta que se quite. El botón **Reintentar** vuelve a pedir los datos.',
        },
      ],
    },
    {
      title: 'Cómo funciona un cambio',
      intro: [
        {
          type: 'p',
          text: 'Los cambios no se aplican al momento: se van apuntando en un **borrador** hasta que se guardan. Así se pueden hacer varios cambios, revisarlos juntos y guardarlos de una vez.',
        },
        {
          type: 'list',
          items: [
            '**1. Cambiar**: editar un producto, añadir un SKU al mapa, subir una tarifa… En la cabecera aparece el botón **Cambios sin guardar** con el número de cambios.',
            '**2. Revisar**: al abrirlo se ve cada cambio (antes → después). Cada uno se puede descartar por separado.',
            '**3. Guardar**: escribir una nota corta que explique el cambio (por ejemplo "Nueva tarifa SEUR 2027") y pulsar **Guardar**.',
          ],
        },
        {
          type: 'p',
          text: 'El borrador se queda en el navegador: si se cierra la pestaña o se recarga, no se pierde. Pero **solo lo ve quien lo está haciendo** hasta que lo guarda.',
        },
        {
          type: 'p',
          text: 'Mientras hay cambios sin guardar, el catálogo y la ficha ya enseñan lo nuevo, marcado como "sin guardar". El resto de herramientas siguen usando los datos guardados.',
        },
      ],
      sections: [
        {
          title: 'Errores y avisos',
          blocks: [
            {
              type: 'p',
              text: 'Antes de guardar, la app comprueba lo que se ha cambiado:',
            },
            {
              type: 'list',
              items: [
                '**Errores**: impiden guardar. Por ejemplo, un SKU repetido, una medida vacía o un reparto de pack que no suma 100 %. Hay que corregirlos.',
                '**Avisos**: dejan guardar, pero conviene mirarlos. Por ejemplo, una medida de menos de 0,5 cm (¿se ha puesto en metros?) o un peso 0.',
              ],
            },
          ],
        },
        {
          title: 'Si otra persona guarda a la vez',
          blocks: [
            {
              type: 'p',
              text: 'Si mientras tienes cambios sin guardar otra persona guarda los suyos, los tuyos no se pierden: se aplican encima de su versión. Revisa el cajón antes de guardar, por si los dos habéis tocado lo mismo.',
            },
          ],
        },
      ],
    },
    {
      title: 'Productos',
      sections: [
        {
          title: 'Añadir un producto',
          blocks: [
            {
              type: 'action',
              icon: Plus,
              title: 'Nuevo producto',
              blocks: [
                {
                  type: 'p',
                  text: 'En el catálogo. Pide SKU, descripción, medidas en **centímetros**, peso en **kg** y unidades por bulto. Después hay que guardar desde **Cambios sin guardar**.',
                },
              ],
            },
          ],
        },
        {
          title: 'Cambiar o quitar un producto',
          blocks: [
            {
              type: 'action',
              icon: Pencil,
              title: 'Editar',
              blocks: [
                {
                  type: 'p',
                  text: 'En la ficha del producto (desde el catálogo, o con **Ctrl+K** y su SKU). Cambiar el SKU crea el producto con el SKU nuevo y quita el viejo.',
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Mapa de SKUs',
      intro: [
        {
          type: 'p',
          text: 'Cada plataforma puede llamar a un producto con su propio SKU. El mapa dice a qué SKU interno corresponde, para que el stock, las etiquetas y el transporte salgan bien.',
        },
      ],
      sections: [
        {
          title: 'Dónde se cambia',
          blocks: [
            {
              type: 'list',
              items: [
                '**Datos → Mapa de SKUs**: la lista entera, con **Añadir** y el lápiz de cada fila.',
                '**Ficha del producto → En plataformas**: los SKUs de plataforma que apuntan a ese producto.',
                '**Al cargar un export**: si trae SKUs que la app no conoce, sale un aviso amarillo con un botón por SKU para añadirlo al mapa ahí mismo.',
              ],
            },
          ],
        },
        {
          title: 'Packs',
          blocks: [
            {
              type: 'p',
              text: 'Un SKU de plataforma que es un pack apunta a varios SKUs internos. Hay que decir qué parte del precio va a cada uno, en %, y la suma debe dar 100 %. Si no se pone nada, se reparte a partes iguales.',
            },
          ],
        },
      ],
    },
    {
      title: 'Mensajes',
      intro: [
        {
          type: 'p',
          text: 'Los mensajes se añaden y se cambian en **Respuestas rápidas** (menú Herramientas): **Nueva respuesta**, o **Editar** en el que esté elegido. El título no se puede repetir. Más en la guía **Respuestas rápidas**.',
        },
      ],
    },
    {
      title: 'Tarifas de transporte',
      intro: [
        {
          type: 'p',
          text: 'Las tarifas son lo único que **no se escribe en la app**: se sube un Excel. Los transportistas suelen mandar los precios en PDF, así que alguien tiene que pasarlos a Excel. Para no trabajar nunca sobre un Excel viejo, se hace siempre así:',
        },
        {
          type: 'list',
          items: [
            '**1. Bajar la tarifa actual** desde **Datos → Tarifas**, con el botón del fichero (`cbl.xlsx`, `seur.xlsx`, `salvat.xlsx` o `ctt.xlsx`). Es la que está usando la app ahora mismo.',
            '**2. Cambiar los precios** en ese Excel. No hay que tocar el formato: misma hoja, misma columna de kilos y las mismas columnas. En CTT hay una columna por servicio y zona, y la fila `max` es el precio de cada kg adicional. En SEUR, ver más abajo.',
            '**3. Subirla** con **Subir tarifa nueva** en la tarjeta del transportista.',
            '**4. Revisar** qué precios cambian (antes → después y en %). Si sale algo raro, como precios que bajan sin motivo, seguramente el Excel no era el bueno.',
            '**5. Usar esta tarifa** la pasa al borrador. Después, guardar desde **Cambios sin guardar**, con una nota como "Tarifa SEUR 2027".',
          ],
        },
      ],
      sections: [
        {
          title: 'SEUR: columnas con nombre en vez de zonas',
          blocks: [
            {
              type: 'p',
              text: 'El PDF de SEUR no numera las zonas: cada columna tiene un nombre ("Area BCN", "Corto España Penínsular", "Península Ceuta"…), y varias columnas pueden tener los mismos precios. Por eso el Excel de SEUR **copia la tabla del PDF tal cual**: la fila **Kilos** con los nombres de las columnas, y debajo las filas **Hasta 1 kg**, **Hasta 3 kg**… La última fila (**Hasta 99.999,999 kg** o **€/kg**) lleva el precio por kilo de más. Si se pegan las dos tablas del PDF una debajo de otra, también vale.',
            },
            {
              type: 'p',
              text: 'La app sabe a qué zona va cada columna. La lista está en la tarjeta de SEUR, en **Ver las columnas del PDF y su zona**, y se puede cambiar.',
            },
            {
              type: 'list',
              items: [
                '**Columna con un nombre nuevo** (SEUR cambia los nombres algunos años): la app no deja usar la tarifa hasta que se elige su zona, o "No se usa". Lo elegido se guarda para la próxima vez.',
                '**Columnas de la misma zona con precios distintos** (por ejemplo Ceuta y Melilla): sale un aviso. Seguramente SEUR ha cambiado sus zonas: mejor preguntar antes de guardar.',
                '**Zona sin ninguna columna**: error. Falta alguna columna en el Excel.',
              ],
            },
          ],
        },
        {
          title: 'Botones de la tarjeta de cada transportista',
          blocks: [
            {
              type: 'action',
              icon: Download,
              title: 'Descargar la tarifa actual',
              blocks: [{ type: 'p', text: 'Baja el Excel de la tarifa en uso, con los cambios sin guardar si los hay.' }],
            },
            {
              type: 'action',
              icon: Upload,
              title: 'Subir tarifa nueva',
              blocks: [{ type: 'p', text: 'Comprueba el Excel y enseña las diferencias. No cambia nada hasta pulsar **Usar esta tarifa**.' }],
            },
            {
              type: 'action',
              icon: Trash2,
              title: 'Descartar las tarifas nuevas',
              blocks: [{ type: 'p', text: 'Quita del borrador la tarifa subida y vuelve a la guardada.' }],
            },
          ],
        },
      ],
    },
    {
      title: 'Historial y volver atrás',
      intro: [
        {
          type: 'p',
          text: 'En **Datos → Historial** están todas las versiones guardadas, con fecha, quién la guardó y su nota.',
        },
      ],
      sections: [
        {
          title: 'Botones',
          blocks: [
            {
              type: 'action',
              icon: Eye,
              title: 'Ver',
              blocks: [{ type: 'p', text: 'Enseña qué cambió en esa versión respecto a la anterior.' }],
            },
            {
              type: 'action',
              icon: RotateCcw,
              title: 'Volver a esta',
              blocks: [
                {
                  type: 'p',
                  text: 'Deshace un cambio que ha salido mal. Pide confirmación antes. No borra nada: crea una versión nueva con el contenido de la elegida, así que siempre se puede volver otra vez. Las vueltas atrás no tienen este botón, porque son copias: se vuelve a la original.',
                },
              ],
            },
            {
              type: 'action',
              icon: Trash2,
              title: 'Eliminar versión',
              blocks: [
                {
                  type: 'p',
                  text: 'Borra una versión **para siempre**, por ejemplo una prueba. Para confirmar hay que escribir su código de 8 caracteres. Si es la actual, pasa a serlo la anterior, para todos. La única que quede no se puede eliminar.',
                },
              ],
            },
          ],
        },
      ],
    },
    {
      title: 'Copia de seguridad',
      intro: [
        {
          type: 'p',
          text: '**Después de cada cambio guardado, descarga una copia** y guárdala en tu ordenador, fuera de la app. Los dos botones están en **Datos → Resumen**.',
        },
        {
          type: 'action',
          icon: Download,
          title: 'Descargar copia',
          blocks: [
            {
              type: 'p',
              text: 'Descarga un ZIP con todos los datos guardados: productos, mapa de SKUs, mensajes y tarifas en Excel, y el perfil de empresa en `perfil.json`. No lleva los cambios sin guardar ni el historial de pedidos.',
            },
          ],
        },
        {
          type: 'action',
          icon: Upload,
          title: 'Subir copia',
          blocks: [
            {
              type: 'p',
              text: 'Elige un ZIP descargado antes. La app enseña qué cambia respecto a los datos de ahora y **no cambia nada hasta pulsar Guardar**. Ojo: una copia antigua también deshace lo que se haya cambiado después de descargarla.',
            },
            { type: 'p', text: 'Si solo quieres deshacer un cambio reciente, es más fácil desde la pestaña **Historial**, con **Volver a esta**.' },
          ],
        },
      ],
    },
  ],
}
