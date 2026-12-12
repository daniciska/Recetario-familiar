// Lo que no se ve de editar una receta (components/VistaRecetas.tsx), en funciones puras que prueba
// pruebas/recetas/juntar.test.ts:
// - juntar lo que cambiaron dos equipos en la misma receta, campo por campo: lo que cambió uno solo se queda,
//   y se pregunta sólo cuando los dos cambiaron lo mismo de distinta forma (un «choque»);
// - saber si el editor tiene cambios sin guardar (para preguntar antes de cerrarlo);
// - buscar por nombre o por ingrediente;
// - el aviso cuando la foto no se pudo subir.

import { textoCantidad } from "./cantidades";
import { sinTildes } from "./compras";
import { SinConexion, AccesoRevocado } from "./datos/nube";
import type { Ingrediente, Receta } from "./datos/tipos";
import { limpiarReceta } from "./dictados/revision";

// ---------- Igualdad ----------

/** El valor en un texto que no depende del orden de las claves ni de las que valen undefined. */
export function huella(x: unknown): string {
  return (
    JSON.stringify(x, (_k, v) =>
      v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v,
    ) ?? "undefined"
  );
}
const igual = (a: unknown, b: unknown) => huella(a) === huella(b);

/**
 * ¿El editor tiene algo que se perdería al cerrarlo? Se compara la receta como se guardaría (sin ingredientes sin
 * nombre ni pasos vacíos): agregar una fila y dejarla vacía, o escribir y borrar, no cuenta.
 */
export function hayCambiosReceta(inicial: Receta, actual: Receta): boolean {
  return !igual(limpiarReceta(inicial), limpiarReceta(actual));
}

// ---------- Juntar ediciones de dos equipos ----------

/** Cuál queda en un choque: lo de este equipo o lo del otro. */
export type Lado = "mia" | "otra";

/** Los dos equipos cambiaron lo mismo de distinta forma. */
export interface Choque {
  /** Estable mientras no cambie la receta de partida: «nombre», «ing:<id>:cantidad», «pasos:<n>»… */
  clave: string;
  /** Qué es, para la familia: «Nombre», «Harina: cantidad», «Pasos 2 y 3». */
  etiqueta: string;
  /** Cómo quedó en este equipo y en el otro, en una línea. */
  mia: string;
  otra: string;
}

export interface Juntadas {
  receta: Receta;
  /** Los choques, con lo de este equipo (o lo de `elegidas`) ya puesto en `receta`. */
  choques: Choque[];
  /** Quedó algo que cambiaron en el otro equipo (además de lo de este). */
  conLoDelOtro: boolean;
}

const QUITADO = "(lo quitaron)";
const VACIO = "(vacío)";
const comillas = (t: string | undefined) => (t?.trim() ? `«${t.trim()}»` : VACIO);

/** Los campos de la receta que se juntan uno por uno, con su nombre y cómo se muestran en un choque. */
const CAMPOS: { k: "nombre" | "emoji" | "foto" | "porciones" | "tiempoMin" | "nota"; etiqueta: string; ver: (r: Receta) => string }[] = [
  { k: "nombre", etiqueta: "Nombre", ver: (r) => comillas(r.nombre) },
  { k: "emoji", etiqueta: "Ícono", ver: (r) => r.emoji || VACIO },
  { k: "foto", etiqueta: "Foto", ver: (r) => (r.foto ? "📷 con foto" : "sin foto") },
  { k: "porciones", etiqueta: "Porciones", ver: (r) => String(r.porciones) },
  { k: "tiempoMin", etiqueta: "Minutos", ver: (r) => (r.tiempoMin ? `${r.tiempoMin} min` : VACIO) },
  { k: "nota", etiqueta: "Secreto o nota", ver: (r) => comillas(r.nota) },
];

