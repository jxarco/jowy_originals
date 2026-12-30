import { EllipsisVertical, Eye, FilePlus, Plus, Upload } from 'lucide-react'
import type { Guide } from '../types'

// Texto de "Web" del manual de la app actual, adaptado a la versión nueva (README §7 y §21).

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
            '**Modifica datos del pedido:** estado, nota de seguimiento al cliente y factura. Siempre pide confirmación antes, y el cambio se hace en la tienda de verdad.',
          ],
        },
      ],
      sections: [
        {
          title: 'Requisitos de acceso',
          blocks: [
            {
              type: 'p',
              text: 'No hay que poner ninguna clave: la aplicación se conecta sola con cada tienda al abrirla. Las claves de WooCommerce están guardadas en el servidor y no salen de allí. Si una tienda no conecta, sale el motivo y un botón **Reintentar**.',
            },
          ],
        },
        {
          title: 'Carga del listado de envíos (CBL o SEUR)',
          blocks: [
            {
              type: 'p',
              text: 'Arrastra el archivo `.xlsx` de CBL o SEUR a cualquier parte de la pantalla, o pulsa **Elegir ficheros**. También se puede soltar en **Inicio**. Se pueden cargar varios a la vez, y la tabla los junta. Al cargarlos, la aplicación relaciona cada fila con los pedidos de WooCommerce, **sincronizando únicamente los pedidos cuyo número esté incluido en el campo de referencia**.',
            },
            {
              type: 'p',
              text: 'Si un envío no tiene número de referencia, **no se puede relacionar con su pedido** y sale en la pestaña **Otros**. En listados de más de 100 pedidos el proceso puede ir más lento, y es normal.',
            },
          ],
        },
        {
          title: 'Varios listados a la vez',
          blocks: [
            {
              type: 'p',
              text: 'El botón de la **carpeta**, arriba a la derecha, abre la lista de archivos cargados. Al **desmarcar** uno, sus envíos dejan de salir en la tabla; al marcarlo, vuelven. La **X** lo quita del todo.',
            },
            {
              type: 'list',
              items: [
                '**Archivo repetido:** si es igual que otro ya cargado, no se añade y sale un aviso. Si tiene el mismo nombre pero otro contenido, sustituye al anterior.',
                '**Pedido repetido:** si un pedido está en varios listados, sale una vez por cada uno, con un triángulo naranja junto a su número. **Revísalo antes de enviar el mensaje o facturar**, para no hacerlo dos veces.',
                'El **transporte** elegido arriba vale para toda la tabla. Si mezclas listados de CBL y de SEUR, deja marcados solo los de uno cada vez.',
              ],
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
              text: 'Al abrir una pestaña, la aplicación se conecta con esa tienda, carga sus pedidos y los cruza con el listado.',
            },
            {
              type: 'p',
              text: 'Arriba a la derecha se elige el **transporte** (CBL, SEUR o CTT). De él depende el enlace de seguimiento que recibe el cliente, y empieza siempre en CBL: **si el listado es de SEUR, cámbialo antes de enviar nada**.',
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
                  text: 'Muestra los pedidos de uno en uno, con la información completa del pedido y sus datos de facturación (número y fecha de factura). Debajo aparece el mensaje de seguimiento para el cliente, que también puede copiarse a mano. Abajo están los controles para pasar de un pedido a otro. Desde aquí se factura.',
                },
                {
                  type: 'list',
                  items: [
                    '**←** y **→** van al pedido anterior y al siguiente, y **Mayús + →**, al siguiente con número de pedido.',
                    'En el **número de factura**, Enter es **Facturar**: abre el resumen para revisarlo. Ahí, **tabulador y Enter** factura; un Enter solo lo cierra sin hacer nada. En los dos casos, **→** pasa después al siguiente.',
                    'Las teclas no funcionan mientras escribes en un campo o hay una ventana abierta. Si acabas de hacer clic dentro del mensaje, haz clic fuera de él.',
                  ],
                },
              ],
            },
            {
              type: 'action',
              icon: FilePlus,
              title: 'Facturar',
              blocks: [
                {
                  type: 'p',
                  text: 'Si el pedido no tiene factura, escribe el **número** (sin el prefijo de la tienda, que se pone solo) y la **fecha**, y pulsa **Facturar**. Antes de hacerlo se ve un resumen para revisarlo.',
                },
                {
                  type: 'list',
                  items: [
                    'La casilla **Añadir nota de seguimiento** viene marcada: además de facturar, **envía el mensaje de seguimiento al cliente**. Desmárcala si solo quieres facturar.',
                    'Primero se envía la nota y luego se factura. Si falla la factura, la nota ya puede haber salido: **desmarca la casilla antes de repetir**.',
                    'Un pedido que ya tiene factura no se puede volver a facturar desde aquí.',
                  ],
                },
              ],
            },
            {
              type: 'action',
              icon: Upload,
              title: 'Añadir listados',
              blocks: [{ type: 'p', text: 'Añade otro listado a los que ya hay cargados.' }],
            },
            {
              type: 'action',
              icon: Plus,
              title: 'Nuevo pedido',
              blocks: [
                { type: 'p', text: 'Abre una ventana para un pedido suelto, sin que venga en el listado, con estas operaciones:' },
                { type: 'list', items: ['**Enviar nota al cliente**, con el mensaje de seguimiento.', '**Facturar** (aquí no se envía la nota).', '**Guardar estado**: cambia el pedido a cualquier estado de WooCommerce, también Cancelado o Reembolsado.'] },
                {
                  type: 'p',
                  text: 'Es útil para enviar a mano seguimientos de SEUR, para pedidos que no entraron bien en el flujo automático y para pedidos pendientes o en situaciones excepcionales. A la derecha se muestra el mensaje de seguimiento, listo para copiar.',
                },
              ],
            },
            {
              type: 'action',
              icon: EllipsisVertical,
              title: 'Acciones con varios pedidos',
              blocks: [
                {
                  type: 'list',
                  items: [
                    '**Abrir pedidos**: abre los pedidos seleccionados en WooCommerce.',
                    '**Marcar seleccionados**: cambia los pedidos seleccionados a **Enviado**, **1a Reseña** o **Completado**. Antes sale la lista de los que se van a cambiar.',
                    '**Actualizar pedidos**: vuelve a leer los pedidos de WooCommerce.',
                  ],
                },
              ],
            },
            { type: 'p', text: 'Al marcar, solo se cambian los pedidos que cumplen esto; los demás se dejan como están:' },
            {
              type: 'list',
              items: [
                '**Enviado**: está Procesando o En espera, y ya tiene factura.',
                '**1a Reseña**: el envío está Entregado, y el pedido, Procesando, En espera o Enviado.',
                '**Completado**: el envío está Entregado, y el pedido, Enviado o en 1a Reseña.',
              ],
            },
          ],
        },
        {
          title: 'Tabla de pedidos',
          blocks: [
            { type: 'p', text: 'En el centro hay una tabla con un pedido por fila. Se pueden ocultar o mostrar columnas y filtrar por:' },
            { type: 'list', items: ['**Nombre del cliente**', '**Estado del pedido**', '**Situación del envío**', '**Fecha de documentación**'] },
            { type: 'p', text: 'Cada fila tiene un botón para ver su mensaje y un menú para abrir el pedido, copiar el nombre y cambiar el estado (solo salen los estados posibles en ese momento). Si sale **No encontrado**, ese número de pedido no está en la tienda.' },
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
          text: 'Se elige la tienda y de cuántos días atrás se quieren ver los pedidos (hasta 120). Salen los que están **Procesando** o **En espera**, con una fila por producto. Se conecta sola, igual que **Gestión de pedidos**, y no cambia nada en WooCommerce.',
        },
      ],
    },
  ],
}
