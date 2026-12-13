// 🍌 Alimentos de la casa: lo que se pone en el menú sin preparación (plátano, yogur, leche, pan) y suma a la lista
// de compras como «por persona» × las porciones de la comida. Lógica pura, sin React (las pantallas la usan).
//
// - El catálogo: lo que la familia guardó o, si nunca lo cambió, la lista sugerida (ALIMENTOS_BASE, con ids fijos:
//   todos los equipos ven lo mismo antes del primer cambio). Al primer cambio se guarda la lista entera
//   (`editarCatalogo`). «Empezar mi familia» y «Volver a los datos de ejemplo» parten con una copia nueva de la
//   sugerida (`alimentosBase`).
// - Un espacio del menú con un alimento se guarda como `{ alimentoId, texto: <nombre> }` (`itemDeAlimento`). Si el
//   alimento se borra, el plan no se toca: queda el texto (y vuelve a ofrecerse en `textosLibres`).
// - Lo escrito a mano («Yogur», «Fruta picada») NO se convierte solo: `textosLibres` lo ofrece y `convertirTexto` lo
//   cambia cuando alguien lo pide. «No es un alimento» se guarda en los ajustes de la familia (`textosIgnorados`).
// - Cómo entra a la lista de compras: `generarLista` (lib/compras.ts), con el catálogo.

import type { Ajustes, Alimento, CategoriaCompra, EstadoApp, Id, ItemComida, PlanComidas, TipoComida, Unidad } from "./datos/tipos";
import { ESPACIOS_COMIDA, claveTexto, esTextoSinCompra, itemsLlenos } from "./comidas";
import { adivinarCategoria, claveIngrediente, esAguaDeLaCasa, sinTildes } from "./compras";
import { textoCantidad } from "./cantidades";
import { sumarDias } from "./fechas";

// ---------- La lista sugerida ----------

/**
 * Los alimentos con que parte toda familia (decisión del 13 dic 2026: la lista sugerida, editable y borrable). Los
 * ids son fijos («ali_platano»): así los equipos que todavía no guardaron alimentos y los que sí hablan de lo mismo.
 * Leche en tazas que se compra en litros, pan por unidad, jamón y queso en gramos, galletas en paquetes de 6 (la
 * familia ajusta los paquetes), café «al gusto» (dura varias semanas: en la lista parte desmarcado). Sólo el agua no
 * se compra.
 */
export const ALIMENTOS_BASE: readonly Readonly<Alimento>[] = Object.freeze(
  (
    [
      { id: "ali_platano", nombre: "Plátano", emoji: "🍌", categoria: "Verduras y frutas", porPersona: 1, unidad: "unidad" },
      { id: "ali_manzana", nombre: "Manzana", emoji: "🍎", categoria: "Verduras y frutas", porPersona: 1, unidad: "unidad" },
      { id: "ali_mandarina", nombre: "Mandarina", emoji: "🍊", categoria: "Verduras y frutas", porPersona: 1, unidad: "unidad" },
      { id: "ali_uvas", nombre: "Uvas", emoji: "🍇", categoria: "Verduras y frutas", porPersona: 100, unidad: "g" },
      { id: "ali_palta", nombre: "Palta", emoji: "🥑", categoria: "Verduras y frutas", porPersona: 0.5, unidad: "unidad" },
      { id: "ali_leche", nombre: "Leche", emoji: "🥛", categoria: "Lácteos y huevos", porPersona: 0.5, unidad: "taza", compra: { unidad: "l" } },
      { id: "ali_yogur", nombre: "Yogur", emoji: "🥣", categoria: "Lácteos y huevos", porPersona: 1, unidad: "unidad" },
      { id: "ali_queso", nombre: "Queso", emoji: "🧀", categoria: "Lácteos y huevos", porPersona: 20, unidad: "g" },
      { id: "ali_jamon", nombre: "Jamón", emoji: "🍖", categoria: "Carnes y pescados", porPersona: 20, unidad: "g" },
      { id: "ali_huevo", nombre: "Huevo", emoji: "🥚", categoria: "Lácteos y huevos", porPersona: 1, unidad: "unidad" },
      { id: "ali_pan", nombre: "Pan", emoji: "🥖", categoria: "Panadería", porPersona: 1, unidad: "unidad" },
      { id: "ali_galletas", nombre: "Galletas", emoji: "🍪", categoria: "Despensa", porPersona: 1, unidad: "unidad", compra: { unidad: "paquete", trae: 6 } },
      { id: "ali_barra_cereal", nombre: "Barra de cereal", emoji: "🌾", categoria: "Despensa", porPersona: 1, unidad: "unidad" },
      { id: "ali_jugo_caja", nombre: "Jugo en caja", emoji: "🧃", categoria: "Bebidas", porPersona: 1, unidad: "unidad" },
      { id: "ali_te", nombre: "Té", emoji: "🍵", categoria: "Bebidas", porPersona: 1, unidad: "unidad" },
      // El café dura varias semanas y no se compra por cucharadita: «al gusto» (parte desmarcado en la lista).
      { id: "ali_cafe", nombre: "Café", emoji: "☕", categoria: "Bebidas", porPersona: null, unidad: "al gusto" },
      { id: "ali_agua", nombre: "Agua", emoji: "💧", categoria: "Bebidas", porPersona: 1, unidad: "taza", noComprar: true },
    ] as Alimento[]
  ).map((a) => Object.freeze({ ...a, ...(a.compra ? { compra: Object.freeze({ ...a.compra }) } : {}) })),
);