/** Lo de un ingrediente que se junta por separado. La cantidad va con su unidad (2 tazas no es 2 g). */
type CampoIng = "nombre" | "cantidad" | "categoria" | "nota" | "comoLoDijo";
const CAMPOS_ING: { k: CampoIng; etiqueta: string; de: (i: Ingrediente) => unknown; ver: (i: Ingrediente) => string }[] = [
  { k: "nombre", etiqueta: "nombre", de: (i) => i.nombre, ver: (i) => comillas(i.nombre) },
  {
    k: "cantidad",
    etiqueta: "cantidad",
    de: (i) => [i.cantidad, i.unidad, !!i.estimado],
    ver: (i) => (i.cantidad == null && i.unidad !== "al gusto" ? VACIO : `${i.estimado ? "≈ " : ""}${textoCantidad(i.cantidad, i.unidad)}`),
  },
  { k: "categoria", etiqueta: "categoría", de: (i) => i.categoria, ver: (i) => i.categoria },
  { k: "nota", etiqueta: "nota", de: (i) => i.nota ?? "", ver: (i) => comillas(i.nota) },
  { k: "comoLoDijo", etiqueta: "cómo lo dijo", de: (i) => i.comoLoDijo ?? "", ver: (i) => comillas(i.comoLoDijo) },
];

function ponerCampoIng(i: Ingrediente, k: CampoIng, de: Ingrediente): Ingrediente {
  const r: Ingrediente = { ...i };
  if (k === "cantidad") {
    r.cantidad = de.cantidad;
    r.unidad = de.unidad;
    if (de.estimado) r.estimado = true;
    else delete r.estimado;
  } else if (k === "nombre" || k === "categoria") (r as unknown as Record<string, unknown>)[k] = de[k];
  else if (de[k]) r[k] = de[k];
  else delete r[k];
  return r;
}

const nombreIng = (...xs: (Ingrediente | undefined)[]) => xs.find((x) => x?.nombre.trim())?.nombre.trim() || "Ingrediente";
const verIng = (i: Ingrediente) => {
  const c = i.cantidad == null && i.unidad !== "al gusto" ? "" : `${textoCantidad(i.cantidad, i.unidad)} `;
  return `${c}${i.nombre.trim() || VACIO}`;
};

/**
 * Las partes de tres listas de textos (la de partida y las dos editadas), como diff3: las «estables» son iguales
 * en las tres; en las demás, cada una trae lo suyo. Sirve para los pasos y las dudas, que no tienen id.
 */
export type Trozo = { estable: string[] } | { inicio: number; base: string[]; mia: string[]; otra: string[] };

/** Pares (i, j) de una subsecuencia común más larga de a y b, en orden. */
function comunes(a: string[], b: string[]): Map<number, number> {
  const n = a.length;
  const m = b.length;
  const t: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const r = new Map<number, number>();
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (a[i] === b[j]) {
      r.set(i, j);
      i++;
      j++;
    } else if (t[i + 1][j] >= t[i][j + 1]) i++;
    else j++;
  }
  return r;
}

export function diff3(base: string[], mia: string[], otra: string[]): Trozo[] {
  const ma = comunes(base, mia);
  const mo = comunes(base, otra);
  const r: Trozo[] = [];
  let b = 0;
  let a = 0;
  let o = 0;
  for (;;) {
    let i = 0;
    while (b + i < base.length && a + i < mia.length && o + i < otra.length && ma.get(b + i) === a + i && mo.get(b + i) === o + i) i++;
    if (i > 0) {
      r.push({ estable: base.slice(b, b + i) });
      b += i;
      a += i;
      o += i;
      continue;
    }
    let j = b;
    while (j < base.length && !(ma.has(j) && mo.has(j))) j++;
    if (j >= base.length) {
      if (b < base.length || a < mia.length || o < otra.length) r.push({ inicio: b, base: base.slice(b), mia: mia.slice(a), otra: otra.slice(o) });
      return r;
    }
    r.push({ inicio: b, base: base.slice(b, j), mia: mia.slice(a, ma.get(j)), otra: otra.slice(o, mo.get(j)) });
    b = j;
    a = ma.get(j)!;
    o = mo.get(j)!;
  }
}

const mismas = (x: string[], y: string[]) => x.length === y.length && x.every((t, i) => t === y[i]);

/**
 * Junta dos listas de textos. Lo que cambió uno solo se queda; si los dos agregaron cosas distintas en el mismo
 * lugar (sin cambiar nada de lo que había), quedan las dos; si cambiaron lo mismo de distinta forma, es un
 * choque (`alChocar` dice cuál queda y lo anota).
 */
