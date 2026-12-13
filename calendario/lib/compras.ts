import type {
  Alimento,
  CategoriaCompra,
  CategoriaIngrediente,
  ComidaPlanificada,
  Id,
  ItemCompra,
  PalabraFamilia,
  PlanComidas,
  Receta,
  TipoComida,
  Unidad,
} from "./datos/tipos";
import { diasDeSemana } from "./fechas";
import { TIPOS_COMIDA, claveComida, claveTexto, esTextoSinCompra, itemsLlenos } from "./comidas";
import { METRICAS, formatoNumero, textoCantidad } from "./cantidades";
import { conMedidaDeLaCasa, esMedida } from "./glosario";

export { claveComida, textoCantidad };

export const CATEGORIAS: { nombre: CategoriaCompra; emoji: string }[] = [
  { nombre: "Verduras y frutas", emoji: "🥬" },
  { nombre: "Carnes y pescados", emoji: "🥩" },
  { nombre: "Lácteos y huevos", emoji: "🧀" },
  { nombre: "Panadería", emoji: "🥖" },
  { nombre: "Despensa", emoji: "🥫" },
  { nombre: "Condimentos y especias", emoji: "🧂" },
  { nombre: "Congelados", emoji: "🧊" },
  { nombre: "Bebidas", emoji: "🧃" },
  { nombre: "Aseo y hogar", emoji: "🧽" },
  { nombre: "Otros", emoji: "🛒" },
];

/** Lo que «Generar lista» se salta: el agua de la llave y el hielo de la casa. Sólo para ingredientes. */
export const NO_SE_COMPRA = "No se compra" as const;

/** Las categorías del selector de un ingrediente: las de Compras y, al final, «No se compra». */
export const CATEGORIAS_INGREDIENTE: { nombre: CategoriaIngrediente; emoji: string }[] = [
  ...CATEGORIAS,
  { nombre: NO_SE_COMPRA, emoji: "🚰" },
];

export const UNIDADES: { valor: Unidad; nombre: string }[] = [
  { valor: "g", nombre: "g" },
  { valor: "kg", nombre: "kg" },
  { valor: "ml", nombre: "ml" },
  { valor: "l", nombre: "litros" },
  { valor: "unidad", nombre: "unidades" },
  { valor: "taza", nombre: "tazas" },
  { valor: "cda", nombre: "cucharadas" },
  { valor: "cdta", nombre: "cucharaditas" },
  { valor: "diente", nombre: "dientes" },
  { valor: "atado", nombre: "atados" },
  { valor: "lata", nombre: "latas" },
  { valor: "paquete", nombre: "paquetes" },
  { valor: "pizca", nombre: "pizca" },
  { valor: "al gusto", nombre: "al gusto" },
];

/**
 * Palabras clave → categoría, con nombres chilenos.
 * Cada palabra calza también en plural ("papa" → "papas", "limón" → "limones").
 * Con "*" al final calza como raíz ("congelad*" → congelado, congeladas…).
 */
const DICCIONARIO: [CategoriaCompra, string[]][] = [
  ["Congelados", ["congelad*", "helado", "arvejas congeladas", "humita", "hielo"]],
  [
    "Lácteos y huevos",
    [
      "leche", "queso", "quesillo", "mantequilla", "crema", "yogur", "yogurt", "yoghurt", "manjar", "huevo",
      "margarina", "mozzarella", "ricotta", "leche condensada", "leche evaporada",
    ],
  ],
  [
    "Carnes y pescados",
    [
      "carne", "pollo", "posta", "osobuco", "plateada", "lomo", "pulpa", "cerdo", "chuleta",
      "longaniza", "chorizo", "tocino", "jamón", "salchicha", "vienesa", "pescado", "merluza",
      "reineta", "salmón", "jurel", "atún", "camarón", "pino", "molida", "costilla", "costillar",
      "trutro", "pechuga", "vacuno", "congrio", "corvina", "chorito", "macha", "almeja", "ostión",
      "jaiba", "loco", "pulpo", "calamar", "marisco", "pavo", "asiento", "tapapecho",
      "sobrecostilla", "huachalomo", "malaya", "pernil", "prieta", "panceta", "salame",
      "hamburguesa", "filete", "abastero", "punta de ganso", "lomo vetado", "sardina", "entraña",
      "palanca", "punta de picana",
    ],
  ],
  [
    "Verduras y frutas",
    [
      "cebolla", "ajo", "tomate", "lechuga", "papa", "zapallo", "zapallito", "choclo",
      "zanahoria", "pimentón", "ají", "cilantro", "perejil", "albahaca", "apio", "porotos verdes",
      "poroto verde", "acelga", "espinaca", "betarraga", "palta", "limón", "plátano", "manzana",
      "naranja", "frutilla", "pepino", "repollo", "brócoli", "coliflor", "champiñón", "camote",
      "porotos granados", "arveja", "pera", "durazno", "uva", "kiwi", "mandarina", "cebollín",
      "puerro", "berenjena", "haba", "rábano", "melón", "sandía", "piña", "cereza", "ciruela",
      "damasco", "zucchini", "espárrago", "jengibre", "romero", "menta", "chirimoya", "lúcuma",
      "membrillo", "alcachofa", "frambuesa", "arándano", "mora", "papaya", "ciboulette",
      "tomillo", "hongo", "rabanito", "pimiento",
    ],
  ],
  ["Panadería", ["pan", "marraqueta", "hallulla", "pan de molde", "pan amasado", "tortilla", "masa", "dobladita"]],
  [
    "Condimentos y especias",
    [
      "sal", "pimienta", "comino", "orégano", "merkén", "paprika", "ají de color", "laurel",
      "canela", "nuez moscada", "caldo", "vinagre", "mostaza", "mayonesa", "ketchup", "salsa",
      "chancho en piedra", "pebre", "vainilla", "esencia de vainilla", "azúcar flor", "aliño",
      "curry", "ajo en polvo", "ajo granulado", "clavo de olor",
    ],
  ],
  ["Bebidas", ["jugo", "bebida", "agua", "agua mineral", "vino", "cerveza", "té", "café", "néctar", "pisco", "nescafé", "milo"]],
  [
    "Aseo y hogar",
    [
      "detergente", "lavaloza", "papel higiénico", "toalla", "toalla de papel", "cloro", "esponja",
      "bolsa", "bolsa de basura", "jabón", "suavizante", "servilleta", "lavalozas", "papel aluminio",
      "papel de aluminio", "pañal", "shampoo", "champú",
    ],
  ],
  [
    "Despensa",
    [
      "arroz", "fideo", "tallarín", "spaghetti", "espagueti", "harina", "azúcar", "aceite", "poroto",
      "lenteja", "garbanzo", "avena", "chuño", "maicena", "polvos de hornear", "polvo de hornear",
      "levadura", "chancaca", "mermelada", "galleta", "cereal", "aceituna", "pasas", "nuez", "nueces",
      "almendra", "salsa de tomate", "pasta de tomate", "conserva", "mote", "sémola", "quinoa",
      "miel", "chocolate", "maíz", "maní", "mantequilla de maní", "pan rallado", "coco rallado", "coco",
      "cacao", "granola", "endulzante", "huesillo", "cochayuyo", "pepinillo", "uva pasa", "uvas pasas",
      "palmito", "paté", "cóctel de frutas", "coctel de frutas",
    ],
  ],
];