/** Una copia nueva de la lista sugerida (para guardarla o cambiarla sin tocar ALIMENTOS_BASE). */
export function alimentosBase(): Alimento[] {
  return ALIMENTOS_BASE.map((a) => ({ ...a, ...(a.compra ? { compra: { ...a.compra } } : {}) }));
}

/** El catálogo de la familia: lo guardado o, si nunca se guardó, la lista sugerida. */
export function catalogoAlimentos(guardados: readonly Alimento[] | undefined): readonly Alimento[] {
  return guardados ?? ALIMENTOS_BASE;
}

/** El catálogo del estado (lo mismo que `catalogoAlimentos(estado.alimentos)`). */
export const alimentosDe = (estado: Pick<EstadoApp, "alimentos">): readonly Alimento[] => catalogoAlimentos(estado.alimentos);

/** Por id, para `nombreItem`, `itemsVisibles`… (lib/comidas.ts). */
export const mapaAlimentos = (alimentos: readonly Alimento[]): Map<string, Alimento> => new Map(alimentos.map((a) => [a.id, a]));

/**
 * Para `actualizar("alimentos", editarCatalogo((l) => …))`: el cambio parte del catálogo (la lista sugerida si nunca
 * se guardó) y se guarda la lista entera. Si otro equipo guardó antes, el store vuelve a aplicar `f` sobre lo último
 * (409 y reintento), así dos equipos que cambian alimentos distintos no se pisan.
 */
export function editarCatalogo(f: (lista: Alimento[]) => Alimento[]): (previo: Alimento[] | undefined) => Alimento[] {
  return (previo) => f(previo ? [...previo] : alimentosBase());
}

// ---------- Crear, cambiar y borrar ----------

/** Tope de letras del nombre (el mismo de normalizar). */
export const MAX_NOMBRE_ALIMENTO = 60;
/** Tope de alimentos guardados (el mismo de normalizar). */
export const MAX_ALIMENTOS = 500;

/**
 * El nombre limpio: sin caracteres invisibles (de formato o de control; la unión de emojis se respeta), espacios
 * parejos, ≤ 60 letras sin cortar un emoji. Vacío si no tiene ninguna letra ni número.
 */
export function limpiarNombre(x: unknown): string {
  if (typeof x !== "string") return "";
  const t = x
    .normalize("NFC")
    .replace(/\p{Cc}/gu, " ")
    .replace(/(?!‍)\p{Cf}/gu, "")
    .replace(/(?<!\p{Extended_Pictographic}️?)‍|‍(?!\p{Extended_Pictographic})/gu, "")
    .replace(/\s+/g, " ")
    .trim();
  const corto = [...t].slice(0, MAX_NOMBRE_ALIMENTO).join("").trim();
  return /[\p{L}\p{N}]/u.test(corto) ? corto : "";
}

let contadorIds = 0;
/** Un id nuevo para un alimento («ali_…»). La pantalla lo pide una vez al abrir el editor: guardar dos veces es lo mismo. */
export function idAlimento(): Id {
  contadorIds++;
  const azar = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  return `ali_${Date.now().toString(36)}${contadorIds}${azar}`;
}

/**
 * Un alimento nuevo con lo adivinado por el nombre: emoji, categoría, 1 unidad por persona y, si es agua de la llave
 * o hielo de la casa, «🚰 No se compra» (como un ingrediente con ese nombre). Para «Convertir en alimento» y
 * «＋ Agregar «Kiwi» a los alimentos». null si el nombre no sirve.
 */
export function nuevoAlimento(nombre: string, id: Id = idAlimento()): Alimento | null {
  const limpio = limpiarNombre(nombre);
  if (!limpio) return null;
  return {
    id,
    nombre: limpio,
    emoji: adivinarEmoji(limpio),
    categoria: adivinarCategoria(limpio),
    porPersona: 1,
    unidad: "unidad",
    ...(esAguaDeLaCasa(limpio) ? { noComprar: true as const } : {}),
  };
}

