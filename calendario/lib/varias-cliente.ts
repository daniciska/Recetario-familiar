// «📋 Varias recetas» en el equipo: lo que se le pide a la nube (POST /api/varias, servidor/varias.ts), los textos
// de la pantalla (components/VariasRecetas.tsx) y el borrador que queda en este equipo mientras se revisa (si se
// cierra la ventana sin querer, lo pegado y lo revisado no se pierden).

import { AccesoRevocado, api, leerSesion } from "./datos/nube";
import { horaChile } from "./dictados/textos";
import type { CodigoError } from "./dictados/tipos";
import { MAX_CARACTERES, MAX_RECETAS, type PedidoReceta, type RespuestaReceta, type RespuestaVarias, type Tarjeta } from "./varias";

/** Lo que espera el equipo una tanda (la función tiene hasta 60 s; Gemini, PRESUPUESTO_VARIAS_MS). */
export const ESPERA_VARIAS_MS = 60_000;

export type CodigoVarias = CodigoError | "sin_conexion" | "sin_nube" | "rechazo" | "tope_dia";

export type ResultadoTanda =
  | { tipo: "ok"; recetas: RespuestaReceta[] }
  | { tipo: "error"; codigo: CodigoVarias; mensaje: string; reintentable: boolean };

/** Los que no se arreglan reintentando ahora: se avisa una vez y no se sigue con las demás tandas. */
export const DETIENEN: readonly CodigoVarias[] = [
  "sin_nube",
  "sin_clave",
  "solo_ai_gateway",
  "clave_invalida",
  "verificacion",
  "region",
  "sin_saldo",
  "permiso",
  "cuota_dia",
  "tope_dia",
  "rechazo",
];
/** Los que vale la pena reintentar una vez al tiro (Google saturado, respuesta cortada, sin conexión un momento). */
export const REINTENTAR_AL_TIRO: readonly CodigoVarias[] = ["ocupado", "incompleta", "se_corto", "interno", "sin_conexion"];

/** Una tanda (hasta TANDA_GEMINI recetas). Nunca lanza, salvo AccesoRevocado (el equipo ya no es de la familia). */
export async function completarTanda(recetas: PedidoReceta[]): Promise<ResultadoTanda> {
  const sesion = leerSesion();
  if (!sesion) return { tipo: "error", codigo: "sin_nube", mensaje: TEXTOS_VARIAS.sinNube, reintentable: false };
  try {
    const { status, datos } = await api<RespuestaVarias & { error?: string }>("/api/varias", {
      metodo: "POST",
      cuerpo: { recetas },
      token: sesion.token,
      espera: ESPERA_VARIAS_MS,
    });
    if (status === 200 && "recetas" in datos && Array.isArray(datos.recetas)) return { tipo: "ok", recetas: datos.recetas };
    if (status === 200 && "codigo" in datos && typeof datos.codigo === "string")
      return { tipo: "error", codigo: datos.codigo, mensaje: mensajeVarias(datos.codigo, datos.proximo), reintentable: !!datos.reintentable };
    const motivo = typeof datos.error === "string" && datos.error ? datos.error : TEXTOS_VARIAS.errores.rechazo;
    return { tipo: "error", codigo: "rechazo", mensaje: motivo, reintentable: false };
  } catch (e) {
    if (e instanceof AccesoRevocado) throw e;
    return { tipo: "error", codigo: "sin_conexion", mensaje: TEXTOS_VARIAS.errores.sin_conexion, reintentable: true };
  }
}

export function mensajeVarias(codigo: CodigoVarias, proximo?: number): string {
  if (codigo === "cuota_dia" && proximo) return `${TEXTOS_VARIAS.errores.cuota_dia} Se puede volver a intentar después de las ${horaChile(proximo)}.`;
  return TEXTOS_VARIAS.errores[codigo] ?? TEXTOS_VARIAS.errores.interno;
}

// ---------- Borrador en este equipo ----------

const CLAVE_BORRADOR = "calendario-familiar:varias:borrador";

export interface BorradorVarias {
  texto: string;
  porciones: number;
  /** null: todavía en el paso de pegar. */
  tarjetas: Tarjeta[] | null;
  cantidades?: boolean;
}

export function leerBorradorVarias(): BorradorVarias | null {
  try {
    const b = JSON.parse(localStorage.getItem(CLAVE_BORRADOR) ?? "null") as BorradorVarias | null;
    if (!b || typeof b.texto !== "string" || typeof b.porciones !== "number") return null;
    // Lo que se estaba completando cuando se cerró quedó a medias: vuelve a «pendiente» (se puede reintentar).
    const tarjetas = Array.isArray(b.tarjetas) ? b.tarjetas.map((t) => (t.estado === "completando" ? { ...t, estado: "pendiente" as const } : t)) : null;
    return { ...b, tarjetas };
  } catch {
    return null;
  }
}

