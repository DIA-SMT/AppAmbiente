'use client'

/**
 * Las piezas de cliente del turno. Van juntas en un módulo porque las dos
 * leen lo mismo —lo que quedó guardado en este celular— y así la suscripción a
 * la cola se arma una sola vez por pantalla.
 */

import { useEffect, useState } from 'react'
import {
  activarSincronizacion, alCambiar, listar, sincronizar,
  type EnvioPendiente,
} from '@/lib/cola'
import { hora } from '@/lib/formato'

function useCola() {
  const [envios, setEnvios] = useState<EnvioPendiente[]>([])

  useEffect(() => {
    const releer = () => { void listar().then(setEnvios) }
    const baja = alCambiar(releer)
    const parar = activarSincronizacion()
    releer()
    return () => { baja(); parar() }
  }, [])

  return envios
}

// ── Pendientes de subir ─────────────────────────────────────────────────

export function AvisoPendientes() {
  const envios = useCola()
  const [subiendo, setSubiendo] = useState(false)

  if (envios.length === 0) return null

  async function reintentar() {
    setSubiendo(true)
    try { await sincronizar() } finally { setSubiendo(false) }
  }

  return (
    <div className="aviso atencion fila-entre" data-recorrido="pendientes">
      <span className="crecer">
        {envios.length === 1
          ? 'Hay 1 movimiento guardado en el celular, sin subir.'
          : `Hay ${envios.length} movimientos guardados en el celular, sin subir.`}
      </span>
      <button type="button" className="boton secundario chico" onClick={reintentar} disabled={subiendo}>
        {subiendo ? 'Subiendo…' : 'Subir ahora'}
      </button>
    </div>
  )
}

/** El bloque que va arriba del listado del turno. */
export function ListaPendientes() {
  const envios = useCola()

  if (envios.length === 0) return null

  return (
    <section className="pila-chica" data-recorrido="pendientes">
      <h3>Sin subir</h3>
      <ul className="lista">
        {envios.map((e) => (
          <li key={e.client_uuid} className="pila-chica">
            <div className="fila">
              <span className="chip pendiente">Sin subir</span>
              <span className="mono menor gris">{hora(e.movimiento.ocurrido_en)}</span>
            </div>
            <div className="fuerte">{e.resumen}</div>
            {e.error && <div className="menor gris">{e.error}</div>}
          </li>
        ))}
      </ul>
      <p className="menor gris" style={{ margin: 0 }}>
        Se suben solos cuando vuelva la señal.
      </p>
    </section>
  )
}
