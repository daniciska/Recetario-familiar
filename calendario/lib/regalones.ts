// 🐾 Regalones: una mascota virtual por persona (pensada para los niños) que gana energía cuando su dueño hace
// tareas. Juego original del género «mascota virtual», con animales chilenos. Opcional y apagado por omisión:
// sin regalones no se ve nada y Tareas funciona igual que siempre.
//
// Aquí está toda la lógica, pura (sin React) y determinista: cada función que depende de la hora recibe `ahora`
// (milisegundos, por omisión Date.now()). Los datos son dos colecciones opcionales (lib/datos/tipos.ts):
// `regalones` (uno por persona) y `energia` (un movimiento por tarea hecha, con `ref` para deshacerlo).
// Las pantallas usan además lib/regalonesHooks.ts (hooks de React). Ver README → Regalones.
//
// La energía (0–100) NUNCA es tristeza: un regalón con poca energía está lento y bosteza, y sin energía descansa
// hasta que vuelvan las tareas. Nunca se enferma, no se muere y no se va.

import type { Ajustes, AnimalRegalon, EstadoApp, MovimientoEnergia, Regalon, Tarea } from "./datos/tipos";
import { ahoraEnSantiago, horaAMinutos, sumarDias } from "./fechas";

// ---------- Animales ----------

export interface InfoAnimal {
  id: AnimalRegalon;
  /** Para mostrar: «Pingüino de Humboldt». */
  nombre: string;
  /** Corto, para botones y como nombre si no se escribe otro: «Pingüino». */
  corto: string;
  /** Sólo para textos sueltos (el dibujo es un SVG propio, etapa de pantallas). */
  emoji: string;
  /** Un dato para niños, de una línea. */
  dato: string;
  /** Sugerencias de nombre (la primera es la que se propone). */
  nombres: readonly string[];
}

export const ANIMALES: readonly InfoAnimal[] = [
  {
    id: "pudu",
    nombre: "Pudú",
    corto: "Pudú",
    emoji: "🦌",
    dato: "El ciervo más chiquito del mundo; vive en los bosques del sur de Chile.",
    nombres: ["Pudú", "Bellotita", "Ramita", "Musgo", "Chispita", "Nalca"],
  },
  {
    id: "chinchilla",
    nombre: "Chinchilla",
    corto: "Chinchilla",
    emoji: "🐭",
    dato: "Tiene el pelaje más suavecito de todos y vive en la cordillera.",
    nombres: ["Chinchi", "Pelusa", "Algodón", "Nube", "Plumón", "Copito"],
  },
  {
    id: "pinguino",
    nombre: "Pingüino de Humboldt",
    corto: "Pingüino",
    emoji: "🐧",
    dato: "Vive en la costa de Chile y nada rapidísimo para pescar.",
    nombres: ["Pingüi", "Humboldt", "Ola", "Brisa", "Botones", "Caleta"],
  },
  {
    id: "zorro",
    nombre: "Zorro chilote",
    corto: "Zorro",
    emoji: "🦊",
    dato: "También se llama zorro de Darwin; vive en los bosques de Chiloé.",
    nombres: ["Darwin", "Chilote", "Canela", "Zorrito", "Tejuela", "Curanto"],
  },
  {
    id: "monito",
    nombre: "Monito del monte",
    corto: "Monito",
    emoji: "🐒",
    dato: "Es chiquitito, duerme en invierno y se afirma con la cola en las ramas.",
    nombres: ["Monito", "Quintral", "Colita", "Ojitos", "Coigüe", "Mañío"],
  },
];

export const ANIMAL_POR_OMISION: AnimalRegalon = "pudu";

export const esAnimal = (x: unknown): x is AnimalRegalon => typeof x === "string" && ANIMALES.some((a) => a.id === x);

export const infoAnimal = (a: AnimalRegalon): InfoAnimal => ANIMALES.find((x) => x.id === a) ?? ANIMALES[0];

// ---------- Nombre ----------

export const MAX_NOMBRE_REGALON = 24;

/**
 * El nombre limpio (sin espacios de sobra, de 24 letras como mucho); vacío, inválido o hecho sólo de caracteres que
 * no se ven (espacios de ancho cero pegados desde otra app) → el nombre corto del animal.
 */
export function nombreRegalon(x: unknown, animal: AnimalRegalon): string {
  const sinBordes = (v: string) => v.replace(/^[\s\p{Cf}]+|[\s\p{Cf}]+$/gu, "");
  const t = typeof x === "string" ? sinBordes([...sinBordes(x.replace(/\s+/g, " "))].slice(0, MAX_NOMBRE_REGALON).join("")) : "";
  return /[\p{L}\p{N}\p{S}\p{P}]/u.test(t) ? t : infoAnimal(animal).corto;
}