/** Un alimento parecido ya en el catálogo (mismo nombre sin tildes, mayúsculas ni plural), sin contar `excepto`. */
export function mismoNombre(alimentos: readonly Alimento[], nombre: string, excepto?: Id): Alimento | undefined {
  const k = claveIngrediente(limpiarNombre(nombre));
  return k ? alimentos.find((a) => a.id !== excepto && claveIngrediente(a.nombre) === k) : undefined;
}

/**
 * Lo que el editor no deja guardar, en palabras de la familia (null si está bien): sin nombre, nombre repetido,
 * cantidad imposible, envase sin «trae».
 */
export function problemaAlimento(a: Alimento, alimentos: readonly Alimento[]): string | null {
  if (!limpiarNombre(a.nombre)) return "Escribe el nombre del alimento.";
  const otro = mismoNombre(alimentos, a.nombre, a.id);
  if (otro) return `Ya tienes «${otro.nombre}» en tus alimentos.`;
  if (a.unidad !== "al gusto" && a.porPersona != null && !(a.porPersona > 0 && a.porPersona <= 1000))
    return "La cantidad por persona tiene que ser más que 0 (hasta 1.000).";
  if (a.compra?.trae != null && !(a.compra.trae > 0 && a.compra.trae <= 1000)) return "Escribe cuánto trae cada envase (hasta 1.000).";
  return null;
}

/** Agrega o cambia (por id) un alimento: guardar dos veces el mismo es lo mismo. No cambia la lista que recibe. */
export function guardarAlimento(lista: readonly Alimento[], a: Alimento): Alimento[] {
  const i = lista.findIndex((x) => x.id === a.id);
  if (i < 0) return [...lista, a].slice(0, MAX_ALIMENTOS);
  const r = [...lista];
  r[i] = a;
  return r;
}

/** Quita un alimento por id (si no está, la misma lista). El menú no se toca: sus espacios quedan con el texto. */
export function borrarAlimento(lista: readonly Alimento[], id: Id): Alimento[] {
  return lista.some((a) => a.id === id) ? lista.filter((a) => a.id !== id) : [...lista];
}

// ---------- Adivinar ----------

/** Palabra → emoji (gana la que aparece primero en el nombre: «yogur de frutilla» es 🥣). */
const EMOJIS: [string, string][] = [
  ["platano", "🍌"], ["banana", "🍌"], ["manzana", "🍎"], ["pera", "🍐"], ["naranja", "🍊"], ["mandarina", "🍊"],
  ["clementina", "🍊"], ["limon", "🍋"], ["uva", "🍇"], ["frutilla", "🍓"], ["cereza", "🍒"], ["guinda", "🍒"],
  ["durazno", "🍑"], ["damasco", "🍑"], ["pina", "🍍"], ["sandia", "🍉"], ["melon", "🍈"], ["kiwi", "🥝"],
  ["mango", "🥭"], ["arandano", "🫐"], ["coco", "🥥"], ["palta", "🥑"], ["tomate", "🍅"], ["zanahoria", "🥕"],
  ["choclo", "🌽"], ["papa", "🥔"], ["pepino", "🥒"], ["lechuga", "🥬"], ["brocoli", "🥦"], ["pimenton", "🫑"],
  ["leche", "🥛"], ["yogur", "🥣"], ["yogurt", "🥣"], ["yoghurt", "🥣"], ["cereal", "🥣"], ["avena", "🥣"],
  ["granola", "🥣"], ["queso", "🧀"], ["quesillo", "🧀"], ["mantequilla", "🧈"], ["huevo", "🥚"], ["jamon", "🍖"],
  ["pan", "🥖"], ["marraqueta", "🥖"], ["hallulla", "🫓"], ["pan de molde", "🍞"], ["tostada", "🍞"],
  ["galleta", "🍪"], ["barra", "🌾"], ["jugo", "🧃"], ["nectar", "🧃"], ["te", "🍵"], ["cafe", "☕"],
  ["agua", "💧"], ["hielo", "🧊"], ["chocolate", "🍫"], ["mermelada", "🍯"], ["manjar", "🍯"], ["miel", "🍯"],
  ["mani", "🥜"], ["nuez", "🌰"], ["almendra", "🌰"], ["helado", "🍦"], ["flan", "🍮"], ["jalea", "🍮"],
  ["torta", "🍰"], ["queque", "🍰"], ["kuchen", "🍰"], ["sandwich", "🥪"], ["arroz", "🍚"], ["fideo", "🍝"],
  ["pollo", "🍗"], ["carne", "🥩"], ["pescado", "🐟"], ["salchicha", "🌭"], ["vienesa", "🌭"], ["empanada", "🥟"],
  ["bebida", "🥤"], ["cerveza", "🍺"], ["vino", "🍷"],
];
const PATRON_EMOJI = EMOJIS.map(([p, e]) => ({ e, largo: p.length, exp: new RegExp(`(^|[^a-z])${p}(s|es)?(?=[^a-z]|$)`) }));
const EMOJI_CATEGORIA: Record<CategoriaCompra, string> = {
  "Verduras y frutas": "🥬",
  "Carnes y pescados": "🥩",
  "Lácteos y huevos": "🧀",
  Panadería: "🥖",
  Despensa: "🥫",
  "Condimentos y especias": "🧂",
  Congelados: "🧊",
  Bebidas: "🧃",
  "Aseo y hogar": "🧽",
  Otros: "🍽️",
};

