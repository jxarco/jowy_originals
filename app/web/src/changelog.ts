// Novedades de cada versión, la más nueva primero. Es el único sitio donde se pone la versión de la app: la que sale en
// la barra superior es la primera con fecha.
// - Lo que se va haciendo se apunta en la primera versión, con la fecha del último cambio: cada día que se añade algo se
//   actualiza, y al publicar se queda la última. Una versión sin `date` no se enseña.
// - Solo lo que se nota al usar la app, en una frase para quien la usa. Nada de datos personales (el repo es público).

export type ChangeType = 'nuevo' | 'mejorado' | 'corregido'

export interface Change {
  type: ChangeType
  title: string
  text: string
  /** Pantalla de la que habla. */
  to?: string
  /** Sale en el aviso al estrenar la versión (máximo 3). */
  highlight?: boolean
}

export interface Release {
  /** Nombre visible: "Beta 1". No se repite ni se cambia una vez publicada. */
  version: string
  /** DD/MM/AAAA del último cambio. Sin fecha no se enseña. */
  date?: string
  intro?: string
  changes: Change[]
}

const CHANGELOG: Release[] = [
  // Cambios a partir de lo que ha dicho la empresa al ver la Beta 1 (29/12/2026)
  {
    version: 'Beta 2',
    date: '30/12/2026',
    changes: [
      {
        type: 'corregido',
        title: 'Albaranes: línea de transporte para mascotas',
        text: 'El transporte de los artículos PT- va ahora en P03, Transporte Pets. Antes se sumaba al de Bathby. Las líneas se cambian en Datos, en Perfil de empresa.',
        to: '/datos',
      },
      {
        type: 'nuevo',
        title: 'Datos: eliminar versiones',
        text: 'En el historial de Datos se puede borrar una versión para siempre. Para confirmar hay que escribir su código.',
        to: '/datos',
      },
      {
        type: 'mejorado',
        title: 'Datos: confirmar antes de volver a una versión',
        text: 'En el historial de Datos, Volver a esta pregunta antes de cambiar los datos de todos.',
        to: '/datos',
      },
      {
        type: 'mejorado',
        title: 'Mensajes y facturas de la web, más ágiles',
        text: 'Al escribir el número de factura, Enter abre el resumen (antes se cerraba solo); con tabulador y Enter se factura. Las flechas cambian de pedido. Los botones vuelven a estar juntos y cada uno enseña su tecla.',
        to: '/web/seguimiento',
        highlight: true,
      },
      {
        type: 'nuevo',
        title: 'Calculadora: IVA y devoluciones',
        text: 'Elige si ves los precios con IVA o sin él. Con Ver devolución sale también lo que cuesta devolver ese envío, un 30 % más.',
        to: '/otros/transporte',
        highlight: true,
      },
      {
        type: 'mejorado',
        title: 'Historial: varios lotes a la vez',
        text: 'Marca los lotes que quieras, o todos, para deshacerlos o eliminarlos de una vez. Antes de hacerlo se ve la lista completa.',
        to: '/historial',
        highlight: true,
      },
    ],
  },
  {
    version: 'Beta 1',
    date: '28/12/2026',
    intro:
      'Primera versión de la aplicación nueva. La anterior sigue funcionando igual, y esto es lo principal que cambia. Es una beta: si algo no cuadra, avisa.',
    changes: [
      {
        type: 'nuevo',
        title: 'Todos los archivos del día, de una vez',
        text: 'Suelta en Inicio los pedidos, los listados de envíos y las etiquetas: cada archivo va solo a su herramienta. Si no se sabe a cuál, te lo pregunta.',
        to: '/',
        highlight: true,
      },
      {
        type: 'nuevo',
        title: 'CTT en la calculadora de transporte',
        text: 'Junto a CBL y SEUR, con los servicios de 48 h y 24 h.',
        to: '/otros/transporte',
        highlight: true,
      },
      {
        type: 'nuevo',
        title: 'Productos',
        text: 'El catálogo completo, con una ficha por producto: medidas, coste de transporte y ventas.',
        to: '/productos',
      },
      {
        type: 'nuevo',
        title: 'Dashboard e Historial',
        text: 'Las ventas se apuntan solas al cargar los pedidos, sin datos de clientes. En Historial se puede deshacer una carga hecha por error.',
        to: '/dashboard',
      },
      {
        type: 'nuevo',
        title: 'Productos y tarifas, desde la aplicación',
        text: 'En Datos se cambian los productos, los SKUs, los mensajes y las tarifas, con copia de cada versión.',
        to: '/datos',
      },
      {
        type: 'mejorado',
        title: 'Varios listados en Gestión de pedidos',
        text: 'Se marcan y desmarcan como en las demás herramientas, y avisa de los archivos y los pedidos repetidos.',
        to: '/web/seguimiento',
        highlight: true,
      },
      {
        type: 'mejorado',
        title: 'Avisos al cargar archivos',
        text: 'Si un archivo es de otra plataforma o ya estaba cargado, te lo dice antes de usarlo.',
      },
      {
        type: 'mejorado',
        title: 'Albaranes: aviso si faltan datos',
        text: 'Si un país con ventas no tiene código de cliente, código de agente o % de transporte, lo dice y no deja sacar el albarán hasta que se rellene.',
        to: '/datos/perfil',
      },
      {
        type: 'mejorado',
        title: 'Etiquetas: email por defecto',
        text: 'Si un pedido no trae email, se pone el de la empresa, ahora también en Shein y Decathlon. En Datos se cambia el email y se elige en qué plataformas se pone solo; en las demás, se pregunta al exportar.',
        to: '/datos/perfil',
      },
      {
        type: 'mejorado',
        title: 'Packer SEUR',
        text: 'Usa los pedidos que ya has cargado en cada plataforma: no hace falta volver a soltarlos.',
        to: '/otros/packer-seur',
      },
      {
        type: 'mejorado',
        title: 'Manual',
        text: 'Puesto al día. El botón de ayuda, junto al título, abre la guía de esa herramienta.',
        to: '/manual',
      },
      {
        type: 'corregido',
        title: 'Calculadora: SEUR por encima de 30 kg',
        text: 'No usaba los precios de 40 y 60 kg de la tarifa de 2026, y SEUR casi siempre parecía más barato de lo que es. Ahora sale el precio de la tarifa.',
        to: '/otros/transporte',
      },
      {
        type: 'corregido',
        title: 'Pedidos de la web: CBL o SEUR, con las reglas de las plataformas',
        text: 'La web usaba una versión antigua de las reglas, y el mismo producto podía salir por un transportista u otro según dónde se vendiera. Ahora son las mismas para todo y se cambian en Datos.',
        to: '/datos/perfil',
      },
      {
        type: 'corregido',
        title: 'Mirakl: pedidos con varias líneas en IVA y albaranes',
        text: 'En Carrefour, Leroy Merlin, Sprinter, Planeta Huerto, Worten y MediaMarkt, el total del pedido se contaba una vez por cada línea. Ahora se cuenta una sola vez.',
      },
      {
        type: 'corregido',
        title: 'Mirakl: packs en IVA y albaranes',
        text: 'En esas mismas plataformas, un pack de varias unidades se declaraba por menos de lo que había pagado el cliente. Ahora sale el importe completo.',
      },
      {
        type: 'corregido',
        title: 'Shein y Miravia: unidades a precios distintos',
        text: 'Si un pedido traía varias unidades del mismo SKU a precios distintos, todas se contaban al precio de la primera en el IVA y los albaranes. Ahora se suma el precio de cada una.',
      },
      {
        type: 'corregido',
        title: 'Temu: importes de IVA y albaranes',
        text: 'Salían más altos de lo real, porque el precio ya era el total sin IVA y se volvía a calcular. También está corregido en la aplicación anterior.',
        to: '/plataformas/temu',
      },
      {
        type: 'corregido',
        title: 'Listados de envíos con filas sin referencia',
        text: 'Una fila sin referencia daba error al cargar el listado. Ahora esos envíos van a la pestaña Otros.',
        to: '/web/seguimiento',
      },
    ],
  },
]

/** Versiones que se enseñan, la más nueva primero. */
export const RELEASES = CHANGELOG.filter((r) => r.date)
export const CURRENT_RELEASE = RELEASES[0]!