const clave = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/**
 * Un nombre para proponer al adoptar: la sugerencia `n` (0 = la primera) del animal que no use ya otro regalón de la
 * familia (sin importar tildes ni mayúsculas). Si están todas usadas, la primera con un número («Pudú 2»).
 */
export function sugerirNombre(animal: AnimalRegalon, usados: Iterable<string> = [], n = 0): string {
  const ya = new Set([...usados].map(clave));
  const l = infoAnimal(animal).nombres;
  for (let i = 0; i < l.length; i++) {
    const c = l[(((n + i) % l.length) + l.length) % l.length];
    if (!ya.has(clave(c))) return c;
  }
  for (let k = 2; ; k++) if (!ya.has(clave(`${l[0]} ${k}`))) return `${l[0]} ${k}`;
}

// ---------- Fechas de Santiago ----------

/** El día (AAAA-MM-DD, en Santiago) de un instante ISO; null si no es una fecha. */
export function diaDe(iso: string): string | null {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? ahoraEnSantiago(new Date(t)).fecha : null;
}

/** El día de hoy en Santiago para ese `ahora`. */
export const diaDeAhora = (ahora: number = Date.now()): string => ahoraEnSantiago(new Date(ahora)).fecha;

/** ¿Es de noche según el horario de la familia (Familia → «Modo noche desde / hasta»)? Ahí los regalones duermen. */
export function esHoraDeDormir(ajustes: Pick<Ajustes, "nocheDesde" | "nocheHasta">, ahora: number = Date.now()): boolean {
  const m = ahoraEnSantiago(new Date(ahora)).minutosDelDia;
  const desde = horaAMinutos(ajustes.nocheDesde);
  const hasta = horaAMinutos(ajustes.nocheHasta);
  return desde > hasta ? m >= desde || m < hasta : m >= desde && m < hasta;
}

// ---------- Energía ----------

/**
 * Cómo se calcula (por día de Santiago, desde el día en que se adoptó o desde hace 60 días):
 * - Al adoptarlo parte con 60 («Con energía»).
 * - Cada tarea hecha ese día suma 15 (hasta 100).
 * - Cada medianoche baja: pierde el 10 % y 8 más, y nunca queda bajo 0.
 * Se calcula con decimales y se muestra redondeada (lo que se muestra es lo que decide el nivel).
 *
 * Con 1 tarea al día se queda «Con energía» (55 en la mañana, 70 en la tarde); con 2, llega a 100 en la tarde y
 * amanece en 82; con 3 o más, «Con toda la energía». Si deja de hacer tareas: 55, 42, 29 (3 días sin tareas: «Con
 * poca energía»), 18, 9 (5 días: «Le falta energía») y 0. Una tarea lo despierta (15) y con 3 vuelve a estar bien.
 */
export const ENERGIA = {
  inicial: 60,
  porTarea: 15,
  maxima: 100,
  /** Lo que se pierde cada medianoche: el `porcentaje` de lo que tiene y `fija` más (con decimales). */
  baja: { porcentaje: 10, fija: 8 },
  /** Días hacia atrás que se miran (antes de eso, lo que haya pasado ya no se nota). */
  ventanaDias: 60,
} as const;

/** Desde cuánta energía es cada nivel. */
export const UMBRALES = { lleno: 85, bien: 40, poca: 15 } as const;

export type NivelEnergia = "lleno" | "bien" | "poca" | "sin";
/** Lo que muestra el regalón: su nivel de energía, o «durmiendo» en el horario de noche (es normal, no es falta de energía). */
export type Animo = NivelEnergia | "durmiendo";

export const nivelDe = (energia: number): NivelEnergia =>
  energia >= UMBRALES.lleno ? "lleno" : energia >= UMBRALES.bien ? "bien" : energia >= UMBRALES.poca ? "poca" : "sin";

/** La baja de una medianoche (con decimales). */
export const bajaNocturna = (e: number): number => Math.max(0, (e * (100 - ENERGIA.baja.porcentaje)) / 100 - ENERGIA.baja.fija);

/** Margen por la diferencia entre los relojes de los equipos (lo marcado justo después de adoptarlo, según un reloj un poco atrasado, cuenta). */
export const MARGEN_RELOJ_MS = 5 * 60_000;

/**
 * Desde cuándo cuenta la energía de un regalón: el día de Santiago y el instante (ms) en que se adoptó, con el margen
 * de los relojes. Se compara el instante (no sólo el día): la energía de antes de adoptarlo el mismo día (de un
 * regalón que se quitó mientras otro equipo marcaba una tarea) no cuenta, y uno adoptado de nuevo parte de cero. Si
 * el equipo que lo adoptó tenía el reloj adelantado (`desde` en el futuro), cuenta desde el comienzo de hoy.
 */
