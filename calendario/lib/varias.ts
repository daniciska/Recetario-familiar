// «📋 Varias recetas»: agregar de una vez muchas recetas de la casa con sus INGREDIENTES (para el Menú y la
// lista de compras), sin pasos. Aquí está todo lo que no es pantalla, sin red y determinista:
//
// 1. leerVarias(texto): el lector local. Separa las recetas y lee cada ingrediente con el lector de cantidades
//    de la parte 1 (lib/cantidades.ts) y la categoría con el clasificador de Compras (lib/compras.ts). Entiende:
//    - una línea con nombre e ingredientes: «Cazuela: pollo, zapallo, papas», «Porotos con riendas - 500 g
//      porotos, ¼ zapallo», «Cazuela (pollo, papas)», «Cazuela = …», «Cazuela → …»;
//    - un bloque: el nombre en una línea y debajo un ingrediente por línea («- 2 papas», «• sal», «1 cebolla»),
//      con «Ingredientes:» o sin; «Preparación:» y lo que sigue quedan como pasos (no se pierden);
//    - una lista de nombres solos («Charquicán», «Cazuela, Charquicán», uno por línea, numerada o con viñetas);
//    - lo que se pega de WhatsApp (con la fecha y el nombre de quien lo mandó, *negritas*, emojis), listas
//      numeradas («1. Cazuela…», «1) …», «1️⃣ …»), viñetas, y una planilla (columnas separadas por tabulación:
//      nombre | ingredientes | porciones; la primera fila puede ser de títulos).
//    Lo que no entiende (una oración larga en medio de los ingredientes) queda en `dudosas`: se le pasa a Gemini
//    y, si no hay Gemini, se muestra para completarlo a mano. Nunca inventa: lo que no está escrito no aparece.
// 2. La revisión (tarjetasDe, aplicarSugerencias, recetasAGuardar, deshacerVarias…): una tarjeta por receta, con
//    lo que propuso la app marcado como «sugerido», las recetas que ya existen (saltar / agregar como nueva /
//    completar ingredientes), los repetidos del mismo pegado juntados y los topes.
//
// Las recetas que salen de aquí son recetas normales (lib/datos/tipos.ts, esquema de datos 3, sin campos
// nuevos): lo sugerido queda como un ingrediente más, con «≈» (estimado) si la cantidad la propuso la app.

import type { CategoriaIngrediente, Ingrediente, Receta, Unidad } from "./datos/tipos";
import type { CodigoError } from "./dictados/tipos";
import { GLIFOS, aliasUnidad, cantidadAlComienzo, leerCantidad, MAXIMO, redondeoCocina, unidadYResto } from "./cantidades";
import { adivinarCategoriaIngrediente, claveIngrediente, sinTildes } from "./compras";

// ---------- Topes ----------

/** Recetas por pegado: más se leen, pero sólo se muestran estas (las demás, en el próximo pegado). */
export const MAX_RECETAS = 40;
/** Letras por pegado (≈ 40 recetas con 10 ingredientes cada una, con holgura). */
export const MAX_CARACTERES = 20_000;
/** Ingredientes por receta. */
export const MAX_INGREDIENTES = 40;
/** Largo de un nombre de receta o de ingrediente. */
export const MAX_NOMBRE = 80;
/** Recetas por pedido a Gemini: caben holgadas en el plazo de una función (ver servidor/varias.ts). */
export const TANDA_GEMINI = 5;
/** Líneas dudosas por receta (las que se le pasan a Gemini) y su largo. */
export const MAX_DUDOSAS = 20;
export const MAX_LARGO_LINEA = 200;
/** Porciones de la app (como las de Gemini en normalizar-receta.ts). */
export const MAX_PORCIONES = 100;

// ---------- Tipos ----------

export interface IngredienteLeido {
  nombre: string;
  cantidad: number | null;
  unidad: Unidad;
  categoria: CategoriaIngrediente;
  /** La línea tal como venía (para mostrarla si algo no calza). */
  escrito: string;
  nota?: string;
  /** La cantidad como venía, si no es lo mismo que queda («dos o tres», «un puñado»). */
  comoLoDijo?: string;
  /** La cantidad salió de una medida vaga o de un rango («≈»). */
  estimado?: true;
}

export interface RecetaLeida {
  nombre: string;
  emoji?: string;
  porciones?: number;
  ingredientes: IngredienteLeido[];
  /** Líneas que el lector no entendió (para Gemini o para completar a mano). */
  dudosas: string[];
  pasos: string[];
  /** Cuántas veces venía en el pegado (las repetidas se juntan). */
  veces: number;
}

export interface Lectura {
  recetas: RecetaLeida[];
  /** Recetas que se leyeron pero no caben en este pegado (MAX_RECETAS). */
  sobran: number;
  /** Más letras que MAX_CARACTERES: no se leyó. */
  largo: boolean;
  /** Líneas que no son de ninguna receta (un saludo, «Ingredientes:» sin nombre arriba…): se muestran. */
  sinUsar: string[];
}

// ---------- Texto ----------

const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁠-⁩﻿]/g;

/**
 * WhatsApp exportado o copiado: «[12/11/26, 10:30] Mamá: …», «12/11/26 10:30 - Mamá: …» y, al copiar varios
 * mensajes en Android o en WhatsApp Web, con la hora primero: «[20:15, 12/12/2026] Mamá: …», «[8:15 p. m., …]».
 */
const PREFIJO_WHATSAPP =
  /^(?:\[?\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?|\[\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?\s?m\.?)?,\s*\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\]\s*)[^:\n]{1,40}:\s+/i;
/**
 * Líneas de sistema de WhatsApp (Android y el exportado del iPhone): lo omitido, los adjuntos, lo editado o
 * eliminado y las llamadas.
 */
const LINEA_SISTEMA =
  /^<?(multimedia omitid[oa]|media omitted|(audio|video|sticker|gif|documento|imagen|contacto|ubicaci[oó]n|foto|tarjeta de contacto) omitid[oa]|(adjunto|attached):[^>]*|se edit[oó] este mensaje\.?|este mensaje (fue eliminado|se edit[oó])|mensaje eliminado|eliminaste este mensaje|se elimin[oó] este mensaje|llamada( de voz| de video| perdida)+|videollamada( perdida)?|mensaje de voz)>?\.?$/i;
/** «Cazuela <Se editó este mensaje.>»: la marca de editado al final. */
const EDITADO_AL_FINAL = /\s*<se edit[oó] este mensaje\.?>\s*$/i;

/** El texto parejo: NFC, sin caracteres invisibles, sin espacios duros. Conserva tabulaciones y saltos. */
export function limpiarPegado(t: string): string {
  return t
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL, "")
    .replace(/[   ]/g, " ")
    .replace(/[ ]+$/gm, "");
}

