// Cantidades de cocina: un solo lector para todo lo que se escribe a mano (el editor de recetas, Compras a
// mano y las cantidades en palabras que devuelve Gemini) y un solo formato para mostrarlas (recetas, lista de
// compras y Compras).
//
// Lo que se entiende: 2 · 0,5 · 0.5 · ,5 · 1.000 (mil) · 1/2 · 3/2 · ½ ¼ ¾ ⅓ ⅔ ⅛ · 1½ · 1 ½ · 1 1/2 · 1-1/2 ·
// 1 y 1/2 · 1 y ½ · «media» · «medio» · «un cuarto» · «tres cuartos» · «un tercio» · «dos tercios» ·
// «un octavo» · «una y media» · «dos y cuarto» · «1 y media» · «un par» · «media docena» · «una docena» · «dos».
// Lo que no: rangos («2-3»), negativos, cero donde no corresponde y cantidades imposibles (con un aviso que
// dice qué escribir).
//
// Cómo se muestran: g, kg, ml y l con coma decimal («1,5 kg», «0,25 litros», «1.500 g»); lo demás (taza, cda.,
// cdta., pizca y lo que se cuenta) con fracciones de cocina («½ taza», «1 ½ tazas», «¾ cda.»), y con coma sólo
// si no es una fracción de cocina («0,4 tazas»). Singular con 1 o con una fracción sola.

import type { Unidad } from "./datos/tipos";

// ---------- Leer ----------

/** Fracciones escritas con un solo carácter. */
export const GLIFOS: Record<string, number> = {
  "½": 1 / 2,
  "¼": 1 / 4,
  "¾": 3 / 4,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 1 / 8,
  "⅜": 3 / 8,
  "⅝": 5 / 8,
  "⅞": 7 / 8,
  "⅕": 1 / 5,
  "⅖": 2 / 5,
  "⅗": 3 / 5,
  "⅘": 4 / 5,
  "⅙": 1 / 6,
  "⅚": 5 / 6,
};
const CLASE_GLIFOS = Object.keys(GLIFOS).join("");

/** Números en palabras (los de cocina). */
const ENTEROS: Record<string, number> = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40, cincuenta: 50, cien: 100, ciento: 100, doscientos: 200,
  doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, quinientos: 500, quinientas: 500, mil: 1000,
};
/** «cuarto», «tercio», «octavo» (con su plural) → el denominador. */
const PARTES: Record<string, number> = { medio: 2, media: 2, medios: 2, medias: 2, tercio: 3, tercios: 3, cuarto: 4, cuartos: 4, octavo: 8, octavos: 8 };

/** Minúsculas, sin tildes, sin espacios de sobra; las barras de fracción raras pasan a «/». */
function limpiar(t: string): string {
  return t
    .normalize("NFC")
    .replace(/[⁄∕／]/g, "/")
    .replace(/[   ]/g, " ")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const PALABRA_ENTERA = Object.keys(ENTEROS).join("|");
const PALABRA_PARTE = Object.keys(PARTES).join("|");

/**
 * Número escrito en Chile, sin fracciones: «2», «0,5», «0.5», «,5», «1.000» (mil), «1.500,5».
 * El punto separa miles sólo si después vienen grupos de 3 y no parte con 0 («0.500» es medio, «1.000» son mil).
 */
function decimal(s: string): number {
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "");
  return Number(s.replace(",", "."));
}

type Prefijo = { valor: number; largo: number; negativo?: boolean; rango?: boolean; docena?: boolean };