export function inicioRegalon(desde: string, ahora: number = Date.now()): { dia: string; ms: number } {
  const hoy = diaDeAhora(ahora);
  const t = Date.parse(desde);
  const dia = Number.isFinite(t) ? diaDe(desde) : null;
  if (!dia || t > ahora + MARGEN_RELOJ_MS || dia > hoy) return { dia: hoy, ms: -Infinity };
  return { dia, ms: t - MARGEN_RELOJ_MS };
}

/** ¿Ese movimiento es de después de adoptarlo? */
const despuesDe = (ini: { dia: string; ms: number }, m: MovimientoEnergia): string | null => {
  const d = diaDe(m.fecha);
  return d && d >= ini.dia && Date.parse(m.fecha) >= ini.ms ? d : null;
};

/** Las tareas que le dieron energía a ese regalón, por día de Santiago (sin el resumen de las antiguas). */
function tareasPorDia(regalon: Pick<Regalon, "miembroId" | "desde">, energia: readonly MovimientoEnergia[], ahora: number): Map<string, number> {
  const hoy = diaDeAhora(ahora);
  const ini = inicioRegalon(regalon.desde, ahora);
  const porDia = new Map<string, number>();
  for (const m of energia) {
    if (m.miembroId !== regalon.miembroId || !m.ref) continue;
    let d = despuesDe(ini, m);
    if (!d) continue; // de antes de adoptarlo (otro regalón que tuvo la misma persona)
    if (d > hoy) d = hoy; // el reloj de otro equipo adelantado: cuenta para hoy
    porDia.set(d, (porDia.get(d) ?? 0) + 1);
  }
  return porDia;
}

/**
 * La energía de cada día, de más antiguo a hoy: al final de cada día (después de sus tareas, antes de la baja de la
 * medianoche) y, el último, la de este momento. `dias` (opcional) deja sólo los últimos.
 */
export function energiaPorDia(
  regalon: Pick<Regalon, "miembroId" | "desde">,
  energia: readonly MovimientoEnergia[],
  ahora: number = Date.now(),
  dias?: number,
): { fecha: string; energia: number; tareas: number }[] {
  const hoy = diaDeAhora(ahora);
  const porDia = tareasPorDia(regalon, energia, ahora);
  const adopcion = inicioRegalon(regalon.desde, ahora).dia; // nunca después de hoy (reloj adelantado: hoy)
  const ventana = sumarDias(hoy, -ENERGIA.ventanaDias);
  let d = adopcion > ventana ? adopcion : ventana;
  const r: { fecha: string; energia: number; tareas: number }[] = [];
  let e: number = ENERGIA.inicial;
  for (;;) {
    const n = porDia.get(d) ?? 0;
    e = Math.min(ENERGIA.maxima, e + ENERGIA.porTarea * n);
    r.push({ fecha: d, energia: Math.round(e), tareas: n });
    if (d >= hoy) break;
    e = bajaNocturna(e);
    d = sumarDias(d, 1);
  }
  return dias != null ? r.slice(-Math.max(1, dias)) : r;
}

/** La energía de ahora (0–100, entera). */
export function energiaDe(regalon: Pick<Regalon, "miembroId" | "desde">, energia: readonly MovimientoEnergia[], ahora: number = Date.now()): number {
  return energiaPorDia(regalon, energia, ahora, 1)[0].energia;
}

// ---------- Crecimiento (todo calculado, sin compras) ----------

export type Etapa = "cria" | "joven" | "adulto";
export type Detalle = "bufanda" | "gorro" | "copihue";

export interface InfoEtapa {
  id: Etapa;
  nombre: string;
  /** Tareas hechas desde que se adoptó. */
  desde: number;
}
export interface InfoDetalle {
  id: Detalle;
  nombre: string;
  /** «una bufanda»: para «Faltan 3 tareas para que Pudú gane una bufanda». */
  conArticulo: string;
  desde: number;
}

export const ETAPAS: readonly InfoEtapa[] = [
  { id: "cria", nombre: "Cría", desde: 0 },
  { id: "joven", nombre: "Joven", desde: 20 },
  { id: "adulto", nombre: "Adulto", desde: 60 },
];

export const DETALLES: readonly InfoDetalle[] = [
  { id: "bufanda", nombre: "Bufanda", conArticulo: "una bufanda", desde: 10 },
  { id: "gorro", nombre: "Gorro de lana chilote", conArticulo: "un gorro de lana chilote", desde: 30 },
  { id: "copihue", nombre: "Flor de copihue", conArticulo: "una flor de copihue", desde: 100 },
];

