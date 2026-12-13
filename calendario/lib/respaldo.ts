import { alimentosBase } from "./alimentos";
import { CLAVES } from "./datos/claves";
import { COLECCIONES_OPCIONALES, type ClaveColeccion, type EstadoApp } from "./datos/tipos";
import { hoy } from "./fechas";

/** Cómo se nombra cada colección en los avisos («No se pudo guardar el menú»). */
export const NOMBRES_COLECCION: Record<ClaveColeccion, string> = {
  ajustes: "los ajustes",
  miembros: "los integrantes",
  eventos: "los eventos",
  recetas: "las recetas",
  plan: "el menú",
  compras: "la lista de compras",
  tareas: "las tareas",
  premios: "los premios",
  estrellas: "las estrellas",
  alimentos: "los alimentos",
  glosario: "las palabras de la familia",
  regalones: "los regalones",
  energia: "la energía de los regalones",
};

/** «el menú», «las recetas y el menú», «los eventos, las recetas y el menú». */
export function listaNombres(claves: ClaveColeccion[]): string {
  const l = claves.map((c) => NOMBRES_COLECCION[c]);
  return l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}` : (l[0] ?? "");
}

/**
 * «↩ Deshacer» después de cargar un respaldo: qué colecciones cambiaron desde que se cargó (en este equipo u
 * otro). Deshacer todo las devolvería a como estaban antes del respaldo y se perdería ese cambio.
 */
export function cambiadasDesde(cargado: EstadoApp, ahora: EstadoApp): ClaveColeccion[] {
  return CLAVES.filter((c) => JSON.stringify(cargado[c] ?? null) !== JSON.stringify(ahora[c] ?? null));
}

/**
 * Lo que «↩ Deshacer» devuelve después de reemplazar todo con `nuevo` (un respaldo, el ejemplo): lo de ahora. Al
 * reemplazar todo, una colección que no viene se conserva; si lo nuevo la trae y aquí nunca se guardó, deshacer la
 * deja como estaba: sin palabras ni regalones, y los alimentos con la lista sugerida (lo que se veía).
 */
export function antesDeReemplazar(estado: EstadoApp, nuevo: EstadoApp): EstadoApp {
  const antes: EstadoApp = { ...estado };
  for (const c of COLECCIONES_OPCIONALES)
    if (antes[c] === undefined && nuevo[c] !== undefined) (antes as unknown as Record<string, unknown>)[c] = c === "alimentos" ? alimentosBase() : [];
  return antes;
}

/**
 * Cuánto dura «↩ Deshacer» después de cargar un respaldo o volver al ejemplo: es para arrepentirse enseguida.
 * Más tarde, deshacer pisaría lo que la familia hizo después (en todos los equipos, con la nube).
 */
export const DESHACER_RESPALDO_MS = 2 * 60_000;

/**
 * Programa que «↩ Deshacer» se esconda en `hasta` (ms) y devuelve con qué cancelarlo (al salir de Familia, o si
 * se abrió la pregunta «¿Deshacer el respaldo?»: mientras se lee no se esconde). Si ya pasó, vence al tiro.
 */
export function vencerDeshacer(
  hasta: number,
  ahora: number,
  alVencer: () => void,
  reloj: { setTimeout: (fn: () => void, ms: number) => unknown; clearTimeout: (id: never) => void } = globalThis as never,
): () => void {
  const id = reloj.setTimeout(alVencer, Math.max(0, hasta - ahora));
  return () => reloj.clearTimeout(id as never);
}

/** Deshacer el respaldo salvo en lo que cambió después (eso queda como está ahora). */
export function deshacerSalvo(anterior: EstadoApp, ahora: EstadoApp, cambiadas: ClaveColeccion[]): EstadoApp {
  const r = { ...anterior } as Record<string, unknown>;
  for (const c of cambiadas) r[c] = ahora[c];
  return r as unknown as EstadoApp;
}

/** Descarga todo como un archivo .json (se puede volver a cargar en Familia → Cargar respaldo). */
export function descargarRespaldo(estado: EstadoApp) {
  const blob = new Blob([JSON.stringify(estado, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = `calendario-familiar-${hoy()}.json`;
  enlace.click();
  URL.revokeObjectURL(url);
}