/** El emoji por el nombre («Plátanos» 🍌, «Pan de molde» 🍞); si no se sabe, el de su categoría. */
export function adivinarEmoji(nombre: string): string {
  const t = ` ${sinTildes(nombre)} `;
  let mejor: { e: string; pos: number; largo: number } | null = null;
  for (const p of PATRON_EMOJI) {
    const m = p.exp.exec(t);
    if (!m) continue;
    const pos = m.index + m[1].length;
    if (!mejor || pos < mejor.pos || (pos === mejor.pos && p.largo > mejor.largo)) mejor = { e: p.e, pos, largo: p.largo };
  }
  return mejor?.e ?? EMOJI_CATEGORIA[adivinarCategoria(nombre)];
}

// ---------- Buscar ----------

const palabrasDe = (t: string) => claveTexto(t).split(" ").filter(Boolean);
const singularDe = (w: string) => claveIngrediente(w);

/**
 * Los alimentos que calzan con lo escrito, sin tildes ni mayúsculas, en singular o plural («platanos» encuentra
 * «Plátano», «uva» encuentra «Uvas») y mientras se escribe («pla»): cada palabra escrita es el comienzo de alguna del
 * nombre. Primero el nombre igual, después los que empiezan así, y por nombre. Sin nada escrito, todos por nombre.
 */
export function buscarAlimentos(alimentos: readonly Alimento[], q: string): Alimento[] {
  const qs = palabrasDe(q);
  const porNombre = (a: Alimento, b: Alimento) => a.nombre.localeCompare(b.nombre, "es");
  if (!qs.length) return [...alimentos].sort(porNombre);
  const qClave = claveIngrediente(claveTexto(q));
  const puntaje = (a: Alimento): number => {
    const ws = palabrasDe(a.nombre);
    const calza = qs.every((x) => ws.some((w) => w.startsWith(x) || singularDe(w).startsWith(singularDe(x))));
    if (!calza) return -1;
    if (claveIngrediente(claveTexto(a.nombre)) === qClave) return 3;
    const w0 = ws[0] ?? "";
    return w0.startsWith(qs[0]) || singularDe(w0).startsWith(singularDe(qs[0])) ? 2 : 1;
  };
  return alimentos
    .map((a) => ({ a, p: puntaje(a) }))
    .filter((x) => x.p >= 0)
    .sort((x, y) => y.p - x.p || porNombre(x.a, y.a))
    .map((x) => x.a);
}

/**
 * El alimento que se llama así (sin tildes, mayúsculas, espacios de sobra ni plural: «platanos» es «Plátano»), o
 * undefined si no hay o si hay dos con el mismo nombre (no se adivina).
 */
export function alimentoPorNombre(alimentos: readonly Alimento[], texto: string): Alimento | undefined {
  const k = claveIngrediente(claveTexto(texto));
  if (!k) return undefined;
  const l = alimentos.filter((a) => claveIngrediente(claveTexto(a.nombre)) === k);
  return l.length === 1 ? l[0] : undefined;
}

// ---------- En el menú ----------

/** Cómo va un alimento en un espacio del menú: siempre con su nombre en `texto`. */
export const itemDeAlimento = (a: Pick<Alimento, "id" | "nombre">): ItemComida => ({ alimentoId: a.id, texto: a.nombre });

/**
 * Lo escrito en el campo libre del menú (o un atajo): si es exactamente el nombre de un alimento (sin tildes,
 * mayúsculas ni plural), el alimento; si no, el texto tal cual. Lo ya escrito antes no se toca (ver `textosLibres`).
 */
export function itemDesdeTexto(texto: string, alimentos: readonly Alimento[]): ItemComida {
  const t = texto.trim();
  const a = alimentoPorNombre(alimentos, t);
  return a ? itemDeAlimento(a) : { texto: t };
}

/**
 * Después de cambiarle el nombre a un alimento: los espacios del menú que lo tienen pasan a decir el nombre nuevo
 * (lo que ven los equipos que no conocen los alimentos y lo que queda si se borra). La misma `plan` si no hay nada
 * que cambiar.
 */
export function renombrarEnPlan(plan: PlanComidas, a: Pick<Alimento, "id" | "nombre">): PlanComidas {
  const cambiar = <T extends ItemComida>(x: T): T => (x.alimentoId === a.id && !x.recetaId && x.texto !== a.nombre ? { ...x, texto: a.nombre } : x);
  return mapearItems(plan, cambiar);
}