/** Clave para comparar nombres de recetas: sin tildes, mayúsculas, signos ni emojis. */
export function claveNombre(n: string): string {
  return sinTildes(n)
    .replace(/[^a-z0-9ñ ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const EMOJI = /\p{Extended_Pictographic}/u;
const palabras = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const mayuscula = (t: string) => (t ? t.charAt(0).toLocaleUpperCase("es") + t.slice(1) : t);

/** Quita espacios de sobra, comillas y signos sueltos de los extremos. */
function prolijo(t: string): string {
  return t
    .replace(/\s+/g, " ")
    .replace(/^["'«“”‘’\s.,;:·|]+|["'»“”‘’\s,;:·|]+$/g, "")
    .trim();
}

// ---------- Líneas ----------

type Marca = "" | "num" | "vineta" | "emoji" | "negrita";

interface Linea {
  texto: string;
  /** Viñeta, número, emoji o *negrita* al comienzo. */
  marca: Marca;
  /** La viñeta exacta («-», «•», «*»…): dos viñetas distintas son dos niveles. */
  signo: string;
  sangria: number;
  /** El emoji de comida del comienzo, si había («🍲 Cazuela»). */
  emoji?: string;
  /** Terminaba en «:» («Cazuela:»). */
  dosPuntos: boolean;
  /** Era un mensaje de WhatsApp (venía con la fecha y el nombre de quien lo mandó). */
  wsp: boolean;
}

const VINETAS = "-–—•·*▪▫◦●○►▶➤→✓✔☑✗+>";
// La viñeta puede traer el selector de emoji pegado («▪️», «✔️»): es parte de la viñeta.
const RE_VINETA = new RegExp(`^([${VINETAS.replace(/[-\]\\^]/g, "\\$&")}])[\uFE0E\uFE0F]?\\s*(?=\\S)`, "u");
/** Selectores de emoji y uniones sueltos al comienzo (quedan al cortar una viñeta o un emoji). */
const SELECTOR_SUELTO = /^[\uFE0E\uFE0F\u200D]+\s*/;
/** La viñeta del comienzo de un ingrediente, con su selector de emoji si lo traía («▪️ 500 g de carne»). */
const VINETA_INGREDIENTE = /^[-–—•·*▪▫◦●○►▶➤✓✔☑+>][\uFE0E\uFE0F]?\s*/u;
const RE_NUMERO = /^(?:\d{1,2}|[a-z])\s*[.)]\s+(?=\S)|^\d{1,2}\s*[-–:]\s+(?=\D)|^\d️?⃣\s*/iu;

/**
 * Un chat copiado a mano, sin la fecha: «Mamá: Cazuela», «Yo: Gracias!». Sólo con quien lo dice de la familia y
 * si viene en dos o más líneas (ver leerTexto): «Mamá:» no es el nombre de una receta.
 */
const QUIEN_FAMILIA =
  /^(?:mam[aá]|mami|mamita|pap[aá]|papi|papito|abuel[ao]|abuelit[ao]|abue|tata|yo|hij[ao]|hijit[ao]|t[ií][ao]|tit[ao]|nana|madrina|padrino|suegr[ao]|herman[ao])\s*:\s+(?=\S)/i;

function leerLinea(crudo: string, conQuien = false): Linea | null {
  let t = crudo.replace(PREFIJO_WHATSAPP, "");
  if (t === crudo && conQuien) t = crudo.trimStart().replace(QUIEN_FAMILIA, "");
  const wsp = t !== crudo && t !== crudo.trimStart();
  const sangria = (/^[ \t]*/.exec(t)?.[0] ?? "").replace(/\t/g, "    ").length;
  t = t.trim().replace(EDITADO_AL_FINAL, "");
  if (!t || LINEA_SISTEMA.test(t)) return null;
  let marca: Marca = "";
  let signo = "";
  let emoji: string | undefined;
  // *Cazuela* · _Cazuela_ · ~Cazuela~ (negritas de WhatsApp): un título. Puede traer emojis al final
  // («*Pastel de choclo* 🌽»): el primero queda como ícono.
  const neg = /^([*_~]{1,2})([^*_~].*?)\1(:?)\s*((?:\p{Extended_Pictographic}|[\uFE0F\u200D\u{1F3FB}-\u{1F3FF}]|\s)*)$/u.exec(t);
  if (neg) {
    marca = "negrita";
    signo = neg[1];
    t = neg[2].trim() + neg[3];
    const deco = neg[4].trim();
    if (deco) {
      const seg = [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(deco)].find((x) => EMOJI.test(x.segment))?.segment;
      if (seg && !/[✅☑✔✓👉⭐❤️🔸🔹🔶🔷▪▫●○►▶➡️⬇️📌📍💡✨🛒]/u.test(seg)) emoji = seg;
    }
  } else {
    let m: RegExpExecArray | null;
    if ((m = RE_NUMERO.exec(t)) && !/^\d+[.,]\d/.test(t)) {
      marca = "num";
      signo = "num";
      t = t.slice(m[0].length);
    } else if ((m = RE_VINETA.exec(t))) {
      // «- 2 papas», «• sal». Un «-» pegado a un número es un negativo («-2»): no es viñeta (y no se acepta).
      marca = "vineta";
      signo = m[1] === "–" || m[1] === "—" ? "-" : m[1];
      t = t.slice(m[0].length).replace(SELECTOR_SUELTO, "");
    }
  }
  // Emojis al comienzo: el primero de comida queda como ícono de la receta.
  for (;;) {
    const seg = [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(t)][0]?.segment ?? "";
    if (!seg || !EMOJI.test(seg) || /^[0-9#*]️?⃣$/.test(seg)) break;
    if (!emoji && !/[✅☑✔✓👉⭐❤️🔸🔹🔶🔷▪▫●○►▶➡️⬇️📌📍💡✨🛒]/u.test(seg)) emoji = seg;
    if (!marca) {
      marca = "emoji";
      signo = "emoji";
    }
    t = t.slice(seg.length).replace(SELECTOR_SUELTO, "").trimStart();
  }
  // Negrita después de la viñeta o del número: «1. *Cazuela*».
  const neg2 = /^([*_~]{1,2})([^*_~].*?)\1(:?)\s*$/.exec(t);
  if (neg2) t = neg2[2].trim() + neg2[3];
  t = t.replace(/\*([^*]+)\*/g, "$1").trim();
  if (!t) return null;
  const dosPuntos = /:\s*$/.test(t);
  return { texto: t, marca, signo, sangria, emoji, dosPuntos, wsp };
}

const nivel = (l: Linea) => `${l.sangria >= 2 ? "s" : ""}${l.signo}`;

// ---------- Cabeceras ----------

const CAB_INGREDIENTES = /^(?:los\s+)?(?:ingredientes?|lista de ingredientes|necesitas|se necesita|lleva|materiales)\s*:?\s*(.*)$/i;
const CAB_PREPARACION =
  /^(?:la\s+)?(?:preparaci[oó]n|pasos?|procedimiento|modo de preparaci[oó]n|modo de preparar|forma de preparar|elaboraci[oó]n|instrucciones|c[oó]mo se hace|c[oó]mo hacerl[oa])\s*:?\s*(.*)$/i;
/** «Para el pino:», «Masa:», «Relleno:»: partes de una misma receta. */
const CAB_PARTE =
  /^(?:para\s+(?:el|la|los|las|servir|decorar|acompa[nñ]ar)\b.{0,30}|masa|relleno|pino|salsa|cobertura|decoraci[oó]n|crema|alm[ií]bar|merengue|ali[nñ]o|base|acompa[nñ]amiento|marinada|caldo|bet[uú]n|glas[eé]|ba[nñ]o|topping)\s*:$/i;

// ---------- Platos ----------

/** Palabras que dicen que es un plato (y no un ingrediente). */
const PLATO =
  /(^|\s)(cazuela|charquic[aá]n|pastel|porotos con|porotos granados|humitas?|empanadas?|carbonada|ajiaco|chupe|pantrucas?|sopaipillas?|calzones rotos|picarones|leche asada|arroz con leche|mote con huesillos?|curanto|estofado|guiso|bud[ií]n|tortilla de|ensalada|sopa|crema de|pur[eé]|queque|torta|kuchen|pie de|galletas?|arvejado|chorrillana|lasa[nñ]a|[nñ]oquis|tallarines con|fideos con|arroz con|pollo con|carne con|papas con|al horno|a la plancha|al jugo|a lo pobre|a la chilena|completos?|s[aá]ndwich|ceviche|cebiche|panqueques?|alfajor(es)?|pizza|quiche|tarta|risotto|chapsui|tacos?|lentejas con|garbanzos con|rellen[oa]s?|asado|parrillada|guat[ií]a|plateada|pollo arvejado|valdiviano|paila marina|caldillo|pescado frito|reineta frita|merluza frita|costillar|chancho en piedra|pebre|jalea|flan|mousse|postre|tres leches|siete colores)(\s|$)/;

/** Ingredientes que llevan una palabra de plato («Crema de leche», «Puré de tomate», «Masa de empanadas»). */
const INGREDIENTE_CON_NOMBRE_DE_PLATO =
  /^(crema (de leche|acida|chantilly|para batir|vegetal)|pure de (tomate|papas instantaneo)|masa (de|para|filo|hojaldre)|tapas? (de|para) empanadas?|discos? (de|para) empanadas?|fideos? (de|para) sopa|sopa de sobre|salsa de|caldo|pino)\b/;

export function esPlato(nombre: string): boolean {
  const n = ` ${sinTildes(nombre)} `.replace(/[^a-z0-9ñ ]+/g, " ");
  return PLATO.test(n) && !INGREDIENTE_CON_NOMBRE_DE_PLATO.test(n.trim().replace(/\s+/g, " "));
}

/** ¿Parece un ingrediente suelto («Zapallo», «Papas», «Ají de color»)? */
function pareceIngrediente(t: string): boolean {
  if (esPlato(t)) return false;
  // «Aceite y sal al gusto», «Cilantro a gusto»: un ingrediente (aunque tenga más de 4 palabras).
  const ag = AL_GUSTO.exec(t);
  if (ag && ag.index > 0 && palabras(t.slice(0, ag.index)) <= 5) return true;
  if (palabras(t) > 4) return false;
  if (empiezaConCantidad(t)) return true;
  return adivinarCategoriaIngrediente(t) !== "Otros";
}

/** ¿Es una oración (un paso, una explicación) y no un nombre ni un ingrediente? */
function esOracion(t: string): boolean {
  const n = palabras(t);
  if (n > 9) return true;
  if (n >= 4 && /[.!?]$/.test(t.trim())) return true;
  return n >= 2 && VERBO_PASO.test(sinTildes(t));
}
const VERBO_PASO =
  /^(pica|picar|corta|cortar|cocina|cocinar|hierve|hervir|agrega|agregar|anade|anadir|mezcla|mezclar|pon|poner|frie|freir|sofrie|sofreir|lava|lavar|sirve|servir|deja|dejar|calienta|calentar|hornea|hornear|revuelve|revolver|echa|echar|bate|batir|pela|pelar|cuece|cocer|incorpora|incorporar|retira|retirar|lleva|llevar|enfria|enfriar|muele|moler|machaca|machacar|dora|dorar|tapa|tapar|cuela|colar|une|unir|vierte|verter|espolvorea|espolvorear|rellena|rellenar|precalienta|precalentar)\s/;

// ---------- Ingredientes ----------

/** Sin cantidad que se pueda medir: queda «al gusto». */
const AL_GUSTO =
  /(?:^|\s|,)\(?\s*(?:a gusto|al gusto|a\/g|c\/n|c\.n\.?|cn|c\/s|cantidad necesaria|cantidad suficiente|lo necesario|lo que (?:pida|acepte|admita|necesite)|al ojo|a ojo|opcional)\s*\)?\.?$/i;

/** Medidas caseras vagas al comienzo («un puñado de cilantro»): como la tabla de servidor/receta-ia/equivalencias.ts. */
const VAGAS: [RegExp, number, Unidad][] = [
  [/^un(?:a)?\s+pu[nñ]adito\s+(?:de\s+)?/i, 0.25, "taza"],
  [/^un(?:a)?\s+pu[nñ]ado\s+(?:de\s+)?/i, 0.5, "taza"],
  [/^un\s+chorrito\s+(?:de\s+)?/i, 1, "cda"],
  [/^un\s+(?:buen\s+)?chorro\s+(?:de\s+)?/i, 0.25, "taza"],
  [/^un\s+poquit[oa]\s+(?:de\s+)?/i, 1, "cda"],
  [/^un\s+vaso\s+(?:de\s+)?/i, 1, "taza"],
  [/^(?:un\s+pocillo|una\s+tacita)\s+(?:de\s+)?/i, 0.5, "taza"],
  [/^un\s+cuchar[oó]n\s+(?:de\s+)?/i, 0.5, "taza"],
  [/^unas\s+ramitas\s+(?:de\s+)?/i, 0.25, "atado"],
];

/** Rango al comienzo: «2-3 papas», «2 a 3 papas», «dos o tres papas» (vale el mayor, con «≈»). */
const NUM_PALABRA: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10 };
const RE_RANGO = /^(\d+(?:[.,]\d+)?|un[oa]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve)\s*(?:-|–|a|o)\s*(\d+(?:[.,]\d+)?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b\s*(.*)$/i;
const valorRango = (s: string) => NUM_PALABRA[sinTildes(s)] ?? Number(s.replace(",", "."));

/** Cantidad al final: «Carne molida 500 g», «Huevos x 3», «Papas (1 kg)», «Zapallo: ¼», «Leche 1 lt». */
const NUM_FINAL = `(?:\\d+\\s+\\d+\\s*/\\s*\\d+|\\d+\\s*[${Object.keys(GLIFOS).join("")}]|\\d+\\s*/\\s*\\d+|\\d+(?:[.,]\\d+)?|[${Object.keys(GLIFOS).join("")}])`;
const RE_FINAL = new RegExp(`^(.+?)\\s*(?:[:=–—-]|\\bx|×|\\()?\\s*(${NUM_FINAL})\\s*([a-záéíóúñ]+\\.?)?\\s*\\)?$`, "i");

/** «2x zanahorias», «3 x huevos» (como en Compras): el número y lo que sigue, sin la «x». */
const POR_X = /^(\d+)\s*[x×]\s+(?=\p{L})/u;

/**
 * «kilo y medio de papas», «taza y media de leche», «kilo de carne», «litro de leche»: una medida sin número
 * delante es una. Sólo en singular y con «de» detrás (así «Kilos» o «Taza» solos no cambian).
 */
const UNO_IMPLICITO =
  /^(kilo|kg|taza|tacita|litro|cucharada|cucharadita|tarro|paquete|sobre|lata|bolsa|atado|diente)(\s+y\s+(?:medi[oa]|un cuarto|cuarto))?\s+(?:de|del)\s+(?=\p{L})/iu;
function unoImplicito(t: string): string {
  return UNO_IMPLICITO.test(t) ? `1 ${t}` : t;
}

function empiezaConCantidad(t: string): boolean {
  const s = unoImplicito(t.trim()).replace(POR_X, "$1 ");
  if (RE_RANGO.test(s) && /^\S+\s*(?:-|–|a|o)\s*\S+\s+\S/.test(s)) return true;
  const c = cantidadAlComienzo(s);
  if (!c) return false;
  // Un número solo («Huevos: 3», «Tomate: 3»): es la cantidad.
  if (!c.resto) return true;
  // «Una lechuga», «media cebolla»: también son cantidades en una receta (en Compras no).
  return !c.pegado || !!aliasUnidad(c.resto.split(/\s+/)[0] ?? "");
}

function ingredienteFinal(
  nombreCrudo: string,
  cantidad: number | null,
  unidad: Unidad,
  escrito: string,
  extra: { nota?: string; comoLoDijo?: string; estimado?: boolean } = {},
): IngredienteLeido | null {
  let nombre = prolijo(nombreCrudo.replace(/^(?:de|del)\s+/i, "").replace(/\.+\s*$/, ""));
  if (!/\p{L}/u.test(nombre)) return null;
  if (nombre.length > MAX_NOMBRE) nombre = `${nombre.slice(0, MAX_NOMBRE - 1).trimEnd()}…`;
  nombre = mayuscula(nombre);
  const categoria = adivinarCategoriaIngrediente(nombre);
  if (cantidad != null && (!(cantidad > 0) || !Number.isFinite(cantidad) || (unidad !== "al gusto" && cantidad > MAXIMO[unidad]))) cantidad = null;
  // Sin cantidad: lo de la despensa de condimentos es «al gusto»; lo demás queda sin cantidad (se puede escribir).
  if (cantidad == null && unidad !== "al gusto" && (categoria === "Condimentos y especias" || categoria === "No se compra")) unidad = "al gusto";
  if (unidad === "al gusto") cantidad = null;
  return {
    nombre,
    cantidad,
    unidad,
    categoria,
    escrito: escrito.trim(),
    ...(extra.nota ? { nota: extra.nota.slice(0, 200) } : {}),
    ...(extra.comoLoDijo ? { comoLoDijo: extra.comoLoDijo.slice(0, 200) } : {}),
    ...(extra.estimado && cantidad != null ? { estimado: true as const } : {}),
  };
}

/**
 * Un ingrediente escrito a mano: «500 g porotos», «500 g de porotos», «½ zapallo», «una cebolla», «sal a gusto»,
 * «2 cdas. de azúcar», «Carne molida 500 g», «Huevos x 3», «2 o 3 papas», «un puñado de cilantro», «Pollo».
 * null si no hay nada que sea un nombre. `dudosa`: no se entendió bien (una oración, sólo un número…).
 */
export function leerIngrediente(texto: string, conComa = false): { ing: IngredienteLeido | null; dudosa: boolean } {
  const escrito = texto.trim();
  let t = unoImplicito(prolijo(escrito.replace(VINETA_INGREDIENTE, "").replace(SELECTOR_SUELTO, "")).replace(POR_X, "$1 "));
  if (!t) return { ing: null, dudosa: false };
  if (!/\p{L}/u.test(t)) return { ing: null, dudosa: true }; // «500 g», «2»: falta de qué
  if (esOracion(t)) return { ing: null, dudosa: true };
  let nota: string | undefined;
  // «dos papas por persona», «1 huevo c/u»: la cuenta por persona es una nota (la cantidad es la de una porción).
  const porPersona = /\s+(por persona|por porci[oó]n|por cabeza|por plato|c\/u|cada uno|cada una)\.?$/i.exec(t);
  if (porPersona && porPersona.index > 0) {
    nota = porPersona[1];
    t = t.slice(0, porPersona.index);
  }
  // «1 cebolla, picada» (un ingrediente por línea): lo de después de la coma es una nota.
  if (conComa) {
    const c = /^([^,]+?),\s+(\D[^,]*)$/.exec(t);
    if (c && palabras(c[2]) <= 5) {
      t = c[1];
      nota = c[2];
    }
  }
  // Paréntesis que no son una cantidad: «(picada)», «(opcional)».
  const par = /^(.*?)\s*\(([^()]*)\)\s*(.*)$/.exec(t);
  if (par && !empiezaConCantidad(par[2]) && !AL_GUSTO.test(` ${par[2]}`)) {
    nota = [nota, prolijo(par[2])].filter(Boolean).join("; ") || undefined;
    t = prolijo(`${par[1]} ${par[3]}`);
  }
  // Al gusto.
  const ag = AL_GUSTO.exec(t);
  if (ag) {
    const resto = prolijo(t.slice(0, ag.index).replace(/^(?:sal|aceite)?\s*$/i, (x) => x));
    const dicho = prolijo(ag[0].replace(/[()]/g, ""));
    const vago = /pida|acepte|admita|necesite|ojo/i.test(dicho);
    if (/opcional/i.test(dicho)) nota = [nota, "opcional"].filter(Boolean).join("; ");
    // «Sal a gusto» → Sal, al gusto. «1 taza de leche (opcional)» → sigue con la cantidad.
    if (!/opcional/i.test(dicho) || !empiezaConCantidad(resto)) {
      const ing = ingredienteFinal(resto.replace(/^(?:\d+\s*)?(?:pizcas?\s+de\s+)?/i, (x) => (/\d/.test(x) ? x : "")), null, "al gusto", escrito, {
        nota,
        comoLoDijo: vago ? dicho : undefined,
      });
      return { ing, dudosa: !ing };
    }
    t = resto;
  }
  // Medidas vagas.
  for (const [re, cant, uni] of VAGAS) {
    const m = re.exec(t);
    if (m) {
      const ing = ingredienteFinal(t.slice(m[0].length), cant, uni, escrito, { nota, comoLoDijo: prolijo(m[0].replace(/\s+de\s*$/i, "")), estimado: true });
      return { ing, dudosa: !ing };
    }
  }
  // Rango: «2-3 papas», «2 o 3 papas», «dos o tres papas».
  const r = RE_RANGO.exec(t);
  if (r && r[3] && /\p{L}/u.test(r[3]) && !/^\d+\s*\/\s*\d/.test(t)) {
    const a = valorRango(r[1]);
    const b = valorRango(r[2]);
    if (a > 0 && b > 0 && b >= a) {
      const { unidad, factor, suma, resto } = unidadAlComienzo(r[3]);
      const ing = ingredienteFinal(resto, (b + suma) * factor, unidad, escrito, { nota, comoLoDijo: prolijo(t.slice(0, t.length - r[3].length)), estimado: true });
      if (ing) return { ing, dudosa: false };
    }
  }
  // Cantidad al comienzo.
  const c = cantidadAlComienzo(t);
  if (c) {
    const { unidad, factor, suma, resto, conUnidad } = unidadAlComienzo(c.resto);
    if (!c.pegado || conUnidad) {
      if (!/\p{L}/u.test(resto)) return { ing: null, dudosa: true }; // «2 kg» sin decir de qué
      // «1 trozo de zapallo», «un pedazo de jengibre»: el ingrediente es el zapallo (así se junta con «Zapallo»);
      // el trozo queda en «Dijo».
      const trozo = !conUnidad && /^(trozos?|pedazos?|trocitos?|pedacitos?)\s+(?:de|del)\s+(.+)$/i.exec(resto);
      if (trozo && /\p{L}/u.test(trozo[2])) {
        const ing = ingredienteFinal(trozo[2], c.valor, "unidad", escrito, { nota, comoLoDijo: prolijo(`${t.slice(0, t.length - c.resto.length)} ${trozo[1]}`) });
        return { ing, dudosa: !ing };
      }
      const ing = ingredienteFinal(resto, (c.valor + suma) * factor, unidad, escrito, { nota });
      return { ing, dudosa: !ing };
    }
  }
  // Cantidad al final.
  const f = RE_FINAL.exec(t);
  if (f && /\p{L}/u.test(f[1])) {
    const leida = leerCantidad(f[2]);
    const a = f[3] ? aliasUnidad(f[3]) : null;
    if (leida.ok && leida.valor != null && (!f[3] || a)) {
      const ing = ingredienteFinal(f[1], leida.valor * (a?.factor ?? 1), a?.unidad ?? "unidad", escrito, { nota });
      if (ing) return { ing, dudosa: false };
    }
  }
  // Sólo el nombre.
  const ing = ingredienteFinal(t, null, "unidad", escrito, { nota });
  return { ing, dudosa: !ing };
}

/**
 * «kg de papas» → kg, «papas»; «papas» → unidad, «papas»; «de taza de leche» (de «3/4 de taza…») → taza, «leche»;
 * «kilo y medio de papas» → kg, «papas» y `suma` ½ (va al número antes del factor). Ver unidadYResto.
 */
function unidadAlComienzo(resto: string): { unidad: Unidad; factor: number; suma: number; resto: string; conUnidad: boolean } {
  return unidadYResto(resto);
}

// ---------- Listas en una línea ----------

const SEP_NOMBRE = /\s*(?::|=|→|->|=>|\s[-–—]\s|\s\|\s)\s*/;

/** «pollo, zapallo, papas y choclo» → los ingredientes (sin cortar «1,5 kg» ni «1 y ½»). */
export function partirLista(s: string): string[] {
  const protegido = s.replace(/(\d),(\d)/g, "$1\u0001$2");
  return protegido
    .split(/\s*[,;]\s*|\s+\+\s+|\s+\/\s+|\s+·\s+/)
    .flatMap((p) => p.split(/\s+y\s+(?!(?:\d|[½¼¾⅓⅔⅛]|medi[oa]\b|un cuarto\b|cuarto\b|tres cuartos\b|un tercio\b|dos tercios\b))/i))
    .map((p) => prolijo(p.replace(/\u0001/g, ",")))
    .filter((p) => p && /\p{L}|\d/u.test(p));
}

const SEP_NOMBRE_G = new RegExp(SEP_NOMBRE.source, "g");
const conComas = (x: string) => /[,;]/.test(x.replace(/(\d),(\d)/g, "$1$2"));

/**
 * «Cazuela: pollo, zapallo» → nombre y lista; «Cazuela (pollo, papas)» también. null si no es así.
 * Un «:» entre números es una hora («Cazuela a las 13:30: …») y no separa. Si el nombre mismo trae un «:» o un
 * « - » («Pollo al jugo: estilo mamá: pollo, cebolla», «Pebre - receta de la abuela - tomate, cebolla»), separa
 * el ÚLTIMO, el que va justo antes de la lista con comas.
 */
function separarNombre(t: string): { nombre: string; lista: string } | null {
  const par = /^([^()]{2,80}?)\s*\(([^()]*[,;][^()]*)\)\s*\.?$/.exec(t);
  if (par) return { nombre: par[1], lista: par[2] };
  const seps = [...t.matchAll(SEP_NOMBRE_G)].filter((m) => {
    if (!m.index) return false;
    // «10:30» no es un separador.
    return !(m[0].trim() === ":" && /\d$/.test(t.slice(0, m.index)) && /^\d{2}\b/.test(t.slice(m.index + m[0].length)));
  });
  if (!seps.length) return null;
  let m = seps[0];
  const despues = (x: RegExpExecArray | RegExpMatchArray) => t.slice(x.index! + x[0].length);
  // El último separador con una lista con comas detrás y sin comas entre medio: lo de antes es todo el nombre.
  for (const x of seps.slice(1)) {
    const entre = t.slice(m.index! + m[0].length, x.index);
    if (!conComas(entre) && conComas(despues(x)) && palabras(t.slice(0, x.index)) <= 10) m = x;
  }
  const nombre = t.slice(0, m.index);
  const lista = despues(m);
  if (!lista.trim() || palabras(nombre) > 10 || nombre.length > MAX_NOMBRE) return null;
  return { nombre, lista };
}

// ---------- Porciones y nombre ----------

const RE_PORCIONES = [
  /\s*[([]\s*(?:para\s+)?(\d{1,3})\s*(?:porciones|porci[oó]n|personas|pers\.?|p\.)?\s*[)\]]\s*$/i,
  /\s*[-–,]?\s*(?:para\s+)?(\d{1,3})\s*(?:porciones|personas|pers\.)\s*$/i,
  /\s+para\s+(\d{1,3})\s*$/i,
];

/** El nombre de la receta, limpio, y las porciones si las traía («Cazuela (para 6)», «Cazuela - 6 porciones»). */
const PALABRA_MULETILLA = "(?:ya|ok|oki|bueno|buena|listo|lista|oye|mija|mijo|mijita|mijito|hija|hijo|hijita|hijito|mami|mam[aá]|abuelita|chiquillos|chiquillas)";
const MULETILLA_NOMBRE = new RegExp(
  `^(?:${PALABRA_MULETILLA}(?:\\s+${PALABRA_MULETILLA})*[,.!]+\\s+(?:y\\s+)?(?:(?:el|la|los|las)\\s+)?|y\\s+(?:el|la|los|las)\\s+)(?=\\p{L})`,
  "iu",
);

function nombreYPorciones(crudo: string): { nombre: string; porciones?: number } {
  let t = crudo.trim().replace(/:\s*$/, "");
  let porciones: number | undefined;
  for (const re of RE_PORCIONES) {
    const m = re.exec(t);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= MAX_PORCIONES) {
        porciones = n;
        t = t.slice(0, m.index);
        break;
      }
    }
  }
  t = prolijo(
    t
      .replace(/^receta(?:\s+de\s+|:\s*)(?=\S)/i, "")
      // «Ya, y el queque: 3 huevos…», «Ya mijita, la cazuela:»: la muletilla de la conversación no es del nombre.
      .replace(MULETILLA_NOMBRE, "")
      // «Y de postre leche asada», «De entrada: ensalada»: el plato es lo de después.
      .replace(/^(?:y\s+)?(?:de|para|como|pa)\s+(?:el\s+|la\s+)?(?:postre|entrada|fondo|once|almuerzo|cena|bajativo|aperitivo|acompa[nñ]amiento)\s*[:,-]?\s+(?=\p{L})/iu, "")
      .replace(/\.+\s*$/, ""),
  );
  if (t.length > MAX_NOMBRE) t = `${t.slice(0, MAX_NOMBRE - 1).trimEnd()}…`;
  return { nombre: mayuscula(t), ...(porciones ? { porciones } : {}) };
}

// ---------- Lector ----------

function nuevaReceta(nombreCrudo: string, emoji?: string): RecetaLeida | null {
  // «Charquicán 🥔»: el emoji del final también es el ícono.
  let crudo = nombreCrudo;
  for (;;) {
    const segs = [...new Intl.Segmenter("es", { granularity: "grapheme" }).segment(crudo.trimEnd())];
    const ult = segs[segs.length - 1]?.segment ?? "";
    if (!ult || !EMOJI.test(ult) || /^[0-9#*]️?⃣$/.test(ult)) break;
    emoji ??= ult;
    crudo = crudo.trimEnd().slice(0, -ult.length);
  }
  const { nombre, porciones } = nombreYPorciones(crudo);
  if (!/\p{L}/u.test(nombre)) return null;
  return { nombre, ...(emoji ? { emoji } : {}), ...(porciones ? { porciones } : {}), ingredientes: [], dudosas: [], pasos: [], veces: 1 };
}

/** «Sal y pimienta al gusto», «aceite y sal a gusto»: dos ingredientes cortos, los dos al gusto. */
const DOS_AL_GUSTO = /^((?:\p{L}+\s?){1,3}?)\s+y\s+((?:\p{L}+\s?){1,3}?)\s*((?:a|al)\s+gusto)\.?$/iu;

function agregarIngrediente(r: RecetaLeida, texto: string, conComa: boolean) {
  const dos = DOS_AL_GUSTO.exec(prolijo(texto.trim().replace(VINETA_INGREDIENTE, "").replace(SELECTOR_SUELTO, "")));
  if (dos && !esPlato(dos[1]) && !esPlato(dos[2])) {
    for (const parte of [dos[1], dos[2]]) {
      const { ing } = leerIngrediente(`${parte.trim()} ${dos[3]}`, false);
      if (ing) r.ingredientes.push({ ...ing, escrito: texto.trim() });
    }
    return;
  }
  const { ing, dudosa } = leerIngrediente(texto, conComa);
  if (ing) r.ingredientes.push(ing);
  else if (dudosa && texto.trim()) r.dudosas.push(texto.trim().slice(0, 200));
}

function agregarLista(r: RecetaLeida, lista: string) {
  // «pollo - papas - zapallo» (sin comas): el guion también separa.
  const sinComas = !/[,;]/.test(lista.replace(/(\d),(\d)/g, "$1$2"));
  const items = sinComas && /\s[-–—]\s/.test(lista) ? lista.split(/\s+[-–—]\s+/).flatMap(partirLista) : partirLista(lista);
  for (const it of items) agregarIngrediente(r, it, false);
}

/** ¿Es la línea «Ingrediente: cantidad» de una receta («Aceite: 2 cdas.», «Sal: a gusto»)? */
function esIngredienteConDosPuntos(nombre: string, lista: string): boolean {
  if (/[,;]/.test(lista.replace(/(\d),(\d)/g, "$1$2"))) return false;
  if (esPlato(nombre)) return false;
  return (empiezaConCantidad(lista) || AL_GUSTO.test(` ${lista}`)) && palabras(nombre) <= 4;
}

/** «Aceite: ½ taza» → ½ taza de aceite; «Sal: a gusto» → sal, al gusto; «Huevos: 3» → 3 huevos. */
function agregarDosPuntos(r: RecetaLeida, nombre: string, lista: string, escrito: string) {
  const trozo = /^\S+\s+(trozos?|pedazos?|trocitos?|pedacitos?)$/i.test(lista.trim());
  const texto = AL_GUSTO.test(` ${lista}`) ? `${nombre} ${lista}` : trozo ? `${lista} de ${nombre}` : `${lista} ${nombre}`;
  const { ing, dudosa } = leerIngrediente(texto, false);
  if (ing) r.ingredientes.push({ ...ing, escrito: escrito.trim() });
  else if (dudosa) r.dudosas.push(escrito.trim().slice(0, 200));
}

/** Lo que va detrás de una coma y es una nota del ingrediente («1 cebolla, picada», «papas, peladas»). */
const NOTA_TRAS_COMA =
  /^(?:picad|cortad|en |pelad|rallad|molid|cocid|sin |con |bien |finamente|trozad|lavad|desgranad|remojad|sancochad|a la |a lo |tipo |opcional|de preferencia|ojal|ojal[aá]|chic|grande|median|madur|fresc|congelad|desmenuzad|deshuesad|laminad|en trozos|en cubos|en rodajas|en tiras|a gusto|al gusto|derretid|tibi|fri[oa]|caliente|blanda|blando|batid|tamizad|cernid)/i;

/** Una línea debajo de un nombre: un ingrediente («1 cebolla, picada») o varios («pollo, papas, zapallo»). */
function agregarLinea(r: RecetaLeida, t: string) {
  const sinDecimales = t.replace(/(\d),(\d)/g, "$1$2");
  const comas = (sinDecimales.match(/[,;]/g) ?? []).length;
  const despues = sinDecimales.split(/[,;]/)[1]?.trim() ?? "";
  if (comas >= 2 || (comas === 1 && !NOTA_TRAS_COMA.test(sinTildes(despues)) && (pareceIngrediente(despues) || empiezaConCantidad(despues)))) {
    agregarLista(r, t);
    return;
  }
  agregarIngrediente(r, t, true);
}

/** Un día o una comida delante de un nombre («Lunes: cazuela», «Almuerzo: charquicán», «Hoy: lentejas»). */
const DIA_O_COMIDA =
  /^(lunes|martes|miercoles|jueves|viernes|sabado|domingo|hoy|manana|pasado manana|almuerzos?|cenas?|onces?|desayunos?|comidas?|platos? de fondo|fondos?|entradas?|postres?|semana \d+|dia \d+)$/;

/**
 * «Almuerzos:», «Postres:», «Para la once:», «Comidas de la semana:», «Para el almuerzo del domingo:»: un
 * encabezado de sección (sin nada detrás de los dos puntos), no una receta. Lo de debajo son nombres.
 */
const ENCABEZADO =
  /^(?:(?:almuerzos?|cenas?|onces?|desayunos?|postres?|entradas?|platos? de fondo|fondos?|comidas?|ensaladas|acompanamientos|bebidas|tragos|dulces|colaciones?)(?: (?:de|del|para|de la|de los|pa) .{1,30})?|para (?:el|la|los|las) (?:almuerzo|once|cena|desayuno|semana|colacion|fin de semana|domingo|sabado|cumple\w*)\b.{0,30})$/;
const esEncabezado = (l: Linea) => l.dosPuntos && palabras(l.texto) <= 6 && ENCABEZADO.test(claveNombre(l.texto));

/**
 * «Charquicán, Cazuela, Pastel de choclo» → los nombres (sólo con comas; «Arroz con leche y canela» es uno). Los
 * trozos que son charla («Cazuela, gracias mami») no son nombres: quedan fuera.
 */
function partirNombres(texto: string): string[] {
  // «Ya mija, la cazuela»: la muletilla no es otro nombre (pero «Bueno, aquí va otra» sigue siendo saludo).
  const sin = texto.replace(MULETILLA_NOMBRE, "");
  const t = sin !== texto && (esCharla(sin) || SALUDO.test(sinTildes(sin)) || SALUDO_SIEMPRE.test(sinTildes(sin))) ? texto : sin;
  const partes = t
    .replace(/(\d),(\d)/g, "$1\u0001$2")
    .split(/\s*[,;]\s*/)
    .map((p) => prolijo(p.replace(/\u0001/g, ",")))
    .filter((p) => /\p{L}/u.test(p));
  if (partes.length < 2) return partes;
  // Si alguno es una cantidad o una oración, no es una lista de nombres.
  if (partes.some((p) => empiezaConCantidad(p) || palabras(p) > 8)) return [t];
  return partes.filter((p) => !esCharla(p) && !SALUDO_SIEMPRE.test(sinTildes(p)));
}

/** Una muletilla delante de un saludo («Ya, aquí van…», «Ok hija, te mando…»). */
const MULETILLA = "(?:(?:ya|ok|oki|bueno|buena|listo|lista|hija|hijo|mija|mijo|mami|mama|oye|ahi|aca|aqui|chiquillos|chiquillas|familia|hijos|hijas)[,.!]*\\s+)*";
/** Saludos y encabezados de un mensaje («Hola hija, aquí van las recetas:», «Menú de la semana:»). */
const SALUDO = new RegExp(
  `^${MULETILLA}(hola|holi|buen[oa]s|aqui|aca|ahi van|te (mando|paso|dejo|envio|comparto)|les (mando|paso|dejo|envio|comparto)|estas son|esta es|mira |oye|besos(?! de )|carinos|saludos|gracias|un beso|abrazo(?!s? de )|chao|(mis |las |nuestras |unas )?recetas\\b|lista de recetas|menu\\b|minuta\\b|semana\\b)`,
  "i",
);
/** Un saludo que nunca es una receta, aunque venga después de una («aquí van más», «te mando otras», «aquí va otra»). */
const SALUDO_SIEMPRE = new RegExp(
  `^${MULETILLA}(hola|holi|buen[oa]s (dias|tardes|noches)|(aqui|aca|ahi) (van|va|te va|les va|tienes|tienen)|te (mando|paso|dejo|envio|comparto)|les (mando|paso|dejo|envio|comparto))\\b`,
  "i",
);

/** El saludo delante de un nombre («Ya, aquí va la cazuela:», «Te mando la receta del queque:»): se quita. */
const QUITAR_SALUDO = new RegExp(
  `^${MULETILLA}(?:(?:(?:(?:aqui|aca|ahi) )?(?:va|van|te va|te van|les va|les van|tienes|tienen)|te (?:mando|paso|dejo|envio|comparto)|les (?:mando|paso|dejo|envio|comparto)|(?:esta|esa|este|ese) es)\\s+)?(?:y\\s+)?(?:(?:la|el|las|los|una|un|mi|tu|su)\\s+)?(?:recetas?\\s+)?(?:(?:de|del)\\s+(?:(?:la|las|los)\\s+)?)?`,
  "i",
);

/**
 * Charla de un chat (WhatsApp) que no es receta ni ingrediente: «Ok», «Ya po», «Jajaja», «Bacán, gracias!», «Besos»,
 * «Un beso, cuídate», «Gracias abuelita ❤️», «De nada mijita, un beso», «Wena», «Bkn», «Oki doki», «Graciaaas».
 * Dos maneras:
 * - la línea entera son palabras de charla y a quién se le dice («mami», «hija», «abuelita»…), en cualquier orden;
 * - la línea EMPIEZA con algo que nunca empieza un plato ni un ingrediente («Gracias, la voy a hacer el domingo»,
 *   «Te quiero mucho», «Un abrazo grande», «Que rico mami…», «Mmm qué rico», «Mañana lo hago», «Cuídate mucho»).
 * Así «Papas», «Pan», «Rica torta de mil hojas» o «Super ocho» nunca se pierden. Con `wsp` (un mensaje de WhatsApp,
 * que trae la fecha y quién lo mandó) también empiezan charla «Ya…», «Ok…», «Sí…», «Dale…» y las preguntas.
 */
const CHARLA_FRASES = [
  "muchas gracias", "mil gracias", "de nada", "un beso", "un besito", "un besote", "un abrazo", "un abrazote", "te quiero", "los quiero",
  "las quiero", "te amo", "te adoro", "que rico", "que rica", "que ricos", "que ricas", "que buena", "que bueno", "que lindo", "que linda",
  "que bien", "me encanta", "me encanto", "nos vemos", "buenas noches", "buenos dias", "buenas tardes", "mi amor", "oki doki", "ya po",
  "ya pues", "si po", "obvio que si", "ok", "oki", "okis", "oka", "okey", "okay", "ya", "yapo", "dale", "listo", "lista", "bacan",
  "bacanes", "bkn", "wena", "wenas", "weno", "buena", "bueno", "gracias", "gracia", "grax", "graxias", "besos", "beso", "besitos",
  "carinos", "abrazos", "abrazo", "chao", "chau", "adios", "cuidate", "cuidense", "saludos", "genial", "perfecto", "buenisimo",
  "buenisima", "super", "excelente", "rico", "rica", "riquisimo", "riquisima", "exquisito", "exquisita", "sipo", "sip", "si+", "no+",
  "nop", "vale", "hola", "holi", "demas", "de mas", "obvio", "claro", "po", "pues", "m+", "j[aeiou](?:j[aeiou])+j?", "xd", "thanks",
];
const CHARLA_A_QUIEN = [
  "mami", "mama", "mamita", "ma", "papi", "papa", "papito", "pa", "hija", "hijo", "hijita", "hijito", "mija", "mijo", "mijita", "mijito",
  "abuela", "abuelita", "abuelito", "abuelo", "abue", "abu", "tata", "tatita", "tia", "tio", "tita", "amor", "linda", "lindo",
  "querida", "querido", "carino", "corazon", "preciosa", "bonita", "reina", "nena", "chiquillos", "chiquillas", "familia", "todos",
  "todas", "nuevamente", "otra vez", "tambien", "igual", "mucho", "muchisimo", "harto", "por todo", "por la receta", "por las recetas",
  "por avisar", "por mandarla", "por mandarlas", "a ti", "a todos",
];
const RE_CHARLA = new RegExp(`^(?:(?:${[...CHARLA_FRASES, ...CHARLA_A_QUIEN].join("|")})(?:\\s+|$))+$`);
const RE_A_QUIEN = new RegExp(`^(?:(?:${CHARLA_A_QUIEN.join("|")})(?:\\s+|$))+$`);
/** Lo que nunca empieza un plato ni un ingrediente (en cualquier texto pegado). */
const ABRE_CHARLA = new RegExp(
  "^(?:(?:muchas|mil) )?(?:" +
    [
      "gra(?:cia|xia|x)s?",
      "te (?:quiero|amo|adoro|extrano|pasaste)",
      "los quiero",
      "las quiero",
      "un (?:beso|besito|besote|abrazo|abrazote)",
      // «Besos», «Besitos», «Abrazos» (pero «Besitos de coco» y «Besos de negra» son dulces).
      "besos(?! de )",
      "besitos(?! de )",
      "abrazos(?! de )",
      // Despedidas y buenos deseos («Saludos a la Rosita», «Cariños a los niños», «Feliz domingo»…).
      "saludos",
      "carinos",
      "bendiciones",
      "dios (?:te|los|las|la|lo) (?:bendiga|cuide|acompane)",
      "feliz (?:domingo|dia|semana|fin de semana|cumple\\w*|navidad|ano)",
      "que (?:esten|estes|este) (?:bien|bkn)",
      "avisame",
      "avisenme",
      "cualquier cosa",
      "(?:ahi|despues) (?:me|nos) (?:cuentas|cuentan|cuentai|avisas|avisan)",
      "te (?:la|lo|las|los) (?:mando|paso|envio|dejo)",
      "(?:esa|esta|esas|estas) (?:la|las) (?:hacia|hacian|hace|hacen|preparaba|cocinaba)",
      "la mejor del mundo",
      "el mejor del mundo",
      // «Esa es la cazuela», «Este es el queque» (hablando de un audio o una foto de arriba).
      "(?:esa|esta|ese|este) (?:es|era) (?:la|el)",
      "wena",
      "wenas",
      "bkn",
      "cuidate",
      "cuidense",
      "de nada",
      "que (?:rico|rica|ricos|ricas|bueno|buena|lindo|linda|bien|delicia|exquisito|exquisita)",
      "m+",
      "j[aeiou]j",
      "oki",
      "okis",
      // «Mañana lo hago», «Ya, hoy la preparo», «La voy a hacer el domingo», «Me quedó rica».
      "(?:ya )?(?:manana|hoy|ayer|despues|luego|al tiro|altiro) (?:lo|la|los|las|te|les|hago|hare|preparo|cocino|voy|vamos|hacemos|compro)",
      "(?:ya )?(?:la|lo|las|los) (?:voy|vamos|hago|hare|hice|preparo|prepare|cocino|cocine)",
      "(?:ya )?(?:voy|vamos) a (?:hacer|preparar|cocinar|probar)",
      "(?:me|nos|te|le) (?:quedo|salio|encanto|gusto)",
      "(?:quedo|salio) (?:rico|rica|bueno|buena|exquisit)",
    ].join("|") +
    ")(?:\\s|$)",
);
/** En un mensaje de WhatsApp, además: lo que empieza con «Ya…», «Ok…», «Sí…», «Dale…», «Qué…»; o una pregunta. */
const ABRE_CHARLA_WSP = /^(?:ya|ok|oka|okey|okay|si|sip|sipo|dale|listo|lista|bueno|buena|vale|perfecto|genial|obvio|claro|oye|pucha|chuta|uy|ay|wow|que|q|y|pero|igual|cachai|sabes)(?:\s|$)/;

/**
 * ¿Es charla y no receta ni ingrediente? `wsp`: la línea era un mensaje de WhatsApp. `soloEntera`: sólo si la
 * línea entera es charla (en una preparación, «Ya cocido el pollo…» es un paso).
 */
export function esCharla(t: string, op: { wsp?: boolean; soloEntera?: boolean } = {}): boolean {
  const sinEmojis = sinTildes(t).replace(/\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}‍️]/gu, " ");
  const limpio = sinEmojis
    .replace(/[^a-z0-9ñ ]+/g, " ")
    // «Graciaaas», «Siii», «Holaaa»: las letras estiradas cuentan una vez.
    .replace(/([a-zñ])\1{2,}/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
  if (!limpio || RE_A_QUIEN.test(limpio)) return false;
  if (RE_CHARLA.test(limpio)) return true;
  if (op.soloEntera) return false;
  // «Gracias mamá: pollo, papas» u «Hoy: lentejas» traen una receta: no es charla.
  if (separarNombre(t)) return false;
  if (ABRE_CHARLA.test(limpio)) return true;
  return !!op.wsp && (ABRE_CHARLA_WSP.test(limpio) || /^\s*¿|\?\s*$/.test(sinEmojis.trim()));
}

/** «Receta 2», «Plato n° 3»: un nombre genérico, nunca un ingrediente. */
const RECETA_NUMERO = /^(?:receta|plato)\s+(?:n[°º.]?\s*)?\d{1,3}$/i;

/** Datos de la receta que no son ingredientes. */
const META =
  /^(?:(?:porciones|rinde|rendimiento|para)\s*:?\s*(\d{1,3})\s*(?:porciones|personas|pers\.?|platos)?\.?$|(\d{1,3})\s+(?:porciones|personas)\.?$|(?:tiempo|tiempo de preparaci[oó]n|tiempo de cocci[oó]n|duraci[oó]n|dificultad|calor[ií]as|categor[ií]a|tipo de plato)\s*:.*$)/i;

/** Salto de línea dentro de una celda entre comillas (se cambia por «, » al leer la planilla). */
const SALTO_CELDA = "\u0002";

/**
 * Sheets y Excel copian una celda con varias líneas entre comillas («Cazuela⇥"pollo⏎papas⏎zapallo"⇥6»): los
 * saltos de adentro no son filas nuevas. Sólo con tabulaciones (una planilla); lo demás queda igual.
 */
function unirCeldasConComillas(t: string): string {
  if (!t.includes("\t") || !t.includes('"')) return t;
  let salida = "";
  let dentro = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    const inicioCelda = i === 0 || t[i - 1] === "\t" || t[i - 1] === "\n";
    if (!dentro && ch === '"' && inicioCelda) {
      dentro = true;
      salida += ch;
      continue;
    }
    if (dentro && ch === '"') {
      if (t[i + 1] === '"') {
        salida += '""';
        i++;
        continue;
      }
      if (i + 1 === t.length || t[i + 1] === "\t" || t[i + 1] === "\n") dentro = false;
      salida += ch;
      continue;
    }
    salida += dentro && ch === "\n" ? SALTO_CELDA : ch;
  }
  // Unas comillas que nunca se cerraron: no era una celda con comillas.
  return dentro ? t : salida;
}

/**
 * Una planilla: columnas separadas por tabulación (o por «;», como guarda Excel en español). Lo de siempre es
 * nombre | ingredientes | porciones, pero también se entiende una columna por ingrediente (nombre | pollo | papas
 * | zapallo, con la porciones al final si es un número) y la planilla del menú con el día delante (Lunes |
 * Cazuela). La primera fila puede ser de títulos.
 */
function leerPlanilla(lineas: string[], sep = "\t"): RecetaLeida[] {
  const recetas: RecetaLeida[] = [];
  const esNumero = (c: string) => /^\d{1,3}(?:\s*(?:porciones|personas|pers\.?))?$/i.test(c.trim());
  for (const [i, l] of lineas.entries()) {
    let cols = l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/s, (_, x: string) => x.replace(/""/g, '"')).replace(/\s*\u0002\s*/g, "\n"));
    if (!cols[0]) continue;
    if (i === 0 && /^(nombre|receta|plato|recetas|platos|dia|comida)$/i.test(sinTildes(cols[0]))) continue; // títulos
    // «Lunes | Cazuela»: el día no es la receta.
    if (cols.length >= 2 && cols[1] && DIA_O_COMIDA.test(sinTildes(cols[0]).replace(/[:.]$/, ""))) cols = cols.slice(1);
    const r = nuevaReceta(cols[0]);
    if (!r) continue;
    const resto = cols.slice(1).filter((c) => c);
    if (resto.length >= 2 && !(resto.length === 2 && esNumero(resto[1]))) {
      // Una columna por ingrediente; si la última es un número, son las porciones.
      const ultima = resto[resto.length - 1];
      const ings = esNumero(ultima) ? resto.slice(0, -1) : resto;
      agregarLista(r, ings.map((c) => c.replace(/\n/g, ", ")).join(", "));
      const p = esNumero(ultima) ? Number(ultima.replace(/[^\d]/g, "")) : 0;
      if (p >= 1 && p <= MAX_PORCIONES) r.porciones = p;
    } else {
      if (cols[1] && !esNumero(cols[1])) agregarLista(r, cols[1].replace(/\n/g, ", "));
      const p = Number(((cols[2] ?? (esNumero(cols[1] ?? "") ? cols[1] : "")) || "").replace(/[^\d]/g, ""));
      if (p >= 1 && p <= MAX_PORCIONES) r.porciones = p;
    }
    recetas.push(r);
  }
  return recetas;
}

/**
 * ¿Es un CSV con «;» (Excel en español lo guarda así)? Dos o más líneas, todas con la misma cantidad de «;» (2 o
 * más) y sin «:» en la primera columna (así «Cazuela: pollo; papas; zapallo» sigue siendo una línea normal).
 */
function esCsvPuntoYComa(llenas: string[]): boolean {
  if (llenas.length < 2 || llenas.some((f) => f.includes("\t"))) return false;
  const n = llenas.map((f) => (f.match(/;/g) ?? []).length);
  return n[0] >= 2 && n.every((x) => x === n[0]) && llenas.every((f) => !/[:=]/.test(f.split(";")[0]) && /\p{L}/u.test(f.split(";")[0]));
}

/**
 * Lee lo pegado. No inventa nada: cada receta trae sólo lo que estaba escrito. Las que vienen repetidas en el
 * mismo pegado se juntan (`veces`). Más de MAX_RECETAS: se devuelven las primeras y `sobran` dice cuántas no.
 */
export function leerVarias(texto: string): Lectura {
  if (texto.length > MAX_CARACTERES) return { recetas: [], sobran: 0, largo: true, sinUsar: [] };
  const limpio = unirCeldasConComillas(limpiarPegado(texto));
  const filas = limpio.split("\n");
  const conTab = filas.filter((f) => f.includes("\t") && f.split("\t")[0].trim());
  const llenas = filas.filter((f) => f.trim());
  let recetas: RecetaLeida[];
  const sinUsar: string[] = [];
  if (conTab.length && conTab.length >= llenas.length * 0.6) recetas = leerPlanilla(llenas);
  else if (esCsvPuntoYComa(llenas)) recetas = leerPlanilla(llenas, ";");
  else recetas = leerTexto(filas, sinUsar);
  // Sin nombre de verdad o sin nada: fuera.
  recetas = recetas.filter((r) => r.nombre && /\p{L}/u.test(r.nombre));
  for (const r of recetas) {
    if (r.ingredientes.length > MAX_INGREDIENTES) r.ingredientes = r.ingredientes.slice(0, MAX_INGREDIENTES);
    r.dudosas = r.dudosas.slice(0, MAX_DUDOSAS);
    r.pasos = r.pasos.slice(0, 40);
  }
  const juntas = juntarRepetidas(recetas);
  return {
    recetas: juntas.slice(0, MAX_RECETAS),
    sobran: Math.max(0, juntas.length - MAX_RECETAS),
    largo: false,
    sinUsar: sinUsar.slice(0, 20).map((x) => x.slice(0, 200)),
  };
}

/**
 * Platos que se llaman como su ingrediente principal («Lentejas», «Arroz», «Pollo», «Tallarines»): solos en un
 * párrafo, después de ingredientes que traían cantidad, son otra receta y no un ingrediente más.
 */
const PLATO_SOLO =
  /^(lentejas|porotos|garbanzos|arroz|arroz blanco|arroz graneado|tallarines|fideos|espaguetis?|spaghetti|pollo|pescado|tortillas?|papas fritas|papas cocidas|papas duquesas|pan amasado|milanesas?|hamburguesas?|vienesas|quinoa|cuscus|mote|panqueques|sopaipillas|ensaladas?|carne asada|pollo asado|pure)$/;

/** Cómo venían escritos los ingredientes de la receta de arriba (para saber si un párrafo suelto es otro más). */
interface Estilo {
  /** Algún bloque traía dos o más ingredientes seguidos (sin línea en blanco entre ellos). */
  varias: boolean;
  /** Venían con viñeta o número. */
  marcadas: boolean;
  /** La viñeta de todos («-», «•»), si era una sola. */
  vineta: string | null;
  /** Hay ingredientes y todos traían cantidad. */
  cantidades: boolean;
  /** Ingredientes vistos. */
  n: number;
}

const sinEstilo = (): Estilo => ({ varias: false, marcadas: false, vineta: null, cantidades: false, n: 0 });
const evidente = (t: string) => empiezaConCantidad(t) || AL_GUSTO.test(` ${t}`);
const minuscula = (t: string) => /^\p{Ll}/u.test(t);
/** Un plato («Tres leches», «Crema de zapallo»), salvo que empiece con un número («1 crema de leche»). */
const platoDeVerdad = (t: string) => esPlato(t) && !/^[\d½¼¾⅓⅔⅛]/.test(t);
/**
 * Un plato que se llama como su ingrediente principal escrito como nombre, con mayúscula («Lentejas», «Arroz»,
 * «Porotos»). Si la receta de arriba lo nombra («Porotos» debajo de «Porotos con riendas»), es su ingrediente.
 */
function comoNombre(t: string, receta?: string): boolean {
  if (minuscula(t) || !PLATO_SOLO.test(claveNombre(t))) return false;
  return !(receta && ` ${claveNombre(receta)} `.includes(` ${claveNombre(t)} `));
}
/**
 * ¿La línea es un ingrediente, o varios con comas («pollo, papas, zapallo, choclo, arroz»)? Con comas se mira
 * cada trozo: el 60% tiene que parecer ingrediente y ninguno ser un plato («Charquicán, Lentejas» son nombres; y
 * también «Lentejas, Porotos, Arroz», con mayúscula después de la coma).
 */
function lineaDeIngredientes(t: string): boolean {
  if (conComas(t)) {
    const partes = partirLista(t);
    if (partes.length >= 2) {
      if (partes.some((p) => platoDeVerdad(p))) return false;
      const si = partes.filter((p, i) => evidente(p) || (pareceIngrediente(p) && !(i > 0 && comoNombre(p))));
      return si.length >= Math.ceil(partes.length * 0.6);
    }
  }
  return pareceIngrediente(t);
}
/** «2 dientes», «3», «1 atado», «a gusto»: sólo una cantidad, sin decir de qué (lo de «Ajo: 2 dientes»). */
function soloCantidad(lista: string): boolean {
  const s = lista.trim();
  if (AL_GUSTO.test(` ${s}`)) return palabras(s) <= 3;
  const c = cantidadAlComienzo(unoImplicito(s));
  if (!c) return false;
  if (!c.resto) return true;
  if (TROZO_SOLO.test(c.resto)) return true;
  const u = unidadYResto(c.resto);
  return u.conUnidad && !/\p{L}/u.test(u.resto);
}
/** «Zapallo: 1 trozo», «Jengibre: un pedazo»: un trozo (va con «de» delante del ingrediente). */
const TROZO_SOLO = /^(trozos?|pedazos?|trocitos?|pedacitos?)$/i;

/** Suma al estilo las líneas de ingredientes de un bloque (sin las cabeceras ni los datos). */
function sumarEstilo(e: Estilo, ls: Linea[]): Estilo {
  const ings = ls.filter((l) => !CAB_INGREDIENTES.test(l.texto) && !CAB_PREPARACION.test(l.texto) && !CAB_PARTE.test(l.texto) && !META.test(l.texto));
  if (!ings.length) return e;
  const vinetas = new Set(ings.map((l) => (l.marca === "vineta" ? l.signo : "")));
  const unaVineta = vinetas.size === 1 && !vinetas.has("") ? [...vinetas][0] : null;
  return {
    varias: e.varias || ings.length >= 2,
    marcadas: e.marcadas || ings.some((l) => l.marca === "vineta" || l.marca === "num"),
    vineta: e.n === 0 ? unaVineta : e.vineta === unaVineta ? unaVineta : null,
    cantidades: (e.n === 0 || e.cantidades) && ings.every((l) => empiezaConCantidad(l.texto)),
    n: e.n + ings.length,
  };
}

/**
 * Un párrafo de una sola línea, sin viñeta ni cantidad, después de una línea en blanco y de ingredientes de la
 * receta de arriba: ¿es otro ingrediente suyo (Word y Google Docs dejan un blanco entre párrafos) o una receta
 * nueva? Es ingrediente si los de arriba venían igual (uno por párrafo, sin viñeta) y la línea parece un
 * ingrediente; un plato («Lentejas», «Tallarines») después de ingredientes con cantidad es otra receta.
 */
function sueltoEsIngrediente(l: Linea, e: Estilo): boolean {
  const t = l.texto;
  if (platoDeVerdad(t) || separarNombre(t)) return false;
  if (evidente(t)) return true;
  // Si arriba venían varios seguidos o con viñeta, el blanco separa recetas.
  if (e.varias || e.marcadas) return false;
  if (minuscula(t)) return pareceIngrediente(t);
  if (PLATO_SOLO.test(claveNombre(t)) && e.cantidades) return false;
  return pareceIngrediente(t);
}

/** Bloques separados por líneas en blanco. */
function leerTexto(filas: string[], sinUsar: string[]): RecetaLeida[] {
  const bloques: Linea[][] = [];
  let bloque: Linea[] = [];
  const conQuien = filas.filter((f) => QUIEN_FAMILIA.test(f.trim())).length >= 2;
  for (const f of filas) {
    if (!f.trim()) {
      if (bloque.length) bloques.push(bloque);
      bloque = [];
      continue;
    }
    const l = leerLinea(f, conQuien);
    if (l) bloque.push(l);
  }
  if (bloque.length) bloques.push(bloque);

  const recetas: RecetaLeida[] = [];
  // La última receta «de bloque» (nombre arriba): un bloque que parte con «Ingredientes:» o «Preparación:», o
  // que sigue una preparación, es de ella.
  let ultima: RecetaLeida | null = null;
  let ultimaEnPrep = false;
  // El bloque anterior fueron ingredientes de `ultima` (o su «Ingredientes:»): lo que viene separado por líneas
  // en blanco (Word y Google Docs dejan una entre párrafos) puede seguir siendo de ella (ver sueltoEsIngrediente).
  let pegando = false;
  let estilo = sinEstilo();
  /** ¿Es un bloque de ingredientes sueltos («- 2 papas», «4 papas»), sin nombre arriba? */
  const deIngredientes = (b: Linea[]) =>
    b.every((l) => l.marca === "vineta" || empiezaConCantidad(l.texto)) && b.some((l) => empiezaConCantidad(l.texto) || pareceIngrediente(l.texto));
  /**
   * Después de una receta escrita en un bloque (nombre e ingredientes), un bloque que sólo trae más ingredientes:
   * todos con cantidad («1 taza de arroz»), o con la misma viñeta que los de arriba y en minúscula («- arroz»).
   */
  const masIngredientes = (b: Linea[]) =>
    !b.some((l) => platoDeVerdad(l.texto) || separarNombre(l.texto)) &&
    (b.every((l) => l.marca !== "num" && evidente(l.texto)) ||
      (!!estilo.vineta && b.every((l) => l.marca === "vineta" && l.signo === estilo.vineta && (minuscula(l.texto) || evidente(l.texto)))));
  // El bloque anterior era un nombre solo, en una línea («Cazuela»): lo de abajo, tras el blanco, pueden ser sus
  // ingredientes aunque no traigan viñeta ni cantidad (Word, Docs y Notas dejan un blanco después del título).
  let nombreSolo = false;
  // Alguna receta de arriba traía dos o más ingredientes seguidos: el blanco separa recetas (los párrafos sueltos
  // con mayúscula son nombres, no ingredientes de a uno).
  let huboVarias = false;
  /**
   * Un bloque de dos o más líneas justo después de un nombre solo: ¿son sus ingredientes («pollo / papas /
   * zapallo», «4 huevos / sal»)? Sí, si el 60% parece ingrediente, ninguno es un plato ni una receta de una línea,
   * no son platos que se llaman como su ingrediente («Lentejas / Porotos») y no es otro nombre con sus
   * ingredientes con cantidad debajo («Pollo / 1 pollo / 2 cebollas»).
   */
  const ingredientesTrasNombre = (b: Linea[], receta: RecetaLeida, siguiente?: Linea[]) => {
    if (b.some((l) => platoDeVerdad(l.texto) || l.marca === "num" || CAB_PREPARACION.test(l.texto) || CAB_INGREDIENTES.test(l.texto) || esEncabezado(l))) return false;
    if (b.some((l) => separarNombre(l.texto) && !evidente(l.texto))) return false;
    if (siguiente && deIngredientes(siguiente)) return false;
    const nombres = b.filter((l) => comoNombre(l.texto, receta.nombre)).length;
    if (nombres * 2 >= b.length) return false;
    if (!evidente(b[0].texto) && !minuscula(b[0].texto) && b.slice(1).some((l) => evidente(l.texto))) return false;
    return b.filter((l) => evidente(l.texto) || lineaDeIngredientes(l.texto)).length >= Math.ceil(b.length * 0.6);
  };
  /**
   * Un párrafo de una línea justo después de un nombre solo («Charquicán / ⏎ / papas / ⏎ / zapallo»): ¿es su
   * primer ingrediente? En minúscula, si parece ingrediente. Con mayúscula («Pollo / ⏎ / Papas / ⏎ / Zapallo»), si
   * la mayoría de los párrafos sueltos que siguen son ingredientes y no platos («Lentejas / ⏎ / Porotos»), y sólo
   * si arriba no venían los ingredientes seguidos.
   */
  const primerSueltoEsIngrediente = (k: number, receta: RecetaLeida) => {
    const t = bloques[k][0].texto;
    if (platoDeVerdad(t) || separarNombre(t) || esOracion(t)) return false;
    const sig = bloques[k + 1];
    if (sig && deIngredientes(sig)) return false;
    if (evidente(t)) return true;
    if (minuscula(t)) return lineaDeIngredientes(t);
    if (huboVarias || !lineaDeIngredientes(t)) return false;
    const corrida: string[] = [];
    for (let j = k; j < bloques.length && bloques[j].length === 1 && bloques[j][0].marca !== "vineta"; j++) {
      const x = bloques[j][0].texto;
      if (platoDeVerdad(x) || separarNombre(x) || esOracion(x)) break;
      corrida.push(x);
    }
    const ings = corrida.filter((x) => evidente(x) || (lineaDeIngredientes(x) && !comoNombre(x, receta.nombre))).length;
    return ings >= Math.max(1, Math.ceil(corrida.length / 2));
  };
  for (const [k, b] of bloques.entries()) {
    const primera = b[0];
    if (ultima && (CAB_INGREDIENTES.test(primera.texto) || CAB_PREPARACION.test(primera.texto) || (ultimaEnPrep && esOracion(primera.texto)))) {
      const r = leerBloque(b, ultima, ultimaEnPrep, sinUsar);
      ultimaEnPrep = r.enPrep;
      pegando = !r.enPrep && CAB_INGREDIENTES.test(primera.texto);
      estilo = pegando ? sumarEstilo(estilo, b) : estilo;
      huboVarias ||= estilo.varias && ultima.ingredientes.length >= 2;
      nombreSolo = false;
      continue;
    }
    // Un bloque de ingredientes sueltos («- 2 papas» sin nombre) después de un nombre solo (o de otros
    // ingredientes suyos separados por una línea en blanco): de esa receta. Una línea sola que parece
    // ingrediente («zapallo») también (ver sueltoEsIngrediente), salvo que debajo vengan sus propios
    // ingredientes (entonces es un nombre).
    const siguiente = bloques[k + 1];
    const sueltoSolo = pegando && b.length === 1 && primera.marca !== "vineta" && !(siguiente && deIngredientes(siguiente)) && sueltoEsIngrediente(primera, estilo);
    const vinetasSueltas = pegando && deIngredientes(b) && !(estilo.n > 0 && !estilo.marcadas && b.every((l) => l.marca === "vineta" && !evidente(l.texto)));
    const sinNada = !!ultima && !ultima.ingredientes.length && !ultima.pasos.length && deIngredientes(b);
    const despuesDeReceta = !!ultima && !pegando && ultima.ingredientes.length > 0 && recetas[recetas.length - 1] === ultima && masIngredientes(b);
    // Justo después de un nombre solo: un bloque de ingredientes sin cantidad, o el primero de un párrafo por
    // ingrediente.
    // (Si «el nombre» es una sola palabra de ingrediente y no un plato, «Papas», «Aceitunas», no recibe ingredientes.)
    const trasNombre =
      nombreSolo &&
      !!ultima &&
      !ultima.ingredientes.length &&
      !ultima.pasos.length &&
      recetas[recetas.length - 1] === ultima &&
      !(palabras(ultima.nombre) === 1 && pareceIngrediente(ultima.nombre) && !PLATO_SOLO.test(claveNombre(ultima.nombre)));
    const bloqueTrasNombre = trasNombre && b.length >= 2 && ingredientesTrasNombre(b, ultima!, siguiente);
    const parrafoTrasNombre = trasNombre && b.length === 1 && primera.marca !== "vineta" && primerSueltoEsIngrediente(k, ultima!);
    nombreSolo = false;
    if (ultima && !ultimaEnPrep && (sueltoSolo || vinetasSueltas || sinNada || despuesDeReceta || bloqueTrasNombre || parrafoTrasNombre)) {
      const r = leerBloque(b, ultima, false, sinUsar);
      ultimaEnPrep = r.enPrep;
      pegando = true;
      estilo = sumarEstilo(estilo, b);
      huboVarias ||= estilo.varias && ultima.ingredientes.length >= 2;
      continue;
    }
    const r = leerBloque(b, null, false, sinUsar);
    recetas.push(...r.recetas);
    ultima = r.ultimaDeBloque;
    ultimaEnPrep = r.enPrep;
    pegando = false;
    estilo = ultima ? sumarEstilo(sinEstilo(), b.slice(1)) : sinEstilo();
    huboVarias ||= estilo.varias && !!ultima && ultima.ingredientes.length >= 2;
    nombreSolo = b.length === 1 && r.recetas.length === 1 && r.ultimaDeBloque === r.recetas[0];
  }
  return recetas;
}

/**
 * Un bloque (líneas seguidas). `sigue`: la receta de un bloque anterior a la que pertenece éste (sus
 * ingredientes o su preparación vienen después de una línea en blanco).
 */
function leerBloque(
  b: Linea[],
  sigue: RecetaLeida | null,
  prepAntes: boolean,
  sinUsar: string[],
): { recetas: RecetaLeida[]; ultimaDeBloque: RecetaLeida | null; enPrep: boolean } {
  const recetas: RecetaLeida[] = [];
  let actual: RecetaLeida | null = sigue;
  /** La receta actual se armó como bloque (nombre arriba, ingredientes debajo) y no en una sola línea. */
  let deBloque = !!sigue;
  let nivelReceta: string | null = sigue ? null : nivel(b[0]);
  let cabecera = !!sigue; // el nombre era un título («Cazuela:», *Cazuela*): lo de debajo es suyo
  let enPrep = prepAntes;
  let ultimaDeBloque: RecetaLeida | null = null;

  // ¿Las líneas lisas del mismo nivel que el nombre son ingredientes (nombre + ingredientes) o más nombres?
  const lisas = b.filter(
    (l) => nivel(l) === nivel(b[0]) && !separarNombre(l.texto) && !CAB_INGREDIENTES.test(l.texto) && !CAB_PREPARACION.test(l.texto) && !esEncabezado(l),
  );
  // Sin ninguna cantidad, debajo del primer nombre vienen platos («Charquicán») o platos que se llaman como su
  // ingrediente, con mayúscula («Lentejas», «Porotos», «Arroz»): todos, o la mayoría si son 2 o más. Es una lista
  // de nombres («Cazuela / Charquicán / Lentejas / Porotos»), no una receta con sus ingredientes.
  const siguientes = lisas.slice(1).filter((l) => !esOracion(l.texto));
  const comoPlatos = siguientes.filter((l) => platoDeVerdad(l.texto) || comoNombre(l.texto)).length;
  const listaDeNombres =
    !b.some((l) => evidente(l.texto)) && siguientes.length > 0 && (comoPlatos === siguientes.length || (comoPlatos >= 2 && comoPlatos * 2 > siguientes.length));
  // (Una oración en medio, «y eso que le echaba la abuela…», no cuenta: no es ni nombre ni ingrediente.)
  const restoLisas = lisas.slice(1).filter((l) => !empiezaConCantidad(l.texto) && !esOracion(l.texto));
  // Una lista numerada es de nombres («1. Cazuela / 2. Lentejas»): los ingredientes casi nunca van numerados.
  const sonIngredientes =
    !listaDeNombres &&
    b[0].marca !== "num" &&
    restoLisas.length > 0 &&
    restoLisas.filter((l) => lineaDeIngredientes(l.texto)).length >= Math.ceil(restoLisas.length * 0.6) &&
    (!pareceIngrediente(b[0].texto) || esPlato(b[0].texto) || b[0].dosPuntos);
  // Hay líneas de otro nivel (los ingredientes con otra viñeta o con sangría): las del nivel del nombre que traen
  // viñeta son nombres («• Cazuela / - pollo / • Lentejas / - arroz / • Porotos»).
  const jerarquia = b.some((l) => nivel(l) !== nivel(b[0]));
  // Un mensaje de WhatsApp de varias líneas: después de sus líneas sueltas (sin fecha), un mensaje nuevo que no es
  // un ingrediente abre otra receta («Mamá: Pantrucas / harina / agua»).
  let huboWsp = false;
  let continuacion = false;
  /**
   * «Ya, aquí va la cazuela:», «Te mando la del queque:» con ingredientes debajo: el saludo se quita y lo que
   * queda es el nombre. null si no hay ingredientes debajo, si es sólo charla o si no queda un nombre.
   */
  const nombreTrasSaludo = (i: number, t: string): string | null => {
    const sig = b[i + 1];
    if (!sig || !(evidente(sig.texto) || sig.marca === "vineta" || (minuscula(sig.texto) && conComas(sig.texto) && lineaDeIngredientes(sig.texto)))) return null;
    if (esCharla(t, { soloEntera: true })) return null;
    const m = QUITAR_SALUDO.exec(t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
    const resto = prolijo(m ? t.slice(m[0].length) : t);
    if (!/\p{L}/u.test(resto) || palabras(resto) > 6 || esCharla(resto) || SALUDO.test(sinTildes(resto)) || ABRE_CHARLA.test(sinTildes(resto))) return null;
    return resto;
  };
  // Una línea del nivel del primer nombre con líneas de otro nivel colgando debajo («• Lentejas / - lentejas /
  // - arroz», «Lentejas / - lentejas») es otro nombre, aunque parezca un ingrediente.
  const conHijos = new Set<number>();
  for (const [i, l] of b.entries())
    if (i > 0 && nivel(l) === nivel(b[0]) && b[i + 1] && nivel(b[i + 1]) !== nivel(b[0]) && !separarNombre(b[i + 1].texto)) conHijos.add(i);

  const empezar = (l: Linea, texto: string, comoBloque: boolean) => {
    const r = nuevaReceta(texto, l.emoji);
    if (!r) return;
    recetas.push(r);
    actual = r;
    deBloque = comoBloque;
    nivelReceta = nivel(l);
    cabecera = l.dosPuntos || l.marca === "negrita";
    enPrep = false;
    continuacion = false;
    if (comoBloque) ultimaDeBloque = r;
  };

  for (const [i, l] of b.entries()) {
    const t = l.texto;
    // «Porciones: 6», «Para 6 personas», «Rinde 8»: de la receta; «Tiempo: 1 hora», «Dificultad: fácil»: no son ingredientes.
    const meta = META.exec(t);
    if (meta) {
      const n = Number(meta[1] ?? meta[2]);
      if (actual && n >= 1 && n <= MAX_PORCIONES) actual.porciones = n;
      continue;
    }
    // Charla del chat («Ok», «Ya», «Bacán, gracias!», «Un beso, cuídate») o un saludo en medio («Ya, aquí van
    // más»): no es receta ni ingrediente, aunque venga después de una receta.
    if (esCharla(t, { wsp: l.wsp, soloEntera: enPrep && !!actual }) || (actual && SALUDO_SIEMPRE.test(sinTildes(t)) && !conComas(t))) {
      const nombre = enPrep ? null : nombreTrasSaludo(i, t);
      if (nombre) {
        empezar(l, nombre, true);
        cabecera = true;
      } else sinUsar.push(t);
      continue;
    }
    // «Almuerzos:», «Postres:», «Para la once:»: un encabezado; lo de debajo son nombres.
    if (esEncabezado(l) && !separarNombre(t)) {
      sinUsar.push(t);
      actual = null;
      deBloque = false;
      nivelReceta = null;
      cabecera = false;
      enPrep = false;
      continue;
    }
    if (l.wsp) {
      // Un mensaje nuevo después de las líneas sueltas de otro: si no es un ingrediente, es otra receta.
      if (continuacion && actual && !evidente(t) && !separarNombre(t) && !esOracion(t) && !(minuscula(t) && lineaDeIngredientes(t))) {
        continuacion = false;
        empezar(l, t, true);
        continue;
      }
      huboWsp = true;
    } else if (huboWsp) continuacion = true;
    // «🍲: pollo, papas» (delante de los dos puntos sólo había un emoji): no hay nombre de receta.
    if (/^(?::|=|→|->|=>)/.test(t)) {
      sinUsar.push(t);
      continue;
    }
    const ci = CAB_INGREDIENTES.exec(t);
    // «Ingredientes: …» o «Preparación: …» sin un nombre arriba: no hay de qué receta son (se muestran aparte).
    if (ci && !actual) {
      sinUsar.push(t);
      continue;
    }
    if (CAB_PREPARACION.test(t) && !actual) {
      sinUsar.push(t);
      enPrep = true;
      continue;
    }
    if (enPrep && !actual) {
      if (!((l.marca === "negrita" || l.dosPuntos) && palabras(t) <= 6)) {
        sinUsar.push(t);
        continue;
      }
      enPrep = false;
    }
    // «Hola hija, aquí van las recetas:», «Recetas de la semana:», «Besos»: no es una receta (salvo «Ya, aquí va
    // la cazuela:» con sus ingredientes debajo).
    if (!actual && SALUDO.test(sinTildes(t))) {
      const nombre = nombreTrasSaludo(i, t);
      if (nombre) {
        empezar(l, nombre, true);
        cabecera = true;
      } else sinUsar.push(t);
      continue;
    }
    if (ci && actual) {
      enPrep = false;
      cabecera = true;
      deBloque = true;
      if (ci[1].trim()) agregarLista(actual, ci[1]);
      continue;
    }
    const cp = CAB_PREPARACION.exec(t);
    if (cp && actual) {
      enPrep = true;
      deBloque = true;
      if (cp[1].trim()) actual.pasos.push(cp[1].trim().slice(0, 500));
      continue;
    }
    if (enPrep && actual) {
      // Un título nuevo («*Charquicán*», «Charquicán:») termina la preparación; lo demás son pasos.
      if (!((l.marca === "negrita" || l.dosPuntos) && palabras(t) <= 6 && !esOracion(t.replace(/:$/, "")))) {
        actual.pasos.push(t.slice(0, 500));
        continue;
      }
      enPrep = false;
    }
    if (actual && CAB_PARTE.test(t) && deBloque) continue; // «Para el pino:»: sigue la misma receta

    const sep = separarNombre(t);
    const mismoNivel = nivelReceta !== null && nivel(l) === nivelReceta;
    // «Aceite: ½ taza», «Sal: a gusto» debajo de un nombre (con otra viñeta o después de un título), o «Tomate: 3»,
    // «Ajo: 2 dientes» (sólo la cantidad, sin decir de qué) debajo de cualquier nombre: un ingrediente.
    if (sep && actual && deBloque && (cabecera || !mismoNivel || soloCantidad(sep.lista)) && esIngredienteConDosPuntos(sep.nombre, sep.lista)) {
      agregarDosPuntos(actual, sep.nombre, sep.lista, t);
      continue;
    }
    // «Tomate: 3» sin ninguna receta arriba: no es una receta llamada «Tomate» (se muestra aparte).
    if (sep && !actual && soloCantidad(sep.lista) && esIngredienteConDosPuntos(sep.nombre, sep.lista) && !DIA_O_COMIDA.test(sinTildes(sep.nombre.trim()))) {
      sinUsar.push(t);
      continue;
    }
    // Debajo de un título («Pebre:», «Ingredientes:»), «Tomate: muchos» tampoco es otra receta: es un ingrediente
    // que no se entendió (lo lee Gemini o se completa a mano). Así una línea rara no parte la receta en varias.
    if (sep && actual && deBloque && cabecera && !conComas(sep.lista) && !esPlato(sep.nombre) && palabras(sep.nombre) <= 4 && pareceIngrediente(sep.nombre)) {
      actual.dudosas.push(t.slice(0, 200));
      continue;
    }
    if (sep) {
      // «Receta: Cazuela» es el nombre, no una receta llamada «Receta».
      if (/^(receta|plato|nombre)$/i.test(sinTildes(sep.nombre.trim()))) {
        empezar(l, sep.lista, true);
        continue;
      }
      // «Lunes: cazuela», «Almuerzo: charquicán, ensalada»: un día o una comida delante de los nombres.
      if (DIA_O_COMIDA.test(sinTildes(sep.nombre.trim()))) {
        for (const n of partirNombres(sep.lista)) empezar(l, n, false);
        continue;
      }
      empezar(l, sep.nombre, false);
      if (actual) agregarLista(actual, sep.lista);
      continue;
    }
    if (actual && deBloque) {
      // Mismo nivel que el nombre y no es un ingrediente evidente: otro nombre (salvo que el bloque sea nombre +
      // ingredientes lisos, o que el nombre fuera un título). «Siete colores» o «Tres leches» son platos.
      const evidente = (empiezaConCantidad(t) && !platoDeVerdad(t)) || AL_GUSTO.test(` ${t}`);
      // «Receta 2», «Plato 3»: un título (nombres de la planilla o de un cuaderno), no «2 Receta».
      const titulo = l.dosPuntos || l.marca === "negrita" || RECETA_NUMERO.test(t);
      if (titulo && !evidente && i > 0) {
        empezar(l, t, true);
        continue;
      }
      // Una oración no es un nombre: queda como línea que no se entendió (Gemini la lee).
      if (esOracion(t) && !evidente) {
        actual.dudosas.push(t.slice(0, 200));
        continue;
      }
      // Una línea del nivel del nombre con ingredientes colgando debajo: otra receta («• Lentejas / - lentejas»).
      if (mismoNivel && !evidente && conHijos.has(i) && !esOracion(t)) {
        empezar(l, t, true);
        continue;
      }
      // Un plato del nivel del nombre, con mayúscula y sin cantidad («Ensalada chilena», «Porotos granados»,
      // «Charquicán»): otra receta, aunque el bloque sea de nombre e ingredientes.
      if (mismoNivel && !evidente && i > 0 && platoDeVerdad(t) && !minuscula(t) && !conComas(t)) {
        empezar(l, t, true);
        continue;
      }
      // Con viñeta y del nivel del nombre, cuando los ingredientes van en otro nivel: otro nombre.
      if (mismoNivel && !evidente && jerarquia && l.marca !== "" && i > 0 && !conComas(t)) {
        empezar(l, t, true);
        continue;
      }
      // «Lentejas», «Arroz» con mayúscula después de ingredientes que traían todos su cantidad, o después de otro
      // así: platos que se llaman como su ingrediente (otra receta), como después de una línea en blanco.
      const deArriba = actual.ingredientes;
      if (
        mismoNivel &&
        !evidente &&
        comoNombre(t) &&
        ((deArriba.length > 0 && deArriba.every((x) => x.cantidad != null)) || (deArriba.length === 0 && i > 0 && comoNombre(b[i - 1].texto)))
      ) {
        empezar(l, t, true);
        continue;
      }
      if (mismoNivel && !evidente && !cabecera && !sonIngredientes && (l.marca !== "vineta" || nivelReceta === nivel(l))) {
        // Justo debajo del nombre, una lista de ingredientes con comas («Humitas / choclo, cebolla, albahaca,
        // manteca, sal»): de esa receta, no cinco recetas.
        if (!actual.ingredientes.length && recetas[recetas.length - 1] === actual && i > 0 && b[i - 1].texto && conComas(t) && lineaDeIngredientes(t)) {
          agregarLista(actual, t);
          continue;
        }
        // En minúscula y con cara de ingrediente, después de ingredientes de la receta («Charquicán / 6 papas /
        // zapallo»): uno más, no otra receta.
        if (minuscula(t) && actual.ingredientes.length > 0 && lineaDeIngredientes(t)) {
          agregarLinea(actual, t);
          continue;
        }
        // Otro nombre de la lista («Cazuela, gracias» es sólo «Cazuela»; «Charquicán, Lentejas» son dos).
        const nombres = partirNombres(t);
        if (nombres.length === 1 && nombres[0] === t) empezar(l, t, true);
        else if (!nombres.length) sinUsar.push(t);
        else for (const n of nombres) empezar(l, n, false);
        continue;
      }
      agregarLinea(actual, t);
      continue;
    }
    if (actual && !deBloque && !mismoNivel && nivelReceta !== null) {
      // Debajo de una receta de una línea, con otra viñeta: más ingredientes suyos.
      agregarLinea(actual, t);
      continue;
    }
    // Una línea que empieza con una cantidad («4 papas», «1 kg de pollo») no es el nombre de una receta: es un
    // ingrediente de la de arriba (o, si no hay, una línea suelta). «Tres leches» sí es un plato.
    if (empiezaConCantidad(t) && !esPlato(t)) {
      if (actual) agregarLinea(actual, t);
      else sinUsar.push(t);
      continue;
    }
    // Un título largo («La cazuela de la abuela Rosa que hacía los domingos en Quillota…») con ingredientes debajo:
    // es el nombre (se corta), aunque tenga más de 9 palabras. No si termina en punto o empieza como un paso.
    if (
      !actual &&
      esOracion(t) &&
      !/[.!?]$/.test(t) &&
      !VERBO_PASO.test(sinTildes(t)) &&
      palabras(t) <= 30 &&
      b.length >= i + 3 &&
      b.slice(i + 1, i + 3).every((x) => evidente(x.texto) || lineaDeIngredientes(x.texto))
    ) {
      empezar(l, t, true);
      continue;
    }
    // Un nombre (sólo o con ingredientes debajo). Una oración no es un nombre.
    if (esOracion(t)) {
      if (actual) actual.dudosas.push(t.slice(0, 200));
      else sinUsar.push(t);
      continue;
    }
    // «Charquicán, Cazuela, Pastel de choclo»: varios nombres en una línea. «Cazuela, gracias mami»: el plato
    // solo (la charla queda fuera); «Bueno, aquí va otra»: nada.
    const nombres = partirNombres(t);
    if (nombres.length > 1) {
      for (const n of nombres) empezar(l, n, false);
      continue;
    }
    if (conComas(t) && nombres.length <= 1 && nombres[0] !== t) {
      if (nombres.length) empezar(l, nombres[0], false);
      else sinUsar.push(t);
      continue;
    }
    empezar(l, t, true);
  }
  return { recetas, ultimaDeBloque: ultimaDeBloque ?? (sigue && !recetas.length ? sigue : null), enPrep };
}

/** Las que vienen dos veces en el mismo pegado (mismo nombre sin tildes ni mayúsculas) quedan en una. */
export function juntarRepetidas(recetas: RecetaLeida[]): RecetaLeida[] {
  const por = new Map<string, RecetaLeida>();
  const salida: RecetaLeida[] = [];
  for (const r of recetas) {
    const k = claveNombre(r.nombre);
    const previa = por.get(k);
    if (!previa) {
      const copia = { ...r, ingredientes: [...r.ingredientes], dudosas: [...r.dudosas], pasos: [...r.pasos] };
      por.set(k, copia);
      salida.push(copia);
      continue;
    }
    previa.veces += r.veces;
    const ya = new Set(previa.ingredientes.map((i) => claveIngrediente(i.nombre)));
    for (const i of r.ingredientes) if (!ya.has(claveIngrediente(i.nombre))) previa.ingredientes.push(i);
    for (const d of r.dudosas) if (!previa.dudosas.includes(d)) previa.dudosas.push(d);
    if (!previa.pasos.length) previa.pasos = [...r.pasos];
    previa.porciones ??= r.porciones;
    previa.emoji ??= r.emoji;
  }
  return salida;
}

// ---------- Emoji ----------

const EMOJI_POR_NOMBRE: [RegExp, string][] = [
  [/choclo|humita/, "🌽"], [/empanada/, "🥟"], [/torta|queque|kuchen|bizcocho|pie /, "🍰"], [/leche asada|flan|budin/, "🍮"],
  [/sopaipilla|calzon|picaron|churro/, "🍩"], [/poroto|lenteja|garbanzo/, "🫘"], [/tallarin|fideo|pasta|lasana|noqui/, "🍝"],
  [/pescado|jurel|merluza|reineta|salmon|congrio|marisco|paila/, "🐟"], [/pollo|ave|pavo/, "🍗"], [/ensalada|pebre/, "🥗"],
  [/ pan |^pan |hallulla|marraqueta|sandwich/, "🍞"], [/arroz/, "🍚"], [/cazuela|sopa|caldo|charquican|guiso|carbonada|estofado|crema de|ajiaco|chupe/, "🍲"],
  [/carne|asado|bistec|plateada|costillar|chuleta|lomo|filete/, "🥩"], [/huevo|tortilla/, "🍳"], [/palta/, "🥑"], [/panqueque|waffle/, "🥞"],
  [/pizza/, "🍕"], [/jugo|bebida|cola de mono|ponche|mote con huesillo|batido/, "🥤"], [/fruta|manzana|platano/, "🍎"],
];

export function emojiDe(nombre: string): string {
  const n = ` ${sinTildes(nombre)} `;
  return EMOJI_POR_NOMBRE.find(([re]) => re.test(n))?.[1] ?? "🍲";
}

// ---------- Revisión ----------

/** Un ingrediente en la tarjeta de revisión. */
export interface FilaVarias extends Ingrediente {
  /** Lo propuso la app (no estaba escrito): se ve gris con «sugerido» hasta que se acepta o se quita. */
  sugerido?: true;
  /** La cantidad la propuso la app (al guardar queda con «≈»). */
  cantidadSugerida?: true;
  /** La línea tal como venía escrita. */
  escrito?: string;
  /**
   * La cantidad que propuso la app y para cuántas porciones: si después se cambian las porciones, se vuelve a
   * calcular desde aquí (ver ajustarPorciones). Si la familia escribe otra cantidad, deja de estar.
   */
  escala?: { cantidad: number; porciones: number };
}

export type SiExiste = "saltar" | "nueva" | "completar";

/**
 * Qué le falta a la tarjeta: "nada" (lista); "ingredientes" (venía sólo el nombre: la app los propone);
 * "lineas" (líneas que el lector no entendió: Gemini las interpreta); "cantidades" (ingredientes sin cantidad:
 * la app las propone sólo si se pide).
 */
export type Falta = "nada" | "ingredientes" | "lineas";

export interface Tarjeta {
  clave: string;
  nombre: string;
  emoji: string;
  /** null: la de arriba («Porciones» de todo el pegado). */
  porciones: number | null;
  ingredientes: FilaVarias[];
  pasos: string[];
  dudosas: string[];
  veces: number;
  incluir: boolean;
  /** Una receta guardada con el mismo nombre (sin tildes ni mayúsculas). */
  existente?: { id: string; nombre: string };
  siExiste: SiExiste;
  /** Lo que la app tiene que completar (ver Falta) y cómo va. */
  falta: Falta;
  estado: "lista" | "pendiente" | "completando" | "fallo";
  /** Por qué no se pudo completar (para mostrarlo en la tarjeta). */
  aviso?: string;
}

export function buscarExistente(recetas: Pick<Receta, "id" | "nombre">[], nombre: string): { id: string; nombre: string } | undefined {
  const k = claveNombre(nombre);
  if (!k) return undefined;
  const r = recetas.find((x) => claveNombre(x.nombre) === k);
  return r ? { id: r.id, nombre: r.nombre } : undefined;
}

const aFila = (i: IngredienteLeido, id: string): FilaVarias => ({
  id,
  nombre: i.nombre,
  cantidad: i.cantidad,
  unidad: i.unidad,
  categoria: i.categoria,
  ...(i.nota ? { nota: i.nota } : {}),
  ...(i.comoLoDijo ? { comoLoDijo: i.comoLoDijo } : {}),
  ...(i.estimado ? { estimado: true as const } : {}),
  escrito: i.escrito,
});

export function faltaDe(t: Pick<Tarjeta, "ingredientes" | "dudosas">): Falta {
  if (t.dudosas.length) return "lineas";
  if (!t.ingredientes.length) return "ingredientes";
  return "nada";
}

/** Las tarjetas de revisión de una lectura (con las recetas que ya existen marcadas: «saltar» por omisión). */
export function tarjetasDe(lectura: Lectura, existentes: Pick<Receta, "id" | "nombre">[], nuevoId: (p: string) => string): Tarjeta[] {
  return lectura.recetas.map((r) => {
    const existente = buscarExistente(existentes, r.nombre);
    const ingredientes = r.ingredientes.map((i) => aFila(i, nuevoId("ing")));
    const falta = faltaDe({ ingredientes, dudosas: r.dudosas });
    // Sólo un nombre y es charla («Gracias abuelita»): sin marcar y sin pedírsela a la app (como MOTIVO_NO_PLATO).
    if (!existente && !ingredientes.length && !r.dudosas.length && esCharla(r.nombre))
      return {
        clave: nuevoId("var"),
        nombre: r.nombre,
        emoji: r.emoji ?? emojiDe(r.nombre),
        porciones: r.porciones ?? null,
        ingredientes,
        pasos: r.pasos,
        dudosas: r.dudosas,
        veces: r.veces,
        incluir: false,
        siExiste: "saltar",
        falta,
        estado: "fallo",
        aviso: MOTIVO_NO_PLATO,
      };
    return {
      clave: nuevoId("var"),
      nombre: r.nombre,
      emoji: r.emoji ?? emojiDe(r.nombre),
      porciones: r.porciones ?? null,
      ingredientes,
      pasos: r.pasos,
      dudosas: r.dudosas,
      veces: r.veces,
      incluir: !existente,
      ...(existente ? { existente } : {}),
      siExiste: "saltar",
      falta,
      estado: falta === "nada" ? "lista" : "pendiente",
    };
  });
}

/** ¿Hay que pedirle algo a la app (Gemini) para esta tarjeta? Sólo las incluidas que no se saltan. */
export function necesitaGemini(t: Tarjeta): boolean {
  if (!t.incluir || t.falta === "nada") return false;
  // Sin nombre (vacío o sólo un emoji): no se puede pedir; la tarjeta dice «Ponle nombre».
  if (!nombreParaPedir(t.nombre)) return false;
  if (t.existente && t.siExiste === "saltar") return false;
  // Un plato que la app no reconoció: pedirlo otra vez daría lo mismo (se completa a mano).
  if (t.estado === "fallo" && (t.aviso === MOTIVO_NO_CONOCIDO || t.aviso === MOTIVO_NO_PLATO)) return false;
  return t.estado === "pendiente" || t.estado === "fallo";
}

/** Un nombre que se le puede mandar a la app: con letras y de hasta MAX_NOMBRE (una fila vacía no cuenta). */
export const nombreParaPedir = (n: string) => {
  const t = n.trim();
  return t.length > 0 && t.length <= MAX_NOMBRE && /\p{L}/u.test(t);
};

/** Ingredientes sin cantidad (lo escrito sin número, que no es «al gusto»), que se pueden pedir a la app. */
/**
 * Una tarjeta sin nada que revisar (incluida, con nombre e ingredientes, sin líneas dudosas, avisos ni
 * sugerencias por aceptar, y que no existía): en la revisión se ve plegada, con un resumen de una línea
 * (resumenTarjeta), para que pegar muchas no deje una lista larguísima en el teléfono. Se abre al tocarla.
 */
export const sinDudas = (t: Tarjeta) =>
  t.incluir &&
  !t.existente &&
  t.estado === "lista" &&
  !t.aviso &&
  !t.dudosas.length &&
  t.ingredientes.length > 0 &&
  !!nombreParaPedir(t.nombre) &&
  t.ingredientes.every((f) => !porAceptar(f) && !!f.nombre.trim()) &&
  // Un plato sin cantidad entre los ingredientes («Cazuela: Charquicán, Lentejas») puede ser una receta que el
  // lector juntó con la de arriba: la tarjeta queda abierta para que se vea. Con cantidad («500 g porotos
  // granados») es un ingrediente.
  !t.ingredientes.some((f) => f.cantidad == null && esPlato(f.nombre));

/** «3 ingredientes (1 sin cantidad): Pollo, Papas, Zapallo · 2 pasos». */
export function resumenTarjeta(t: Pick<Tarjeta, "ingredientes" | "pasos">): string {
  const ing = t.ingredientes.filter((f) => f.nombre.trim());
  const sin = ing.filter((f) => f.cantidad == null && f.unidad !== "al gusto").length;
  const n = ing.length === 1 ? "1 ingrediente" : `${ing.length} ingredientes`;
  const pasos = t.pasos.length ? ` · ${t.pasos.length === 1 ? "1 paso" : `${t.pasos.length} pasos`}` : "";
  return `${n}${sin ? ` (${sin} sin cantidad)` : ""}: ${ing.map((f) => f.nombre.trim()).join(", ")}${pasos}`;
}

export const sinCantidad = (t: Tarjeta) => t.ingredientes.filter((i) => i.cantidad == null && i.unidad !== "al gusto" && nombreParaPedir(i.nombre));

// ---------- Pedido y respuesta de la app (Gemini) ----------

/** Lo que se le pide a /api/varias por receta. */
export interface PedidoReceta {
  clave: string;
  nombre: string;
  porciones: number;
  /** Líneas que el lector no entendió: Gemini las interpreta (sólo esas; no agrega otras). */
  lineas?: string[];
  /** Ingredientes escritos sin cantidad: Gemini propone sólo la cantidad. */
  sinCantidad?: string[];
}

export interface PedidoVarias {
  recetas: PedidoReceta[];
}

/** Un ingrediente que devuelve /api/varias (ya validado en el servidor). */
export interface IngredienteSugerido {
  nombre: string;
  cantidad: number | null;
  unidad: Unidad;
  categoria: CategoriaIngrediente;
  /** true: lo propuso la app (no estaba escrito). */
  sugerido: boolean;
  /** true: la cantidad la propuso o la calculó la app. */
  estimado: boolean;
  nota?: string;
  comoLoDijo?: string;
}

export type RespuestaReceta =
  | { clave: string; ok: true; emoji?: string; ingredientes: IngredienteSugerido[] }
  | { clave: string; ok: false; motivo: string };

/**
 * Lo que contesta POST /api/varias (siempre 200 si el pedido estaba bien armado): las recetas completadas, o
 * por qué Gemini no pudo (el mismo código que un dictado: sin_clave, ocupado, cuota_dia…).
 */
export type RespuestaVarias =
  | { recetas: RespuestaReceta[]; modelo?: string }
  | { codigo: CodigoError | "tope_dia"; reintentable: boolean; proximo?: number };

/** Por qué una receta no se pudo completar (lo dice el servidor; la app también, si la respuesta no la trae). */
export const MOTIVO_NO_CONOCIDO = "La app no reconoció este plato: escribe sus ingredientes a mano.";
export const MOTIVO_SIN_RESPUESTA = "La app no alcanzó a completar esta receta: toca «Reintentar» o escribe los ingredientes a mano.";
/** La receta no tiene nombre (vacío o sólo un emoji): no se le pide nada a la app. */
export const MOTIVO_SIN_NOMBRE = "Ponle nombre a esta receta: sin nombre la app no la puede completar ni se guarda.";
/** Venía sólo el nombre y la app no lo conoce como plato (un saludo, una frase): queda sin marcar. */
export const MOTIVO_NO_PLATO = "No parece un plato (¿un saludo?): no se agrega. Márcala si sí es una receta.";

/** Porciones de una tarjeta (la suya o la de arriba). */
export const porcionesDe = (t: Pick<Tarjeta, "porciones">, arriba: number) => t.porciones ?? arriba;

/** El pedido de una tarjeta: según lo que le falta (y, si `cantidades`, también las cantidades que faltan). */
export function pedidoDe(t: Tarjeta, arriba: number, cantidades = false): PedidoReceta {
  const base = { clave: t.clave, nombre: t.nombre, porciones: porcionesDe(t, arriba) };
  const faltan = cantidades ? sinCantidad(t).map((i) => i.nombre.trim()) : [];
  return {
    ...base,
    ...(t.falta === "lineas" ? { lineas: t.dudosas } : {}),
    ...(faltan.length ? { sinCantidad: faltan } : {}),
  };
}

/** Las tandas de pedidos (TANDA_GEMINI recetas cada una). */
export function tandas<T>(lista: T[], tam = TANDA_GEMINI): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < lista.length; i += tam) r.push(lista.slice(i, i + tam));
  return r;
}

/**
 * Junta lo que propuso la app con lo que estaba escrito. Lo escrito nunca cambia: lo sugerido se agrega
 * (marcado) si no hay ya un ingrediente con ese nombre; a un ingrediente escrito sin cantidad sólo se le pone la
 * cantidad propuesta (marcada); las líneas que no se entendían se reemplazan por lo que Gemini leyó de ellas.
 */
export function aplicarSugerencias(t: Tarjeta, r: RespuestaReceta, nuevoId: (p: string) => string, porciones?: number): Tarjeta {
  if (!r.ok) {
    // Sólo el nombre y la app no lo conoce: lo más probable es que no sea una receta («Gracias mami», «un beso»).
    if (r.motivo === MOTIVO_NO_CONOCIDO && !t.ingredientes.length && !t.dudosas.length && !t.existente)
      return { ...t, estado: "fallo", aviso: MOTIVO_NO_PLATO, incluir: false };
    return { ...t, estado: "fallo", aviso: r.motivo };
  }
  const escala = (cantidad: number | null) => (porciones && cantidad != null && cantidad > 0 ? { escala: { cantidad, porciones } } : {});
  const filas = t.ingredientes.map((f) => ({ ...f }));
  const porClave = new Map(filas.map((f) => [claveIngrediente(f.nombre), f]));
  for (const s of r.ingredientes.slice(0, MAX_INGREDIENTES)) {
    const k = claveIngrediente(s.nombre);
    const previa = porClave.get(k);
    if (previa) {
      // Escrito sin cantidad: sólo la cantidad, marcada.
      if (previa.cantidad == null && previa.unidad !== "al gusto" && s.cantidad != null) {
        previa.cantidad = s.cantidad;
        previa.unidad = s.unidad;
        previa.cantidadSugerida = true;
        Object.assign(previa, escala(s.cantidad));
      }
      continue;
    }
    if (filas.length >= MAX_INGREDIENTES) break;
    // De una línea que no se entendía (sugerido: false) o propuesto por la app (sugerido: true).
    const fila: FilaVarias = {
      id: nuevoId("ing"),
      nombre: s.nombre,
      cantidad: s.unidad === "al gusto" ? null : s.cantidad,
      unidad: s.unidad,
      categoria: s.categoria,
      ...(s.nota ? { nota: s.nota } : {}),
      ...(s.comoLoDijo ? { comoLoDijo: s.comoLoDijo } : {}),
      ...(s.sugerido ? { sugerido: true as const } : {}),
      ...(s.estimado && s.cantidad != null ? { cantidadSugerida: true as const } : {}),
      ...(s.estimado && s.unidad !== "al gusto" ? escala(s.cantidad) : {}),
    };
    filas.push(fila);
    porClave.set(k, fila);
  }
  const usoLineas = t.falta === "lineas";
  return {
    ...t,
    ...(r.emoji && t.emoji === emojiDe(t.nombre) && !t.ingredientes.length ? { emoji: r.emoji } : {}),
    ingredientes: filas,
    dudosas: usoLineas ? [] : t.dudosas,
    falta: "nada",
    estado: "lista",
    aviso: undefined,
  };
}

/** La cantidad propuesta por la app llevada a otras porciones (igual si son las mismas). */
export function cantidadEscalada(e: { cantidad: number; porciones: number }, porciones: number, unidad: Unidad, nombre: string): number {
  if (porciones === e.porciones) return e.cantidad;
  return redondeoCocina((e.cantidad * porciones) / e.porciones, unidad, nombre) || e.cantidad;
}

/**
 * Las porciones de la tarjeta cambiaron (la suya o la de arriba): las cantidades que propuso la app se vuelven a
 * calcular para esas porciones. Lo que escribió la familia no cambia (ella dijo cuánto).
 */
export function ajustarPorciones(t: Tarjeta, porciones: number): Tarjeta {
  let cambio = false;
  const ingredientes = t.ingredientes.map((f) => {
    if (!f.escala || f.cantidad == null || f.unidad === "al gusto") return f;
    const cantidad = cantidadEscalada(f.escala, porciones, f.unidad, f.nombre);
    if (cantidad === f.cantidad) return f;
    cambio = true;
    return { ...f, cantidad };
  });
  return cambio ? { ...t, ingredientes } : t;
}

/** ¿Tiene algo que propuso la app y falta aceptar (el ingrediente entero, o sólo su cantidad)? */
export const porAceptar = (f: FilaVarias) => !!(f.sugerido || f.cantidadSugerida);

/** Aceptar lo que propuso la app: deja de verse «sugerido»; la cantidad propuesta queda con «≈». */
export function aceptarFila(f: FilaVarias): FilaVarias {
  const { sugerido: _s, cantidadSugerida, ...resto } = f;
  return cantidadSugerida && f.cantidad != null ? { ...resto, estimado: true } : resto;
}

/** Quitar la cantidad que propuso la app a un ingrediente escrito sin cantidad (vuelve a como estaba escrito). */
export function quitarCantidadSugerida(f: FilaVarias): FilaVarias {
  const { cantidadSugerida: _c, estimado: _e, escala: _x, ...resto } = f;
  return { ...resto, cantidad: null, unidad: "unidad" };
}

/** La app no pudo completar: queda «sin ingredientes» (o con las líneas sin entender) para completar a mano. */
export function marcarFallo(t: Tarjeta, aviso: string): Tarjeta {
  return { ...t, estado: "fallo", aviso };
}

// ---------- Guardar ----------

/** La fila como ingrediente de la receta: sin las marcas de la revisión («≈» si la cantidad la propuso la app). */
export function filaAIngrediente(f: FilaVarias): Ingrediente {
  const cantidad = f.unidad === "al gusto" ? null : f.cantidad;
  const estimado = (f.estimado || f.cantidadSugerida) && cantidad != null;
  return {
    id: f.id,
    nombre: f.nombre.trim().slice(0, 200),
    cantidad,
    unidad: f.unidad,
    categoria: f.categoria,
    ...(f.comoLoDijo ? { comoLoDijo: f.comoLoDijo.slice(0, 200) } : {}),
    ...(estimado ? { estimado: true as const } : {}),
    ...(f.nota ? { nota: f.nota.slice(0, 200) } : {}),
  };
}

export interface Guardado {
  /** Recetas nuevas (para agregar a la lista). */
  nuevas: Receta[];
  /** Recetas que ya existían y se completaron: cómo estaban y cómo quedan (para deshacer). */
  completadas: { antes: Receta; despues: Receta }[];
  /** Tarjetas que no se guardan (desmarcadas, o que ya existen y se saltan). */
  saltadas: number;
}

/**
 * Lo que se guarda: una receta nueva por tarjeta incluida, salvo las que ya existen («saltar»: nada;
 * «completar»: se agregan a la existente los ingredientes que no tiene; «nueva»: otra receta con el mismo
 * nombre). Las filas sin nombre no se guardan.
 */
export function recetasAGuardar(tarjetas: Tarjeta[], arriba: number, existentes: Receta[], nuevoId: (p: string) => string): Guardado {
  const nuevas: Receta[] = [];
  const completadas: { antes: Receta; despues: Receta }[] = [];
  let saltadas = 0;
  const porId = new Map(existentes.map((r) => [r.id, r]));
  for (const t0 of tarjetas) {
    // Las cantidades que propuso la app, para las porciones con que se guarda (por si cambiaron).
    const t = ajustarPorciones(t0, porcionesDe(t0, arriba));
    const ingredientes = t.ingredientes.filter((f) => f.nombre.trim()).map(filaAIngrediente);
    // Sin nombre (vacío o sólo un emoji) no se guarda: la tarjeta dice «Ponle nombre».
    if (!t.incluir || !/\p{L}/u.test(t.nombre)) {
      saltadas++;
      continue;
    }
    const existente = t.existente ? porId.get(t.existente.id) : undefined;
    if (existente && t.siExiste === "saltar") {
      saltadas++;
      continue;
    }
    if (existente && t.siExiste === "completar") {
      const ya = new Set(existente.ingredientes.map((i) => claveIngrediente(i.nombre)));
      const porFila = new Map(t.ingredientes.map((f) => [f.id, f]));
      const agregar = ingredientes.filter((i) => !ya.has(claveIngrediente(i.nombre)));
      if (!agregar.length) {
        saltadas++;
        continue;
      }
      // La cantidad está pensada para las porciones de la tarjeta: se lleva a las de la receta guardada.
      const factor = existente.porciones / porcionesDe(t, arriba);
      // Lo que propuso la app se calcula de nuevo desde lo propuesto (y queda medible); lo escrito, exacto.
      const escaladas = agregar.map((i) => {
        const e = porFila.get(i.id)?.escala;
        if (i.cantidad == null || factor === 1) return i;
        if (e) return { ...i, cantidad: cantidadEscalada(e, existente.porciones, i.unidad, i.nombre) };
        return { ...i, cantidad: Math.round(i.cantidad * factor * 1000) / 1000 };
      });
      completadas.push({ antes: existente, despues: { ...existente, ingredientes: [...existente.ingredientes, ...escaladas] } });
      continue;
    }
    const nombre = t.nombre.trim().slice(0, 200);
    nuevas.push({
      id: nuevoId("rec"),
      nombre,
      emoji: t.emoji || emojiDe(nombre),
      porciones: Math.min(MAX_PORCIONES, Math.max(1, Math.round(porcionesDe(t, arriba)))),
      ingredientes,
      pasos: t.pasos.filter((p) => p.trim()),
      // Lo que no se entendió y nadie completó no se pierde: queda «Por confirmar» en la receta.
      ...(t.dudosas.length ? { dudas: t.dudosas.map((d) => `No se entendió: «${d}»`) } : {}),
    });
  }
  return { nuevas, completadas, saltadas };
}

/** La lista de recetas con lo guardado aplicado. */
export function aplicarGuardado(lista: Receta[], g: Guardado): Receta[] {
  const cambiadas = new Map(g.completadas.map((c) => [c.despues.id, c.despues]));
  return [...lista.map((r) => cambiadas.get(r.id) ?? r), ...g.nuevas.filter((n) => !lista.some((r) => r.id === n.id))];
}

/**
 * Deshacer «Guardar N recetas»: quita las nuevas que siguen igual y no están en el menú, y devuelve las
 * completadas a como estaban si nadie las cambió después. `quedan`: las que no se pudieron deshacer.
 */
export function deshacerVarias(lista: Receta[], g: Guardado, enMenu: Set<string>): { lista: Receta[]; deshechas: number; quedan: number } {
  const igual = (a: Receta, b: Receta) => JSON.stringify(a) === JSON.stringify(b);
  const nuevas = new Map(g.nuevas.map((n) => [n.id, n]));
  const completadas = new Map(g.completadas.map((c) => [c.despues.id, c]));
  let deshechas = 0;
  let quedan = 0;
  const salida: Receta[] = [];
  for (const r of lista) {
    const n = nuevas.get(r.id);
    if (n) {
      if (igual(r, n) && !enMenu.has(r.id)) {
        deshechas++;
        continue;
      }
      quedan++;
    }
    const c = completadas.get(r.id);
    if (c) {
      if (igual(r, c.despues)) {
        deshechas++;
        salida.push(c.antes);
        continue;
      }
      quedan++;
    }
    salida.push(r);
  }
  return { lista: salida, deshechas, quedan };
}

/** «Se agregaron 12 recetas», «Se agregó 1 receta y se completaron 2». */
export function textoGuardado(g: Guardado): string {
  const n = g.nuevas.length;
  const c = g.completadas.length;
  const partes = [
    n ? `Se ${n === 1 ? "agregó 1 receta" : `agregaron ${n} recetas`}` : "",
    c ? `${n ? "y se" : "Se"} ${c === 1 ? "completó 1 que ya estaba" : `completaron ${c} que ya estaban`}` : "",
  ].filter(Boolean);
  return partes.join(" ") || "No se agregó nada";
}

/** Porciones por omisión: las personas de la familia (si hay), o 4. */
export function porcionesFamilia(miembros: number): number {
  return miembros >= 1 && miembros <= 20 ? miembros : 4;
}

/** Texto de una cantidad sugerida para leer («≈ 2 tazas»). Útil en pruebas. */
export function leerCantidadSimple(t: string): number | null {
  const l = leerCantidad(t, { cero: false });
  return l.ok ? l.valor : null;
}