/** Cuántas tareas le han dado energía desde que se adoptó (con las antiguas, que quedan en el resumen). */
export function tareasHechas(
  regalon: Pick<Regalon, "miembroId" | "desde">,
  energia: readonly MovimientoEnergia[],
  ahora: number = Date.now(),
): number {
  const ini = inicioRegalon(regalon.desde, ahora);
  let n = 0;
  for (const m of energia) {
    if (m.miembroId !== regalon.miembroId || !despuesDe(ini, m)) continue;
    n += m.ref ? 1 : (m.n ?? 1);
  }
  return n;
}

export interface Siguiente {
  tipo: "etapa" | "detalle";
  id: Etapa | Detalle;
  nombre: string;
  faltan: number;
}

/** Etapa, detalles ganados y lo próximo que gana, según las tareas hechas. */
export function crecimiento(total: number): { etapa: InfoEtapa; detalles: InfoDetalle[]; siguiente: Siguiente | null } {
  const t = Math.max(0, Math.floor(total));
  const etapa = [...ETAPAS].reverse().find((e) => t >= e.desde) ?? ETAPAS[0];
  const detalles = DETALLES.filter((d) => t >= d.desde);
  const proximos: Siguiente[] = [
    ...ETAPAS.filter((e) => e.desde > t).map((e) => ({ tipo: "etapa" as const, id: e.id, nombre: e.nombre, faltan: e.desde - t })),
    ...DETALLES.filter((d) => d.desde > t).map((d) => ({ tipo: "detalle" as const, id: d.id, nombre: d.nombre, faltan: d.desde - t })),
  ].sort((a, b) => a.faltan - b.faltan);
  return { etapa, detalles, siguiente: proximos[0] ?? null };
}

// ---------- Textos (nunca tristes) ----------

export const NOMBRE_ANIMO: Readonly<Record<Animo, string>> = {
  lleno: "Con toda la energía",
  bien: "Con energía",
  poca: "Con poca energía",
  sin: "Le falta energía",
  durmiendo: "Durmiendo",
};

/** Lo mismo, corto, para las tarjetas chicas (la columna de la pared y el celular en «Todos»): cabe en una línea. */
export const ANIMO_CORTO: Readonly<Record<Animo, string>> = {
  lleno: "¡Con todo!",
  bien: "Con energía",
  poca: "Con sueño",
  sin: "Descansa",
  durmiendo: "Durmiendo",
};

/** Una frase para cada ánimo, con el nombre del regalón. Sin adjetivos con género (Pudú, Pelusa…). */
export function textoAnimo(animo: Animo, nombre: string): string {
  switch (animo) {
    case "lleno":
      return `¡${nombre} tiene toda la energía y quiere jugar!`;
    case "bien":
      return `${nombre} está bien y con energía. ¡Sigue así!`;
    case "poca":
      return `A ${nombre} le queda poca energía: ¡haz una tarea para darle!`;
    case "sin":
      return `A ${nombre} le falta energía y está descansando: ¡haz una tarea para darle!`;
    case "durmiendo":
      return `Shhh… ${nombre} está durmiendo. ¡Mañana sigue jugando!`;
  }
}

/** El festejo al marcar una tarea: «⚡ +energía para Pudú». */
export const textoFestejo = (nombre: string): string => `⚡ +energía para ${nombre}`;

/** «Faltan 3 tareas para que Pudú gane una bufanda» / «… para que Pudú crezca». */
export function textoSiguiente(s: Siguiente | null, nombre: string): string | null {
  if (!s) return null;
  const tareas = s.faltan === 1 ? "Falta 1 tarea" : `Faltan ${s.faltan} tareas`;
  if (s.tipo === "etapa") return `${tareas} para que ${nombre} crezca`;
  const d = DETALLES.find((x) => x.id === s.id);
  return `${tareas} para que ${nombre} gane ${d?.conArticulo ?? s.nombre.toLowerCase()}`;
}

const CARINO_COMUN = ["¡A {n} le encanta el cariño! 💛", "{n} se acurruca contigo 💛", "{n} te da las gracias 💛"];
const CARINO_ANIMAL: Readonly<Record<AnimalRegalon, string>> = {
  pudu: "{n} mueve las orejitas 💛",
  chinchilla: "{n} esponja su pelaje 💛",
  pinguino: "{n} aletea de alegría 💛",
  zorro: "{n} mueve la cola 💛",
  monito: "{n} enrolla la colita 💛",
};
/** Los mismos sin el nombre, para un nombre largo en una burbuja chica (la columna de la pared y el celular en «Todos»). */
const CARINO_COMUN_SIN_NOMBRE = ["¡Le encanta el cariño! 💛", "Se acurruca contigo 💛", "Te da las gracias 💛"];
const CARINO_ANIMAL_SIN_NOMBRE: Readonly<Record<AnimalRegalon, string>> = {
  pudu: "Mueve las orejitas 💛",
  chinchilla: "Esponja su pelaje 💛",
  pinguino: "Aletea de alegría 💛",
  zorro: "Mueve la cola 💛",
  monito: "Enrolla la colita 💛",
};
/** Desde cuántas letras el nombre no cabe en la burbuja de una tarjeta chica (ahí el cariño va sin el nombre). */
export const NOMBRE_LARGO_BURBUJA = 12;
export const nombreLargoParaBurbuja = (nombre: string): boolean => [...nombre].length > NOMBRE_LARGO_BURBUJA;