/**
 * Aplica `f` a cada ítem del plan (el primero de cada comida es la comida misma: `f` tiene que conservar lo demás);
 * devuelve la misma `plan` (y las mismas comidas) si nada cambió.
 */
function mapearItems(plan: PlanComidas, f: <T extends ItemComida>(x: T, clave: string) => T): PlanComidas {
  let cambio = false;
  const r: PlanComidas = {};
  for (const [k, c] of Object.entries(plan)) {
    const primero = f(c, k);
    const mas = c.mas?.map((x) => (x ? f(x, k) : x));
    const masCambio = !!mas && mas.some((x, i) => x !== c.mas![i]);
    if (primero !== c || masCambio) {
      cambio = true;
      r[k] = masCambio ? { ...primero, mas } : primero;
    } else r[k] = c;
  }
  return cambio ? r : plan;
}

/** Las comidas (claves «fecha|tipo») que tienen el alimento, y cuántas son de `hoy` en adelante. Para «Está en N comidas». */
export function usosAlimento(plan: PlanComidas, id: Id, hoy?: string): { comidas: string[]; desdeHoy: number } {
  const comidas = Object.keys(plan)
    .filter((k) => itemsLlenos(plan[k]).some((x) => !x.recetaId && x.alimentoId === id))
    .sort();
  return { comidas, desdeHoy: hoy ? comidas.filter((k) => k.split("|")[0] >= hoy).length : comidas.length };
}

// ---------- Más usados y sugeridos ----------

/** Qué se espera en un espacio, por su nombre o su ejemplo (ESPACIOS_COMIDA): ordena los botones del editor. */
export type Pista = "fruta" | "pan" | "lacteo" | "bebida" | "proteina" | "verdura" | "postre";

const PISTAS: [RegExp, Pista][] = [
  [/^proteina/, "proteina"],
  [/^(carbohidrato|pan)/, "pan"],
  [/^verdura/, "verdura"],
  [/^postre/, "postre"],
  [/^fruta/, "fruta"],
  [/^lacteo/, "lacteo"],
  [/^bebida/, "bebida"],
];

/** La pista del espacio `i` de una comida (undefined si es libre o pasa de los espacios de su tipo). */
export function pistaEspacio(tipo: TipoComida, i: number): Pista | undefined {
  const e = ESPACIOS_COMIDA[tipo][i];
  if (!e) return undefined;
  const t = claveTexto(e.nombre ?? e.ejemplo);
  return PISTAS.find(([r]) => r.test(t))?.[1];
}

const FRUTA =
  /(^| )(platano|banana|manzana|mandarina|clementina|naranja|uva|pera|durazno|kiwi|frutilla|ciruela|cereza|guinda|damasco|melon|sandia|pina|arandano|frambuesa|mora|chirimoya|lucuma|papaya|mango|nectarin|caqui|pomelo|fruta|tuna|higo|granada|maracuya|berrie)/;
const POSTRE = /(^| )(jalea|flan|helado|postre|budin|manjar|yogur|leche asada|arroz con leche|mote con huesillo)/;

/** ¿El alimento va con la pista del espacio? (la fruta en «Fruta», el pan y las galletas en «Carbohidrato»…) */
export function calzaPista(a: Pick<Alimento, "nombre" | "categoria">, pista: Pista | undefined): boolean {
  if (!pista) return false;
  const n = claveTexto(a.nombre);
  switch (pista) {
    case "fruta":
      return a.categoria === "Verduras y frutas" && FRUTA.test(n);
    case "pan":
      return a.categoria === "Panadería" || a.categoria === "Despensa";
    case "lacteo":
      return a.categoria === "Lácteos y huevos" && !/(^| )huevo/.test(n);
    case "bebida":
      return a.categoria === "Bebidas";
    case "proteina":
      return a.categoria === "Carnes y pescados" || /(^| )huevo/.test(n);
    case "verdura":
      return a.categoria === "Verduras y frutas" && !FRUTA.test(n);
    case "postre":
      return FRUTA.test(n) || POSTRE.test(n);
  }
}

/**
 * Los sugeridos de cada comida (ids de la lista sugerida, en orden): completan «Más usados» cuando la familia todavía
 * no ha usado alimentos ahí. Reemplazan los atajos de texto de ESPACIOS_COMIDA cuando la pantalla los use.
 */
export const SUGERIDOS_POR_TIPO: Record<TipoComida, readonly Id[]> = {
  desayuno: ["ali_pan", "ali_palta", "ali_leche", "ali_yogur", "ali_platano", "ali_te", "ali_cafe", "ali_queso", "ali_jamon", "ali_huevo", "ali_jugo_caja"],
  colacion: ["ali_platano", "ali_manzana", "ali_mandarina", "ali_uvas", "ali_yogur", "ali_galletas", "ali_barra_cereal", "ali_jugo_caja", "ali_agua"],
  almuerzo: ["ali_pan", "ali_agua", "ali_platano", "ali_manzana", "ali_yogur", "ali_mandarina"],
  once: ["ali_pan", "ali_palta", "ali_queso", "ali_jamon", "ali_te", "ali_cafe", "ali_leche", "ali_galletas"],
  cena: ["ali_pan", "ali_huevo", "ali_agua", "ali_te", "ali_palta"],
};

