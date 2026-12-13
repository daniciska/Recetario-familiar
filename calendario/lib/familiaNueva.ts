// «Empezar mi familia»: una familia propia, vacía, sólo con los nombres que se escriben (nada de la
// familia de ejemplo). La usa components/Nube.tsx (EmpezarFamiliaModal).

import { opcionalesVacias, type Ajustes, type EstadoApp, type Miembro } from "./datos/tipos";
import { COLORES_MIEMBRO, nuevoId } from "./ejemplo";
import { alimentosBase } from "./alimentos";

/**
 * Las colecciones que pueden faltar, como parte una familia nueva o «Volver a los datos de ejemplo»: sin palabras ni
 * regalones, y con una copia nueva de la lista sugerida de alimentos (no los que hubiera cambiado este equipo).
 * Van siempre con valor: al reemplazar todo, una colección que no viene se conserva.
 */
export const opcionalesNuevas = (): ReturnType<typeof opcionalesVacias> => ({ ...opcionalesVacias(), alimentos: alimentosBase() });

/** Nombres limpios (sin espacios de sobra ni vacíos), en el orden en que se escribieron. */
export function nombresLimpios(nombres: readonly string[]): string[] {
  return nombres.map((n) => n.trim().replace(/\s+/g, " ").slice(0, 40)).filter(Boolean);
}

/**
 * El estado de una familia nueva: sus integrantes (un color distinto cada uno, el avatar 🙂 que se cambia
 * después en Familia), la lista sugerida de alimentos y nada más (ni palabras de la familia ni regalones). De los
 * ajustes de este equipo se quedan la ciudad y los colores de la pantalla (no son de la familia de ejemplo) y el
 * PIN, si ya había uno; lo marcado «No es un alimento» no (es de la otra familia).
 */
export function familiaNueva(nombreFamilia: string, nombres: readonly string[], ajustes: Ajustes): EstadoApp {
  const miembros: Miembro[] = nombresLimpios(nombres).map((nombre, i) => ({
    id: nuevoId("mie"),
    nombre,
    color: COLORES_MIEMBRO[i % COLORES_MIEMBRO.length],
    emoji: "🙂",
  }));
  const { textosIgnorados: _, ...deEsteEquipo } = ajustes;
  return {
    version: 1,
    ajustes: { ...deEsteEquipo, nombreFamilia: nombreFamilia.trim().replace(/\s+/g, " ").slice(0, 60) || "Mi familia" },
    miembros,
    eventos: [],
    recetas: [],
    plan: {},
    compras: [],
    tareas: [],
    premios: [],
    estrellas: [],
    // Con valor a propósito (esquema 3): al reemplazar todo, una colección que no viene se conserva, y una
    // familia nueva no debe heredar los alimentos, las palabras ni los regalones que hubiera en este equipo.
    ...opcionalesNuevas(),
  };
}
