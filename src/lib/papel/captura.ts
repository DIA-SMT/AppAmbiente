import { getFontEmbedCSS, toCanvas } from "html-to-image";
import type { CapturaPapel } from "./superficie";

/*
 * La foto de la pantalla para el paso de hoja (skill paso-de-hoja). Nació en El San Miguelino
 * y se pulió en el tablero de Capital Humano. Todo pasa en el navegador: la imagen no sale de la computadora ni se guarda.
 */

let fuentes: Promise<string> | undefined;

// Si una imagen no se puede leer a tiempo, un píxel transparente deja seguir la captura.
const IMAGEN_FALLBACK = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1" viewBox="0 0 1 1"><rect width="1" height="1" fill="transparent"/></svg>',
)}`;

/**
 * Las fuentes van adentro de cada foto (se bajan una sola vez). El botón las pide apenas la
 * página queda quieta, así el primer clic solo tiene que sacar la foto.
 */
export function prepararFuentes(hoja: HTMLElement): Promise<string> {
  // Sin preferredFontFormat: las fuentes variables declaran format("woff2-variations") y con
  // esa opción quedaban afuera, así que la foto salía con otra letra y los textos se corrían.
  // Solo el subconjunto latino básico (U+0-FF, que tiene á, é, ñ, ü, ¿): las fuentes viajan
  // dentro de cada foto y latin-ext duplicaba el peso sin aportar una letra del castellano.
  fuentes ??= getFontEmbedCSS(hoja)
    .then((css) =>
      css
        .split(/(?=@font-face)/)
        .filter((cara) => !cara.includes("unicode-range") || /unicode-range:[^;]*U\+0-FF/.test(cara))
        .join(""),
    )
    .catch(() => {
      fuentes = undefined;
      return "";
    });
  return fuentes;
}

/** Lo de adentro de un SVG que toma color o letra de una clase. */
const PROPIEDADES_SVG = ["fill", "fill-opacity", "stroke", "stroke-opacity", "opacity", "font-family", "font-size", "font-weight", "letter-spacing"];

/**
 * html-to-image copia el estilo de cada nodo, salvo dentro de un SVG: un texto de gráfico que
 * toma color y tamaño de una clase saldría negro y con otra letra. Mientras dura la foto, esos
 * nodos llevan el estilo escrito (el mismo que ya tienen, así que en pantalla no cambia nada).
 */
function fijarEstiloSvg(raiz: Element): () => void {
  const previos = [...raiz.querySelectorAll<SVGElement>("svg [class]")].map((nodo) => {
    const antes = nodo.getAttribute("style");
    const calculado = getComputedStyle(nodo);
    for (const p of PROPIEDADES_SVG) nodo.style.setProperty(p, calculado.getPropertyValue(p));
    return [nodo, antes] as const;
  });
  return () => {
    for (const [nodo, antes] of previos) {
      if (antes === null) nodo.removeAttribute("style");
      else nodo.setAttribute("style", antes);
    }
  };
}

/** El filtro común: sin <noscript> (la foto se dibuja sin scripts y mostraría su texto) ni lo que flota. */
function filtro(hoja: Element, arriba: number, alto: number, vaciar?: ReadonlySet<Element>) {
  return (nodo: Node) => {
    if (nodo instanceof HTMLIFrameElement || nodo.nodeName === "NOSCRIPT") return false;
    const padre = nodo.parentElement;
    // Las barras se fotografían aparte: en la hoja queda su caja vacía, para que nada se corra.
    if (vaciar && padre && vaciar.has(padre)) return false;
    // Lo caro es copiar el estilo de cada nodo. Si una caja queda entera fuera de la pantalla,
    // se copia la caja (con su tamaño, así no se corre nada) pero no lo que tiene adentro.
    if (padre && padre !== hoja) {
      const caja = padre.getBoundingClientRect();
      if (caja.bottom < arriba || caja.top > arriba + alto) return false;
    }
    return !(nodo instanceof HTMLElement && getComputedStyle(nodo).position === "fixed");
  };
}

/**
 * Fotografía lo que se ve de la hoja, con las barras pegajosas incluidas: la página se copia
 * entera (con las barras vacías, porque al bajar quedarían en otro lugar) y cada barra se
 * fotografía aparte y se pega donde está en pantalla. Migue y el menú del celular no salen en la foto.
 *
 * Residuos SMT: son la barra de arriba y, en el panel, el menú del costado, que también se queda
 * quieto al bajar. Con una sola barra, el menú volvía a su lugar en la foto y saltaba al empezar
 * el giro. Se pegan de la de más abajo (z-index) a la de más arriba.
 */
export async function capturarPapel(hoja: HTMLElement, barra: HTMLElement | readonly HTMLElement[] | null): Promise<CapturaPapel> {
  const capa = (elemento: HTMLElement) => Number.parseInt(getComputedStyle(elemento).zIndex, 10) || 0;
  const barras = (barra ? (Array.isArray(barra) ? [...barra] : [barra as HTMLElement]) : [])
    .filter((elemento) => hoja.contains(elemento))
    .sort((a, b) => capa(a) - capa(b));
  const rect = hoja.getBoundingClientRect();
  const arriba = Math.max(0, rect.top);
  const alto = Math.min(window.innerHeight, rect.bottom) - arriba;
  if (rect.width < 1 || alto < 1) throw new Error("Hoja fuera de pantalla");
  // Este CSS va solo dentro de la foto. En la copia, un texto con `truncate` mide una fracción de
  // píxel más que su caja y se cortaba («Prue…»): un centésimo de em menos lo deja entrar.
  //
  // Residuos SMT: html-to-image copia el margen automático del último hijo de `.fila-entre`
  // (globals.css) como píxeles fijos. Con la fracción de más del texto, la fila ya no entraba y
  // el botón bajaba de renglón dentro de la foto («Ver lo de hoy» en /turno): la pantalla
  // saltaba al empezar el giro. Dentro de la foto vuelve a ser automático.
  // Las tablas: `.desplazable` se desplaza solo de costado. Si en la copia las filas miden una
  // fracción de píxel más que la caja (que va con su alto fijo), aparece una barra vertical que en
  // pantalla no existe y se come la última columna.
  const fontEmbedCSS = `${await prepararFuentes(hoja)}