/** Minúsculas, sin tildes y sin espacios de sobra. */
export function sinTildes(t: string) {
  return t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const escapar = (q: string) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const PATRONES: { cat: CategoriaCompra; largo: number; exp: RegExp; congelado: boolean }[] = DICCIONARIO.flatMap(
  ([cat, palabras]) =>
    palabras.map((p) => {
      const raiz = p.endsWith("*");
      const q = sinTildes(raiz ? p.slice(0, -1) : p);
      const fin = raiz ? "" : "(?:s|es)?(?=[^a-z]|$)";
      // En las frases, la primera palabra también puede ir en plural: "clavos de olor", "ajíes de color".
      const cuerpo = q.split(" ").map(escapar).join(" ").replace(/^(\S+) /, "$1(?:s|es)? ");
      return { cat, largo: q.length, exp: new RegExp(`(^|[^a-z])${cuerpo}${fin}`), congelado: q === "congelad" };
    }),
);

/** Envases al comienzo del nombre: "bolsa de pan" es pan, "lata de atún" es atún, "pack cerveza" es cerveza. */
const ENVASE = /^(bolsas?|bolsitas?|paquetes?|cajas?|cajitas?|(?:six[ -]?)?packs?|mallas?|tarros?|frascos?|sobres?|latas?|botellas?|potes?|bandejas?) (?:de )?(.+)$/;
/** "Duraznos en conserva / en almíbar" son de la despensa. "En lata" o "en tarro" no cambian nada, igual que "lata de…". */
const EN_CONSERVA = / en (conserva|almibar)( |$)/;

/**
 * Adivina la categoría por el nombre. En español el producto va primero ("yogur de frutilla",
 * "caldo de pollo"), así que gana la palabra que aparece antes; si empatan, la más larga
 * ("porotos verdes" le gana a "poroto"). "Congelado" en cualquier parte manda a Congelados y
 * "en conserva" a Despensa. Un envase al comienzo ("bolsa de…") no cuenta como producto.
 */
export function adivinarCategoria(nombre: string): CategoriaCompra {
  const limpio = sinTildes(nombre);
  if (EN_CONSERVA.test(limpio) && !/congelad/.test(limpio) && categoriaPorPalabras(limpio) !== "Bebidas") return "Despensa";
  const envase = limpio.match(ENVASE);
  if (envase) {
    const cat = categoriaPorPalabras(envase[2]);
    if (cat !== "Otros") return cat;
  }
  return categoriaPorPalabras(limpio);
}

/**
 * Agua de la llave (sola, tibia, caliente, fría, hervida, hirviendo, de cocción…) y hielo de la casa: no se
 * compran. El agua mineral, con gas, de bidón o de coco, el agua tónica, de azahar o de rosas, sí (no calzan).
 */
const AGUA_DE_LA_CASA =
  /^(?:(?:un |una |el |la )?(?:chorrito |poco |poquito |vaso |taza |jarro |olla )?(?:de )?)?(?:agua(?:s)?(?: (?:tibia|caliente|muy caliente|bien caliente|fria|bien fria|helada|natural|templada|hervida|hirviendo|hirviente|potable|de la llave|de llave|del grifo|de grifo|del hervidor|de la tetera|recien hervida|hervida fria|hervida tibia|con sal|salada|(?:de|para) (?:la )?coccion(?: .*)?|(?:de|del) (?:remojo|cocimiento)(?: .*)?|de la olla|del mismo cocimiento|la necesaria|necesaria|suficiente|que sea necesaria|para (?:cubrir|hervir|cocer|remojar|la masa|disolver)(?: .*)?))*|hielo(?: (?:picado|molido|en cubos|en cubitos|de la casa|frappe))?|cubos de hielo|cubitos de hielo)$/;

/** ¿Es agua de la llave o hielo de la casa? («Agua tibia», «Agua hervida fría», «Cubos de hielo».) */
export function esAguaDeLaCasa(nombre: string): boolean {
  return AGUA_DE_LA_CASA.test(sinTildes(nombre).replace(/[.,;:]+$/, ""));
}

/**
 * La categoría de un ingrediente de receta: «No se compra» para el agua de la llave y el hielo de la casa; lo
 * demás como en Compras. (En Compras se usa `adivinarCategoria`: si alguien escribe «agua» en la lista, es que
 * la va a comprar.)
 */
export function adivinarCategoriaIngrediente(nombre: string): CategoriaIngrediente {
  return esAguaDeLaCasa(nombre) ? NO_SE_COMPRA : adivinarCategoria(nombre);
}

function categoriaPorPalabras(limpio: string): CategoriaCompra {
  const n = ` ${limpio} `;
  let mejor: { cat: CategoriaCompra; largo: number; pos: number } | null = null;
  for (const p of PATRONES) {
    const m = p.exp.exec(n);
    if (!m) continue;
    if (p.congelado) return "Congelados";
    const pos = m.index + m[1].length;
    if (!mejor || pos < mejor.pos || (pos === mejor.pos && p.largo > mejor.largo)) mejor = { cat: p.cat, largo: p.largo, pos };
  }
  return mejor?.cat ?? "Otros";
}

/** Clave para sumar ingredientes: sin tildes, espacios simples y en singular ("Huevos" = "huevo"). */
export function claveIngrediente(nombre: string): string {
  return sinTildes(nombre).split(" ").map(singular).join(" ");
}

function singular(w: string): string {
  if (w.length <= 3) return w; // sal, ajo, pan, té
  let s = w.endsWith("s") ? w.slice(0, -1) : w; // tomates → tomate
  if (s.length > 3 && /[lnrdjy]e$/.test(s)) s = s.slice(0, -1); // limone → limon, pane → pan
  if (/ie$/.test(s)) s = s.slice(0, -1); // ajíes → aji
  return s.replace(/z$/, "ce"); // nuez = nueces, arroz = arroces
}

// ---------- Unidades ----------

/**
 * Equivalencias de tazas y cucharadas para poder sumarlas con g o ml.
 * Se busca por el comienzo del nombre (el producto va primero).
 */
const EQUIVALENCIAS: [string, "ml" | "g", number][] = (
  [
  // líquidos: 1 taza = 250 ml
  ["leche", "ml", 250],
  ["agua", "ml", 250],
  ["aceite", "ml", 250],
  ["caldo", "ml", 250],
  ["crema", "ml", 250],
  ["jugo", "ml", 250],
  ["vino", "ml", 250],
  ["vinagre", "ml", 250],
  ["salsa de soya", "ml", 250],
  // sólidos: gramos por taza
  ["arroz", "g", 200],
  ["harina", "g", 140],
  ["azucar flor", "g", 120],
  ["azucar granulada", "g", 200],
  ["azucar", "g", 200],
  ["avena", "g", 90],
  ["maicena", "g", 130],
  ["pan rallado", "g", 110],
  ["queso rallado", "g", 100],
  ["coco rallado", "g", 80],
  ["choclo", "g", 160],
  ["arveja", "g", 150],
  ["poroto", "g", 180],
  ["lenteja", "g", 190],
  ["garbanzo", "g", 180],
  ["quinoa", "g", 170],
  ["mote", "g", 180],
  ["nueces", "g", 120],
  ["pasas", "g", 150],
  ["leche en polvo", "g", 130],
  ] as [string, "ml" | "g", number][]
)
  .map(([p, u, n]) => [claveIngrediente(p), u, n] as [string, "ml" | "g", number])
  .sort((a, b) => b[0].length - a[0].length); // la coincidencia más larga primero

/** Polvos, cubos, condensada, moscada…: no tienen la densidad del ingrediente base. */
const SIN_EQUIVALENCIA = /(^| )(polvo|cubo|condensad|moscad|granulad)/;

const MEDIDA_EN_CDTA: Partial<Record<Unidad, number>> = { taza: 48, cda: 3, cdta: 1 };

type Base = { unidad: Unidad; factor: number };

/** Unidad base para sumar: g y kg en g; ml y l en ml; tazas y cucharadas en g/ml si se sabe, o en cdta. */
function base(u: Unidad, clave = ""): Base {
  if (u === "kg") return { unidad: "g", factor: 1000 };
  if (u === "l") return { unidad: "ml", factor: 1000 };
  const enCdta = MEDIDA_EN_CDTA[u];
  if (enCdta) {
    const eq = EQUIVALENCIAS.find(([p]) => clave === p || clave.startsWith(p + " "));
    // Una coincidencia genérica ("leche") no vale para "leche en polvo" o "nuez moscada"; los
    // "polvos de hornear" de la harina no cambian su densidad.
    let resto = eq ? clave.slice(eq[0].length) : "";
    // "Harina con/sin polvos (de/para hornear)": los polvos no cambian la densidad de la harina.
    if (eq?.[0] === "harina") resto = resto.replace(/ (con|sin) polvo( (de|para) hornear)?(?= |$)/, "");
    const valida = eq && (eq[0] === clave || !SIN_EQUIVALENCIA.test(resto));
    if (eq && valida) return { unidad: eq[1], factor: (eq[2] / 48) * enCdta };
    return { unidad: "cdta", factor: enCdta };
  }
  return { unidad: u, factor: 1 };
}

/** ¿`n` es un múltiplo de ¼ o de ⅓ (una medida de taza que se puede medir)? */
const esMedidaDeTaza = (n: number) => [4, 3].some((d) => Math.abs(n * d - Math.round(n * d)) < 1e-6);

/**
 * Pasa de la unidad base a la más cómoda de leer. Las cucharaditas pasan a tazas desde 1 taza, y también desde
 * ¼ de taza si dan una medida de taza («¾ taza» y no «12 cdas.»); si no, a cucharadas desde 3.
 */
export function legible(cantidad: number | null, unidad: Unidad): { cantidad: number | null; unidad: Unidad } {
  if (cantidad == null) return { cantidad, unidad };
  if (unidad === "g" && cantidad >= 1000) return { cantidad: cantidad / 1000, unidad: "kg" };
  if (unidad === "ml" && cantidad >= 1000) return { cantidad: cantidad / 1000, unidad: "l" };
  if (unidad === "cdta" && (cantidad >= 48 || (cantidad >= 12 && esMedidaDeTaza(cantidad / 48)))) return { cantidad: cantidad / 48, unidad: "taza" };
  if (unidad === "cdta" && cantidad >= 3) return { cantidad: cantidad / 3, unidad: "cda" };
  return { cantidad, unidad };
}

/**
 * Cantidad para mostrar a partir de la unidad base, redondeada. Gramos y ml se redondean antes de
 * pasar a kg/l (así 990 g da "1 kg" y no "1.000 g"); cucharaditas, después de pasar a cda o taza
 * (así sale "1 ¾ cdas." y no "1,58 cdas.").
 */
function paraMostrar(cantidad: number | null, unidad: Unidad): { cantidad: number | null; unidad: Unidad } {
  if (cantidad == null) return { cantidad, unidad };
  if (unidad === "cdta") {
    const r = legible(cantidad, unidad);
    // Muchas cucharadas que no son enteras («13 ⅓ cdas.»): mejor en tazas, hacia arriba («1 taza»).
    const cdas = cantidad / 3;
    if (r.unidad === "cda" && cantidad >= 12 && Math.abs(cdas - Math.round(cdas)) > 1e-6)
      return { cantidad: redondear(cantidad / 48, "taza"), unidad: "taza" };
    return { cantidad: redondear(r.cantidad!, r.unidad), unidad: r.unidad };
  }
  return legible(redondear(cantidad, unidad), unidad);
}

/** La medida de cocina (cuartos o tercios) más chica que no es menos que `c`. */
function haciaArribaCocina(c: number): number {
  const e = Math.floor(c + 1e-9);
  for (const f of [0, 1 / 4, 1 / 3, 1 / 2, 2 / 3, 3 / 4, 1]) if (e + f >= c - 1e-9) return e + f;
  return e + 1;
}

/** Redondeo amable para la lista de compras (siempre hacia arriba: mejor que sobre). */
function redondear(c: number, u: Unidad): number {
  if (c <= 0) return 0;
  if (u === "g" || u === "ml") {
    const paso = c < 100 ? 10 : c < 1000 ? 50 : 100;
    return Math.ceil(c / paso - 1e-9) * paso;
  }
  if (["unidad", "diente", "atado", "lata", "paquete"].includes(u)) return Math.ceil(c - 1e-9);
  if (u === "kg" || u === "l") return Math.ceil(c * 4 - 1e-9) / 4; // de a cuarto («1,25 kg»)
  return haciaArribaCocina(c); // tazas, cucharadas, pizcas: cuartos o tercios («⅓ taza», «1 ¾ cdas.»)
}

// ---------- Escalar recetas ----------

export function escalar(cantidad: number | null, receta: Receta, porciones: number): number | null {
  if (cantidad == null) return null;
  return (cantidad * porciones) / (receta.porciones || 1);
}

// ---------- Generar lista desde el menú ----------

/** Lo que se le agrega al nombre de una receta que traía el ingrediente sin cantidad, en una línea que sí la tiene. */
export const SIN_CANTIDAD_RECETA = "(sin cantidad)";
/** Lo mismo, si esa receta lo pedía «al gusto». */
export const SIN_CANTIDAD_AL_GUSTO = "(al gusto)";

export interface LineaGenerada {
  clave: string;
  nombre: string;
  cantidad: number | null;
  unidad: Unidad;
  categoria: CategoriaCompra;
  recetas: string[];
  /** Ya está todo comprado (marcado en el carro): parte desmarcada. */
  yaComprado?: boolean;
  /** Cuánto se descontó por estar ya comprado, para mostrarlo. */
  descontado?: string;
  /** Ya está pendiente en la lista (lo mandó antes el menú de esta semana y aún no se compra). */
  enLista?: boolean;
  /** Alguna cantidad sumada venía estimada (receta dictada: «≈ 500 g» a partir de «un buen trozo»). */
  estimado?: true;
  /**
   * Agua de la llave que una receta de antes tiene en Bebidas (o en Otros): va a la lista sólo si se marca (parte
   * desmarcada). Lo que está en «No se compra» ni aparece.
   */
  deLaLlave?: true;
  /** El emoji del alimento que la sumó (🍌), para mostrarlo. */
  emoji?: string;
  /** El alimento que la sumó (el primero): su envase decide cómo se compra. */
  alimentoId?: Id;
  /** Lo que hace falta antes de pasar a envases («10» para Galletas «2 paquetes»), si se pasó. */
  necesario?: string;
  /**
   * Escrito a mano en el menú, sin alimento («Fruta picada»): no se sabe cuánto, así que parte desmarcado (salvo que
   * ya se haya mandado y siga pendiente). Lo arma `textosSinCantidad`, no `generarLista`.
   */
  escritoEnMenu?: true;
}

export function comidasDeSemana(plan: PlanComidas, lunes: string): ComidaPlanificada[] {
  const dias = new Set(diasDeSemana(lunes));
  return Object.entries(plan)
    .filter(([k]) => dias.has(k.split("|")[0]))
    .map(([, v]) => v);
}

/** Clave de suma de un ingrediente o de un ítem de la lista: nombre en singular + unidad base. */
function claveSuma(nombre: string, unidad: Unidad): { clave: string; b: Base } {
  const n = claveIngrediente(nombre);
  const b = base(unidad, n);
  return { clave: `${n}|${b.unidad}`, b };
}

/** Las comidas de la semana con su tipo, en el orden del plan (el mismo de `comidasDeSemana`). */
function entradasDeSemana(plan: PlanComidas, lunes: string): [TipoComida, ComidaPlanificada][] {
  const dias = new Set(diasDeSemana(lunes));
  const r: [TipoComida, ComidaPlanificada][] = [];
  for (const [k, v] of Object.entries(plan)) {
    const [fecha, tipo] = k.split("|");
    if (dias.has(fecha)) r.push([tipo as TipoComida, v]);
  }
  return r;
}

/** Los nombres (como `claveIngrediente`) de los alimentos marcados «🚰 No se compra»: tampoco van si los pide una receta. */
function nombresNoComprar(alimentos: readonly Alimento[]): Set<string> {
  return new Set(alimentos.filter((a) => a.noComprar).map((a) => claveIngrediente(claveTexto(a.nombre))));
}

/**
 * Lo escrito a mano en los espacios de la semana, sin receta ni alimento del catálogo («Fruta picada», «Yogur» de
 * los atajos de antes, un alimento que se borró), sin los de comida entera o comer en otra parte («Sobras», «Donde
 * la abuela») ni lo «🚰 No se compra». `texto`: sin invisibles (los de control pasan a espacio, como en
 * `limpiarNombre`) ni espacios de sobra; `clave`: `claveTexto`; `nombre`: como `claveIngrediente`.
 */
function escritosDeSemana(
  plan: PlanComidas,
  lunes: string,
  porAlimento: ReadonlyMap<string, Alimento>,
  noComprar: ReadonlySet<string>,
): { tipo: TipoComida; texto: string; clave: string; nombre: string }[] {
  const r: { tipo: TipoComida; texto: string; clave: string; nombre: string }[] = [];
  for (const [tipo, comida] of entradasDeSemana(plan, lunes)) {
    for (const item of itemsLlenos(comida)) {
      if (item.recetaId || (item.alimentoId && porAlimento.has(item.alimentoId))) continue;
      const texto = (item.texto ?? "").replace(/\p{Cc}/gu, " ").replace(/(?!\u200d)\p{Cf}/gu, "").replace(/\s+/g, " ").trim();
      if (!texto || esTextoSinCompra(texto)) continue;
      const clave = claveTexto(texto);
      const nombre = claveIngrediente(clave);
      if (!clave || noComprar.has(nombre)) continue;
      r.push({ tipo, texto, clave, nombre });
    }
  }
  return r;
}

/**
 * Las líneas por nombre (como `claveIngrediente`, sin invisibles). Si hay dos con el mismo nombre en unidades que no
 * se suman («Galletas 4» y «Galletas 1 paquete» de dos recetas, sin el alimento en el menú), la primera que dice cuánto.
 */
function lineasPorNombre(lineas: Iterable<LineaGenerada>): Map<string, LineaGenerada> {
  const m = new Map<string, LineaGenerada>();
  for (const l of lineas) {
    const k = claveIngrediente(claveTexto(l.nombre));
    const previa = m.get(k);
    if (!previa || (previa.cantidad == null && l.cantidad != null)) m.set(k, l);
  }
  return m;
}

/** Lo que se le agrega en la lista a la línea que se llama igual que algo escrito a mano en el menú. */
export const ESCRITO_A_MANO = "(escrito a mano, sin cantidad)";

/**
 * El envase de un alimento que trae varias de su unidad («Galletas» de a 1, en paquetes de 6): lo que una receta
 * pida en ese envase («Galletas 1 paquete») o lo ya comprado así va a la línea del alimento. `desde`: la clave de
 * suma en el envase; `clave` y `unidad`: las de la línea del alimento; `porBase`: cuánto de la línea es cada unidad
 * base del envase. null si no tiene envase con «trae» o si el envase ya suma en la misma línea.
 */
function envaseDeAlimento(a: Alimento): { desde: string; clave: string; unidad: Unidad; porBase: number } | null {
  const trae = a.compra?.trae;
  if (a.noComprar || trae == null || !(trae > 0) || a.unidad === "al gusto" || a.porPersona == null) return null;
  const propia = claveSuma(a.nombre, a.unidad);
  const envase = claveSuma(a.nombre, a.compra!.unidad);
  if (envase.clave === propia.clave || !(envase.b.factor > 0)) return null;
  return { desde: envase.clave, clave: propia.clave, unidad: propia.b.unidad, porBase: (trae * propia.b.factor) / envase.b.factor };
}

const NOMBRE_TIPO = new Map<string, string>(TIPOS_COMIDA.map((t) => [t.id, t.nombre]));

/**
 * De qué comidas viene un alimento en la lista: «Colación ×5 (2 c/u)», «Desayuno (2 tazas)», «Once ×2 (1 a 2 c/u)»
 * o, sin cantidad, «Once ×2». `cantidades`: lo que puso cada comida de ese tipo (null = al gusto o sin cantidad).
 */
export function etiquetaComidas(tipo: TipoComida, cantidades: readonly (number | null)[], unidad: Unidad): string {
  const nombre = NOMBRE_TIPO.get(tipo) ?? tipo;
  const veces = cantidades.length > 1 ? `${nombre} ×${cantidades.length}` : nombre;
  const con = cantidades.filter((c): c is number => c != null);
  if (!con.length || unidad === "al gusto") return veces;
  const min = Math.min(...con);
  const max = Math.max(...con);
  const cuanto = Math.abs(max - min) < 1e-9 ? textoCantidad(min, unidad) : `${formatoNumero(min, unidad)} a ${textoCantidad(max, unidad)}`;
  return cantidades.length > 1 ? `${veces} (${cuanto} c/u)` : `${veces} (${cuanto})`;
}

/**
 * ¿El envase de compra del alimento se calcula sin «trae»? Sí cuando es la misma medida en otra unidad (leche en
 * tazas que se compra en litros, queso en gramos que se compra en kilos) o la misma unidad.
 */
export function compraDirecta(a: Pick<Alimento, "nombre" | "unidad" | "compra">): boolean {
  if (!a.compra || a.compra.unidad === a.unidad) return true;
  if (!METRICAS.has(a.compra.unidad) || a.unidad === "al gusto") return false;
  const n = claveIngrediente(a.nombre);
  return base(a.compra.unidad, n).unidad === base(a.unidad, n).unidad;
}

/**
 * Cuánto comprar de un alimento en su envase, a partir de lo necesario en la unidad base: con «trae» se redondea
 * hacia arriba a envases enteros (10 galletas en paquetes de 6 = 2 paquetes); en litros o kilos, se redondea en la
 * unidad base y se pasa (2.750 ml = «2,8 litros»). null si no tiene envase o no se puede pasar.
 */
function enEnvase(total: number, unidadBase: Unidad, a: Alimento): { cantidad: number; unidad: Unidad; conTrae: boolean } | null {
  const c = a.compra;
  if (!c || c.unidad === a.unidad || a.unidad === "al gusto") return null;
  const n = claveIngrediente(a.nombre);
  const bA = base(a.unidad, n);
  if (bA.unidad !== unidadBase) return null;
  if (c.trae != null && c.trae > 0) return { cantidad: redondear(total / bA.factor / c.trae, c.unidad), unidad: c.unidad, conTrae: true };
  const bC = base(c.unidad, n);
  if (!METRICAS.has(c.unidad) || bC.unidad !== unidadBase) return null;
  return { cantidad: redondear(total, unidadBase) / bC.factor, unidad: c.unidad, conTrae: false };
}

/**
 * Junta los ingredientes del menú de la semana (las recetas de todos los espacios de cada comida),
 * escalados por las porciones de la comida y sumados.
 * Si se pasa la lista de compras, descuenta lo que ya está comprado de esa semana.
 *
 * Con el catálogo de alimentos (`alimentosDe(estado)`, lib/alimentos.ts): cada espacio con un alimento suma su
 * cantidad por persona × las porciones de esa comida, con la misma clave de las recetas (nombre en singular y sin
 * tildes + unidad base), así la leche del desayuno y la del pastel van en una línea. Manda el nombre, la categoría y
 * el envase del alimento; el detalle dice de qué comidas viene («Colación ×5 (2 c/u)»). Lo que una receta pide en
 * el envase de un alimento del menú («Galletas 1 paquete») suma en la línea del alimento, y lo ya comprado en ese
 * envase se descuenta de ella. Los alimentos «🚰 No se compra» se saltan, y también los ingredientes de recetas con
 * ese nombre (ver `noSeCompranDeSemana`). Lo escrito a mano va aparte (`textosSinCantidad`), salvo lo que se llama
 * como una línea: se anota en ella («Colación ×3 (escrito a mano, sin cantidad)»). Sin alimentos en el menú ni
 * marcados «No se compra», da lo mismo que antes, más esas notas de lo escrito a mano.
 *
 * Con las palabras de la familia (`glosarioDe(estado)`, lib/glosario.ts): un ingrediente estimado («≈») que se dijo
 * con una medida de la casa («un chorrito», y en esta casa un chorrito son 2 cdas.) suma lo que dice la familia, no
 * lo de la tabla general, y sigue con «≈». Sin medidas de la casa, da lo mismo que antes.
 */
export function generarLista(
  plan: PlanComidas,
  recetas: Receta[],
  lunes: string,
  compras: ItemCompra[] = [],
  alimentos: readonly Alimento[] = [],
  palabras: readonly PalabraFamilia[] = [],
): LineaGenerada[] {
  const porId = new Map(recetas.map((r) => [r.id, r]));
  // 📖 Las medidas de la casa («un chorrito» = 2 cdas.): reemplazan a la tabla general en lo estimado (lib/glosario.ts).
  const medidas = palabras.filter(esMedida);
  const porAlimento = new Map(alimentos.map((a) => [a.id, a]));
  const noComprar = nombresNoComprar(alimentos);
  const acumulado = new Map<string, LineaGenerada>();
  // Por línea: el alimento que la sumó y lo que puso cada comida, por tipo (para «Colación ×5 (2 c/u)»).
  const deAlimento = new Map<LineaGenerada, Alimento>();
  const usos = new Map<LineaGenerada, Map<TipoComida, (number | null)[]>>();
  // Por línea: las recetas que dijeron cuánto y las que lo traían sin cantidad (para no perder eso al juntarlas).
  const conCuanto = new Map<LineaGenerada, Set<string>>();
  const sinCuanto = new Map<LineaGenerada, Map<string, string>>();
  const anotar = (l: LineaGenerada, receta: string, cant: number | null, unidad: Unidad | null) => {
    if (cant != null) {
      if (!conCuanto.has(l)) conCuanto.set(l, new Set());
      conCuanto.get(l)!.add(receta);
      return;
    }
    if (!sinCuanto.has(l)) sinCuanto.set(l, new Map());
    const m = sinCuanto.get(l)!;
    if (unidad) m.set(receta, unidad === "al gusto" ? SIN_CANTIDAD_AL_GUSTO : SIN_CANTIDAD_RECETA);
  };

  const sumarAlimento = (a: Alimento, tipo: TipoComida, porciones: number) => {
    const alGusto = a.unidad === "al gusto" || a.porPersona == null;
    const cant = alGusto ? null : a.porPersona! * porciones;
    const { clave, b } = claveSuma(a.nombre, alGusto ? "al gusto" : a.unidad);
    let l = acumulado.get(clave);
    if (l) {
      if (cant != null) l.cantidad = (l.cantidad ?? 0) + cant * b.factor;
      // El alimento dice que se compra: deja de ser «agua de la llave».
      delete l.deLaLlave;
    } else {
      l = { clave, nombre: "", cantidad: cant == null ? null : cant * b.factor, unidad: b.unidad, categoria: a.categoria, recetas: [] };
      acumulado.set(clave, l);
    }
    if (!deAlimento.has(l)) {
      // Manda el alimento: su nombre, su categoría y su emoji.
      deAlimento.set(l, a);
      l.nombre = a.nombre.trim().replace(/\s+/g, " ");
      l.categoria = a.categoria;
      l.emoji = a.emoji;
      l.alimentoId = a.id;
    }
    const porTipo = usos.get(l) ?? new Map<TipoComida, (number | null)[]>();
    usos.set(l, porTipo);
    porTipo.set(tipo, [...(porTipo.get(tipo) ?? []), cant]);
  };

  // Lo que una receta pide en el envase de un alimento que está en el menú de la semana («Galletas 1 paquete», y las
  // de la colación se compran en paquetes de 6): suma en la línea del alimento (6 galletas), no en otra que después
  // no sabría de lo ya comprado. Lo mismo con lo comprado o pendiente en ese envase (`claveCompra`). Sin alimentos en
  // el menú, nada cambia.
  const envases = new Map<string, NonNullable<ReturnType<typeof envaseDeAlimento>>>();
  for (const [, comida] of entradasDeSemana(plan, lunes))
    for (const item of itemsLlenos(comida)) {
      const a = !item.recetaId && item.alimentoId ? porAlimento.get(item.alimentoId) : undefined;
      const e = a ? envaseDeAlimento(a) : null;
      if (e && !envases.has(e.desde)) envases.set(e.desde, e);
    }

  for (const [tipo, comida] of entradasDeSemana(plan, lunes)) {
    for (const item of itemsLlenos(comida)) {
      const receta = item.recetaId ? porId.get(item.recetaId) : undefined;
      if (!receta) {
        const a = !item.recetaId && item.alimentoId ? porAlimento.get(item.alimentoId) : undefined;
        if (a && !a.noComprar) sumarAlimento(a, tipo, comida.porciones);
        continue;
      }
      for (const original of receta.ingredientes) {
        if (!original.nombre.trim()) continue;
        const ing = medidas.length ? conMedidaDeLaCasa(original, medidas) : original;
        // El agua de la llave y el hielo de la casa (y lo que la familia marcó así) no se compran.
        if (ing.categoria === NO_SE_COMPRA) continue;
        // Tampoco lo que la familia marcó «🚰 No se compra» en sus alimentos (el Agua), aunque lo pida una receta.
        if (noComprar.size && noComprar.has(claveIngrediente(ing.nombre))) continue;
        const categoria: CategoriaCompra = ing.categoria;
        const deLaLlave = (categoria === "Bebidas" || categoria === "Otros") && esAguaDeLaCasa(ing.nombre) && !/hielo/i.test(ing.nombre);
        const suma = claveSuma(ing.nombre, ing.unidad);
        // En el envase de un alimento del menú: a la línea del alimento, en su unidad.
        const env = envases.get(suma.clave);
        const clave = env ? env.clave : suma.clave;
        const factor = env ? suma.b.factor * env.porBase : suma.b.factor;
        const cant = escalar(ing.cantidad, receta, comida.porciones);
        const previo = acumulado.get(clave);
        const estimado = ing.estimado === true && cant != null;
        if (previo) {
          if (cant != null) previo.cantidad = (previo.cantidad ?? 0) + cant * factor;
          if (!previo.recetas.includes(receta.nombre)) previo.recetas.push(receta.nombre);
          if (estimado) previo.estimado = true;
          // Si alguna receta la pide de otra forma («Agua mineral» no suma aquí: otra clave), deja de ser de la llave.
          if (!deLaLlave) delete previo.deLaLlave;
          anotar(previo, receta.nombre, cant, ing.unidad);
        } else {
          const nueva: LineaGenerada = {
            clave,
            nombre: ing.nombre.trim().replace(/\s+/g, " "),
            cantidad: cant == null ? null : cant * factor,
            unidad: env ? env.unidad : suma.b.unidad,
            categoria,
            recetas: [receta.nombre],
            ...(estimado ? { estimado: true as const } : {}),
            ...(deLaLlave ? { deLaLlave: true as const } : {}),
          };
          acumulado.set(clave, nueva);
          anotar(nueva, receta.nombre, cant, ing.unidad);
        }
      }
    }
  }

  // De qué comidas vienen los alimentos («Colación ×5 (2 c/u)»), antes que las recetas.
  for (const [l, porTipo] of usos) {
    const etiquetas: string[] = [];
    for (const t of TIPOS_COMIDA) {
      const cants = porTipo.get(t.id);
      if (!cants) continue;
      const e = etiquetaComidas(t.id, cants, deAlimento.get(l)!.unidad);
      etiquetas.push(e);
      anotar(l, e, cants.some((c) => c != null) ? 1 : null, "al gusto");
    }
    l.recetas = [...etiquetas, ...l.recetas];
  }

  // El mismo ingrediente sin cantidad en una receta («Cazuela: pollo, papas») y con cantidad en otra (1 kg de
  // papas): una sola línea, la que dice cuánto, con las dos recetas (no «Papas» y «Papas 1 kg» por separado).
  const conCantidad = new Map<string, LineaGenerada>();
  for (const l of acumulado.values()) {
    const k = claveIngrediente(l.nombre);
    if (l.cantidad != null && !conCantidad.has(k)) conCantidad.set(k, l);
  }
  for (const [clave, l] of [...acumulado]) {
    if (l.cantidad != null) continue;
    const destino = conCantidad.get(claveIngrediente(l.nombre));
    if (!destino || !!destino.deLaLlave !== !!l.deLaLlave) continue;
    const marcas = sinCuanto.get(l);
    for (const r of l.recetas) {
      if (!destino.recetas.includes(r)) destino.recetas.push(r);
      anotar(destino, r, null, l.unidad === "al gusto" ? "al gusto" : marcas?.get(r) === SIN_CANTIDAD_AL_GUSTO ? "al gusto" : "unidad");
    }
    // Un alimento «al gusto» que se junta con la línea de una receta que dice cuánto: manda el alimento.
    const a = deAlimento.get(l);
    if (a && !deAlimento.has(destino)) {
      deAlimento.set(destino, a);
      Object.assign(destino, { nombre: l.nombre, categoria: l.categoria, emoji: l.emoji, alimentoId: l.alimentoId });
    }
    acumulado.delete(clave);
  }
  // La cantidad de una línea juntada es sólo la de las recetas que la decían: las que no, quedan marcadas
  // («Choclo 2 · Cazuela de vacuno · Cazuela de pollo (sin cantidad)»), para no creer que 2 alcanza para las dos.
  for (const l of acumulado.values()) {
    if (l.cantidad == null) continue;
    const con = conCuanto.get(l) ?? new Set<string>();
    const sin = sinCuanto.get(l);
    if (sin?.size) l.recetas = l.recetas.map((r) => (sin.has(r) && !con.has(r) ? `${r} ${sin.get(r)}` : r));
  }

  // Lo escrito a mano con el nombre de una línea («Yogur» en 3 colaciones y el alimento Yogur en otras 2, o «Pan» y
  // una receta con pan): no va aparte ni se pierde. Se anota en esa línea, sin cantidad («Colación ×3 (escrito a
  // mano, sin cantidad)»), para no creer que lo calculado alcanza. Lo demás escrito a mano va aparte
  // (`textosSinCantidad`).
  const porNombre = lineasPorNombre(acumulado.values());
  const escritos = new Map<LineaGenerada, Map<TipoComida, number>>();
  for (const e of escritosDeSemana(plan, lunes, porAlimento, noComprar)) {
    const l = porNombre.get(e.nombre);
    if (!l) continue;
    const porTipo = escritos.get(l) ?? new Map<TipoComida, number>();
    porTipo.set(e.tipo, (porTipo.get(e.tipo) ?? 0) + 1);
    escritos.set(l, porTipo);
  }
  for (const [l, porTipo] of escritos)
    for (const t of TIPOS_COMIDA) {
      const n = porTipo.get(t.id);
      if (n) l.recetas.push(`${etiquetaComidas(t.id, Array<null>(n).fill(null), "unidad")} ${ESCRITO_A_MANO}`);
    }

  // Lo mandado o comprado en el envase de un alimento del menú («Galletas 2 paquetes»): va a la línea del alimento.
  const claveCompra = (c: ItemCompra): { clave: string; factor: number } => {
    const { clave, b } = claveSuma(c.nombre, c.unidad);
    const env = envases.get(clave);
    return env ? { clave: env.clave, factor: b.factor * env.porBase } : { clave, factor: b.factor };
  };

  // Lo que ya se compró de esta semana (en unidad base).
  const comprado = new Map<string, number | null>();
  for (const c of compras) {
    if (c.origen !== "menu" || c.semana !== lunes || !c.comprado) continue;
    const { clave, factor } = claveCompra(c);
    const previo = comprado.get(clave);
    const cant = c.cantidad == null ? null : c.cantidad * factor;
    comprado.set(clave, cant == null ? (previo ?? null) : (previo ?? 0) + cant);
  }
  // Lo que el menú de esta semana ya mandó y sigue sin comprar.
  const pendiente = new Set(
    compras
      .filter((c) => c.origen === "menu" && c.semana === lunes && !c.comprado)
      .map((c) => claveCompra(c).clave),
  );

  return [...acumulado.values()]
    .map((l) => {
      const a = deAlimento.get(l);
      // En el envase del alimento, si tiene (si no, como siempre).
      const mostrar = (c: number): { cantidad: number | null; unidad: Unidad } => {
        const e = a ? enEnvase(c, l.unidad, a) : null;
        return e ?? paraMostrar(c, l.unidad);
      };
      let cantidad = l.cantidad;
      let yaComprado = false;
      let descontado: string | undefined;
      if (comprado.has(l.clave)) {
        const ya = comprado.get(l.clave);
        if (cantidad == null || ya == null) yaComprado = true;
        else {
          const r = mostrar(ya);
          descontado = textoCantidad(r.cantidad, r.unidad);
          cantidad = cantidad - ya;
          if (cantidad <= 1e-9) {
            cantidad = 0;
            yaComprado = true;
          }
        }
      }
      const e = a && cantidad != null ? enEnvase(cantidad, l.unidad, a) : null;
      if (e) {
        const n = paraMostrar(cantidad, l.unidad);
        return {
          ...l,
          cantidad: e.cantidad,
          unidad: e.unidad,
          yaComprado,
          descontado,
          enLista: pendiente.has(l.clave),
          ...(e.conTrae && cantidad! > 0 ? { necesario: textoCantidad(n.cantidad, n.unidad) } : {}),
        };
      }
      const r = paraMostrar(cantidad, l.unidad);
      return { ...l, cantidad: r.cantidad, unidad: r.unidad, yaComprado, descontado, enLista: pendiente.has(l.clave) };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * «Escrito a mano en el menú (sin cantidad)»: lo que está escrito en los espacios de la semana sin receta ni alimento
 * («Fruta picada», «Jalea», un alimento que se borró), una línea por texto (sin tildes ni mayúsculas), con las
 * comidas donde está («Cena ×2»). Sin los de comida entera o comer en otra parte («Sobras», «Donde la abuela») y sin
 * lo «🚰 No se compra». Lo que se llama como una línea de `lineas` (lo de `generarLista`) no va aquí: `generarLista`
 * ya lo anotó en esa línea («Colación ×3 (escrito a mano, sin cantidad)»). Parten desmarcados (`parteMarcada`): no
 * se sabe cuánto ni si hay que comprarlo.
 */
export function textosSinCantidad(
  plan: PlanComidas,
  lunes: string,
  alimentos: readonly Alimento[] = [],
  compras: ItemCompra[] = [],
  lineas: readonly LineaGenerada[] = [],
): LineaGenerada[] {
  const porAlimento = new Map(alimentos.map((a) => [a.id, a]));
  const noComprar = nombresNoComprar(alimentos);
  // Lo que se llama como una línea de la lista ya está anotado en ella (ver `generarLista`).
  const yaEsta = lineasPorNombre(lineas);
  const grupos = new Map<string, { formas: Map<string, number>; porTipo: Map<TipoComida, number> }>();
  for (const { tipo, texto: t, clave: k, nombre } of escritosDeSemana(plan, lunes, porAlimento, noComprar)) {
    if (yaEsta.has(nombre)) continue;
    const g = grupos.get(k) ?? { formas: new Map<string, number>(), porTipo: new Map<TipoComida, number>() };
    g.formas.set(t, (g.formas.get(t) ?? 0) + 1);
    g.porTipo.set(tipo, (g.porTipo.get(tipo) ?? 0) + 1);
    grupos.set(k, g);
  }
  const delMenu = compras.filter((c) => c.origen === "menu" && c.semana === lunes);
  return [...grupos.entries()]
    .map(([k, g]): LineaGenerada => {
      let nombre = "";
      let max = 0;
      for (const [f, c] of g.formas) if (c > max) [nombre, max] = [f, c];
      const clave = claveSuma(nombre, "unidad").clave;
      const mismas = delMenu.filter((c) => claveSuma(c.nombre, c.unidad).clave === clave);
      return {
        clave: `escrito|${k}`,
        nombre,
        cantidad: null,
        unidad: "unidad",
        categoria: adivinarCategoria(nombre),
        recetas: TIPOS_COMIDA.filter((t) => g.porTipo.has(t.id)).map((t) => etiquetaComidas(t.id, Array(g.porTipo.get(t.id)!).fill(null), "unidad")),
        yaComprado: mismas.some((c) => c.comprado),
        enLista: mismas.some((c) => !c.comprado),
        escritoEnMenu: true,
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * ¿Hay algo en el menú de la semana para la lista? Una receta, un alimento que se compra o un texto que no sea de
 * comida entera ni de comer en otra parte. Habilita «Lista» en el Menú.
 */
export function hayParaLista(plan: PlanComidas, lunes: string, alimentos: readonly Alimento[] = []): boolean {
  const porAlimento = new Map(alimentos.map((a) => [a.id, a]));
  const noComprar = nombresNoComprar(alimentos);
  for (const [, comida] of entradasDeSemana(plan, lunes))
    for (const item of itemsLlenos(comida)) {
      if (item.recetaId) return true;
      const a = item.alimentoId ? porAlimento.get(item.alimentoId) : undefined;
      if (a) {
        if (!a.noComprar) return true;
        continue;
      }
      const t = (item.texto ?? "").trim();
      if (t && !esTextoSinCompra(t) && !noComprar.has(claveIngrediente(claveTexto(t)))) return true;
    }
  return false;
}

/**
 * Al abrir, parte marcado lo que no está en el carro, aunque la receta no diga cuánto («Cazuela: pollo, papas»:
 * las papas se compran igual). Lo "al gusto" normalmente ya está en casa y parte desmarcado, salvo que ya se haya
 * mandado y siga pendiente en la lista (se acabó la sal). El agua de la llave que una receta de antes tiene en
 * Bebidas parte desmarcada (se marca si se compra). Lo escrito a mano en el menú, también (salvo que ya esté pendiente).
 */
export const parteMarcada = (l: LineaGenerada) =>
  !l.yaComprado && !l.deLaLlave && (l.escritoEnMenu ? !!l.enLista : l.cantidad != null || l.unidad !== "al gusto" || !!l.enLista);

/**
 * Al borrar una receta: lo que el menú mandó a Compras sólo por ella (su `detalle` es su nombre), de la semana
 * `desde` en adelante y todavía sin comprar, ya no se va a cocinar y sale de la lista. Lo que venía también de
 * otra receta queda (no se sabe cuánto era de cuál), lo ya comprado también, y si queda otra receta con el mismo
 * nombre no se quita nada (no se sabe de cuál era). Devuelve la misma lista si no hay nada que quitar.
 */
export function quitarComprasDeReceta(compras: ItemCompra[], nombre: string, desde: string, quedan: Pick<Receta, "nombre">[]): ItemCompra[] {
  const n = nombre.trim();
  if (!n || quedan.some((r) => r.nombre.trim() === n)) return compras;
  const sale = (c: ItemCompra) => c.origen === "menu" && !c.comprado && !!c.semana && c.semana >= desde && (c.detalle ?? "").trim() === n;
  return compras.some(sale) ? compras.filter((c) => !sale(c)) : compras;
}

/**
 * Lo del menú de la semana que no va a la lista porque no se compra (para decirlo al pie): los ingredientes
 * «🚰 No se compra» de las recetas, los alimentos marcados así y los ingredientes con su nombre. Si una receta tiene
 * «Agua» como «No se compra» y la familia compra su alimento «Agua» (sí va a la lista), dice «Agua (de las recetas)».
 */
export function noSeCompranDeSemana(plan: PlanComidas, recetas: Receta[], lunes: string, alimentos: readonly Alimento[] = []): string[] {
  const porId = new Map(recetas.map((r) => [r.id, r]));
  const porAlimento = new Map(alimentos.map((a) => [a.id, a]));
  const noComprar = nombresNoComprar(alimentos);
  const nombres = new Map<string, string>();
  const deRecetas = new Set<string>();
  const seCompran = new Set<string>();
  const anotar = (n: string) => {
    const k = claveIngrediente(n);
    if (!nombres.has(k)) nombres.set(k, n);
    return k;
  };
  for (const [, comida] of entradasDeSemana(plan, lunes))
    for (const item of itemsLlenos(comida)) {
      const receta = item.recetaId ? porId.get(item.recetaId) : undefined;
      if (!receta) {
        const a = !item.recetaId && item.alimentoId ? porAlimento.get(item.alimentoId) : undefined;
        const n = a?.nombre.trim().replace(/\s+/g, " ");
        if (a && n) {
          if (a.noComprar) anotar(n);
          else seCompran.add(claveIngrediente(n));
        }
        continue;
      }
      for (const ing of receta.ingredientes) {
        const n = ing.nombre.trim().replace(/\s+/g, " ");
        if (n && (ing.categoria === NO_SE_COMPRA || (noComprar.size > 0 && noComprar.has(claveIngrediente(n))))) deRecetas.add(anotar(n));
      }
    }
  return [...nombres.entries()]
    .map(([k, n]) => (seCompran.has(k) && deRecetas.has(k) ? `${n} (de las recetas)` : n))
    .sort((a, b) => a.localeCompare(b, "es"));
}

export function agruparPorCategoria<T extends { categoria: CategoriaCompra }>(items: T[]) {
  return CATEGORIAS.map((c) => ({ ...c, items: items.filter((i) => i.categoria === c.nombre) })).filter(
    (g) => g.items.length > 0,
  );
}

export function lineaAItem(l: LineaGenerada, lunes: string, id: string): ItemCompra {
  return {
    id,
    nombre: l.nombre,
    cantidad: l.cantidad,
    unidad: l.unidad,
    categoria: l.categoria,
    comprado: false,
    origen: "menu",
    semana: lunes,
    detalle: l.recetas.join(", "),
  };
}