/**
 * El mensaje corto al hacerle cariño (tocarlo): `vez` = cuántas veces se ha tocado seguidas (va rotando). `sinNombre`:
 * para una burbuja chica con un nombre largo («Se acurruca contigo 💛»).
 */
export function textoCarino(animal: AnimalRegalon, nombre: string, vez = 0, sinNombre = false): string {
  const l = sinNombre
    ? [CARINO_ANIMAL_SIN_NOMBRE[animal] ?? CARINO_COMUN_SIN_NOMBRE[0], ...CARINO_COMUN_SIN_NOMBRE]
    : [CARINO_ANIMAL[animal] ?? CARINO_COMUN[0], ...CARINO_COMUN];
  return l[((vez % l.length) + l.length) % l.length].replace("{n}", nombre);
}

/** El mensaje cuando duerme y lo tocan (de noche no se despierta: es normal). Sin «dormido/dormida»: sirve para cualquier nombre. */
export const textoCarinoDurmiendo = (nombre: string, sinNombre = false): string => (sinNombre ? "Sonríe en sueños… 💤" : `${nombre} sonríe en sueños… 💤`);

/** ¿El nombre es el del animal («Pudú» para un pudú)? Ahí no se repite: «Pudú · Pudú». */
export const nombreEsElAnimal = (nombre: string, animal: AnimalRegalon): boolean =>
  clave(nombre) === clave(infoAnimal(animal).corto) || clave(nombre) === clave(infoAnimal(animal).nombre);

// ---------- La energía que vale ----------

/**
 * Los movimientos que valen: los de tareas que siguen hechas. Así, si dos toques casi juntos (o dos equipos) dejan la
 * tarea desmarcada pero su energía guardada, no cuenta; y si un equipo con la versión anterior desmarca una tarea,
 * su energía deja de contar aunque ese equipo no la conozca. Si no se puede saber, vale: la tarea ya no existe
 * (borrar una tarea o «Limpiar hechas» no quita la energía ganada), cambió de una vez a repetida (o al revés) después
 * de ese día, o el día ya salió de su historial (`hechas` guarda las últimas 60 fechas).
 */
export function energiaVigente(energia: readonly MovimientoEnergia[], tareas: readonly Tarea[] | undefined): MovimientoEnergia[] {
  if (!tareas?.length || !energia.length) return energia as MovimientoEnergia[];
  const porId = new Map(tareas.map((t) => [t.id, t]));
  return energia.filter((m) => {
    if (!m.ref) return true; // el resumen de las antiguas
    const i = m.ref.indexOf("|");
    const t = porId.get(i < 0 ? m.ref : m.ref.slice(0, i));
    if (!t) return true;
    const unaVez = !t.repetir || t.repetir === "nunca";
    if (i < 0) return unaVez ? t.hecha : true;
    if (unaVez) return true;
    const fecha = m.ref.slice(i + 1, i + 11); // el día («id|día», o «id|día|2» si la tarea se hizo dos veces ese día)
    const hechas = t.hechas ?? [];
    if (hechas.includes(fecha)) return true;
    return hechas.length >= 60 && fecha < hechas[0]; // ya salió del historial: no se sabe
  });
}

// ---------- Todo junto, para las pantallas ----------

export interface EstadoRegalon {
  regalon: Regalon;
  animal: InfoAnimal;
  /** 0–100, entera. */
  energia: number;
  nivel: NivelEnergia;
  /** Es el horario de noche de la familia: duerme (aparte del nivel, que sigue valiendo). */
  durmiendo: boolean;
  /** «durmiendo» de noche; si no, el nivel. */
  animo: Animo;
  /** La frase del ánimo («A Pudú le queda poca energía: ¡haz una tarea para darle!»). */
  texto: string;
  /** Tareas que le dieron energía hoy. */
  hoy: number;
  /** Tareas que le han dado energía desde que se adoptó. */
  tareas: number;
  etapa: InfoEtapa;
  detalles: InfoDetalle[];
  siguiente: Siguiente | null;
}

/**
 * Todo lo del regalón ahora, a partir de lo guardado: la energía (de las tareas que siguen hechas: energiaVigente),
 * el nivel, si duerme, el ánimo y su frase, las tareas de hoy y las totales, la etapa y los detalles ganados.
 */