export function guardarBorradorVarias(b: BorradorVarias | null) {
  try {
    if (!b || (!b.texto.trim() && !b.tarjetas)) localStorage.removeItem(CLAVE_BORRADOR);
    else localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(b));
  } catch {
    /* sin espacio o sin almacenamiento: sólo no queda el borrador */
  }
}

// ---------- Textos ----------

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios.replace("#", String(n)));

export const TEXTOS_VARIAS = {
  /** En «📥 Importar receta» y en el Recetario vacío. */
  opcion: "📋 Varias recetas",
  opcionLinea: "Una lista con sólo los nombres, o con sus ingredientes (de WhatsApp, una nota o una planilla). Para el menú y la lista de compras.",
  botonVacio: "📋 Agregar varias recetas",
  titulo: "📋 Agregar varias recetas",
  tituloCorto: "📋 Varias recetas",
  ayuda: "Pega tus recetas: sirve sólo el nombre, o el nombre con sus ingredientes. Una receta por línea, o el nombre arriba y los ingredientes debajo.",
  ejemplo:
    "Cazuela: pollo, zapallo, papas, choclo, arroz\nPorotos con riendas - 500 g porotos, ¼ zapallo, 200 g tallarines, 1 cebolla\nCharquicán\nPastel de choclo",
  etiquetaTexto: "Las recetas",
  porciones: "Porciones",
  porcionesAyuda: (familia: number) =>
    familia ? `Las cantidades son para esta cantidad de personas (en tu familia son ${familia}).` : "Las cantidades son para esta cantidad de personas.",
  pegar: "📋 Pegar",
  leer: "Leer recetas",
  letras: (n: number) => `${n.toLocaleString("es-CL")} de ${MAX_CARACTERES.toLocaleString("es-CL")} letras`,
  vacio: "Pega o escribe al menos una receta.",
  largo: `Es mucho texto de una vez (más de ${MAX_CARACTERES.toLocaleString("es-CL")} letras). Pega una parte, guárdala y después pega el resto.`,
  nada: "No encontré recetas en lo pegado. Escribe un nombre por línea, o «Nombre: ingrediente, ingrediente».",
  sobran: (n: number) =>
    `Se leyeron las primeras ${MAX_RECETAS} recetas; ${plural(n, "quedó 1 afuera", "quedaron # afuera")}. Guarda éstas y después pega el resto.`,
  sinUsar: "Estas líneas no son de ninguna receta (no se usaron):",
  resumen: (n: number, sinIngredientes: number) =>
    `${plural(n, "1 receta", "# recetas")}${sinIngredientes ? ` · ${plural(sinIngredientes, "1 sin ingredientes", "# sin ingredientes")}` : ""}`,
  completando: (listas: number, total: number) => `✨ Completando recetas: ${listas} de ${total} listas…`,
  completar: (n: number) => `✨ Completar ${plural(n, "1 receta", "# recetas")}`,
  completarAyuda: "La app propone los ingredientes de las que vienen sólo con el nombre, y lee las líneas que no entendí. Tú lo revisas antes de guardar.",
  proponerCantidades: (n: number) => `✨ Proponer cantidades (${plural(n, "1 ingrediente", "# ingredientes")})`,
  proponerCantidadesAyuda:
    "Lo que escribiste sin cantidad sale en la lista de compras sin decir cuánto comprar. La app puede proponer cuánto (queda marcado con ≈).",
  sinNube:
    "Este equipo no está conectado a la familia (Familia → ☁️), así que la app no puede proponer ingredientes: las recetas con sólo el nombre quedan para completarlas a mano.",
  buscando: "✨ Buscando los ingredientes…",
  sinIngredientes: "Sin ingredientes todavía: agrégalos con «＋ Ingrediente» (o guárdala así y complétala después).",
  noEntendi: "No entendí estas líneas:",
  quitarLinea: "Quitar esta línea",
  sugerido: "sugerido",
  /** Tarjeta plegada (sin nada que revisar): el resumen se abre al tocarlo. */
  verIngredientes: "Ver",
  ocultarIngredientes: "Ocultar",
  leyendaSugerido: "lo propuso la app: se guarda así si no lo quitas con ✕. El ≈ quiere decir que la cantidad es aproximada.",
  aceptar: "Aceptar",
  aceptarTodo: "✓ Aceptar lo sugerido",
  aceptarCantidad: "Aceptar la cantidad",
  quitarCantidad: "Quitar la cantidad",
  quitar: "Quitar",
  incluir: "Agregar esta receta",
  existe: (nombre: string) => `Ya tienes una receta «${nombre}».`,
  saltar: "No agregar",
  nueva: "Agregar como nueva",
  completarExistente: "Completar sus ingredientes",
  veces: (n: number) => `Venía ${n} veces: quedó una sola.`,
  conPasos: (n: number) => `📝 ${plural(n, "Trae 1 paso escrito", "Trae # pasos escritos")} (se guardan).`,
  editar: "✏️ Cambiar",
  editarPalabra: "Cambiar",
  porcionesDe: (n: number) => (n === 1 ? "1 porción" : `${n} porciones`),
  listo: "✓ Listo",
  nombreReceta: "Nombre de la receta",
  sinNombre: "(sin nombre)",
  ingrediente: "＋ Ingrediente",
  guardar: (n: number) => (n === 1 ? "Guardar 1 receta" : `Guardar ${n} recetas`),
  nadaQueGuardar: "Nada que guardar",
  esperar: "Espera a que la app termine…",
  volver: "← Volver al texto",
  empezarDeNuevo: "Empezar de nuevo",
  seguias: "Seguías con lo que habías pegado.",
  reintentar: "↻ Reintentar",
  noSeGuardo: "No se pudo guardar: no hay conexión con la nube. Lo pegado sigue aquí: inténtalo de nuevo.",
  noSeGuardoLocal: "No se pudo guardar: el almacenamiento de este equipo está lleno.",
  noSeGuardoGrande: "No se pudo guardar: son demasiadas recetas para la nube de la familia (tiene un tope). Guarda menos de una vez, o borra recetas que no uses.",
  deshacer: "Deshacer",
  deshecho: (n: number, quedan: number) =>
    `${n ? `Listo: ${plural(n, "se quitó 1 receta", "se quitaron # recetas")}.` : "No se quitó ninguna."}${quedan ? ` ${plural(quedan, "1 se quedó", "# se quedaron")} porque ya está en el menú o la cambiaron.` : ""}`,
  revisadoSigue: "Lo que revisaste sigue en «📋 Varias recetas».",
  privacidad: "🔒 Lo que la app completa pasa por Gemini (Google). No pegues datos personales.",
  errores: {
    sin_nube: "Este equipo no está conectado a la familia: completa los ingredientes a mano.",
    sin_conexion: "Sin conexión con la nube: no se pudieron completar. Revisa el wifi y toca «Reintentar».",
    rechazo: "La nube no aceptó el pedido. Completa los ingredientes a mano.",
    sin_clave: "Falta conectar Gemini (la clave en Netlify), así que la app no puede proponer ingredientes. Escríbelos a mano.",
    solo_ai_gateway: "Falta poner la clave de Gemini de la familia en Netlify, así que la app no puede proponer ingredientes. Escríbelos a mano.",
    clave_invalida: "La clave de Gemini no sirve (hay que cambiarla en Netlify). Escribe los ingredientes a mano.",
    verificacion: "Google pide verificar la cuenta de Gemini (en aistudio.google.com). Escribe los ingredientes a mano.",
    region: "Google no ofrece el plan gratis de Gemini para esta cuenta. Escribe los ingredientes a mano.",
    sin_saldo: "Se acabó el saldo de Gemini. Escribe los ingredientes a mano.",
    permiso: "Google no dejó usar Gemini con esta clave. Escribe los ingredientes a mano.",
    cuota_dia: "Se usó la cuota gratis de Gemini de hoy: escribe los ingredientes a mano o vuelve a intentarlo mañana.",
    tope_dia: "Hoy ya se completaron muchas recetas con la app (hay un tope al día para cuidar la cuota de Gemini). Escribe los ingredientes a mano o vuelve a intentarlo mañana.",
    ocupado: "Gemini (Google) está saturado en este momento: no es un error del panel. Toca «Reintentar» en un rato.",
    se_corto: "Se cortó antes de terminar. Toca «Reintentar».",
    formato: "La app no pudo leer estas recetas. Completa los ingredientes a mano.",
    bloqueado: "Gemini no quiso completar estas recetas. Escribe los ingredientes a mano.",
    incompleta: "La respuesta llegó incompleta. Toca «Reintentar».",
    audio_perdido: "Algo falló al completar. Toca «Reintentar».",
    interno: "Algo falló al completar. Toca «Reintentar».",
  } satisfies Record<CodigoVarias, string>,
};
