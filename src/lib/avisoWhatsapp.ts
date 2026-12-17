/**
 * El aviso por WhatsApp de un pedido de recambio.
 *
 * El circuito real pasa por WhatsApp: la coordinadora mira el grupo de los
 * vigiladores, pregunta dos veces por día si alguien necesita recambio y lo
 * reenvía al grupo de los choferes. Pidió que el pedido cargado en la app le
 * llegue a ella por WhatsApp, para no tener que preguntar.
 *
 * Va como un enlace wa.me y no como un mensaje que manda el servidor: sale del
 * WhatsApp del celular del punto, con el texto ya escrito, y el vigilador sólo
 * toca enviar. Mandarlo desde el servidor pide la API de WhatsApp Business —un
 * número propio, la cuenta de la Municipalidad verificada ante Meta, plantillas
 * aprobadas y un costo por mensaje— para ahorrar un toque. Si un día hace
 * falta, se cambia esto y la pantalla queda igual.
 *
 * A quién le llega lo fija el servidor (AVISO_RECAMBIO_WHATSAPP) y no el
 * celular: el vigilador no elige el contacto ni lo puede escribir mal. Sin la
 * variable no hay enlace, y el pedido se guarda igual: el aviso es un agregado,
 * no una condición para pedir.
 */
import 'server-only'

/**
 * El número para wa.me: sólo dígitos, con el código de país y sin el 0 ni el
 * 15. Se acepta como lo escribiría cualquiera —«381 555-1234», «+54 9 381
 * 5551234»— porque lo va a escribir a mano alguien en el .env del servidor.
 *
 * Un celular argentino para WhatsApp es 54 9 + característica sin 0 + número
 * sin 15: trece dígitos. Con diez se asume Argentina y se completa.
 */
export function numeroParaWhatsapp(texto: string | undefined): string | null {
  let digitos = (texto ?? '').replace(/\D/g, '')
  if (!digitos) return null
  if (digitos.length === 11 && digitos.startsWith('0')) digitos = digitos.slice(1)
  if (digitos.length === 10) digitos = `549${digitos}`
  else if (digitos.length === 12 && digitos.startsWith('54')) digitos = `549${digitos.slice(2)}`
  return /^\d{11,15}$/.test(digitos) ? digitos : null
}

/** El número configurado, o null si falta o está mal escrito. */
function destinatario(): string | null {
  return numeroParaWhatsapp(process.env.AVISO_RECAMBIO_WHATSAPP)
}

export interface DatosDelAviso {
  /** "Punto Verde Plaza Urquiza". */
  punto: string
  /** "Cartón", o null si el contenedor no tiene material asignado. */
  material: string | null
  urgente: boolean
  observaciones?: string | null
  /** Quién lo pidió: el nombre que escribió el vigilador al empezar el turno. */
  quien?: string | null
}

/**
 * El texto, corto y con lo que hace falta para reenviarlo tal cual al grupo
 * de los choferes: qué punto, qué contenedor y si es urgente arriba de todo.
 */
export function textoDelAviso(d: DatosDelAviso): string {
  // Un emoji por renglón para encontrar el dato de un vistazo entre los demás
  // mensajes del grupo, y el título entre asteriscos, que WhatsApp muestra en
  // negrita. Urgente va primero y en rojo: es lo que decide el orden del día.
  const lineas = [
    d.urgente ? '🔴 *URGENTE · Pedido de recambio* ♻️' : '♻️ *Pedido de recambio*',
    `📍 Punto: ${d.punto}`,
    `🗑️ Contenedor: ${d.material ?? 'sin material asignado'}`,
  ]
  const nota = d.observaciones?.trim()
  if (nota) lineas.push(`📝 Nota: ${nota}`)
  const quien = d.quien?.trim()
  if (quien) lineas.push(`👤 Lo pidió: ${quien}`)
  return lineas.join('\n')
}

/** El enlace que abre el chat con la coordinadora y el mensaje escrito, o null. */
export function enlaceDelAviso(d: DatosDelAviso): string | null {
  const numero = destinatario()
  if (!numero) return null
  return `https://wa.me/${numero}?text=${encodeURIComponent(textoDelAviso(d))}`
}

/** Si hay a quién avisarle: para que los textos de la pantalla no prometan un aviso que no existe. */
export function hayAvisoPorWhatsapp(): boolean {
  return destinatario() !== null
}
