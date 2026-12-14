import type { CapturaPapel } from "./superficie";

/*
 * El paso de hoja, sin framework: saca la foto de la pantalla, la pone encima como papel,
 * aplica el cambio debajo y enrolla la hoja hasta dejar ver lo nuevo. Sirve para cambiar de
 * tema (o cualquier cambio de la página entera que se aplique en el acto).
 *
 * Si algo falla (sin WebGL, la foto no llega a tiempo, «reducir movimiento»), aplica el cambio
 * directo: la animación nunca bloquea la acción.
 */

export interface OpcionesPasoDeHoja {
  /** Lo que da vuelta: el contenedor de toda la página (por ejemplo, `[data-hoja]`). */
  hoja: () => HTMLElement | null;
  /** Las barras pegajosas (sticky) dentro de la hoja. Se fotografían aparte para que salgan en su lugar. */
  barra?: () => HTMLElement | readonly HTMLElement[] | null;
  /** Duración del giro, en ms. 760 es la del San Miguelino. */
  duracion?: number;
  /** Cuánto se espera la foto al hacer clic antes de cambiar sin animación, en ms. */
  esperaMaxima?: number;
  /** Cuánto vale una foto sacada antes (al pasar el mouse), en ms. */
  vigencia?: number;
}

type Motor = typeof import("./captura") & typeof import("./superficie");

export function crearPasoDeHoja(opciones: OpcionesPasoDeHoja) {
  const { hoja, barra = () => null, duracion = 760, esperaMaxima = 900, vigencia = 4000 } = opciones;
  let motor: Promise<Motor> | undefined;
  let foto: { firma: string; en: number; captura: Promise<CapturaPapel | null> } | null = null;
  let enCurso = false;
  let cuadro = 0;

  // El motor (html-to-image + WebGL) se carga recién cuando hace falta.
  const cargar = () =>
    (motor ??= Promise.all([import("./captura"), import("./superficie")]).then(([captura, superficie]) => ({ ...captura, ...superficie })));
  const quieto = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Una foto sirve mientras la pantalla sea la misma: misma dirección, scroll, tamaño y tema.
  const raiz = () => document.documentElement;
  const firma = () =>
    [location.href, scrollX, scrollY, innerWidth, innerHeight, raiz().className, raiz().dataset.tema, raiz().dataset.theme].join(":");

  /** Con la página quieta, baja el motor y prepara las fuentes (van dentro de cada foto). */
  function precalentar(): () => void {
    if (quieto()) return () => {};
    const correr = () => {
      const elemento = hoja();
      if (elemento) void cargar().then(({ prepararFuentes }) => document.fonts.ready.then(() => prepararFuentes(elemento)));
    };
    if (typeof requestIdleCallback === "function") {
      const id = requestIdleCallback(correr, { timeout: 3000 });
      return () => cancelIdleCallback(id);
    }
    const id = setTimeout(correr, 1500);
    return () => clearTimeout(id);
  }

  /** Saca la foto antes del clic: llamalo en pointerenter, pointerdown y focus del botón. */
  function preparar(): Promise<CapturaPapel | null> | null {
    if (enCurso || quieto()) return null;
    const actual = firma();
    if (foto && foto.firma === actual && performance.now() - foto.en < vigencia) return foto.captura;
    const elemento = hoja();
    if (!elemento) return null;
    const captura = cargar()
      .then(async ({ capturarPapel }) => {
        await document.fonts.ready;
        return capturarPapel(elemento, barra());
      })
      .catch(() => null);
    foto = { firma: actual, en: performance.now(), captura };
    return captura;
  }

  /**
   * Da vuelta la hoja. `adelante`: la hoja se levanta desde el borde derecho (por ejemplo, al
   * pasar a oscuro); si no, desde el izquierdo (al volver). `aplicar` hace el cambio en sí y se
   * llama una sola vez, con la foto ya tapando la pantalla.
   */
  async function pasar(adelante: boolean, aplicar: () => void): Promise<void> {
    if (enCurso) return;
    const sinTransiciones = () => {
      // Sin transiciones durante el cambio: lo que tiene transición de color quedaría a mitad.
      raiz().setAttribute("data-cambiando-tema", "");
      aplicar();
      void raiz().offsetHeight;
      requestAnimationFrame(() => raiz().removeAttribute("data-cambiando-tema"));
    };
    const pedido = preparar();
    if (!pedido) return sinTransiciones();
    enCurso = true;
    raiz().dataset.papelOcupado = "true";
    const libre = () => {
      enCurso = false;
      delete raiz().dataset.papelOcupado;
    };
    const captura = await Promise.race([pedido, new Promise<null>((r) => setTimeout(() => r(null), esperaMaxima))]);
    foto = null;
    let papel: ReturnType<Motor["crearSuperficie"]> = null;
    if (captura && hoja()) {
      try {
        papel = (await cargar()).crearSuperficie(captura, adelante);
      } catch {
        papel = null;
      }
    }
    if (!papel) {
      sinTransiciones();
      return libre();
    }
    const superficie = papel;
    await new Promise<void>((listo) => {
      // La foto ya tapa la página: el cambio va debajo y recién ahí la hoja empieza a girar.
      cuadro = requestAnimationFrame(() => {
        sinTransiciones();
        const inicio = performance.now();
        const animar = (ahora: number) => {
          const t = Math.min(1, (ahora - inicio) / duracion);
          superficie.dibujar(t * t * (3 - 2 * t));
          if (t < 1) cuadro = requestAnimationFrame(animar);
          else {
            superficie.destruir();
            libre();
            listo();
          }
        };
        cuadro = requestAnimationFrame(animar);
      });
    });
  }

  /** Para el giro (al desmontar el botón). */
  function cancelar() {
    cancelAnimationFrame(cuadro);
    document.querySelector(".papel-en-movimiento")?.remove();
    enCurso = false;
    delete raiz().dataset.papelOcupado;
  }

  return { precalentar, preparar, pasar, cancelar };
}
