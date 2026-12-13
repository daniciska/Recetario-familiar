// «📋 Varias recetas»: POST /api/varias (netlify/functions/api-varias.mts). El equipo ya leyó lo pegado sin
// Gemini (lib/varias.ts); aquí llega sólo lo que faltó, en tandas de hasta TANDA_GEMINI recetas:
//   { recetas: [{ clave, nombre, porciones, lineas?, sinCantidad? }] }
//   - sin lineas ni sinCantidad: venía sólo el nombre → Gemini propone los ingredientes (todos «sugerido»);
//   - lineas: lo que el lector no entendió → Gemini lo lee (sin agregar otros; lo que no está escrito vuelve «sugerido»);
//   - sinCantidad: ingredientes escritos sin cantidad → sólo la cantidad (con «≈»).
// Contesta 200 con { recetas: [{ clave, ok: true, emoji, ingredientes } | { clave, ok: false, motivo }], modelo },
// o 200 con { codigo, reintentable, proximo? } si Gemini no pudo (los mismos códigos que un dictado). Como en
// dictados: nunca 401 por Gemini (desconectaría el equipo) ni 5xx (la app lo toma como «sin conexión»).
//
// Es una función que contesta al tiro (no en segundo plano): Netlify la corta a los 60 s. Por eso las tandas son
// chicas, el presupuesto para Gemini es PRESUPUESTO_VARIAS_MS (con la misma rotación de modelos y reintentos
// que un dictado, servidor/gemini.ts) y la app reintenta por su cuenta (lib/varias-cliente.ts).
//
// Gasta cuota de Gemini: pide la clave del equipo (Bearer, como /api/dictados), tiene topes de tamaño y un tope
// por familia y día (MAX_TANDAS_DIA pedidos, contados en Blobs en varias-uso/<familia>/<día de Chile>): pasado el
// tope contesta 200 { codigo: "tope_dia", reintentable: false } sin llamar a Gemini.

import { redondeoCocina } from "../lib/cantidades";
import { adivinarCategoriaIngrediente, claveIngrediente } from "../lib/compras";
import type { CodigoError } from "../lib/dictados/tipos";
import {
  MAX_DUDOSAS,
  MAX_INGREDIENTES,
  MAX_LARGO_LINEA,
  MAX_NOMBRE,
  MAX_PORCIONES,
  MOTIVO_NO_CONOCIDO,
  MOTIVO_SIN_NOMBRE,
  MOTIVO_SIN_RESPUESTA,
  TANDA_GEMINI,
  type IngredienteSugerido,
  type PedidoReceta,
  type RespuestaReceta,
  type RespuestaVarias,
} from "../lib/varias";
import { almacen, autenticar, conCandado, error, json } from "./comun";
import { configGemini, pedirReceta, relojReal, sanear, type Reloj } from "./gemini";
import { ESQUEMA_VARIAS_JSON } from "./receta-ia/esquema";
import { INSTRUCCION_VARIAS, partesVarias } from "./receta-ia/instruccion";
import { emojiIA, ingredienteIA } from "./receta-ia/normalizar-receta";
import { palabrasParaGemini } from "./palabras";
import type { PalabraFamilia } from "../lib/datos/tipos";

/** Recetas por pedido (la app manda TANDA_GEMINI; uno más de holgura). */
export const MAX_RECETAS_PEDIDO = TANDA_GEMINI + 1;
/** Bytes del cuerpo (6 recetas con 20 líneas de 200 letras y 40 ingredientes sin cantidad caben de sobra). */
export const MAX_CUERPO_VARIAS = 96_000;
/** Tiempo para hablar con Gemini (Netlify corta la función a los 60 s; la app espera hasta ESPERA_VARIAS_MS). */
export const PRESUPUESTO_VARIAS_MS = 42_000;
/** No se empieza otro pedido a Gemini si quedan menos de esto. */
export const MARGEN_VARIAS_MS = 8_000;
/** Tokens de salida (incluye el pensamiento): 6 recetas × 15 ingredientes caben en ≈ 5.000. */
export const TOKENS_VARIAS = 16_384;
/** Pedidos a Gemini por familia y día de Chile (80 tandas de 5 = 400 recetas; una familia normal usa pocas). */
export const MAX_TANDAS_DIA = 80;

export { MOTIVO_NO_CONOCIDO, MOTIVO_SIN_NOMBRE, MOTIVO_SIN_RESPUESTA };

export interface DepsVarias {
  reloj: Reloj;
  env: Record<string, string | undefined>;
  log?: (linea: string) => void;
}

