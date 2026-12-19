import { CircleSlash, EllipsisVertical, Eye, Plus, Trash2 } from 'lucide-react'
import type { Guide } from '../types'

// Texto de "Web" del manual de la app actual, adaptado a la versión nueva: aquí todavía solo se lee de
// WooCommerce (facturar, notas y cambios de estado siguen en la app actual).

export const webGuide: Guide = {
  id: 'web',
  label: 'Web',
  title: 'Web (WooCommerce)',
  paths: ['/web/seguimiento', '/web/pedidos'],
  chapters: [
    {
      title: 'Gestión de pedidos',
      intro: [
        {
          type: 'p',
          text: 'La aplicación permite gestionar el seguimiento de envíos y la facturación de los pedidos de las tiendas web de la empresa (Jowy, HxG y Bathby), a partir de los pedidos de WooCommerce. Se conecta a la API oficial de WooCommerce, desde donde:',
        },
        {
          type: 'list',
          items: [
            '**Lee los pedidos existentes.**',
            '**Modifica datos del pedido (estado, seguimiento y facturación).** En esta versión nueva aún está desactivado: por ahora se hace desde la app actual.',
          ],
        },
      ],
      sections: [
        {
          title: 'Requisitos de acceso',
          blocks: [
            {
              type: 'p',
              text: 'Para utilizar la aplicación es necesario disponer de la **Clave de cliente** y la **Clave secreta** de cada compañía. Estas credenciales permiten establecer la conexión con la API oficial de WooCommerce.',
            },
            { type: 'shot', caption: 'Formulario de conexión de una tienda' },
            {
              type: 'p',
              text: 'Por seguridad, **no guardes las claves en el navegador** (para el autocompletado). La aplicación las recuerda en este equipo para la próxima vez; con **Olvidar claves** se borran.',
            },
          ],
        },
        {
          title: 'Carga del listado de envíos (CBL)',
          blocks: [
            {
              type: 'p',
              text: 'En la parte superior de la aplicación se encuentra el área de carga de archivos, donde se puede arrastrar el archivo XLSX generado desde CBL (o hacer clic para buscarlo). Al cargarlo, la aplicación relaciona cada fila con los pedidos de WooCommerce, **sincronizando únicamente los pedidos cuyo número esté incluido en el campo de referencia**.',
            },
            {
              type: 'p',
              text: 'Si un envío no tiene número de referencia, **no podrá ser leído ni sincronizado por la aplicación**. En listados de más de 100 pedidos el proceso puede ir más lento, y es normal.',
            },
          ],
        },
        {
          title: 'Selección por empresa',
          blocks: [
            {
              type: 'p',
              text: 'Justo después del encabezado está el selector de compañía, en pestañas (Jowy, HxG, Bathby y Otros). Cada una muestra los pedidos de su tienda. En la pestaña **Otros** no se relaciona ni sincroniza nada: los envíos se muestran solo como lista informativa (por ejemplo, los pedidos de Amazon).',
            },
            { type: 'shot', caption: 'Pestañas de compañía' },
            {
              type: 'p',
              text: 'Al abrir una pestaña, la aplicación carga los pedidos de esa compañía y los cruza con el listado de CBL. **En ese momento es cuando se piden las claves de acceso**, si no estaban guardadas.',
            },
          ],
        },
        {
          title: 'Acciones principales',
          blocks: [
            {
              type: 'action',
              icon: Eye,
              title: 'Ver mensajes',
              blocks: [
                {
                  type: 'p',
                  text: 'Muestra los pedidos de uno en uno, con la información completa del pedido y sus datos de facturación (número y fecha de factura). Debajo aparece el mensaje de seguimiento que se enviará al cliente como nota en WooCommerce, que también puede copiarse a mano. Abajo están los controles para pasar de un pedido a otro.',
                },
              ],
            },
            {
              type: 'action',
              icon: Trash2,
              title: 'Limpiar datos anteriores',
              blocks: [{ type: 'p', text: 'Quita los datos cargados y vacía la tabla, para cargar un listado nuevo y empezar de cero.' }],
            },
            {
              type: 'action',
              icon: Plus,
              title: 'Nuevo pedido',
              blocks: [
                { type: 'p', text: 'Abre una ventana para un pedido suelto, sin cargar un listado de CBL, con estas operaciones:' },
                { type: 'list', items: ['**Enviar nota de seguimiento al cliente**', '**Facturar pedido**', '**Cambiar estado del pedido**'] },
                {
                  type: 'p',
                  text: 'Es útil para enviar a mano seguimientos de SEUR, para pedidos que no entraron bien en el flujo automático y para pedidos pendientes o en situaciones excepcionales. A la derecha se muestra el mensaje de seguimiento, listo para copiar.',
                },
              ],
            },
            {
              type: 'action',
              icon: EllipsisVertical,
              title: 'Más opciones',
              blocks: [
                {
                  type: 'list',
                  items: [
                    '**Abrir pedidos**: abre los pedidos seleccionados en WooCommerce.',
                    '**Marcar seleccionados**: cambia el estado de **todos los pedidos seleccionados** al estado elegido.',
                    '**Actualizar pedidos**: vuelve a leer los pedidos de WooCommerce.',
                  ],
                },
              ],
            },
            {
              type: 'action',
              icon: CircleSlash,
              title: 'Desactivado en esta versión',
              blocks: [{ type: 'p', text: 'Facturar, enviar notas y cambiar estados salen desactivados hasta que se pruebe la escritura en WooCommerce. Mientras tanto, se hacen en la app actual.' }],
            },
          ],
        },
        {
          title: 'Tabla de pedidos',
          blocks: [
            { type: 'p', text: 'En el centro hay una tabla con un pedido por fila. Se pueden ocultar o mostrar columnas y filtrar por:' },
            { type: 'list', items: ['**Nombre del cliente**', '**Estado del pedido**', '**Situación (estado de CBL)**', '**Fecha de documentación**'] },
            { type: 'p', text: 'Cada fila tiene sus acciones según la situación del pedido (WooCommerce + CBL), como **cambiar de estado**.' },
          ],
        },
      ],
    },
    {
      title: 'Pedidos pendientes',
      intro: [
        {
          type: 'p',
          text: 'Pedidos pendientes saca los pedidos sin enviar directamente de WooCommerce, y su función principal es facilitar el **registro de esos pedidos en el Excel interno de Control de Stock**, que es la referencia diaria del almacén. Cada fila se puede copiar y pegar en el Excel.',
        },
        {
          type: 'p',
          text: 'Se usa menos: sirve para consultar algo concreto. Igual que **Gestión de pedidos**, se conecta a WooCommerce con las claves de cada compañía (**Clave de cliente** y **Clave secreta**).',
        },
      ],
    },
  ],
}
