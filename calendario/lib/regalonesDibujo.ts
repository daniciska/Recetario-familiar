// 🐾 Regalones: qué se dibuja en cada momento (puro, sin React). components/RegalonDibujo.tsx lo pinta en SVG.
//
// El dibujo NUNCA está triste: con poca energía tiene los ojos entrecerrados y bosteza; sin energía descansa acostado
// en su camita de musgo, con los ojos cerrados (dormido de día); de noche duerme sentado con gorro de dormir, luna y
// estrellas (es normal, no es falta de energía). No hay boca hacia abajo, lágrimas, cejas de pena ni nada «enfermo».

import type { AnimalRegalon } from "./datos/tipos";
import type { Animo, Detalle, Etapa, NivelEnergia } from "./regalones";

/** Sentado (despierto), acostado en su camita (le falta energía) o durmiendo de noche. */
export type Pose = "sentado" | "acostado" | "dormido";
/** Abiertos, brillantes (toda la energía), entrecerrados (poca: sueño), cerrados (descansa o duerme) o felices (^ ^). */
export type Ojos = "abiertos" | "brillantes" | "entrecerrados" | "cerrados" | "felices";
/** Sonrisa, abierta (riendo), bostezo (poca energía) o tranquila (descansando). Nunca hacia abajo. */
export type Boca = "sonrisa" | "abierta" | "bostezo" | "tranquila";
/** La animación de fondo (se apaga con prefers-reduced-motion): salta, respira, respira lento o respira dormido. */
export type Movimiento = "saltar" | "respirar" | "lento" | "dormir";

export const POSES: readonly Pose[] = ["sentado", "acostado", "dormido"];
export const OJOS: readonly Ojos[] = ["abiertos", "brillantes", "entrecerrados", "cerrados", "felices"];
export const BOCAS: readonly Boca[] = ["sonrisa", "abierta", "bostezo", "tranquila"];

export interface PlanDibujo {
  animal: AnimalRegalon;
  etapa: Etapa;
  pose: Pose;
  ojos: Ojos;
  boca: Boca;
  movimiento: Movimiento;
  /** Fondo de noche (cielo con luna y estrellas): sólo cuando duerme en el horario de noche. */
  noche: boolean;
  /** Gorro de dormir (de noche). Tapa el gorro de lana mientras duerme. */
  gorroDormir: boolean;
  /** Camita de musgo (le falta energía: descansa de día). */
  cama: boolean;
  /** Lo que ganó con las tareas (se ve siempre, también durmiendo, salvo el gorro de lana bajo el de dormir). */
  bufanda: boolean;
  gorroLana: boolean;
  copihue: boolean;
  /** Cuántas «z» flotan: 1 descansando de día, 2 durmiendo de noche. */
  zetas: 0 | 1 | 2;
  /** Brillitos alrededor (toda la energía). */
  chispas: boolean;
  /** Corazones (le están haciendo cariño). */
  corazones: boolean;
  /** Rayitos (acaba de ganar energía con una tarea). */
  rayos: boolean;
}

/**
 * El dibujo para ese momento. `carino`: lo están tocando (se alegra; de noche sonríe dormido, sin despertar; sin
 * energía abre un ojito). `gana`: acaba de ganar energía (rayitos y, despierto, un salto con ojos felices).
 */
export function planDibujo(op: {
  animal: AnimalRegalon;
  etapa: Etapa;
  detalles: readonly (Detalle | { id: Detalle })[];
  animo: Animo;
  carino?: boolean;
  gana?: boolean;
}): PlanDibujo {
  const tiene = (d: Detalle) => op.detalles.some((x) => (typeof x === "string" ? x : x.id) === d);
  const carino = !!op.carino;
  const gana = !!op.gana;
  const base = {
    animal: op.animal,
    etapa: op.etapa,
    bufanda: tiene("bufanda"),
    gorroLana: tiene("gorro"),
    copihue: tiene("copihue"),
    corazones: carino,
    rayos: gana,
    noche: false,
    gorroDormir: false,
    cama: false,
    zetas: 0 as 0 | 1 | 2,
    chispas: false,
  };
  switch (op.animo) {
    case "durmiendo":
      // De noche duerme tranquilo aunque le hagan cariño o gane energía (sonríe dormido).
      return { ...base, pose: "dormido", ojos: "cerrados", boca: carino || gana ? "sonrisa" : "tranquila", movimiento: "dormir", noche: true, gorroDormir: true, gorroLana: false, zetas: 2 };
    case "sin":
      if (gana) return { ...base, pose: "sentado", ojos: "felices", boca: "abierta", movimiento: "lento" };
      return { ...base, pose: "acostado", ojos: carino ? "entrecerrados" : "cerrados", boca: carino ? "sonrisa" : "tranquila", movimiento: "dormir", cama: true, zetas: carino ? 0 : 1 };
    case "poca":
      return { ...base, pose: "sentado", ojos: carino || gana ? "felices" : "entrecerrados", boca: carino || gana ? "sonrisa" : "bostezo", movimiento: gana ? "saltar" : "lento" };
    case "bien":
      return { ...base, pose: "sentado", ojos: carino || gana ? "felices" : "abiertos", boca: carino || gana ? "abierta" : "sonrisa", movimiento: gana ? "saltar" : "respirar" };
    case "lleno":
      return { ...base, pose: "sentado", ojos: carino || gana ? "felices" : "brillantes", boca: "abierta", movimiento: "saltar", chispas: !carino };
  }
}

/** El color de la barra de energía por nivel (siempre va con el número y el texto: no sólo color). */
export const COLOR_NIVEL: Readonly<Record<NivelEnergia, string>> = {
  lleno: "#3d9b6c",
  bien: "#3f8fd2",
  poca: "#e09a2d",
  sin: "#9a92b8",
};

/** El emoji corto que acompaña el nombre del ánimo en la tarjeta. */
export const EMOJI_ANIMO: Readonly<Record<Animo, string>> = {
  lleno: "🤸",
  bien: "🙂",
  poca: "🥱",
  sin: "💤",
  durmiendo: "🌙",
};
