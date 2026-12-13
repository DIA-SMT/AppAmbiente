'use client'

/**
 * Lo primero del turno: quién va a cargar. Sin esto no aparecen los botones de
 * carga, porque todo lo que se registra lleva este nombre.
 */

import { useActionState } from 'react'
import { guardarNombreDelTurno, type EstadoNombre } from './acciones'

export default function NombreDelTurno() {
  const [estado, accion, pendiente] = useActionState<EstadoNombre, FormData>(
    guardarNombreDelTurno,
    {},
  )

  return (
    <form action={accion} className="tarjeta pila" data-recorrido="quien">
      <div className="campo">
        <label htmlFor="nombre-turno">¿Quién está cargando?</label>
        <input
          id="nombre-turno"
          name="nombre"
          className="control"
          autoComplete="name"
          autoCapitalize="words"
          enterKeyHint="done"
          maxLength={80}
          placeholder="Tu nombre y apellido"
          defaultValue={estado.escrito ?? ''}
          aria-invalid={estado.error ? true : undefined}
          required
          autoFocus
        />
        {estado.error
          ? <span className="error">{estado.error}</span>
          : (
            <span className="ayuda">
              Se guarda con todo lo que cargues en este turno. En el próximo turno se vuelve a
              pedir.
            </span>
          )}
      </div>
      <button type="submit" className="boton grande ancho-total" disabled={pendiente}>
        {pendiente ? 'Guardando…' : 'Empezar el turno'}
      </button>
    </form>
  )
}