export function estadoRegalon(
  regalon: Regalon,
  estado: { energia?: readonly MovimientoEnergia[]; tareas?: readonly Tarea[]; ajustes: Pick<Ajustes, "nocheDesde" | "nocheHasta"> },
  ahora: number = Date.now(),
): EstadoRegalon {
  const energia = energiaVigente(estado.energia ?? [], estado.tareas);
  const ajustes = estado.ajustes;
  const dias = energiaPorDia(regalon, energia, ahora, 1);
  const e = dias[0].energia;
  const nivel = nivelDe(e);
  const durmiendo = esHoraDeDormir(ajustes, ahora);
  const animo: Animo = durmiendo ? "durmiendo" : nivel;
  const tareas = tareasHechas(regalon, energia, ahora);
  return {
    regalon,
    animal: infoAnimal(regalon.animal),
    energia: e,
    nivel,
    durmiendo,
    animo,
    texto: textoAnimo(animo, regalon.nombre),
    hoy: dias[0].tareas,
    tareas,
    ...crecimiento(tareas),
  };
}

// ---------- Quién tiene regalón ----------

/** Los regalones de personas que existen (los de alguien que ya no está en la familia se ignoran), uno por persona. */
export function regalonesActivos(estado: Pick<EstadoApp, "regalones" | "miembros">): Regalon[] {
  const l = estado.regalones;
  if (!l?.length) return [];
  const ids = new Set(estado.miembros.map((m) => m.id));
  const vistos = new Set<string>();
  return l.filter((r) => ids.has(r.miembroId) && !vistos.has(r.miembroId) && !!vistos.add(r.miembroId));
}

export const regalonDe = (estado: Pick<EstadoApp, "regalones" | "miembros">, miembroId: string | undefined): Regalon | undefined =>
  miembroId ? regalonesActivos(estado).find((r) => r.miembroId === miembroId) : undefined;

export const hayRegalones = (estado: Pick<EstadoApp, "regalones" | "miembros">): boolean => regalonesActivos(estado).length > 0;

/**
 * «Quien pueda»: ¿hay que preguntar quién la hizo? Hoy se pregunta sólo si da estrellas; con regalones activos,
 * siempre (la energía es de quien la hizo). Si nadie tiene regalón es exactamente lo de antes.
 */
export function preguntarQuienHizo(t: Pick<Tarea, "miembroId" | "estrellas">, estado: Pick<EstadoApp, "regalones" | "miembros">): boolean {
  return !t.miembroId && estado.miembros.length > 0 && ((t.estrellas ?? 0) > 0 || hayRegalones(estado));
}

// ---------- Cambios en las colecciones (puros: van dentro de `actualizar`) ----------

/**
 * Anota la energía de una tarea recién marcada. Queda **una** por tarea (y día): lo que hubiera con la misma `ref`, de
 * quien sea, se reemplaza por este movimiento, que trae un id nuevo. Así, dos equipos que marcan la misma tarea a la
 * vez (el segundo rehace su cambio sobre lo del primero) dan una sola vez, y un equipo que la desmarca a la vez sin
 * haber visto esta marca no la borra (`sinEnergia` sólo quita los ids que ese equipo veía): una tarea que queda hecha
 * nunca queda sin su energía, en el orden que sea que la nube reciba las tareas y la energía.
 */
export function conEnergia(lista: readonly MovimientoEnergia[] | undefined, m: MovimientoEnergia): MovimientoEnergia[] {
  const l = lista ?? [];
  return [...l.filter((x) => x.id !== m.id && !(m.ref && x.ref === m.ref)), m];
}

/**
 * Quita la energía de una tarea al desmarcarla (de quien sea que la hizo). Con `ids`, sólo esos movimientos: los que
 * veía el equipo que la desmarcó. Uno anotado a la vez en otro equipo se queda; si la tarea terminó desmarcada no
 * cuenta igual (`energiaVigente`) y si terminó hecha, es su energía.
 */
export const sinEnergia = (lista: readonly MovimientoEnergia[] | undefined, ref: string, ids?: ReadonlySet<string>): MovimientoEnergia[] =>
  (lista ?? []).filter((m) => m.ref !== ref || (ids !== undefined && !ids.has(m.id)));

/**
 * Cambia la referencia (una tarea que pasa de una vez a repetirse, o al revés): ni se duplica ni se pierde. Si ya hay
 * energía con la referencia nueva de una tarea de una vez (`a` sin día: la de otro día, de cuando la tarea era de una
 * vez), ésa pasa a la ref de su día: no quedan dos con la misma ref (normalizar dejaría una sola) y, con la tarea de
 * una vez, una ref con día siempre vale.
 */
