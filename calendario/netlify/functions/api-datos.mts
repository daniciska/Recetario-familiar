// GET /api/datos[?claves=a,b]          → colecciones con su versión
// PUT /api/datos/:clave {datos, versionBase, esquema} → guarda si nadie la cambió desde versionBase (si no, 409 con lo último)
// PUT /api/datos {estado, esquema}     → reemplaza todo (respaldo, datos de ejemplo, primera subida)
// `esquema`: 4 en los equipos al día; 3 los de antes de «No es un alimento» (publicados el 12 y 13 dic 2026); 2 los
// de antes de «No se compra»; los de antes de las recetas dictadas no lo mandan (ver más abajo).
import type { Config, Context } from "@netlify/functions";
import {
  CLAVES,
  MAX_COLECCION,
  anotarVersiones,
  autenticar,
  calendariosPublicos,
  error,
  esClave,
  guardarColeccion,
  json,
  leerColeccion,
  leerJSON,
  reemplazarColeccion,
  type Coleccion,
} from "../../servidor/comun";
import { COLECCIONES_REPONER, reponerSegunEsquema, tablaReponer } from "../../servidor/conservar";
import { conservarAlimentosPlan, conservarItemsPlan } from "../../lib/comidas";
import { esAguaDeLaCasa } from "../../lib/compras";
import type { ClaveColeccion } from "../../lib/datos/tipos";

/** El esquema de los equipos al día (lib/datos/repositorioNube.ts). Los que mandan uno menor reciben ayuda. */
const ESQUEMA_ACTUAL = 4;
const TABLA = tablaReponer({ conservarItemsPlan, conservarAlimentosPlan, esNoSeCompra: esAguaDeLaCasa });
/** Bytes del JSON (el tope es en bytes: una receta con tildes y emojis pesa más que sus letras). */
const bytes = (x: unknown) => new TextEncoder().encode(JSON.stringify(x) ?? "").length;

export default async (req: Request, context: Context) => {
  const s = await autenticar(req);
  if (s instanceof Response) return s;
  const clave = context.params?.clave;

  if (req.method === "GET") {
    const pedidas = (new URL(req.url).searchParams.get("claves") ?? "").split(",").filter(esClave);
    const claves = pedidas.length ? pedidas : CLAVES;
    const leidas = await Promise.all(claves.map(async (c) => [c, await leerColeccion(s.familiaId, c)] as const));
    const colecciones: Record<string, Coleccion> = {};
    for (const [c, v] of leidas) if (v) colecciones[c] = v;
    return json({ colecciones, calendarios: calendariosPublicos(s.acceso) });
  }

  if (req.method !== "PUT") return error("Método no permitido", 405);
  const body = await leerJSON(req);
  if (!body) return error("Pedido inválido", 400);

  if (clave) {
    if (!esClave(clave)) return error("Colección desconocida", 400);
    if (!("datos" in body)) return error("Faltan los datos", 400);
    // Equipos con una versión anterior (mandan `esquema` < 4, o nada): su normalizar descarta lo que no conoce
    // y, como guardan la colección entera, lo borrarían. Se repone desde lo guardado, si es la versión de la
    // que partieron (si no, el guardado igual termina en 409 y lo vuelven a mandar encima de lo último), según
    // la tabla de servidor/conservar.ts: sin esquema, dudas, enlace al audio y «≈» de las recetas y los espacios
    // 2.º en adelante del menú; con esquema menor que 3, además «No se compra» y el alimento de cada espacio; con
    // menos de 4, lo marcado «No es un alimento» en los ajustes.
    // Un esquema mayor que el actual no es un equipo viejo. Quitar en enero de 2027, cuando todos hayan recargado.
    const esquema = Number(body.esquema) || 0;
    if ((COLECCIONES_REPONER as readonly string[]).includes(clave) && esquema < ESQUEMA_ACTUAL) {
      const previa = await leerColeccion(s.familiaId, clave);
      if (previa && previa.version === Number(body.versionBase ?? 0))
        body.datos = reponerSegunEsquema(TABLA, clave, esquema, previa.datos, body.datos);
    }
    if (bytes(body.datos) > MAX_COLECCION) return error("Es demasiado grande para guardarlo", 413);
    const r = await guardarColeccion(s.familiaId, clave, body.datos, Number(body.versionBase ?? 0));
    // Otro equipo la cambió primero: se devuelve lo último para que este equipo rehaga su cambio encima.
    if (!r.ok) return json({ conflicto: true, datos: r.actual.datos, version: r.actual.version }, 409);
    await anotarVersiones(s.familiaId, { [clave]: r.version });
    return json({ version: r.version });
  }

  // Reemplazar todo.
  const estado = body.estado as Record<string, unknown> | undefined;
  if (!estado || typeof estado !== "object") return error("Falta el estado", 400);
  const claves = CLAVES.filter((c) => c in estado);
  for (const c of claves) if (bytes(estado[c]) > MAX_COLECCION) return error(`${c}: es demasiado grande`, 413);
  // Un equipo de antes de «No se compra» y de los alimentos (sin esquema 3) que reemplaza todo (datos de ejemplo,
  // un respaldo): su normalizar ya borró esas dos cosas. Se reponen desde lo guardado por id, como al guardar
  // una colección (sólo las filas del esquema 3: lo demás del respaldo se respeta tal cual). Los ajustes no: lo
  // marcado «No es un alimento» es de la familia de antes y «reemplazar todo» empieza de nuevo.
  const esquemaTodo = Number(body.esquema) || 0;
  if (esquemaTodo < 3)
    for (const c of ["recetas", "plan"] as const) {
      if (!(c in estado)) continue;
      const previa = await leerColeccion(s.familiaId, c);
      if (previa) estado[c] = reponerSegunEsquema(TABLA, c, Math.max(esquemaTodo, 2), previa.datos, estado[c]);
    }
  const versiones: Partial<Record<ClaveColeccion, number>> = {};
  for (const c of claves) versiones[c] = await reemplazarColeccion(s.familiaId, c, estado[c]);
  await anotarVersiones(s.familiaId, versiones);
  return json({ versiones });
};

export const config: Config = { path: ["/api/datos", "/api/datos/:clave"] };