function juntarTextos(base: string[], mia: string[], otra: string[], alChocar: (t: Extract<Trozo, { inicio: number }>) => Lado): string[] {
  const r: string[] = [];
  for (const t of diff3(base, mia, otra)) {
    if ("estable" in t) r.push(...t.estable);
    else if (mismas(t.mia, t.base)) r.push(...t.otra);
    else if (mismas(t.otra, t.base) || mismas(t.mia, t.otra)) r.push(...t.mia);
    else if (!t.base.length) r.push(...t.mia, ...t.otra.filter((x) => !t.mia.includes(x)));
    else if (t.mia.length === t.base.length && t.otra.length === t.base.length)
      // Cada uno corrigió pasos seguidos (el 2 aquí, el 3 allá): se juntan de a uno.
      t.base.forEach((b, k) => {
        const m = t.mia[k];
        const o = t.otra[k];
        if (m === b) r.push(o);
        else if (o === b || m === o) r.push(m);
        else r.push(alChocar({ inicio: t.inicio + k, base: [b], mia: [m], otra: [o] }) === "otra" ? o : m);
      });
    else r.push(...(alChocar(t) === "otra" ? t.otra : t.mia));
  }
  return r;
}

/** «Paso 3», «Pasos 2 y 3», «Pasos 2 a 5» (con la numeración de la receta de partida). */
function etiquetaPasos(inicio: number, cuantos: number): string {
  const desde = inicio + 1;
  if (cuantos <= 1) return `Paso ${desde}`;
  return cuantos === 2 ? `Pasos ${desde} y ${desde + 1}` : `Pasos ${desde} a ${desde + cuantos - 1}`;
}
const verPasos = (p: string[]) => (p.length ? p.map((x) => (x.length > 120 ? `${x.slice(0, 119)}…` : x)).join(" / ") : QUITADO);

/**
 * Junta lo que se cambió en este equipo (`mia`) con lo que guardó otro equipo entretanto (`otra`), a partir de la
 * receta que se abrió para editar (`base`). Campo por campo: los ingredientes por su id (y cada uno por nombre,
 * cantidad con su unidad, categoría y nota), los pasos y las dudas por su texto. En un choque queda lo de este
 * equipo, salvo que `elegidas` diga otra cosa para esa clave.
 */
