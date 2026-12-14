import Link from 'next/link'
import { Marca } from '@/app/_ui/Marca'
import { redirect } from 'next/navigation'
import BurbujaMigue from '@/app/_migue/BurbujaMigue'
import { apagadoDelPanel, EJEMPLOS_DEL_PANEL, PRIVACIDAD_DEL_PANEL } from '@/app/_migue/textos'
import { salir } from '@/app/ingresar/acciones'
import RecorridoGuiado from '@/app/RecorridoGuiado'
import SelectorDeTema from '@/app/SelectorDeTema'
import { migueSeMuestra } from '@/lib/migue/pantallas'
import { ErrorSinPermiso, exigirAdmin, pendientesDeCuenta, type Sesion } from '@/lib/sesion'
import PanelCuerpo from './PanelCuerpo'
import { PortonDeCuenta } from './cuenta/Cuenta'
import propios from './cuenta/cuenta.module.css'
import estilos from './PanelLayout.module.css'

export const dynamic = 'force-dynamic'

export default async function LayoutPanel({ children }: { children: React.ReactNode }) {
  let sesion: Sesion | null = null
  let destino = '/ingresar'

  try {
    sesion = await exigirAdmin()
  } catch (error) {
    // El vigilador tiene sesión válida, solo que este panel no es para él.
    destino = error instanceof ErrorSinPermiso ? '/turno' : '/ingresar'
  }
  if (!sesion) redirect(destino)

  /*
   * Lo que sigue es sólo para AVISAR que falta algo: el puntito al lado del
   * nombre y el cartel mientras el navegador cambia de pantalla.
   *
   * El portón de verdad no está acá. Está en exigirPanel(), que cada pantalla
   * del panel llama antes de consultar una sola fila (src/lib/sesion.ts): un
   * layout no sabe en qué ruta está, así que lo único que puede hacer desde acá
   * es dibujar o no dibujar, y para entonces la página ajena ya se armó entera
   * en el servidor y viaja en la respuesta. Se veía con curl, con «ver código
   * fuente» y con el JavaScript apagado.
   *
   * Falla abierto a propósito, igual que exigirPanel. Si esta consulta revienta
   * —la base todavía sin la actualización del correo y la contraseña propia,
   * que es el orden normal, porque esa migración se aplica después de subir el
   * código—, el panel sigue andando como antes. Un portón roto que deja pasar
   * es una molestia de un rato; uno roto que no deja pasar es la coordinación
   * entera afuera del sistema, y con una sola cuenta no hay quien lo destrabe
   * desde adentro.
   */
  const [pendientes, conMigue] = await Promise.all([
    pendientesDeCuenta(sesion).catch(() => ({
      correo: false,
      credencial: false,
    })),
    // Si la base tiene la 0025, y nada más: Migue apagado —sin clave, en el
    // tope— sigue en la barra, porque lo que recuerda se tiene que poder ver y
    // olvidar también el día que no contesta. No falla nunca: sin base, false.
    migueSeMuestra(sesion),
  ])
  const falta = pendientes.correo || pendientes.credencial

  return (
    <div className={estilos.marco} data-hoja>
      <header className={estilos.encabezado} data-pegada>
        <Link href="/tablero" className={estilos.marca} aria-label="Residuos SMT — ir al tablero">
          <Marca prioridad bajada="Panel de coordinación" />
        </Link>

        <div className={estilos.usuario}>
          <Link
            href="/cuenta"
            className={propios.enlaceCuenta}
            data-recorrido="cuenta"
            title={falta ? 'Mi cuenta — te falta completarla' : 'Mi cuenta'}
          >
            <svg
              className={propios.iconoCuenta}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
            <span className={estilos.avatar} aria-hidden="true">
              {sesion.nombre.trim().charAt(0).toUpperCase()}
            </span>
            <span className={estilos.nombre}>
              <strong>{sesion.nombre}</strong>
              <small>Coordinación</small>
            </span>
            <span className="sr-solo">
              Mi cuenta{falta ? ' — te falta completarla' : ''}
            </span>
            {falta && <span className={propios.puntoFalta} aria-hidden="true" />}
          </Link>

          <RecorridoGuiado rol="admin" autoIniciar={!falta} className={estilos.tema} />
          <SelectorDeTema className={estilos.tema} />
          <form action={salir} data-recorrido="salir">
            <button type="submit" className={estilos.salir} title="Salir">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                   strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="m16 17 5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
              <span>Salir</span>
            </button>
          </form>
        </div>
      </header>
      <div className={estilos.regla} />

      <PanelCuerpo migue={conMigue}>
        <PortonDeCuenta falta={falta}>{children}</PortonDeCuenta>
      </PanelCuerpo>

      {/* Con la cuenta a medio completar, no: la ruta que contesta pide la
          cuenta completa, como exigirPanel, y la burbuja abriría un error. */}
      {conMigue && !falta && (
        <BurbujaMigue
          pantalla="/migue"
          rol="admin"
          dueno={sesion.perfilId}
          privacidad={PRIVACIDAD_DEL_PANEL}
          apagado={apagadoDelPanel()}
          ejemplos={EJEMPLOS_DEL_PANEL}
        />
      )}
    </div>
  )
}
