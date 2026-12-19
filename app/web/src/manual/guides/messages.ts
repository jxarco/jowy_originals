import { Copy, Pencil, Plus } from 'lucide-react'
import type { Guide } from '../types'

// Respuestas rápidas (antes Mensajes AC): no tenía guía en la app actual.

export const messagesGuide: Guide = {
  id: 'respuestas',
  label: 'Respuestas rápidas',
  title: 'Mensajes de atención al cliente',
  paths: ['/otros/respuestas'],
  // Enlace de antes
  aliases: { mensajes: 0 },
  chapters: [
    {
      title: 'Buscar y copiar una respuesta',
      intro: [
        {
          type: 'p',
          text: 'En **Respuestas rápidas** están las respuestas tipo para atención al cliente (retrasos, reseñas, newsletter, piezas que faltan…). Sirven para no escribir cada vez lo mismo: se elige una, se copia y se pega en el chat del cliente o de la plataforma.',
        },
        {
          type: 'list',
          items: [
            'A la izquierda está la lista. Escribe en el buscador una palabra del título o del texto, o pulsa un tipo (**Información**, **Sin stock**…) para ver solo esos.',
            'Al pulsar un mensaje, a la derecha sale entero, tal cual se pegará.',
            '**Copiar** lo deja en el portapapeles. También con **doble clic** en la lista, o con **Intro** después de moverte con las flechas ↑ ↓.',
          ],
        },
        { type: 'p', text: 'Antes de enviarlo, revisa si hay que cambiar algo a mano (una fecha, un nombre de producto).' },
      ],
    },
    {
      title: 'Añadir o cambiar mensajes',
      intro: [
        { type: 'action', icon: Copy, title: 'Copiar', blocks: [{ type: 'p', text: 'Copia el texto del mensaje elegido.' }] },
        {
          type: 'action',
          icon: Pencil,
          title: 'Editar',
          blocks: [{ type: 'p', text: 'Cambia el título, el tipo, el texto o la imagen del mensaje elegido.' }],
        },
        { type: 'action', icon: Plus, title: 'Nueva respuesta', blocks: [{ type: 'p', text: 'Añade una respuesta nueva.' }] },
        {
          type: 'p',
          text: 'Los cambios no se guardan solos: quedan en **Cambios sin guardar** (arriba a la derecha) hasta que los guardes, igual que el resto de datos de la empresa. Mientras, el mensaje sale marcado como **sin guardar**. Cómo se guardan, en la guía **Datos**.',
        },
      ],
    },
  ],
}