/** Cuántas semanas atrás cuenta «Más usados». */
export const SEMANAS_MAS_USADOS = 8;

/**
 * «Más usados en la colación» (sin escribir nada en el buscador): hasta `n` alimentos del catálogo según cuántas
 * veces se pusieron en ese tipo de comida desde 8 semanas antes de `hoy` (también lo ya planificado), completados
 * con los sugeridos de ese tipo, y ordenados primero por la pista del espacio (en «Fruta», las frutas), después por
 * usos, por el orden de los sugeridos y por nombre.
 */
export function masUsados(
  plan: PlanComidas,
  alimentos: readonly Alimento[],
  tipo: TipoComida,
  op: { hoy: string; espacio?: number; n?: number },
): Alimento[] {
  const desde = sumarDias(op.hoy, -7 * SEMANAS_MAS_USADOS);
  const porId = mapaAlimentos(alimentos);
  const usos = new Map<Id, number>();
  for (const [k, c] of Object.entries(plan)) {
    const [fecha, t] = k.split("|");
    if (t !== tipo || fecha < desde) continue;
    for (const x of itemsLlenos(c)) if (!x.recetaId && x.alimentoId && porId.has(x.alimentoId)) usos.set(x.alimentoId, (usos.get(x.alimentoId) ?? 0) + 1);
  }
  const sugeridos = SUGERIDOS_POR_TIPO[tipo];
  const ids = [...new Set([...usos.keys(), ...sugeridos.filter((id) => porId.has(id))])];
  const pista = op.espacio == null ? undefined : pistaEspacio(tipo, op.espacio);
  const orden = (id: Id) => {
    const i = sugeridos.indexOf(id);
    return i < 0 ? sugeridos.length : i;
  };
  return ids
    .map((id) => porId.get(id)!)
    .sort(
      (a, b) =>
        Number(calzaPista(b, pista)) - Number(calzaPista(a, pista)) ||
        (usos.get(b.id) ?? 0) - (usos.get(a.id) ?? 0) ||
        orden(a.id) - orden(b.id) ||
        a.nombre.localeCompare(b.nombre, "es"),
    )
    .slice(0, op.n ?? 8);
}

// ---------- Porciones de cada comida ----------

/** ¿La comida tiene algo cuyas porciones cuentan para la lista (una receta o un alimento)? */
const conPorciones = (c: PlanComidas[string]) => itemsLlenos(c).some((x) => x.recetaId || x.alimentoId);

/**
 * Las porciones que se usaron la última vez en ese tipo de comida: la más reciente de ese tipo hasta `fecha` (o, si
 * no hay antes, la primera después), sólo entre las que tienen una receta o un alimento (en las de puro texto las
 * porciones nunca se vieron). undefined si no hay ninguna. Sale del menú: no hace falta guardar nada más.
 */
export function ultimasPorciones(plan: PlanComidas, tipo: TipoComida, fecha: string): number | undefined {
  let antes: [string, number] | null = null;
  let despues: [string, number] | null = null;
  for (const [k, c] of Object.entries(plan)) {
    const [f, t] = k.split("|");
    if (t !== tipo || !conPorciones(c)) continue;
    if (f <= fecha) {
      if (!antes || f > antes[0]) antes = [f, c.porciones];
    } else if (!despues || f < despues[0]) despues = [f, c.porciones];
  }
  return (antes ?? despues)?.[1];
}

/** Con cuántas porciones parte una comida nueva: las últimas de ese tipo o, si no hay, cuántos son en la familia. */
export function porcionesIniciales(plan: PlanComidas, tipo: TipoComida, fecha: string, tamFamilia: number): number {
  return ultimasPorciones(plan, tipo, fecha) ?? Math.max(1, tamFamilia);
}

// ---------- Lo escrito a mano que podría ser un alimento ----------

/** Cuántas semanas atrás mira el aviso «En el menú hay cosas escritas a mano…». */
export const SEMANAS_TEXTOS = 4;

export interface TextoLibre {
  /** Como está escrito (la forma que más se repite; si empatan, la primera). */
  texto: string;
  /** `claveTexto(texto)`: lo que se compara. */
  clave: string;
  /** En cuántos espacios del menú está escrito así. */
  n: number;
  /** Las comidas («fecha|tipo»), en orden. */
  comidas: string[];
  /** Si ya hay un alimento con ese nombre: se ofrece «Usar el alimento» en vez de crear otro. */
  alimentoId?: Id;
}

