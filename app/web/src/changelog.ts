// Novedades de cada versión, la más nueva primero. Es el único sitio donde se pone la versión de la app: la que sale en
// el menú es la primera con fecha.
// - Lo que se va haciendo se apunta en una versión sin `date` ("en preparación"), que no se enseña. Al publicar se le
//   pone la fecha: eso cambia la versión y saca el aviso de novedades.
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
  /** DD/MM/AAAA en que se publicó. Sin fecha = en preparación. */
  date?: string
  intro?: string
  changes: Change[]
}

const CHANGELOG: Release[] = [
  {
    version: 'Beta 1',
    date: '24/12/2026',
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
        text: 'En Ajustes → Datos se cambian los productos, los SKUs, los mensajes y las tarifas, con copia de cada versión.',
        to: '/ajustes/datos',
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
    ],
  },
]

/** Versiones publicadas, la más nueva primero. */
export const RELEASES = CHANGELOG.filter((r) => r.date)
export const CURRENT_RELEASE = RELEASES[0]!
