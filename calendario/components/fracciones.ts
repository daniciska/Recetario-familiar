/** Los botones de fracción del campo de cantidad (el ⅛ se muestra, pero sin botón): el editor de recetas y «📋 Varias recetas». */
export const FRACCIONES_BOTONES: [string, string][] = [
  ["¼", "un cuarto"],
  ["⅓", "un tercio"],
  ["½", "un medio"],
  ["⅔", "dos tercios"],
  ["¾", "tres cuartos"],
];

/**
 * El borde de abajo de lo que se ve de `el`: lo más alto entre el fondo de la pantalla que deja el teclado
 * (visualViewport), el fondo de la caja con scroll que lo contiene y el borde de arriba de un pie fijo de la ventana
 * (los botones «Guardar» de una ventana van fuera del scroll y tapan lo que queda detrás).
 */
export function bordeVisible(el: HTMLElement, caja: HTMLElement | null, vv: { offsetTop: number; height: number }): number {
  let borde = vv.offsetTop + vv.height;
  if (caja) borde = Math.min(borde, caja.getBoundingClientRect().bottom);
  const pie = el.closest('[role="dialog"]')?.querySelector<HTMLElement>("[data-pie-ventana]");
  if (pie && !pie.contains(el)) {
    const r = pie.getBoundingClientRect();
    if (r.height > 0 && r.top > el.getBoundingClientRect().top) borde = Math.min(borde, r.top);
  }
  return borde;
}

/**
 * Con el teclado abierto (teléfono), que los botones de fracción de ese campo queden a la vista, 8 px sobre el
 * borde de lo que se ve (bordeVisible: el teclado, el pie de la ventana o el fondo de la hoja): si quedan detrás,
 * se corre lo que tiene scroll (la hoja o la ventana). Espera a que el teclado termine de abrirse (el
 * visualViewport deja de cambiar) para correr una sola vez. Sin teclado y a la vista, no hace nada.
 */
export function verFracciones(id: string) {
  if (typeof window === "undefined") return;
  const vv = window.visualViewport;
  const mirar = () => {
    vv?.removeEventListener("resize", alCambiar);
    window.clearTimeout(tope);
    const el = document.querySelector<HTMLElement>(`[data-fracciones="${CSS.escape(id)}"]`);
    if (!el || !vv) return;
    let caja = el.parentElement;
    while (caja && !(/(auto|scroll)/.test(getComputedStyle(caja).overflowY) && caja.scrollHeight > caja.clientHeight)) caja = caja.parentElement;
    const sobra = el.getBoundingClientRect().bottom - (bordeVisible(el, caja, vv) - 8);
    if (sobra <= 0) return;
    (caja ?? document.scrollingElement)?.scrollBy({ top: sobra, behavior: "smooth" });
  };
  let espera = window.setTimeout(mirar, 350);
  // El teclado se abre de a poco: cada cambio del visualViewport corre la espera (hasta 1,2 s).
  const alCambiar = () => {
    window.clearTimeout(espera);
    espera = window.setTimeout(mirar, 150);
  };
  const tope = window.setTimeout(() => vv?.removeEventListener("resize", alCambiar), 1200);
  vv?.addEventListener("resize", alCambiar);
}
