'use server'

/**
 * El nombre de quien está de turno: se escribe al empezar y se pega a todo lo
 * que se carga después. Ver src/lib/quienCarga.ts.
 */

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { limpiarNombre, MAX_NOMBRE, olvidarQuienCarga, recordarQuienCarga } from '@/lib/quienCarga'
import { sesionActual } from '@/lib/sesion'

export interface EstadoNombre {
  error?: string
  /** Lo que escribió, para devolverlo puesto si estuvo mal. */
  escrito?: string
}

export async function guardarNombreDelTurno(
  _previo: EstadoNombre,
  datos: FormData,
): Promise<EstadoNombre> {
  const sesion = await sesionActual()
  if (!sesion) redirect('/ingresar')

  const escrito = String(datos.get('nombre') ?? '')
  const nombre = limpiarNombre(escrito)
  if (!nombre) {
    return {
      escrito,
      error: escrito.trim().length > MAX_NOMBRE
        ? `El nombre es muy largo: hasta ${MAX_NOMBRE} letras.`
        : 'Escribí tu nombre y apellido.',
    }
  }

  await recordarQuienCarga(nombre)
  revalidatePath('/turno')
  redirect('/turno')
}

/** «No soy yo»: el que sigue en el mismo celular escribe el suyo. */
export async function cambiarQuienCarga() {
  const sesion = await sesionActual()
  if (!sesion) redirect('/ingresar')

  await olvidarQuienCarga()
  revalidatePath('/turno')
  redirect('/turno')
}