export function juntarRecetas(base: Receta, mia: Receta, otra: Receta, elegidas: Record<string, Lado> = {}): Juntadas {
  const choques: Choque[] = [];
  const elegir = (c: Choque): Lado => {
    choques.push(c);
    return elegidas[c.clave] ?? "mia";
  };
  const r: Receta = { ...mia };

  for (const c of CAMPOS) {
    const b = base[c.k];
    const m = mia[c.k];
    const o = otra[c.k];
    let v: unknown;
    if (igual(m, b)) v = o;
    else if (igual(o, b) || igual(m, o)) v = m;
    else v = elegir({ clave: c.k, etiqueta: c.etiqueta, mia: c.ver(mia), otra: c.ver(otra) }) === "otra" ? o : m;
    if (v === undefined) delete (r as unknown as Record<string, unknown>)[c.k];
    else (r as unknown as Record<string, unknown>)[c.k] = v;
  }

  // El audio de una receta dictada: si en un equipo lo borraron, ya no está en la nube.
  if (base.dictado && (!mia.dictado || !otra.dictado)) delete r.dictado;
  else if (igual(mia.dictado, base.dictado) && otra.dictado) r.dictado = otra.dictado;

  // Ingredientes, por id.
  const enBase = new Map(base.ingredientes.map((i) => [i.id, i]));
  const enMia = new Map(mia.ingredientes.map((i) => [i.id, i]));
  const enOtra = new Map(otra.ingredientes.map((i) => [i.id, i]));
  const quedan = new Map<string, Ingrediente>();
  for (const id of new Set([...enMia.keys(), ...enOtra.keys(), ...enBase.keys()])) {
    const b = enBase.get(id);
    const m = enMia.get(id);
    const o = enOtra.get(id);
    if (!b) {
      // Nuevo en un equipo (los ids no se repiten entre equipos).
      const x = m ?? o;
      if (x) quedan.set(id, x);
      continue;
    }
    if (m && o) {
      let x: Ingrediente = { ...m };
      for (const c of CAMPOS_ING) {
        const vb = c.de(b);
        const vm = c.de(m);
        const vo = c.de(o);
        if (igual(vm, vb)) x = ponerCampoIng(x, c.k, o);
        else if (igual(vo, vb) || igual(vm, vo)) continue;
        else if (elegir({ clave: `ing:${id}:${c.k}`, etiqueta: `${nombreIng(m, o, b)}: ${c.etiqueta}`, mia: c.ver(m), otra: c.ver(o) }) === "otra")
          x = ponerCampoIng(x, c.k, o);
      }
      quedan.set(id, x);
    } else if (m) {
      // En el otro equipo lo quitaron: se va, salvo que aquí lo hayan cambiado (eso es un choque).
      if (!igual(m, b) && elegir({ clave: `ing:${id}`, etiqueta: nombreIng(m, b), mia: verIng(m), otra: QUITADO }) === "mia") quedan.set(id, m);
    } else if (o) {
      if (!igual(o, b) && elegir({ clave: `ing:${id}`, etiqueta: nombreIng(o, b), mia: QUITADO, otra: verIng(o) }) === "otra") quedan.set(id, o);
    }
  }
  // En el orden de este equipo; lo que trae el otro, después del que lo antecede allá.
  const orden = mia.ingredientes.map((i) => i.id).filter((id) => quedan.has(id));
  const otraIds = otra.ingredientes.map((i) => i.id);
  otraIds.forEach((id, n) => {
    if (!quedan.has(id) || orden.includes(id)) return;
    let k = n - 1;
    while (k >= 0 && !orden.includes(otraIds[k])) k--;
    orden.splice(k >= 0 ? orden.indexOf(otraIds[k]) + 1 : 0, 0, id);
  });
  for (const id of quedan.keys()) if (!orden.includes(id)) orden.push(id);
  r.ingredientes = orden.map((id) => quedan.get(id)!);

  r.pasos = juntarTextos(base.pasos, mia.pasos, otra.pasos, (t) =>
    elegir({ clave: `pasos:${t.inicio}`, etiqueta: etiquetaPasos(t.inicio, Math.max(t.base.length, 1)), mia: verPasos(t.mia), otra: verPasos(t.otra) }),
  );
  // Las dudas se resuelven (se quitan) de a una: queda la que nadie resolvió, más las nuevas de cada lado.
  const dm = new Set(mia.dudas ?? []);
  const dO = new Set(otra.dudas ?? []);
  const db = new Set(base.dudas ?? []);
  const dudas = [
    ...new Set([...(base.dudas ?? []).filter((q) => dm.has(q) && dO.has(q)), ...[...dm].filter((q) => !db.has(q)), ...[...dO].filter((q) => !db.has(q))]),
  ];
  if (dudas.length) r.dudas = dudas;
  else delete r.dudas;

  return { receta: r, choques, conLoDelOtro: !igual(r, mia) };
}

export interface Puesta {
  /** La lista como queda (la misma si no se guardó nada). */
  lista: Receta[];
  /** Se estaba editando una receta guardada y ya no está (la borraron en otro equipo): no se agregó. */
  borrada: boolean;
  choques: Choque[];
  conLoDelOtro: boolean;
}

/**
 * Guarda la receta del editor en la lista de recetas (lo último que hay: también lo de otro equipo). `base`: la
 * receta como estaba al abrir el editor (o el borrador de Gemini de una dictada); con ella, lo que cambiaron en
 * otro equipo entretanto se junta en vez de pisarse. `existia`: se abrió una receta guardada; si ya no está en la
 * lista, no se vuelve a agregar (no revive), salvo con `revivir` («Guardarla de nuevo»).
 */
