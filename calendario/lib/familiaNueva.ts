// «Empezar mi familia»: una familia propia, vacía, sólo con los nombres que se escriben (nada de la
// familia de ejemplo). La usa components/Nube.tsx (EmpezarFamiliaModal).

import { opcionalesVacias, type Ajustes, type EstadoApp, type Miembro } from "./datos/tipos";
import { COLORES_MIEMBRO, nuevoId } from "./ejemplo";

/** Nombres limpios (sin espacios de sobra ni vacíos), en el orden en que se escribieron. */
export function nombresLimpios(nombres: readonly string[]): string[] {
  return nombres.map((n) => n.trim().replace(/\s+/g, " ").slice(0, 40)).filter(Boolean);
}

/**
 * El estado de una familia nueva: sus integrantes (un color distinto cada uno, el avatar 🙂 que se cambia
 * después en Familia) y nada más (tampoco alimentos, palabras de la familia ni regalones). De los ajustes de este equipo se quedan la ciudad y los colores de la
 * pantalla (no son de la familia de ejemplo) y el PIN, si ya había uno.
 */
export function familiaNueva(nombreFamilia: string, nombres: readonly string[], ajustes: Ajustes): EstadoApp {
  const miembros: Miembro[] = nombresLimpios(nombres).map((nombre, i) => ({
    id: nuevoId("mie"),
    nombre,
    color: COLORES_MIEMBRO[i % COLORES_MIEMBRO.length],
    emoji: "🙂",
  }));
  return {
    version: 1,
    ajustes: { ...ajustes, nombreFamilia: nombreFamilia.trim().replace(/\s+/g, " ").slice(0, 60) || "Mi familia" },
    miembros,
    eventos: [],
    recetas: [],
    plan: {},
    compras: [],
    tareas: [],
    premios: [],
    estrellas: [],
    // Vacías a propósito (esquema 3): al reemplazar todo, una colección que no viene se conserva, y una
    // familia nueva no debe heredar los alimentos, las palabras ni los regalones que hubiera en este equipo.
    ...opcionalesVacias(),
  };
}