.truncate { letter-spacing: -0.012em !important; }
.fila-entre > :last-child:not(:first-child) { margin-left: auto !important; }
.desplazable { overflow-y: hidden !important; }`;
  // Con la pantalla a una escala fraccionaria (125 %, 150 %, los celulares de 2,625), Chrome dibuja
  // los bordes de 1 px con un número entero de píxeles del dispositivo: a 125 %, 0,8 px. La copia se
  // arma a escala 1 y ahí ese 0,8 vuelve a ser 1 px: cada fila con borde crecía 0,2 px y, al pie de
  // una tabla larga, la foto quedaba unos píxeles más abajo que la pantalla (el «saltito» al
  // empezar el giro). Armada con `zoom` a la escala de la pantalla, los bordes caen igual que en
  // ella. Con escala entera (1, 2, 3) no pasa, y se sigue con pixelRatio como siempre.
  const dpr = window.devicePixelRatio || 1;
  const zoom = Math.abs(dpr - Math.round(dpr)) > 0.01 ? dpr : 1;
  const pixelRatio = zoom === 1 ? Math.min(dpr, 1.5) : 1;
  const restaurar = fijarEstiloSvg(hoja);
  try {
    const imagen = await toCanvas(hoja, {
      width: rect.width * zoom,
      height: alto * zoom,
      pixelRatio,
      fontEmbedCSS,
      imagePlaceholder: IMAGEN_FALLBACK,
      filter: filtro(hoja, arriba, alto, new Set(barras)),
      style: {
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        margin: "0",
        transform: `translateY(${rect.top - arriba}px)`,
        transformOrigin: "top left",
        boxShadow: "none",
        animation: "none",
        zoom: String(zoom),
      },
    });
    const escala = imagen.width / rect.width;
    for (const barra of barras) {
      const cajaBarra = barra.getBoundingClientRect();
      if (cajaBarra.bottom > arriba && cajaBarra.width > 0) {
        const foto = await toCanvas(barra, {
          width: cajaBarra.width * zoom,
          height: cajaBarra.height * zoom,
          pixelRatio,
          fontEmbedCSS,
          imagePlaceholder: IMAGEN_FALLBACK,
          filter: filtro(barra, cajaBarra.top, cajaBarra.height),
          // El ancho y el alto van en px de la página: sin esto, html-to-image le pone el del lienzo
          // (ya multiplicado) y el zoom lo volvía a multiplicar.
          style: {
            width: `${cajaBarra.width}px`,
            height: `${cajaBarra.height}px`,
            margin: "0",
            position: "static",
            animation: "none",
            zoom: String(zoom),
          },
        });
        imagen
          .getContext("2d")
          ?.drawImage(foto, (cajaBarra.left - rect.left) * escala, (cajaBarra.top - arriba) * escala, cajaBarra.width * escala, cajaBarra.height * escala);
      }
    }
    const muestra = document.createElement("canvas").getContext("2d");
    if (!muestra) throw new Error("Canvas no disponible");
    muestra.fillStyle = getComputedStyle(hoja).backgroundColor;
    muestra.fillRect(0, 0, 1, 1);
    const color = muestra.getImageData(0, 0, 1, 1).data;
    return {
      imagen,
      izquierda: rect.left,
      arriba,
      ancho: rect.width,
      alto,
      color: [color[0] / 255, color[1] / 255, color[2] / 255],
    };
  } finally {
    restaurar();
  }
}