export const depsVariasReales = (): DepsVarias => ({ reloj: relojReal, env: process.env, log: (l) => console.log(l) });

type Obj = Record<string, unknown>;
const esObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁦-⁩]/g;
const limpio = (t: string) => t.normalize("NFC").replace(CONTROL, "").replace(/\s+/g, " ").trim();

/** Una lista de textos (líneas o nombres): undefined → []; null si no viene bien. */
function textos(x: unknown, max: number, largo: number): string[] | null {
  if (x === undefined) return [];
  if (!Array.isArray(x) || x.length > max) return null;
  const r: string[] = [];
  for (const y of x) {
    if (typeof y !== "string") return null;
    const t = limpio(y);
    if (!t || t.length > largo) return null;
    r.push(t);
  }
  return r;
}

/**
 * Los ingredientes sin cantidad: undefined → []; null si no viene bien (no es lista, son demasiados o uno no es
 * texto). Una fila vacía, sin letras o muy larga no se pide (se descarta, no tumba el pedido).
 */
function nombresSinCantidad(x: unknown): string[] | null {
  if (x === undefined) return [];
  if (!Array.isArray(x) || x.length > MAX_INGREDIENTES) return null;
  const r: string[] = [];
  for (const y of x) {
    if (typeof y !== "string") return null;
    const t = limpio(y);
    if (t && t.length <= MAX_NOMBRE && /\p{L}/u.test(t)) r.push(t);
  }
  return r;
}

/**
 * Revisa lo que mandó el equipo. Nada de lo que no pasa llega a Gemini. Una receta sin nombre (vacío, sólo un
 * emoji o muy largo) no tumba el pedido: vuelve en `descartadas` con su motivo y las demás siguen.
 */
export function validarPedido(
  x: unknown,
): { ok: true; recetas: PedidoReceta[]; descartadas: RespuestaReceta[] } | { ok: false; mensaje: string } {
  const mal = (mensaje: string) => ({ ok: false as const, mensaje });
  if (!esObj(x) || !Array.isArray(x.recetas)) return mal("Falta la lista de recetas.");
  if (!x.recetas.length) return mal("No hay recetas que completar.");
  if (x.recetas.length > MAX_RECETAS_PEDIDO) return mal(`Son más de ${MAX_RECETAS_PEDIDO} recetas en un pedido.`);
  const claves = new Set<string>();
  const recetas: PedidoReceta[] = [];
  const descartadas: RespuestaReceta[] = [];
  for (const r of x.recetas) {
    if (!esObj(r)) return mal("Una receta no viene bien.");
    const clave = typeof r.clave === "string" ? r.clave : "";
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(clave) || claves.has(clave)) return mal("Una receta trae una clave que no sirve.");
    claves.add(clave);
    const nombre = typeof r.nombre === "string" ? limpio(r.nombre) : "";
    if (!nombre || nombre.length > MAX_NOMBRE || !/\p{L}/u.test(nombre)) {
      descartadas.push({ clave, ok: false, motivo: MOTIVO_SIN_NOMBRE });
      continue;
    }
    const p = r.porciones;
    if (typeof p !== "number" || !Number.isInteger(p) || p < 1 || p > MAX_PORCIONES) return mal(`Las porciones tienen que ser de 1 a ${MAX_PORCIONES}.`);
    const lineas = textos(r.lineas, MAX_DUDOSAS, MAX_LARGO_LINEA);
    if (!lineas) return mal(`Las líneas por completar son hasta ${MAX_DUDOSAS}, de hasta ${MAX_LARGO_LINEA} letras.`);
    const sinCantidad = nombresSinCantidad(r.sinCantidad);
    if (!sinCantidad) return mal(`Los ingredientes sin cantidad son hasta ${MAX_INGREDIENTES}.`);
    // Pedía cantidades pero ninguno sirve: sin esto se leería como «proponer» todos los ingredientes.
    if (Array.isArray(r.sinCantidad) && r.sinCantidad.length && !sinCantidad.length && !lineas.length)
      return mal(`Los ingredientes sin cantidad tienen que tener nombre, de hasta ${MAX_NOMBRE} letras.`);
    recetas.push({ clave, nombre, porciones: p, ...(lineas.length ? { lineas } : {}), ...(sinCantidad.length ? { sinCantidad } : {}) });
  }
  return { ok: true, recetas, descartadas };
}

