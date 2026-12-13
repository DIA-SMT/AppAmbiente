/**
 * Quién está cargando en este celular.
 *
 * Se entra con el PIN del punto, así que la sesión dice dónde se carga pero no
 * quién. El vigilador escribe su nombre al empezar el turno y queda en una
 * cookie aparte, que la app pega a todo lo que se registra: ingresos, salidas,
 * salidas de contenedores, conteos, volteos y pedidos de recambio.
 *
 * Escrito a mano y no elegido de una lista: son unos 67 vigiladores que rotan
 * sin asignación fija, y una lista nunca está al día (ver la 0020).
 *
 * La cookie dura un turno largo y no más. El celular del punto lo comparten
 * varios: si durara lo que dura la sesión, el de la mañana siguiente cargaría a
 * nombre del de ayer sin darse cuenta.
 */
import 'server-only'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

const COOKIE = 'ambiente_quien'

/** Un turno largo: el que empieza mañana vuelve a escribir el suyo. */
const DURACION_SEGUNDOS = 14 * 3600

export const MAX_NOMBRE = 80

/** Lo que se acepta como nombre: recortado, sin espacios dobles, de 2 a 80. */
export function limpiarNombre(texto: unknown): string | null {
  if (typeof texto !== 'string') return null
  const limpio = texto.trim().replace(/\s+/g, ' ')
  if (limpio.length < 2 || limpio.length > MAX_NOMBRE) return null
  return limpio
}

export async function quienCarga(): Promise<string | null> {
  const almacen = await cookies()
  return limpiarNombre(decodeURIComponent(almacen.get(COOKIE)?.value ?? ''))
}

/**
 * Para las pantallas de carga: sin nombre no se entra, se vuelve al turno a
 * escribirlo. Es lo que lo hace obligatorio aunque alguien llegue por un
 * enlace guardado o con el botón de atrás.
 */
export async function exigirQuienCarga(): Promise<string> {
  const nombre = await quienCarga()
  if (!nombre) redirect('/turno')
  return nombre
}

export async function recordarQuienCarga(nombre: string) {
  const almacen = await cookies()
  almacen.set(COOKIE, encodeURIComponent(nombre), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: DURACION_SEGUNDOS,
  })
}

export async function olvidarQuienCarga() {
  const almacen = await cookies()
  almacen.delete(COOKIE)
}

export const FALTA_NOMBRE =
  'Falta tu nombre. Volvé a la pantalla del turno y escribilo: se guarda con todo lo que cargues.'