/** Lo que hay que mirar: los ítems sin receta cuyo alimento no está en el catálogo (o no tienen). */
function textoSuelto(x: ItemComida, vivos: Map<string, Alimento>): string | null {
  if (x.recetaId || !x.texto?.trim()) return null;
  if (x.alimentoId && vivos.has(x.alimentoId)) return null;
  return x.texto;
}

/**
 * Lo escrito a mano en el menú desde `desde` (en adelante) que podría ser un alimento: los textos distintos
 * (comparados sin tildes, mayúsculas ni espacios), con cuántas veces aparecen, sin los de comida entera ni comer en
 * otra parte («Sobras», «Comemos fuera», «Donde la abuela»: `esTextoSinCompra`), sin los marcados «No es un alimento»
 * (`ignorados`), sin los que no tienen ninguna letra ni número («🍎») y contando también los de un alimento que se
 * borró (quedaron como texto). De más a menos veces.
 */
export function textosLibres(
  plan: PlanComidas,
  alimentos: readonly Alimento[],
  op: { desde: string; ignorados?: readonly string[] },
): TextoLibre[] {
  const vivos = mapaAlimentos(alimentos);
  const ignorados = new Set((op.ignorados ?? []).map(claveTexto));
  const grupos = new Map<string, { formas: Map<string, number>; n: number; comidas: string[] }>();
  for (const k of Object.keys(plan).sort()) {
    if (k.split("|")[0] < op.desde) continue;
    for (const x of itemsLlenos(plan[k])) {
      const t = textoSuelto(x, vivos);
      if (!t || esTextoSinCompra(t)) continue;
      const clave = claveTexto(t);
      if (ignorados.has(clave)) continue;
      // Como se muestra (y como parte el editor al convertirlo): sin invisibles ni espacios de sobra. Sin ninguna
      // letra ni número («🍎», «—») no puede ser el nombre de un alimento: no se ofrece.
      const forma = limpiarNombre(t);
      if (!forma) continue;
      const g = grupos.get(clave) ?? { formas: new Map<string, number>(), n: 0, comidas: [] as string[] };
      g.formas.set(forma, (g.formas.get(forma) ?? 0) + 1);
      g.n++;
      if (!g.comidas.includes(k)) g.comidas.push(k);
      grupos.set(clave, g);
    }
  }
  return [...grupos.entries()]
    .map(([clave, g]) => {
      let texto = "";
      let max = 0;
      for (const [f, c] of g.formas) if (c > max) [texto, max] = [f, c];
      const a = alimentoPorNombre(alimentos, texto);
      return { texto, clave, n: g.n, comidas: g.comidas, ...(a ? { alimentoId: a.id } : {}) };
    })
    .sort((a, b) => b.n - a.n || a.texto.localeCompare(b.texto, "es"));
}

/**
 * «Usar «Yogur» en las 3 comidas donde está escrito»: cada espacio desde `desde` cuyo texto es ése (sin tildes,
 * mayúsculas ni espacios de sobra), sin receta y sin un alimento del catálogo, pasa a `{ alimentoId, texto: nombre }`.
 * Una comida que era sólo texto tenía porciones que nunca se vieron (las de toda la familia, al escribirla): pasa a
 * las últimas que se usaron en ese tipo de comida (`ultimasPorciones`, sin contar las que se convierten), como una
 * comida nueva; si no hay ninguna, quedan las que tenía. Un solo cambio del plan (para `actualizar("plan", …)`: si
 * otro equipo guardó antes, se vuelve a aplicar sobre lo último). Tocarlo dos veces no cambia nada la segunda. `n`:
 * cuántos espacios cambió.
 */
export function convertirTexto(
  plan: PlanComidas,
  texto: string,
  a: Pick<Alimento, "id" | "nombre">,
  op: { desde: string; alimentos: readonly Alimento[] },
): { plan: PlanComidas; n: number } {
  const clave = claveTexto(texto);
  if (!clave) return { plan, n: 0 };
  const vivos = mapaAlimentos(op.alimentos);
  vivos.delete(a.id); // el alimento nuevo puede no estar todavía en el catálogo de esta pantalla
  let n = 0;
  let fecha = "";
  const f = <T extends ItemComida>(x: T): T => {
    if (fecha < op.desde) return x;
    const t = textoSuelto(x, vivos);
    if (t == null || x.alimentoId === a.id || claveTexto(t) !== clave) return x;
    n++;
    return { ...x, alimentoId: a.id, texto: a.nombre };
  };
  const r = mapearItems(plan, (x, k) => {
    fecha = k.split("|")[0];
    return f(x);
  });
  if (r === plan) return { plan: r, n };
  // Las comidas que cambiaron y no mostraban porciones (sin receta ni un alimento que se compra).
  const catalogo = mapaAlimentos(op.alimentos);
  const ocultas = Object.keys(r).filter((k) => r[k] !== plan[k] && !muestraPorciones(plan[k], catalogo));
  if (!ocultas.length) return { plan: r, n };
  const sinEllas: PlanComidas = { ...plan };
  for (const k of ocultas) delete sinEllas[k];
  for (const k of ocultas) {
    const [f, tipo] = k.split("|");
    const p = ultimasPorciones(sinEllas, tipo as TipoComida, f);
    if (p != null && p !== r[k].porciones) r[k] = { ...r[k], porciones: p };
  }
  return { plan: r, n };
}