/**
 * Lo que devolvió Gemini, revisado receta por receta contra lo que se pidió: sólo las claves pedidas, los
 * ingredientes con las reglas de un dictado (unidad, cantidad, categoría de la app) y las marcas puestas aquí,
 * no por Gemini: en «proponer» todo es sugerido; en «leer», lo que no está escrito en las líneas también; en
 * «cantidades» sólo vuelven los ingredientes que se pidieron, con el nombre como lo escribió la familia.
 */
export function normalizarVarias(datos: unknown, pedidas: PedidoReceta[], glosario: readonly PalabraFamilia[] = []): RespuestaReceta[] {
  const lista = esObj(datos) && Array.isArray(datos.recetas) ? datos.recetas.filter(esObj) : [];
  const porClave = new Map<string, Obj>();
  for (const x of lista) if (typeof x.clave === "string" && !porClave.has(x.clave)) porClave.set(x.clave, x);
  const pedidasClaves = new Set(pedidas.map((p) => p.clave));
  // Si Gemini cambió las claves pero devolvió una por receta, en el mismo orden: se usan por posición.
  const porPosicion = lista.length === pedidas.length && lista.every((x) => !pedidasClaves.has(String(x.clave)));
  return pedidas.map((p, i): RespuestaReceta => {
    const x = porClave.get(p.clave) ?? (porPosicion ? lista[i] : undefined);
    if (!x) return { clave: p.clave, ok: false, motivo: MOTIVO_SIN_RESPUESTA };
    const proponer = !p.lineas?.length && !p.sinCantidad?.length;
    if (proponer && x.conocido === false) return { clave: p.clave, ok: false, motivo: MOTIVO_NO_CONOCIDO };
    const escrito = (p.lineas ?? []).join("\n");
    const faltan = new Map((p.sinCantidad ?? []).map((n) => [claveIngrediente(n), n]));
    const crudos = Array.isArray(x.ingredientes) ? x.ingredientes.slice(0, MAX_INGREDIENTES * 2) : [];
    const ingredientes: IngredienteSugerido[] = [];
    const vistos = new Set<string>();
    for (const c of crudos) {
      const ing = ingredienteIA(c, { adivinarCategoria: adivinarCategoriaIngrediente, glosario }, proponer ? "" : escrito);
      if (!ing) continue;
      const k = claveIngrediente(ing.nombre);
      if (!k || vistos.has(k)) continue;
      let nombre = ing.nombre;
      let sugerido: boolean;
      if (proponer) sugerido = true;
      else if (faltan.has(k)) {
        nombre = faltan.get(k)!;
        sugerido = false;
      } else if (p.lineas?.length) sugerido = !ing.apareceEnTexto || (esObj(c) && c.sugerido === true);
      else continue; // sólo cantidades: no se agregan otros
      // Una cantidad absurda («Cantidad muy alta») no se propone: queda sin cantidad, para escribirla.
      const absurda = !!ing.revisar?.includes("muy alta");
      const unidad = absurda ? "unidad" : ing.unidad;
      // Lo que propone la app se lleva a algo que se mide en la cocina (no «7 ½ papas» ni «137 g»).
      const propuesta = proponer || faltan.has(k);
      const cantidad = absurda || ing.cantidad == null ? null : propuesta ? redondeoCocina(ing.cantidad, unidad, nombre) || ing.cantidad : ing.cantidad;
      vistos.add(k);
      ingredientes.push({
        nombre,
        cantidad,
        unidad,
        categoria: ing.categoria,
        sugerido,
        estimado: cantidad != null && (proponer || faltan.has(k) || !!ing.estimado),
        ...(ing.nota ? { nota: ing.nota } : {}),
        ...(ing.comoLoDijo && !proponer && !faltan.has(k) ? { comoLoDijo: ing.comoLoDijo } : {}),
      });
      if (ingredientes.length >= MAX_INGREDIENTES) break;
    }
    if (proponer && !ingredientes.length) return { clave: p.clave, ok: false, motivo: MOTIVO_NO_CONOCIDO };
    return { clave: p.clave, ok: true, emoji: emojiIA(x.emoji, p.nombre), ingredientes };
  });
}

