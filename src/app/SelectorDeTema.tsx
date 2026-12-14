'use client'
/**
 * El botón del sol y la luna: pasa de un tema al otro y se acuerda en este
 * navegador. Muestra el tema al que se va, no el que está: con la pantalla
 * oscura, el sol.
 */
import { useEffect, useMemo, useState } from 'react'
import { crearPasoDeHoja } from '@/lib/papel/paso-de-hoja'
import { CLAVE_DEL_TEMA, type Tema } from './tema'

/** El marco de la página, con la barra de arriba adentro: es lo que se da vuelta. */
const hoja = () => document.querySelector<HTMLElement>('[data-hoja]')

/**
 * Lo que se queda quieto al bajar la página (data-pegada): en el panel, la
 * barra de arriba y el menú del costado. En la foto volverían a su lugar en la
 * página y saltarían al empezar el giro, así que se fotografían aparte. La
 * barra del celular no se pega: sale en la foto como el resto.
 */
function barra() {
  return [...document.querySelectorAll<HTMLElement>('[data-hoja] [data-pegada]')]
    .filter((elemento) => getComputedStyle(elemento).position === 'sticky')
}

function temaEnPantalla(): Tema {
  const elegido = document.documentElement.dataset.tema
  if (elegido === 'claro' || elegido === 'oscuro') return elegido
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro'
}

export default function SelectorDeTema({ className }: { className?: string }) {
  // Hasta montar no se sabe cuál está: el servidor no ve ni el navegador ni
  // el dispositivo. Mientras tanto el botón se dibuja igual, sin ícono.
  const [tema, setTema] = useState<Tema | null>(null)
  // El paso de hoja: la pantalla se enrolla como un papel y deja ver el tema
  // nuevo debajo. Sin WebGL, con «reducir movimiento» o si la foto tarda, el
  // tema cambia directo.
  const paso = useMemo(() => crearPasoDeHoja({ hoja, barra }), [])

  useEffect(() => {
    const cancelarPrecalentado = paso.precalentar()
    return () => {
      cancelarPrecalentado()
      paso.cancelar()
    }
  }, [paso])

  useEffect(() => {
    setTema(temaEnPantalla())
    // Si nadie eligió y el dispositivo cambia solo (de día a de noche), el
    // botón tiene que seguirlo.
    const oscuro = window.matchMedia('(prefers-color-scheme: dark)')
    const alCambiar = () => setTema(temaEnPantalla())
    oscuro.addEventListener('change', alCambiar)
    return () => oscuro.removeEventListener('change', alCambiar)
  }, [])

  function cambiar() {
    const nuevo: Tema = temaEnPantalla() === 'oscuro' ? 'claro' : 'oscuro'
    // A oscuro la hoja avanza (se levanta desde la derecha); a claro, vuelve.
    void paso.pasar(nuevo === 'oscuro', () => {
      document.documentElement.dataset.tema = nuevo
      try { localStorage.setItem(CLAVE_DEL_TEMA, nuevo) } catch { /* modo privado: dura lo que la pestaña */ }
      setTema(nuevo)
    })
  }

  const rotulo = tema === 'oscuro' ? 'Pasar a tema claro' : 'Pasar a tema oscuro'
  // La foto se saca antes del clic, mientras el dedo o el mouse se acercan.
  const preparar = () => void paso.preparar()

  return (
    <button type="button" className={className} onClick={cambiar} aria-label={rotulo} title={rotulo} data-recorrido="tema"
      onPointerEnter={preparar} onPointerDown={preparar} onFocus={preparar}>
      <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {tema === 'oscuro' ? (
          <>
            <circle cx="12" cy="12" r="4.2" />
            <path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" />
          </>
        ) : tema === 'claro' ? (
          <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
        ) : null}
      </svg>
    </button>
  )
}
