import type { Guide } from '../types'

// Calculadora de transporte: sin texto en la app actual. Reglas en shared/src/calculator.ts y limits.ts (README §11).

export const transportGuide: Guide = {
  id: 'transporte',
  label: 'Transporte',
  title: 'Calculadora de transporte',
  paths: ['/otros/transporte'],
  chapters: [
    {
      title: 'Calculadora de transporte',
      intro: [
        {
          type: 'p',
          text: 'Calcula cuánto cuesta un envío y compara transportistas: **CBL, SEUR y CTT** en España y Portugal, y **SALVAT** en Francia (SEUR también sale, pero no tenemos su tarifa para Francia). Solo consulta: no crea ningún envío ni cambia el transporte de ningún pedido.',
        },
        {
          type: 'p',
          text: 'El resultado sale al momento, al rellenar los datos, y la aplicación recuerda el último cálculo. Los precios salen de las tarifas guardadas en **Datos**.',
        },
      ],
      sections: [
        {
          title: 'Elegir el producto',
          blocks: [
            {
              type: 'list',
              items: [
                '**Catálogo:** busca por código o descripción. Las medidas y el peso salen del catálogo. Con la estrella, un producto se queda en favoritos y sale el primero de la lista.',
                '**Medidas:** para algo que no está en el catálogo o para probar otro tamaño. Se escriben el ancho, el grosor y el largo **en metros** y el peso **en kilos**, siempre de **una unidad**. Si ya había un producto elegido, parte de sus medidas.',
                '**Unidades:** cuántas van en el envío. Se calcula un solo producto cada vez, no pedidos con varios distintos.',
              ],
            },
            {
              type: 'p',
              text: 'Si las medidas o el peso de un producto están mal en el catálogo, el precio también saldrá mal. Se revisan en su ficha, con el botón que hay junto a la referencia.',
            },
          ],
        },
        {
          title: 'Elegir el destino',
          blocks: [
            {
              type: 'p',
              text: 'Elige el **país** y escribe el **código postal**. Debajo salen la provincia o zona y la tarifa que toca con cada transportista: compruébalo antes de mirar el precio. Si pone **Sin zona**, el código postal no es de ese país o está mal escrito.',
            },
          ],
        },
        {
          title: 'Leer el resultado',
          blocks: [
            {
              type: 'p',
              text: 'Hay una tarjeta por transportista. La de menor precio lleva la etiqueta **Más barato**, y las demás dicen cuánto más cuestan.',
            },
            {
              type: 'list',
              items: [
                'El precio **ya incluye el combustible** y, en CTT, los recargos.',
                '**Sin IVA** o **Con IVA** (21 %) cambia todos los precios. Las tarifas son sin IVA.',
                '**Ver devolución** añade debajo de cada precio lo que cuesta devolver ese envío: un **30 % más**. Es solo la vuelta, sin contar el envío de ida.',
                'Se cobra por el **peso real** o por el **volumen**, lo que sea mayor. Por eso un producto ligero pero grande puede salir caro.',
                'Con **Ver detalle** se ven las medidas, el volumen, los kilos que se cobran y el tramo de la tarifa.',
                'El botón junto al precio copia el importe. **Copiar resumen** copia el producto, el destino y el precio de cada transportista en una línea.',
                '**No tiene tarifa** quiere decir que no tenemos precio de ese transportista para ese destino.',
                'En Francia, la tarifa de SALVAT llega hasta 3.000 kg. Por encima sale 0 €: **ese precio no vale**.',
              ],
            },
          ],
        },
        {
          title: 'Sacas y palés',
          blocks: [
            {
              type: 'p',
              text: 'Las planchas de 1,06 × 1,06 m se reparten solas en **sacas** o, si hay bastantes unidades, en **palés**, según su grosor. Cuando valen las dos formas, en CBL y SEUR salen las dos, y cuenta la más barata.',
            },
            { type: 'p', text: 'El resto de productos se calculan con todas las unidades juntas en un solo bulto, menos en CTT, que los reparte.' },
            {
              type: 'todo',
              confirm: true,
              text: 'Si CBL y SEUR cobran por el envío entero (así lo calcula la aplicación) o por cada bulto. Si es por bulto, los envíos de varias sacas saldrían con otro precio.',
            },
          ],
        },
        {
          title: 'CTT',
          blocks: [
            {
              type: 'list',
              items: [
                'Sale con sus dos servicios, **48 h** y **24 h**. Para marcar el más barato cuenta el de 48 h.',
                'Los **recargos** (bultos de más de 30 kg, bultos grandes o más de 5 bultos) salen desglosados y ya están sumados.',
                'Las unidades se juntan de la forma más compacta. Si así se pasan de medidas, se reparten en más bultos.',
                'La nota naranja **Bultos estimados** quiere decir que el recargo puede cambiar según cómo se empaquete de verdad.',
                'La nota **CTT puede no aceptar este envío** sale cuando se superan sus máximos de peso, medidas o número de bultos.',
                'Sale sin tarifa en Baleares, Canarias, Ceuta, Melilla, Andorra y las islas de Portugal, porque ahí no se envía con CTT.',
              ],
            },
            {
              type: 'todo',
              confirm: true,
              text: 'Con una factura real de CTT: cómo redondea los kilos por encima de 10 kg y si aplica el combustible también a los recargos. La aplicación cuenta los decimales y no lo aplica.',
            },
          ],
        },
        {
          title: 'Qué transportista elegir',
          blocks: [
            {
              type: 'p',
              text: 'La calculadora solo compara precios. No tiene en cuenta el plazo de entrega, si el producto es delicado ni qué transportista usa cada plataforma.',
            },
            {
              type: 'todo',
              confirm: true,
              text: 'Recomendación: en los pedidos de marketplaces, usar el transportista que indica la aplicación en **Listado Stock**, y dejar la calculadora para pedidos sueltos, presupuestos y dudas. En esos casos, el más barato, salvo que corra prisa.',
            },
            { type: 'todo', text: 'Casos en los que la empresa prefiere un transportista aunque no sea el más barato.' },
          ],
        },
      ],
    },
  ],
}
