// Agregar a Compras sin repetir: si lo mismo ya está por comprar, se junta o se avisa.
// (Aparte de lib/compras.ts: sólo usa su claveIngrediente y textoCantidad.)

import type { ItemCompra, Unidad } from "./datos/tipos";
import { claveIngrediente, textoCantidad } from "./compras";

export type ResultadoAgregar =
  /** No había nada igual por comprar: va al final. */
  | { tipo: "nuevo"; lista: ItemCompra[]; item: ItemCompra }
  /** Había uno escrito a mano: se le sumó la cantidad (o tomó la nueva, si no tenía). */
  | { tipo: "sumado"; lista: ItemCompra[]; item: ItemCompra; antes: ItemCompra }
  /**
   * Ya está y no se cambia nada. `sePuedeIgual`: lo escrito trae una cantidad que no se pudo juntar (es
   * del menú, o en otra unidad), así que tiene sentido ofrecer «Agregar igual».
   */
  | { tipo: "ya-esta"; item: ItemCompra; sePuedeIgual: boolean };

/** Unidades que se pasan de una a otra: cuántas de la chica hay en la grande. */
const CONVERSION: Partial<Record<Unidad, { a: Unidad; por: number }>> = {
  kg: { a: "g", por: 1000 },
  l: { a: "ml", por: 1000 },
};

/** `cantidad` en `de` expresada en `a` (null si no se puede pasar). */
function convertir(cantidad: number, de: Unidad, a: Unidad): number | null {
  if (de === a) return cantidad;
  if (CONVERSION[de]?.a === a) return cantidad * CONVERSION[de]!.por;
  if (CONVERSION[a]?.a === de) return cantidad / CONVERSION[a]!.por;
  return null;
}

const redondear = (n: number) => Math.round(n * 1000) / 1000;

/** Lo que está por comprar (a la vista y sin marcar) con el mismo nombre (sin tildes, en singular). */
export function igualesPorComprar(lista: readonly ItemCompra[], nombre: string): ItemCompra[] {
  const clave = claveIngrediente(nombre);
  return lista.filter((c) => !c.oculto && !c.comprado && claveIngrediente(c.nombre) === clave);
}

/**
 * Lo anotado a mano y por comprar con ese nombre, para avisarlo en «Generar lista» (Menú): ahí no se junta,
 * porque al volver a generar se reemplaza lo del menú y la suma se perdería; la familia decide si lo manda.
 */
export function anotadoAMano(lista: readonly ItemCompra[], nombre: string): ItemCompra | undefined {
  return igualesPorComprar(lista, nombre).find((c) => c.origen === "manual");
}

/** «✍️ ya está en la lista (a mano, 1 kg)» para la línea de «Generar lista». */
export function avisoAMano(c: ItemCompra): string {
  const cant = cantidadDe(c);
  return `✍️ ya está en la lista (a mano${cant ? `, ${cant}` : ""})`;
}

/**
 * Agrega `nuevo` a la lista sin repetir lo que ya está por comprar:
 * - si hay uno escrito a mano con el mismo nombre, se juntan (2 kg + 1 kg = 3 kg; 1 kg + 500 g = 1,5 kg;
 *   «papas» + «2 kg papas» = 2 kg) o, si lo nuevo no trae cantidad, no se cambia nada;
 * - si sólo hay uno del menú (lo rehace «Generar lista»: una suma ahí se perdería) o la unidad es otra,
 *   no se cambia nada y se avisa;
 * - lo que ya está en el carro no cuenta: volver a anotarlo es que hace falta otra vez.
 */
export function agregarSinRepetir(lista: readonly ItemCompra[], nuevo: ItemCompra): ResultadoAgregar {
  const iguales = igualesPorComprar(lista, nuevo.nombre);
  if (!iguales.length) return { tipo: "nuevo", lista: [...lista, nuevo], item: nuevo };
  const manual = iguales.find((c) => c.origen === "manual");
  if (!manual) return { tipo: "ya-esta", item: iguales[0], sePuedeIgual: nuevo.cantidad != null };
  if (nuevo.cantidad == null) return { tipo: "ya-esta", item: manual, sePuedeIgual: false };
  let item: ItemCompra | null = null;
  if (manual.cantidad == null) item = { ...manual, cantidad: nuevo.cantidad, unidad: nuevo.unidad };
  else {
    const sumar = convertir(nuevo.cantidad, nuevo.unidad, manual.unidad);
    if (sumar != null) item = { ...manual, cantidad: redondear(manual.cantidad + sumar) };
  }
  if (!item) return { tipo: "ya-esta", item: manual, sePuedeIgual: true };
  // De g a kg (o de ml a l) cuando llega a 1000 o más: 500 g + 1 kg = 1,5 kg.
  const grande = (Object.keys(CONVERSION) as Unidad[]).find((u) => CONVERSION[u]!.a === item!.unidad);
  if (grande && item.cantidad != null && item.cantidad >= CONVERSION[grande]!.por)
    item = { ...item, cantidad: redondear(item.cantidad / CONVERSION[grande]!.por), unidad: grande };
  const listo = item;
  return { tipo: "sumado", lista: lista.map((c) => (c.id === manual.id ? listo : c)), item: listo, antes: manual };
}

/** «2 kg» o "" si no tiene cantidad. */
export function cantidadDe(c: Pick<ItemCompra, "cantidad" | "unidad">): string {
  return c.cantidad == null ? "" : textoCantidad(c.cantidad, c.unidad);
}

/** El aviso para la familia (lo que se ve debajo del campo de Compras). */
export function avisoAgregar(r: ResultadoAgregar, escrito: string): string | null {
  if (r.tipo === "nuevo") return null;
  const cant = cantidadDe(r.item);
  if (r.tipo === "sumado") return `«${r.item.nombre}» ya estaba en la lista: lo junté y ahora dice ${cant}.`;
  const detalle = [cant, r.item.origen === "menu" ? "del menú" : ""].filter(Boolean).join(", ");
  return `«${r.item.nombre}» ya está en la lista${detalle ? ` (${detalle})` : ""}.${r.sePuedeIgual ? ` ¿Agrego igual «${escrito.trim()}»?` : ""}`;
}

/**
 * «Deshacer» de quitar un producto o de «Sacar comprados»: vuelve a dejar los ítems `ids` como estaban en
 * `antes` (los quitados, en su lugar: antes del que les seguía; los que sólo se ocultaron, a la vista).
 * Lo demás de `lista` (p. ej. lo que otro equipo agregó mientras tanto) se queda como está.
 */
export function reponer(lista: readonly ItemCompra[], antes: readonly ItemCompra[], ids: ReadonlySet<string>): ItemCompra[] {
  const previos = new Map(antes.filter((c) => ids.has(c.id)).map((c) => [c.id, c]));
  const r = lista.map((c) => previos.get(c.id) ?? c);
  const estan = new Set(r.map((c) => c.id));
  antes.forEach((c, i) => {
    if (!previos.has(c.id) || estan.has(c.id)) return;
    const siguiente = antes.slice(i + 1).find((x) => estan.has(x.id));
    r.splice(siguiente ? r.findIndex((x) => x.id === siguiente.id) : r.length, 0, c);
    estan.add(c.id);
  });
  return r;
}