/** ¿La comida mostraba sus porciones (👥)? Si tiene una receta o un alimento del catálogo que se compra. */
function muestraPorciones(c: PlanComidas[string], vivos: ReadonlyMap<string, Alimento>): boolean {
  return itemsLlenos(c).some((x) => !!x.recetaId || (!!x.alimentoId && !!vivos.get(x.alimentoId) && !vivos.get(x.alimentoId)!.noComprar));
}

// ---------- «No es un alimento» ----------

/** Tope de textos marcados «No es un alimento». */
export const MAX_IGNORADOS = 200;

/** Los ajustes con `texto` marcado «No es un alimento» (si ya estaba, los mismos ajustes). */
export function ignorarTexto(ajustes: Ajustes, texto: string): Ajustes {
  const t = [...texto.trim().replace(/\s+/g, " ")].slice(0, 60).join("").trim();
  const k = claveTexto(t);
  const l = ajustes.textosIgnorados ?? [];
  if (!k || l.some((x) => claveTexto(x) === k)) return ajustes;
  return { ...ajustes, textosIgnorados: [...l, t].slice(-MAX_IGNORADOS) };
}

/** Deshace «No es un alimento» (sin la clave si no queda ninguno). */
export function dejarDeIgnorar(ajustes: Ajustes, texto: string): Ajustes {
  const k = claveTexto(texto);
  const l = ajustes.textosIgnorados ?? [];
  if (!l.some((x) => claveTexto(x) === k)) return ajustes;
  const resto = l.filter((x) => claveTexto(x) !== k);
  const { textosIgnorados: _, ...sin } = ajustes;
  return resto.length ? { ...sin, textosIgnorados: resto } : sin;
}

// ---------- Para mostrar ----------

/**
 * El nombre de un alimento nuevo, escrito en un buscador o en el editor («kiwi» → «Kiwi»): limpio y con la primera letra en mayúscula,
 * como los de la lista sugerida. Sólo la primera; «iPad» o «Té» quedan como están. "" si no sirve como nombre.
 */
export function nombreDesdeBusqueda(q: string): string {
  const limpio = limpiarNombre(q);
  const [primera = "", ...resto] = limpio;
  return /\p{Ll}/u.test(primera) && !/\p{Lu}/u.test(resto[0] ?? "") ? primera.toLocaleUpperCase("es-CL") + resto.join("") : limpio;
}

/** «Yogur · 3, Manzana · 2, Pan · 1…»: los primeros `n` de lo escrito a mano (con «…» si hay más). */
export const resumenTextos = (textos: Pick<TextoLibre, "texto" | "n">[], n = 3): string =>
  textos.length
    ? textos
        .slice(0, n)
        .map((t) => `${t.texto} · ${t.n}`)
        .join(", ") + (textos.length > n ? "…" : ".")
    : "";

/** «½ taza», «1», «20 g», «al gusto»: lo de una persona. */
export const textoPorPersona = (a: Pick<Alimento, "porPersona" | "unidad">): string =>
  a.unidad === "al gusto" || a.porPersona == null ? "al gusto" : textoCantidad(a.porPersona, a.unidad);

/** «2 en total», «2 tazas en total», «al gusto»: lo de una comida con `porciones`. */
export function textoTotal(a: Pick<Alimento, "porPersona" | "unidad">, porciones: number): string {
  if (a.unidad === "al gusto" || a.porPersona == null) return "al gusto";
  return `${textoCantidad(a.porPersona * porciones, a.unidad)} en total`;
}

const NOMBRE_ENVASE: Partial<Record<Unidad, string>> = { paquete: "paquetes", lata: "latas", atado: "atados", l: "litros", kg: "kilos", g: "gramos", ml: "ml" };

/** «½ taza por persona · se compra en litros», «1 por persona · se compra en paquetes de 6», «1 taza por persona · 🚰 no se compra». */
export function resumenAlimento(a: Alimento): string {
  const partes = [`${textoPorPersona(a)} por persona`];
  if (a.noComprar) partes.push("🚰 no se compra");
  else if (a.compra) {
    const envase = NOMBRE_ENVASE[a.compra.unidad] ?? a.compra.unidad;
    partes.push(a.compra.trae ? `se compra en ${envase} de ${textoCantidad(a.compra.trae, a.unidad)}` : `se compra en ${envase}`);
  }
  return partes.join(" · ");
}