const RE = {
  // 1 1/2 · 1-1/2 · 1 y 1/2 · 1½ · 1 ½ · 1 y ½ («12/3» es una fracción, no 1 y 2/3: con barra hace falta separar)
  mixto: new RegExp(`^(\\d+)(?:(?:\\s*-\\s*|\\s+y\\s+|\\s+)(\\d+)\\s*/\\s*(\\d+)|(?:\\s+y\\s+|\\s*)([${CLASE_GLIFOS}]))`),
  // 1 y media · 2 y cuarto · 1 y tres cuartos · 1 y un tercio
  mixtoPalabras: new RegExp(`^(\\d+|${PALABRA_ENTERA})\\s+y\\s+(?:(un|una|${PALABRA_ENTERA})\\s+)?(${PALABRA_PARTE})(?![a-z])`),
  fraccion: /^(\d+)\s*\/\s*(\d+)/,
  glifo: new RegExp(`^[${CLASE_GLIFOS}]`),
  numero: /^(?:[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?|\d+(?:[.,]\d+)?|[.,]\d+)/,
  // media · medio · un cuarto · tres cuartos · dos tercios · un medio · media docena · un par · una docena
  partes: new RegExp(`^(?:(un|una|${PALABRA_ENTERA})\\s+)?(${PALABRA_PARTE})(?![a-z])`),
  entero: new RegExp(`^(${PALABRA_ENTERA})(?![a-z])`),
};

/**
 * La cantidad del comienzo de `t` (ya limpio) y cuántos caracteres ocupa, o null si no empieza con una.
 * `docena` y `par` se aplican después de un número («media docena» = 6, «un par» = 2).
 */
function prefijo(t: string): Prefijo | null {
  let s = t;
  let largo = 0;
  let negativo = false;
  const signo = /^(?:≈\s*|~\s*|aprox\.?\s*|aproximadamente\s+|como\s+|unos?\s+(?=\d))/;
  const ms = s.match(signo);
  if (ms) {
    s = s.slice(ms[0].length);
    largo += ms[0].length;
  }
  if (/^[-−–]\s*(?=[\d.,½¼¾⅓⅔⅛]|[a-z])/.test(s)) {
    const m = s.match(/^[-−–]\s*/)!;
    negativo = true;
    s = s.slice(m[0].length);
    largo += m[0].length;
  }
  let valor: number | null = null;
  let usado = 0;
  let m: RegExpMatchArray | null;
  if ((m = s.match(RE.mixto))) {
    const den = m[3] ? Number(m[3]) : 1;
    const frac = m[4] ? GLIFOS[m[4]] : den ? Number(m[2]) / den : NaN;
    // «1 3/2» o «1 2/2» no son una fracción mixta.
    if (m[4] || (Number(m[2]) < den && den > 0)) {
      valor = Number(m[1]) + frac;
      usado = m[0].length;
    }
  }
  if (valor == null && (m = s.match(RE.mixtoPalabras))) {
    const ent = /^\d+$/.test(m[1]) ? Number(m[1]) : ENTEROS[m[1]];
    const num = m[2] ? ENTEROS[m[2]] : 1;
    const den = PARTES[m[3]];
    // «una y media», «dos y cuarto», «1 y tres cuartos». «Y medio» es ½ (no 1 / 2 de algo).
    valor = ent + (den === 2 ? 0.5 : num / den);
    usado = m[0].length;
  }
  if (valor == null && (m = s.match(RE.fraccion))) {
    valor = Number(m[2]) ? Number(m[1]) / Number(m[2]) : NaN;
    usado = m[0].length;
  }
  if (valor == null && (m = s.match(RE.glifo))) {
    valor = GLIFOS[m[0]];
    usado = m[0].length;
  }
  if (valor == null && (m = s.match(RE.numero))) {
    // «1.5», «1,5», «1.000». Un número seguido de otro dígito tras un punto raro («1.5.3») no es un número.
    if (/^[.,]?\d*[.,]\d+[.,]\d/.test(s) && !/^[1-9]\d{0,2}(\.\d{3})+/.test(s)) return null;
    valor = decimal(m[0]);
    usado = m[0].length;
  }
  if (valor == null && (m = s.match(RE.partes))) {
    const num = m[1] ? ENTEROS[m[1]] : 1;
    const den = PARTES[m[2]];
    // «un medio» = ½; «tres cuartos» = ¾; «media» = ½.
    valor = num / den;
    usado = m[0].length;
  }
  if (valor == null && (m = s.match(RE.entero))) {
    valor = ENTEROS[m[1]];
    usado = m[0].length;
  }
  if (valor == null) return null;
  s = s.slice(usado);
  largo += usado;
  // «media docena», «1 docena», «un par».
  const d = s.match(/^\s*(?:de\s+)?(docenas?|par(?:es)?)(?![a-z])/);
  let docena = false;
  if (d) {
    valor *= d[1].startsWith("docena") ? 12 : 2;
    largo += d[0].length;
    s = s.slice(d[0].length);
    docena = true;
  }
  // ¿Viene un rango? «2-3», «2 a 3», «2 o 3».
  const r = s.match(new RegExp(`^\\s*(?:-|–|a|o)\\s*(?=\\d|[${CLASE_GLIFOS}]|(?:${PALABRA_ENTERA}|${PALABRA_PARTE})(?![a-z]))`));
  return { valor, largo, ...(negativo ? { negativo } : {}), ...(r ? { rango: true } : {}), ...(docena ? { docena } : {}) };
}

/** Lo máximo que se acepta en cada unidad (más es casi seguro un error de tipeo). */
export const MAXIMO: Record<Unidad, number> = {
  g: 50000,
  kg: 100,
  ml: 50000,
  l: 100,
  unidad: 500,
  taza: 100,
  cda: 200,
  cdta: 200,
  diente: 200,
  atado: 50,
  lata: 100,
  paquete: 100,
  pizca: 20,
  "al gusto": 0,
};

export type Lectura = { ok: true; valor: number | null } | { ok: false; error: string };

const EJEMPLO = "Escribe un número como 2, ½, 1 ½ o 0,5.";

/**
 * Lee una cantidad escrita a mano. Vacío = sin cantidad (`valor: null`).
 * `cero`: si se acepta 0 (en una receta no: sin cantidad se deja vacío o «al gusto»).
 * `unidad`: para rechazar cantidades imposibles («5000 tazas»).
 */
export function leerCantidad(texto: string, op: { cero?: boolean; unidad?: Unidad } = {}): Lectura {
  const t = limpiar(texto);
  if (!t) return { ok: true, valor: null };
  const p = prefijo(t);
  if (!p || p.largo < t.length) {
    if (p?.rango || /^\d+([.,]\d+)?\s*(?:-|–|a|o)\s*\d/.test(t)) return { ok: false, error: "Escribe un solo número (por ejemplo, el mayor)." };
    return { ok: false, error: `No se entiende «${texto.trim().slice(0, 20)}». ${EJEMPLO}` };
  }
  if (!Number.isFinite(p.valor)) return { ok: false, error: `No se entiende «${texto.trim().slice(0, 20)}». ${EJEMPLO}` };
  if (p.negativo && p.valor !== 0) return { ok: false, error: "La cantidad no puede ser negativa." };
  if (p.valor === 0 && !op.cero) return { ok: false, error: "Tiene que ser más que 0. Si no lleva cantidad, déjalo vacío." };
  const max = op.unidad ? MAXIMO[op.unidad] : 100000;
  // «unidad» no tiene palabra («como mucho 500»): el espacio va sólo si hay palabra.
  const conPalabra = (n: number) => {
    const palabra = op.unidad ? palabraUnidad(op.unidad, n) : "";
    return `${formatoNumero(n, op.unidad ?? "g")}${palabra ? ` ${palabra}` : ""}`;
  };
  if (op.unidad !== "al gusto" && p.valor > max) return { ok: false, error: `Es demasiado: revisa la cantidad (como mucho ${conPalabra(max)}).` };
  // Tan poco que se mostraría «0 kg» o «0 tazas» (y al volver a leerlo diría «tiene que ser más que 0»).
  // «⅛ cda.» ya trae su punto: no se le pone otro («⅛ cda..»).
  const min = op.unidad ? MINIMO[op.unidad] : 0;
  if (p.valor > 0 && p.valor < min - 1e-9) return { ok: false, error: conPunto(`Es muy poco para medirlo: como mínimo ${conPalabra(min)}`) };
  return { ok: true, valor: p.valor };
}

/** El punto final de una oración, si no lo trae ya («… como mínimo ⅛ cda.» no lleva otro). */
const conPunto = (t: string) => (/\.\s*$/.test(t) ? t.trimEnd() : `${t}.`);

/**
 * Lo mínimo que se acepta en cada unidad: menos se mostraría como 0 («0 kg», «0 tazas»). En tazas, cucharadas y
 * lo que se cuenta, ⅛ (la fracción de cocina más chica); en kg y litros, 0,01 (10 g); en g y ml, 0,1.
 */
export const MINIMO: Record<Unidad, number> = {
  g: 0.1,
  kg: 0.01,
  ml: 0.1,
  l: 0.01,
  unidad: 1 / 8,
  taza: 1 / 8,
  cda: 1 / 8,
  cdta: 1 / 8,
  diente: 1 / 8,
  atado: 1 / 8,
  lata: 1 / 8,
  paquete: 1 / 8,
  pizca: 1 / 8,
  "al gusto": 0,
};

/** La cantidad con que empieza un texto libre («1 1/2 kg de papas»): el valor y el resto, o null. */
export function cantidadAlComienzo(
  texto: string,
): { valor: number; resto: string; pegado: boolean; palabras: boolean; docena: boolean } | null {
  const original = texto.trim().replace(/\s+/g, " ");
  const t = limpiar(original);
  const p = prefijo(t);
  if (!p || p.negativo || p.rango || !Number.isFinite(p.valor) || p.valor <= 0) return null;
  // `limpiar` no cambia el largo de lo que se lee como número (sólo tildes y espacios, que ya se juntaron).
  const resto = original.slice(p.largo);
  return { valor: p.valor, resto: resto.trim(), pegado: !/^\s/.test(resto), palabras: /^[a-z]/.test(t), docena: !!p.docena };
}

// ---------- Mostrar ----------

const FRACCIONES_COCINA: [number, string][] = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [1 / 2, "½"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
];

/** El glifo de una parte fraccionaria que está a menos de `tol` de una fracción de cocina, o null. */
function glifoDe(parte: number, tol = 0.012): string | null {
  for (const [v, g] of FRACCIONES_COCINA) if (Math.abs(parte - v) <= tol) return g;
  return null;
}

const fmtDec = (max: number, miles = true) => new Intl.NumberFormat("es-CL", { maximumFractionDigits: max, useGrouping: miles });
const DEC2 = fmtDec(2);
const DEC2_SIN_MILES = fmtDec(2, false);

/** Unidades métricas: con coma decimal, nunca con fracción. */
export const METRICAS = new Set<Unidad>(["g", "kg", "ml", "l"]);

/** Entero y fracción de cocina si `n` es eso («1 ½», «¾», «3»), o null. */
export function enFraccion(n: number): { entero: number; glifo: string | null } | null {
  if (!(n > 0) || !Number.isFinite(n)) return null;
  const ent = Math.floor(n + 1e-9);
  const parte = n - ent;
  if (parte < 0.005) return { entero: ent, glifo: null };
  if (parte > 0.995) return { entero: ent + 1, glifo: null };
  const g = glifoDe(parte);
  return g ? { entero: ent, glifo: g } : null;
}

/** Sólo el número, como se lee en la unidad: «1 ½», «¾», «0,4», «1,5», «1.500». */
export function formatoNumero(n: number, unidad: Unidad, op: { miles?: boolean } = {}): string {
  const dec = op.miles === false ? DEC2_SIN_MILES : DEC2;
  if (METRICAS.has(unidad)) return dec.format(n);
  const f = enFraccion(n);
  if (!f) return dec.format(n);
  if (!f.glifo) return dec.format(f.entero);
  return f.entero ? `${dec.format(f.entero)} ${f.glifo}` : f.glifo;
}

/** Para el campo de cantidad del editor: lo guardado con coma o fracción («1 ½», «0,5»), sin separador de miles. */
export function textoParaEditar(n: number | null, unidad: Unidad): string {
  if (n == null) return "";
  return formatoNumero(n, unidad, { miles: false });
}

const FORMAS: Record<Unidad, [string, string]> = {
  g: ["g", "g"],
  kg: ["kg", "kg"],
  ml: ["ml", "ml"],
  l: ["litro", "litros"],
  unidad: ["", ""],
  taza: ["taza", "tazas"],
  cda: ["cda.", "cdas."],
  cdta: ["cdta.", "cdtas."],
  diente: ["diente", "dientes"],
  atado: ["atado", "atados"],
  lata: ["lata", "latas"],
  paquete: ["paquete", "paquetes"],
  pizca: ["pizca", "pizcas"],
  "al gusto": ["al gusto", "al gusto"],
};

/**
 * ¿Va en singular? Con exactamente 1, o con una fracción sola («½ taza», «¾ cda.»). «1 ½ tazas», «0,4 tazas»
 * y «0,5 litros» van en plural.
 */
export function esSingular(n: number, unidad: Unidad): boolean {
  if (Math.abs(n - 1) < 0.005) return true;
  if (METRICAS.has(unidad) || n > 1) return false;
  const f = enFraccion(n);
  return !!f && f.entero === 0 && !!f.glifo;
}

export function palabraUnidad(unidad: Unidad, n: number): string {
  const [s, p] = FORMAS[unidad];
  return esSingular(n, unidad) ? s : p;
}

/** «½ taza», «1 ½ tazas», «1,5 kg», «2 dientes», «3» (unidades), «al gusto». */
export function textoCantidad(cantidad: number | null, unidad: Unidad): string {
  if (unidad === "al gusto" || cantidad == null) return "al gusto";
  const num = formatoNumero(cantidad, unidad);
  const palabra = palabraUnidad(unidad, cantidad);
  return palabra ? `${num} ${palabra}` : num;
}

// ---------- Redondeo a medidas de cocina (sólo al cambiar las porciones) ----------

/** Lo que no se parte: huevos, cubos de caldo, sobres, hojas de laurel, clavos de olor… */
const NO_SE_PARTE = /(^| )(huevos?|cubos?|sobres?|hojas?|clavos?|bolsitas?|yemas?|claras?|marraquetas?|hallullas?|panes?|tortillas?|laminas?|rodajas?)( |$)/;
/** Lo grande que sí se compra o se usa por mitades o cuartos: zapallo, repollo, pollo, palta, limón… */
const SE_PARTE =
  /(^| )(zapallos?|zapallitos?|repollos?|lechugas?|sandias?|melon(es)?|pinas?|coliflor(es)?|brocolis?|pollos?|paltas?|pimenton(es)?|pepinos?|limon(es)?|apios?|camotes?)( |$)/;

const sinTildes = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** El múltiplo de `paso` más cercano (`min` como mínimo). */
const cercano = (n: number, paso: number, min = paso) => Math.max(min, Math.round(n / paso + 1e-9) * paso);

/** La fracción de cocina (cuartos o tercios) más cercana. */
function fraccionCocina(n: number, conOctavo = false): number {
  const cands = new Set<number>();
  const base = Math.floor(n);
  for (const e of [base - 1, base, base + 1]) {
    if (e < 0) continue;
    for (const f of [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, ...(conOctavo && e === 0 ? [1 / 8] : [])]) cands.add(e + f);
  }
  let mejor = conOctavo ? 1 / 8 : 1 / 4;
  for (const c of cands) if (c > 0 && Math.abs(c - n) < Math.abs(mejor - n) - 1e-9) mejor = c;
  return mejor;
}

/**
 * Una cantidad escalada, llevada a algo que se puede medir en la cocina. Al mostrar la receta en sus propias
 * porciones NO se usa: ahí va lo que dice la receta, exacto.
 * - g y ml: de a 50 desde 200 y de a 25 bajo 200 (lo que se pesa en la cocina); lo muy poco (vainilla, levadura),
 *   de a 5 bajo 25 y de a 1 bajo 10.
 * - kg y l: de a 0,05 (bajo 0,1, con dos decimales).
 * - taza, cda.: la fracción más cercana (cuartos o tercios); desde 5, de a ½; desde 10, enteros.
 * - cdta. y pizca: igual, y también ⅛ bajo 1.
 * - Lo que se cuenta: dientes y lo que no se parte (huevos, cubos, sobres, hojas), entero y como mínimo 1;
 *   atados y manojos de a ½; latas y paquetes de a ½; lo grande que se parte (zapallo, repollo, pollo, palta,
 *   limón) de a ½ desde 1 y de a ¼ bajo 1; lo demás (papas, cebollas, choclos, tomates) entero desde 1 y ½ bajo 1.
 */
export function redondeoCocina(n: number, unidad: Unidad, nombre = ""): number {
  if (!(n > 0) || !Number.isFinite(n)) return 0;
  switch (unidad) {
    case "g":
    case "ml":
      if (n < 10) return cercano(n, 1);
      if (n < 25) return cercano(n, 5);
      if (n < 200) return cercano(n, 25);
      return cercano(n, 50);
    case "kg":
    case "l":
      if (n < 0.1) return Math.max(0.01, Math.round(n * 100) / 100);
      return Math.round(cercano(n, 0.05) * 100) / 100;
    case "taza":
    case "cda":
      if (n >= 10) return cercano(n, 1);
      if (n >= 5) return cercano(n, 0.5);
      return fraccionCocina(n);
    case "cdta":
    case "pizca":
      if (n >= 10) return cercano(n, 1);
      if (n >= 5) return cercano(n, 0.5);
      return fraccionCocina(n, true);
    case "diente":
      return cercano(n, 1);
    case "atado":
      return cercano(n, 0.5);
    case "lata":
    case "paquete":
      return cercano(n, 0.5);
    case "unidad": {
      const n0 = sinTildes(nombre);
      if (NO_SE_PARTE.test(n0)) return cercano(n, 1);
      if (SE_PARTE.test(n0)) return n < 1 ? cercano(n, 0.25) : cercano(n, 0.5);
      return n < 1 ? cercano(n, 0.5) : cercano(n, 1);
    }
    default:
      return n;
  }
}

// ---------- Compras a mano ----------

/** Unidades que se entienden al escribir a mano («2 kilos de papas», «1 docena de huevos», «2 cdas. de azúcar»). */
const ALIAS: [RegExp, Unidad, number][] = [
  [/^(kg|kgs|kilos?|kilogramos?)$/i, "kg", 1],
  [/^(g|gr|grs|gramos?)$/i, "g", 1],
  [/^(l|lt|lts|litros?)$/i, "l", 1],
  [/^(ml|cc|mililitros?)$/i, "ml", 1],
  [/^(un|und|unid|unidad(es)?)$/i, "unidad", 1],
  [/^docenas?$/i, "unidad", 12],
  [/^paquetes?$/i, "paquete", 1],
  [/^latas?$/i, "lata", 1],
  [/^atados?$/i, "atado", 1],
  [/^tazas?$/i, "taza", 1],
  [/^dientes?$/i, "diente", 1],
  [/^(cda|cdas|cucharadas?)$/i, "cda", 1],
  [/^(cdta|cdtas|cdita|cditas|cucharaditas?)$/i, "cdta", 1],
  [/^pizcas?$/i, "pizca", 1],
];

/** Además, en una receta: «tarro» es una lata, «tz» una taza, «sobre», «caja» o «pack» un paquete (ver aliasUnidad). */
const ALIAS_RECETA: [RegExp, Unidad, number][] = [
  [/^(tarros?|tarritos?)$/i, "lata", 1],
  [/^(sobres?|sobrecitos?|bolsas?|bolsitas?|paq|paqs|pqte|pqtes|packs?|sixpacks?|cajas?|cajitas?)$/i, "paquete", 1],
  [/^(tz|tzs)$/i, "taza", 1],
  [/^(cucharaditas?|cditas?|cdtas?|cdta|cucharitas?)$/i, "cdta", 1],
  [/^(cucharadas?|cdas?|cda)$/i, "cda", 1],
  [/^(atados?|atadito)$/i, "atado", 1],
  [/^(k|kl|kgr|kgrs)$/i, "kg", 1],
  [/^(lt|lts|ltr|ltrs)$/i, "l", 1],
  [/^(unidades|unids?|u)$/i, "unidad", 1],
];

/**
 * La unidad de cocina que nombra una palabra («kilos» → kg, «cucharadas» → cda, «tarro» → lata, «docena» → 12
 * unidades), o null. Para leer recetas escritas a mano (lib/varias.ts). `palabra` sin el punto final.
 */
export function aliasUnidad(palabra: string): { unidad: Unidad; factor: number } | null {
  const p = palabra.replace(/\.$/, "");
  const a = ALIAS.find(([re]) => re.test(p)) ?? ALIAS_RECETA.find(([re]) => re.test(p));
  return a ? { unidad: a[1], factor: a[2] } : null;
}

/** «six pack» o «six-pack» se leen como una palabra («sixpack»), para buscarla entre los envases. */
const juntarSixPack = (t: string) => t.replace(/^six[\s-]+(packs?)(?![a-záéíóúñ])/i, "six$1");

/** «y medio», «y media», «y cuarto», «y un cuarto», «y tres cuartos», «y un tercio» después de la unidad. */
export const Y_PARTE = /^y\s+(medio|media|un cuarto|cuarto|tres cuartos|un tercio|tercio)(?![a-záéíóúñ])\s*/i;
/** Cuánto suma cada «y …» de `Y_PARTE` (con la parte en minúsculas). */
export const SUMA_PARTE: Readonly<Record<string, number>> = { medio: 0.5, media: 0.5, "un cuarto": 0.25, cuarto: 0.25, "tres cuartos": 0.75, "un tercio": 1 / 3, tercio: 1 / 3 };

/**
 * La unidad con que empieza lo que sigue a un número, en una receta («kg de papas», «de taza de leche» en «3/4 de
 * taza…», «kilo y medio de papas»). `suma`: lo que agrega un «y medio» después de la unidad (se suma al número
 * antes de multiplicar por el factor: «1 kilo y medio» = 1,5 kg). Sin unidad: `conUnidad` false y el resto tal cual
 * (sin un «de» del comienzo).
 */
export function unidadYResto(resto: string, alias: (p: string) => { unidad: Unidad; factor: number } | null = aliasUnidad): {
  unidad: Unidad;
  factor: number;
  suma: number;
  resto: string;
  conUnidad: boolean;
} {
  const t = resto.trim();
  // «3/4 de taza de leche», «1/2 de kilo de carne»: el «de» entre el número y la unidad.
  const sinDe = juntarSixPack(t.replace(/^de\s+/i, ""));
  const m = /^([a-záéíóúñ]+)\.?(?:\s+|$)(.*)$/i.exec(sinDe);
  const a = m ? alias(m[1]) : null;
  if (m && a) {
    let r = m[2];
    let suma = 0;
    const y = Y_PARTE.exec(r);
    if (y) {
      suma = SUMA_PARTE[y[1].toLowerCase()] ?? 0;
      r = r.slice(y[0].length);
    }
    return { unidad: a.unidad, factor: a.factor, suma, resto: r.replace(/^(?:de|del)\s+/i, "").trim(), conUnidad: true };
  }
  return { unidad: "unidad", factor: 1, suma: 0, resto: t.replace(/^(?:de|del)\s+/i, ""), conUnidad: false };
}

/**
 * La cantidad y la unidad con que empieza un texto de receta («1 kilo y medio de papas» → 1,5 kg y «papas»;
 * «una taza y media» → 1,5 taza; «3/4 de taza de leche» → 0,75 taza). `unidad` null si después del número no
 * viene una unidad («2 huevos»). null si no empieza con una cantidad.
 */
export function cantidadConUnidad(texto: string): { valor: number; unidad: Unidad | null; resto: string; docena: boolean } | null {
  const c = cantidadAlComienzo(texto);
  if (!c) return null;
  const u = unidadYResto(c.resto);
  if (!u.conUnidad) return { valor: c.valor, unidad: null, resto: c.resto, docena: c.docena };
  return { valor: (c.valor + u.suma) * u.factor, unidad: u.unidad, resto: u.resto, docena: c.docena };
}

/**
 * Lo que se escribe a mano en Compras: «2 kg de papas» → { cantidad: 2, unidad: "kg", nombre: "papas" }.
 * Entiende fracciones y mixtos («1 1/2 kg de papas», «½ kg», «1½ kg»), coma o punto («1,5 kg»), cucharadas
 * («2 cdas. de azúcar») y palabras antes de una unidad («medio kilo de carne», «media docena de huevos»,
 * «kilo y medio de papas»). El número puede ir pegado a una unidad («2kg»), pero no a otra palabra («7up» queda
 * tal cual). «3x arroz» o «3 x arroz» son 3 de arroz. Sin un número claro, todo es el nombre.
 */
export function interpretarCompra(texto: string): { nombre: string; cantidad: number | null; unidad: Unidad } {
  const t = texto.trim().replace(/\s+/g, " ");
  const sin = { nombre: t, cantidad: null, unidad: "unidad" as Unidad };
  // «Kilo y medio de papas», «litro y medio de leche»: la unidad va primero.
  const km = t.match(/^(kilos?|litros?)\s+y\s+(medio|un cuarto|cuarto)\s+(?:de\s+)?(.+)$/i);
  if (km) {
    const unidad: Unidad = /^k/i.test(km[1]) ? "kg" : "l";
    return { nombre: km[3].trim(), cantidad: 1 + (/medio/i.test(km[2]) ? 0.5 : 0.25), unidad };
  }
  const c = cantidadAlComienzo(t);
  if (!c || !c.resto) return sin;
  let cantidad = c.valor;
  let unidad: Unidad = "unidad";
  let resto = juntarSixPack(c.resto.replace(/^de\s+/i, ""));
  const w = resto.match(/^([a-záéíóúñ]+)\.?(?:\s+(.*))?$/i);
  // Envases («2 tarros de leche», «3 sobres de té», «1 bolsa de pan», «2 pack cerveza», «1 caja de leche»): el
  // producto es lo que sigue. Una «bolsa de basura» o una «caja de regalo» es el producto mismo.
  const envase = w && !/^(?:de\s+)?(?:basura|aseo|regalo|papel|hielo|dormir|mano)\b/i.test(w[2] ?? "") ? ALIAS_RECETA.find(([re]) => re.test(w[1])) : undefined;
  const alias = w ? (ALIAS.find(([re]) => re.test(w[1])) ?? envase) : undefined;
  // «media docena de huevos»: la docena ya la multiplicó el lector.
  if (w && alias) {
    if (!w[2]) return sin; // «2 kg» sin decir de qué
    unidad = alias[1];
    let r = w[2];
    // «1 kilo y medio de papas», «2 litros y medio de leche».
    const y = Y_PARTE.exec(r);
    if (y) {
      cantidad += SUMA_PARTE[y[1].toLowerCase()] ?? 0;
      r = r.slice(y[0].length);
      if (!r.trim()) return sin;
    }
    cantidad *= alias[2];
    resto = r;
    // Más de lo que cabe en la unidad («1.500 kg de papas»): el punto chileno de miles en kilos o litros es casi
    // seguro una coma («1,500 kg»); si no, se deja sin cantidad para que la persona la revise.
    if (cantidad > MAXIMO[unidad]) {
      if ((unidad === "kg" || unidad === "l") && /^[1-9]\d{0,2}\.\d{3}(?!\d)/.test(t) && cantidad / 1000 <= MAXIMO[unidad]) cantidad /= 1000;
      else return sin;
    }
  } else if (c.palabras && !c.docena) {
    return sin; // «una lechuga», «media luna»: las palabras sólo cuentan delante de una unidad (o «docena»)
  } else if (/^x(\s+|$)/i.test(resto)) {
    resto = resto.replace(/^x\s*/i, ""); // «3x arroz»
  } else if (c.pegado) {
    return sin; // «7up», «4x4»: el número es parte del nombre
  }
  resto = resto.replace(/^de\s+/i, "").trim();
  if (!resto || !(cantidad > 0) || cantidad > MAXIMO[unidad]) return sin;
  return { nombre: resto, cantidad, unidad };
}
