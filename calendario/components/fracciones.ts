/** Los botones de fracción del campo de cantidad (el ⅛ se muestra, pero sin botón): el editor de recetas y «📋 Varias recetas». */
export const FRACCIONES_BOTONES: [string, string][] = [
  ["¼", "un cuarto"],
  ["⅓", "un tercio"],
  ["½", "un medio"],
  ["⅔", "dos tercios"],
  ["¾", "tres cuartos"],
];

/**
 * Con el teclado abierto (teléfono), que los botones de fracción de ese campo queden a la vista: si el teclado
 * los tapa, se corre un poco lo que tiene scroll (la ventana o la hoja). Sin teclado no hace nada.
 */
export function verFracciones(id: string) {
  if (typeof window === "undefined") return;
  window.setTimeout(() => {
    const el = document.querySelector<HTMLElement>(`[data-fracciones="${CSS.escape(id)}"]`);
    const vv = window.visualViewport;
    if (!el || !vv) return;
    const abajo = vv.offsetTop + vv.height - 8;
    const sobra = el.getBoundingClientRect().bottom - abajo;
    if (sobra <= 0) return;
    let p = el.parentElement;
    while (p && !(/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight)) p = p.parentElement;
    (p ?? document.scrollingElement)?.scrollBy({ top: sobra, behavior: "smooth" });
  }, 350);
}