export function moverEnergia(lista: readonly MovimientoEnergia[] | undefined, de: string, a: string): MovimientoEnergia[] {
  const l = lista ?? [];
  const choca = !a.includes("|") && l.some((m) => m.ref === de);
  return l.map((m) => {
    if (m.ref === de) return { ...m, ref: a };
    const d = choca && m.ref === a ? diaDe(m.fecha) : null;
    return d ? { ...m, ref: `${a}|${d}` } : m;
  });
}

/** ¿Ese movimiento es de esa tarea? (de una vez: ref = id; repetida: ref = id|día) */
export const esDeTarea = (m: Pick<MovimientoEnergia, "ref">, tareaId: string): boolean =>
  !!m.ref && (m.ref === tareaId || m.ref.startsWith(`${tareaId}|`));

const esDeUnaVez = (t: Pick<Tarea, "repetir">) => !t.repetir || t.repetir === "nunca";

/**
 * Sin la energía de la tarea `t` que no vale, según cómo está `t` (energiaVigente): la de una marca que se deshizo
 * (dos toques casi juntos, o un equipo con la versión anterior que la desmarcó). Si la tarea se borra o pasa de una
 * vez a repetida, esa energía volvería a contar, porque ya no se puede saber que no valía: se quita antes. Si no hay
 * nada que quitar devuelve la misma lista (sin regalones no se guarda nada nuevo).
 */
export function sinEnergiaQueNoVale(lista: readonly MovimientoEnergia[] | undefined, t: Tarea): MovimientoEnergia[] {
  const l = (lista ?? []) as MovimientoEnergia[];
  const deEsta = l.filter((m) => esDeTarea(m, t.id));
  if (!deEsta.length) return l;
  const vale = new Set(energiaVigente(deEsta, [t]).map((m) => m.id));
  return deEsta.every((m) => vale.has(m.id)) ? l : l.filter((m) => !esDeTarea(m, t.id) || vale.has(m.id));
}

/** ¿Hay energía de la tarea `t` que no vale? (EditorTarea → Borrar sólo guarda la energía si la hay) */
export const hayEnergiaQueNoVale = (lista: readonly MovimientoEnergia[] | undefined, t: Tarea): boolean =>
  !!lista?.length && sinEnergiaQueNoVale(lista, t) !== lista;

/**
 * La energía de una tarea que pasa de una vez a repetida o al revés (EditorTarea → Guardar; `mover` lo calcula
 * planEditar): 1) se quita la que no valía con la tarea de `antes` (si no, volvería a contar); 2) de repetida a una
 * vez, la de cuando la tarea era de una vez (ref sin día, de otro día) pasa a la ref de su día, que con la tarea de una
 * vez siempre vale (si no, dejaría de contar o chocaría con la de hoy); 3) la de hoy cambia de ref (`mover`). La
 * energía ganada ni se duplica ni se pierde.
 */
export function energiaAlEditar(
  lista: readonly MovimientoEnergia[] | undefined,
  antes: Tarea,
  mover: readonly [string, string] | null,
): MovimientoEnergia[] {
  const l = sinEnergiaQueNoVale(lista, antes);
  if (!l.some((m) => esDeTarea(m, antes.id))) return l;
  const aUnaVez = !esDeUnaVez(antes);
  let movida: MovimientoEnergia | null = null;
  const r = l.map((m) => {
    if (mover && !movida && m.ref === mover[0]) return (movida = { ...m, ref: mover[1] });
    const d = aUnaVez && m.ref === antes.id ? diaDe(m.fecha) : null;
    return d ? { ...m, ref: `${antes.id}|${d}` } : m;
  });
  // Nunca dos con la misma ref (normalizar dejaría una sola): la de hoy se queda con la suya y otra que choque (una
  // tarea hecha de una vez y también como repetida el mismo día) pasa a «id|día|2», que vale igual que la de su día.
  const hoyRef = (movida as MovimientoEnergia | null)?.ref; // (asignada dentro del map: TS no lo ve)
  const usadas = new Set<string>(hoyRef ? [hoyRef] : []);
  return r.map((m) => {
    if (m === movida || !m.ref || !esDeTarea(m, antes.id)) return m;
    if (!usadas.has(m.ref)) {
      usadas.add(m.ref);
      return m;
    }
    const dia = m.ref.includes("|") ? m.ref.slice(antes.id.length + 1, antes.id.length + 11) : (diaDe(m.fecha) ?? "");
    let k = 2;
    let ref = `${antes.id}|${dia}|${k}`;
    while (usadas.has(ref)) ref = `${antes.id}|${dia}|${++k}`;
    usadas.add(ref);
    return { ...m, ref };
  });
}