const diaChile = (ms: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" }).format(ms);

/**
 * Anota un pedido de la familia en el día de Chile y dice si todavía está bajo MAX_TANDAS_DIA. Escritura
 * condicional (ETag; sin ETag, el simulador local, dentro de conCandado). Si Blobs falla, deja pasar: el tope
 * cuida la cuota, no es una cerradura.
 */
export async function anotarUsoVarias(familiaId: string, ahora: number): Promise<boolean> {
  const store = almacen();
  const k = `varias-uso/${familiaId}/${diaChile(ahora)}`;
  try {
    for (let i = 0; i < 5; i++) {
      const actual = await store.getWithMetadata(k, { type: "json" });
      const n = Number((actual?.data as { n?: number } | undefined)?.n) || 0;
      if (n >= MAX_TANDAS_DIA) return false;
      if (actual && !actual.etag) {
        return await conCandado(k, async () => {
          const ahoraN = Number(((await store.get(k, { type: "json" })) as { n?: number } | null)?.n) || 0;
          if (ahoraN >= MAX_TANDAS_DIA) return false;
          await store.setJSON(k, { n: ahoraN + 1 });
          return true;
        });
      }
      const r = actual?.etag ? await store.setJSON(k, { n: n + 1 }, { onlyIfMatch: actual.etag }) : await store.setJSON(k, { n: n + 1 }, { onlyIfNew: true });
      if (r.modified) return true;
    }
  } catch {
    /* Blobs no contestó: se deja pasar */
  }
  return true;
}

const fechaLarga = (ms: number) =>
  new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long", year: "numeric" }).format(ms);

export function manejarVarias(deps: DepsVarias) {
  const log = deps.log ?? (() => {});
  return async (req: Request): Promise<Response> => {
    if (req.method !== "POST") return error("Usa POST", 405);
    const s = await autenticar(req);
    if (s instanceof Response) return s;
    if (Number(req.headers.get("content-length") ?? 0) > MAX_CUERPO_VARIAS) return error("Son demasiadas recetas para un pedido.", 413);
    let texto = "";
    try {
      texto = await req.text();
    } catch {
      return error("No llegó el pedido.", 400);
    }
    if (new TextEncoder().encode(texto).length > MAX_CUERPO_VARIAS) return error("Son demasiadas recetas para un pedido.", 413);
    let cuerpo: unknown;
    try {
      cuerpo = JSON.parse(texto);
    } catch {
      return error("El pedido no viene bien armado.", 400);
    }
    const v = validarPedido(cuerpo);
    if (!v.ok) return error(v.mensaje, 400);
    // Todas sin nombre: no hay nada que pedirle a Gemini (ni se cuenta para el tope del día).
    if (!v.recetas.length) return json({ recetas: v.descartadas } satisfies RespuestaVarias);

    const cfg = configGemini(deps.env);
    if (!cfg.ok) return json({ codigo: cfg.motivo, reintentable: true } satisfies RespuestaVarias);
    const ahora = deps.reloj.ahora();
    if (!(await anotarUsoVarias(s.familiaId, ahora))) {
      log(`varias ${s.familiaId}: tope del día (${MAX_TANDAS_DIA} pedidos)`);
      return json({ codigo: "tope_dia", reintentable: false } satisfies RespuestaVarias);
    }
    // 📖 Las palabras de la familia como datos (sus medidas cuentan al leer «un chorrito»). Sin «palabras para explicar».
    const palabras = await palabrasParaGemini(s.familiaId);
    const partes = partesVarias(v.recetas, { fecha: fechaLarga(ahora), palabras: palabras.texto });
    const r = await pedirReceta(
      cfg,
      {
        datos: new Uint8Array(0),
        mime: "application/json",
        pedido: { instruccion: INSTRUCCION_VARIAS, esquema: ESQUEMA_VARIAS_JSON, partes, maxTokens: TOKENS_VARIAS },
      },
      { hasta: ahora + PRESUPUESTO_VARIAS_MS, margenMs: MARGEN_VARIAS_MS, reloj: deps.reloj, log },
    );
    if (r.tipo === "error") {
      log(sanear(`varias ${s.familiaId}: ${r.codigo} (${v.recetas.length} recetas)`, cfg.clave));
      const codigo: CodigoError = r.codigo;
      return json({ codigo, reintentable: r.reintentable, ...(r.proximo ? { proximo: r.proximo } : {}) } satisfies RespuestaVarias);
    }
    if (r.tipo === "rescate") return json({ codigo: "incompleta", reintentable: true } satisfies RespuestaVarias);
    const recetas = [...normalizarVarias(r.datos, v.recetas, palabras.lista), ...v.descartadas];
    log(`varias ${s.familiaId}: ${recetas.filter((x) => x.ok).length}/${recetas.length} con ${r.modelo} en ${r.ms} ms${palabras.lista.length ? ` (${palabras.resumen})` : ""}`);
    return json({ recetas, modelo: r.modelo } satisfies RespuestaVarias);
  };
}