export function ponerReceta(
  lista: Receta[],
  mia: Receta,
  op: { base?: Receta | null; existia?: boolean; revivir?: boolean; elegidas?: Record<string, Lado> } = {},
): Puesta {
  const actual = lista.find((x) => x.id === mia.id);
  if (!actual) {
    if (op.existia && !op.revivir) return { lista, borrada: true, choques: [], conLoDelOtro: false };
    return { lista: [...lista, mia], borrada: false, choques: [], conLoDelOtro: false };
  }
  if (!op.base) return { lista: lista.map((x) => (x.id === mia.id ? mia : x)), borrada: false, choques: [], conLoDelOtro: false };
  const j = juntarRecetas(op.base, mia, actual, op.elegidas);
  return { lista: lista.map((x) => (x.id === mia.id ? j.receta : x)), borrada: false, choques: j.choques, conLoDelOtro: j.conLoDelOtro };
}

/** Los choques que todavía no se eligieron (se preguntan antes de guardar). */
export const sinElegir = (choques: Choque[], elegidas: Record<string, Lado>) => choques.filter((c) => !(c.clave in elegidas));

// ---------- Buscar ----------

export interface Encontrada {
  receta: Receta;
  /** Si no fue por el nombre: los ingredientes que calzaron («papas», «cebolla»). */
  lleva?: string[];
}

/**
 * Las formas de una palabra buscada: tal cual y sin la «s» o el «es» del plural («papas» → «papa», «tomates» →
 * «tomat», «panes» → «pan», «uvas» → «uva»). Sin el plural sólo si quedan 3 letras o más: «tres» no se vuelve
 * «tr» (que calzaría con «trigo» o «trucha»).
 */
const formas = (p: string): string[] => {
  const f = new Set([p]);
  if (p.length >= 4 && p.endsWith("s")) f.add(p.slice(0, -1));
  if (p.length >= 5 && p.endsWith("es")) f.add(p.slice(0, -2));
  return [...f];
};
const tiene = (texto: string, f: string[]) => f.some((x) => texto.includes(x));

/**
 * Las recetas que tienen todas las palabras buscadas en el nombre o en los ingredientes (sin tildes ni
 * mayúsculas, y sin la «s» del plural): primero las que las tienen en el nombre, después las demás, cada grupo
 * por nombre. Sin nada escrito, todas por nombre.
 */
export function buscarRecetas(recetas: Receta[], busqueda: string): Encontrada[] {
  const porNombre = (a: Encontrada, b: Encontrada) => a.receta.nombre.localeCompare(b.receta.nombre, "es");
  const palabras = sinTildes(busqueda).split(" ").filter(Boolean).map(formas);
  if (!palabras.length) return recetas.map((receta) => ({ receta })).sort(porNombre);
  const enNombre: Encontrada[] = [];
  const enIngredientes: Encontrada[] = [];
  for (const receta of recetas) {
    const nombre = sinTildes(receta.nombre);
    if (palabras.every((p) => tiene(nombre, p))) {
      enNombre.push({ receta });
      continue;
    }
    const ings = receta.ingredientes.map((i) => ({ i, t: sinTildes(i.nombre) }));
    if (!palabras.every((p) => tiene(nombre, p) || ings.some((x) => tiene(x.t, p)))) continue;
    const lleva = ings.filter((x) => palabras.some((p) => tiene(x.t, p))).map((x) => x.i.nombre.trim());
    enIngredientes.push({ receta, lleva: [...new Set(lleva)] });
  }
  return [...enNombre.sort(porNombre), ...enIngredientes.sort(porNombre)];
}

// ---------- Avisos ----------

/** Por qué no se subió la foto: sin red, sin acceso o porque la nube no la aceptó (muy grande, otro formato). */
export function mensajeFotoNoSubio(e: unknown): string {
  if (e instanceof SinConexion) return "No se pudo subir la foto: no hay conexión con la nube. Revisa el wifi e inténtalo de nuevo.";
  if (e instanceof AccesoRevocado) return `No se pudo subir la foto: ${e.message.replace(/\.?$/, ".")}`;
  const motivo = e instanceof Error && e.message.trim() && e.message !== "No se pudo subir la foto" ? e.message.trim().replace(/\.?$/, "") : "";
  return `La nube no aceptó la foto${motivo ? ` (${motivo.charAt(0).toLowerCase()}${motivo.slice(1)})` : ""}. Prueba con otra foto o quítala para guardar la receta.`;
}