/** Días que se guardan los movimientos de energía uno por uno; los de antes se juntan en uno por persona. */
export const GUARDAR_DIAS = 90;
/** Tope de movimientos sueltos (unos 30 al día en total): los más antiguos que eso también se juntan. */
export const MAX_ENERGIA = 3000;

/** Id del resumen de las tareas antiguas de una persona. */
export const idResumen = (miembroId: string) => `ene-resumen-${miembroId}`;

/**
 * Junta en un resumen por persona (sin `ref`, con `n` = cuántas tareas) los movimientos de hace más de 90 días y los
 * que pasen del tope: la colección no crece sin fin y lo que creció cada regalón no se pierde. Determinista e
 * idempotente (juntar lo ya juntado da lo mismo). Si no hay nada que juntar devuelve la misma lista.
 */
export function compactarEnergia(lista: readonly MovimientoEnergia[], ahora: number = Date.now()): MovimientoEnergia[] {
  const corte = sumarDias(diaDeAhora(ahora), -GUARDAR_DIAS);
  const viejas: MovimientoEnergia[] = [];
  let sueltas: MovimientoEnergia[] = [];
  for (const m of lista) {
    const d = diaDe(m.fecha);
    (!m.ref || !d || d < corte ? viejas : sueltas).push(m);
  }
  if (sueltas.length > MAX_ENERGIA) {
    const orden = [...sueltas].sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
    const sobran = new Set(orden.slice(0, sueltas.length - MAX_ENERGIA));
    for (const m of sobran) viejas.push(m); // uno por uno: con `push(...sobran)` un respaldo enorme se cae (pila)
    sueltas = sueltas.filter((m) => !sobran.has(m));
  }
  // Ya está compactada: sólo resúmenes (uno por persona, con su id), primero, y ninguna suelta antigua.
  const personas = new Set(viejas.map((m) => m.miembroId));
  if (
    viejas.length === personas.size &&
    viejas.every((m, i) => !m.ref && m.id === idResumen(m.miembroId) && lista[i] === m)
  )
    return lista as MovimientoEnergia[];
  const resumen = new Map<string, { n: number; fecha: string; t: number }>();
  for (const m of viejas) {
    const r = resumen.get(m.miembroId) ?? { n: 0, fecha: m.fecha, t: -Infinity };
    r.n += m.ref ? 1 : Math.max(1, m.n ?? 1);
    const t = Date.parse(m.fecha);
    if (t > r.t) {
      r.t = t;
      r.fecha = m.fecha;
    }
    resumen.set(m.miembroId, r);
  }
  return [...[...resumen].map(([miembroId, r]) => ({ id: idResumen(miembroId), miembroId, fecha: r.fecha, n: r.n })), ...sueltas];
}

/**
 * Adopta un regalón para una persona. Si ya tiene uno (otro equipo lo adoptó recién) lo cambia: queda uno solo, con
 * el id y la fecha del primero. El nombre se limpia (y si queda vacío, es el del animal).
 */
export function conAdoptado(
  lista: readonly Regalon[] | undefined,
  nuevo: { id: string; miembroId: string; animal: AnimalRegalon; nombre: string; desde: string },
): Regalon[] {
  const l = lista ?? [];
  const animal = esAnimal(nuevo.animal) ? nuevo.animal : ANIMAL_POR_OMISION;
  const nombre = nombreRegalon(nuevo.nombre, animal);
  if (l.some((r) => r.miembroId === nuevo.miembroId)) return l.map((r) => (r.miembroId === nuevo.miembroId ? { ...r, animal, nombre } : r));
  return [...l, { id: nuevo.id, miembroId: nuevo.miembroId, animal, nombre, desde: nuevo.desde }];
}

/** Cambia el nombre o el animal (la energía y lo que creció siguen igual). */
export function conCambio(lista: readonly Regalon[] | undefined, id: string, cambios: { nombre?: string; animal?: AnimalRegalon }): Regalon[] {
  return (lista ?? []).map((r) => {
    if (r.id !== id) return r;
    const animal = cambios.animal && esAnimal(cambios.animal) ? cambios.animal : r.animal;
    return { ...r, animal, nombre: cambios.nombre !== undefined ? nombreRegalon(cambios.nombre, animal) : r.nombre };
  });
}

/** Quita el regalón de una persona. */
export const sinRegalon = (lista: readonly Regalon[] | undefined, miembroId: string): Regalon[] => (lista ?? []).filter((r) => r.miembroId !== miembroId);

/** Quita la energía de una persona (al quitar su regalón: si después adopta otro, parte de cero). */
export const sinEnergiaDe = (lista: readonly MovimientoEnergia[] | undefined, miembroId: string): MovimientoEnergia[] =>
  (lista ?? []).filter((m) => m.miembroId !== miembroId);
