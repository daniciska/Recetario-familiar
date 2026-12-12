// Textos de «🎙️ Dictar receta» (español de Chile, tuteo) y cómo se muestra cada dictado: el chip de la
// lista, el aviso de Recetas, los mensajes de cada error y los textos de las pantallas. Todo puro (sin
// React ni red): lo prueba pruebas/recetas/textos.test.ts.

import { SinConexion } from "../datos/nube";
import { ahoraEnSantiago, diaSemana, DIAS_CORTOS, MESES, partes } from "../fechas";
import { MAX_INTENTOS_SOLOS } from "./reglas";
import type { CodigoError, DictadoPublico, Fuente, RespuestaProbar } from "./tipos";

// ---------- Fechas y duraciones ----------

/** "14:05" en Chile (24 h). */
export const horaChile = (ms: number) => ahoraEnSantiago(new Date(ms)).hora;

/** "2:34" (minutos sin cero adelante); "15:00". */
export function duracion(segundos: number): string {
  const s = Math.max(0, Math.round(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "02:34": el reloj grande mientras se graba. */
export function mmss(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** "lun 9 nov, 14:05" (hora de Chile). */
export function momentoCorto(iso: string): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const a = ahoraEnSantiago(new Date(t));
  const { mes, dia } = partes(a.fecha);
  return `${DIAS_CORTOS[diaSemana(a.fecha)].toLowerCase()} ${dia} ${MESES[mes - 1].slice(0, 3)}, ${a.hora}`;
}

/** "9 de noviembre" (o "9 de noviembre de 2025" si no es de este año). `hoy`: AAAA-MM-DD de Chile. */
export function fechaDictado(iso: string, hoy = ahoraEnSantiago().fecha): string {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  const f = ahoraEnSantiago(new Date(t)).fecha;
  const { anio, mes, dia } = partes(f);
  return `${dia} de ${MESES[mes - 1]}${anio === partes(hoy).anio ? "" : ` de ${anio}`}`;
}

/** "www.ejemplo.cl" (sin el www) de una dirección; "" si no se entiende. */
export function sitioDe(enlace: string | undefined): string {
  try {
    return enlace ? new URL(enlace).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
}

/**
 * Cómo se llama un dictado en la lista: el nombre de la receta, o «Audio del lun 9 nov, 14:05 · 2:34», o el
 * archivo. De una importada: «Foto del…», «Receta de ejemplo.cl» o «Texto del…».
 */
export function tituloDictado(d: { nombre?: string; archivo?: string; creado: string; segundos?: number; fuente?: Fuente; enlace?: string }): string {
  if (d.nombre?.trim()) return d.nombre.trim();
  if (d.fuente === "foto") return `Foto del ${momentoCorto(d.creado)}`;
  if (d.fuente === "texto") return sitioDe(d.enlace) ? `Receta de ${sitioDe(d.enlace)}` : `Texto del ${momentoCorto(d.creado)}`;
  if (d.archivo?.trim()) return d.archivo.trim();
  const largo = d.segundos ? ` · ${duracion(d.segundos)}` : "";
  return `Audio del ${momentoCorto(d.creado)}${largo}`;
}

// ---------- Errores ----------

const despuesDe = (proximo?: number) => (proximo ? `después de las ${horaChile(proximo)}` : "mañana");
const cercaDe = (proximo?: number) => (proximo ? `cerca de las ${horaChile(proximo)}` : "en unos minutos");

/** Lo que se le dice a la familia por cada error (con la hora de Chile cuando hay `proximo`). */
export const MENSAJES: Record<CodigoError, (proximo?: number) => string> = {
  sin_clave: () =>
    "El audio quedó guardado en la nube. Falta conectar Gemini (la clave GEMINI_API_KEY en Netlify): apenas esté, se pasa a receta solo.",
  solo_ai_gateway: () =>
    "El audio quedó guardado. Netlify ofrece su propia IA, pero cobra créditos y el panel no la usa sin permiso: falta poner la clave de Gemini de la familia en Netlify.",
  clave_invalida: () =>
    "La clave de Gemini no sirve (mal copiada, borrada o bloqueada por Google). Crea otra en aistudio.google.com → Get API key y cámbiala en Netlify. El audio sigue guardado.",
  verificacion: () =>
    "Google pide verificar la cuenta con un teléfono antes de usar el plan gratis. Entra a aistudio.google.com con la cuenta de la clave y sigue los pasos. El audio sigue guardado.",
  region: () => "Google no ofrece el plan gratis de Gemini para esta cuenta o país. Hay que activar la facturación en AI Studio. El audio sigue guardado.",
  sin_saldo: () => "Se acabó el saldo prepagado de Gemini. Hay que cargar saldo en AI Studio. El audio sigue guardado.",
  permiso: () => "Google no dejó usar Gemini con esta clave (permiso denegado). Revisa la cuenta en aistudio.google.com. El audio sigue guardado.",
  cuota_dia: (p) => `Se usó la cuota gratis de Gemini de hoy. El audio está guardado y se procesa solo ${despuesDe(p)}.`,
  ocupado: (p) =>
    `Gemini (Google) está saturado en este momento: no es un error del panel. El audio está guardado y se vuelve a intentar solo ${cercaDe(p)}, o toca «Intentar de nuevo».`,
  se_corto: () => "Se cortó mientras Gemini escuchaba. El audio quedó guardado: toca «Intentar de nuevo».",
  formato: () => "Gemini no pudo leer este audio. Grábalo de nuevo o compártelo en otro formato (m4a o mp3).",
  bloqueado: () => "Gemini no quiso procesar este audio. Puedes intentar de nuevo o escribir la receta a mano.",
  incompleta: () => "La respuesta de Gemini llegó incompleta. Toca «Intentar de nuevo»; si vuelve a pasar, dicta la receta en dos audios más cortos.",
  audio_perdido: () => "El audio ya no está en la nube (lo descartaron desde otro equipo).",
  interno: () => "Algo falló en el panel al pedir la receta. El audio sigue guardado: toca «Intentar de nuevo».",
};

/** Un «ocupado» que la app ya no reintenta sola (llegó a MAX_INTENTOS_SOLOS.ocupado): no promete otro intento. */
export const OCUPADO_SIN_REINTENTO =
  "Gemini (Google) siguió saturado todas las veces que se intentó: no es un error del panel. El audio está guardado: toca «Intentar de nuevo» más tarde.";

// Lo mismo para una receta importada: en vez de «el audio», «la foto» o «el texto» (con su género).
interface Nombre {
  La: string; // "La foto"
  la: string; // "la foto"
  esta: string; // "esta foto"
  guardada: string;
  sola: string;
}
const NOMBRES: Record<Fuente, Nombre> = {
  foto: { La: "La foto", la: "la foto", esta: "esta foto", guardada: "guardada", sola: "sola" },
  texto: { La: "El texto", la: "el texto", esta: "este texto", guardada: "guardado", sola: "solo" },
};
const otraForma = (f: Fuente) => (f === "foto" ? "Prueba con otra foto, más nítida y derecha, o pega el texto." : "Prueba pegando sólo los ingredientes y la preparación.");

export const MENSAJES_IMPORTADA: Record<CodigoError, (f: Fuente, proximo?: number) => string> = {
  sin_clave: (f) => `${NOMBRES[f].La} quedó ${NOMBRES[f].guardada} en la nube. Falta conectar Gemini (la clave GEMINI_API_KEY en Netlify): apenas esté, se pasa a receta ${NOMBRES[f].sola}.`,
  solo_ai_gateway: (f) =>
    `${NOMBRES[f].La} quedó ${NOMBRES[f].guardada}. Netlify ofrece su propia IA, pero cobra créditos y el panel no la usa sin permiso: falta poner la clave de Gemini de la familia en Netlify.`,
  clave_invalida: (f) =>
    `La clave de Gemini no sirve (mal copiada, borrada o bloqueada por Google). Crea otra en aistudio.google.com → Get API key y cámbiala en Netlify. ${NOMBRES[f].La} sigue ${NOMBRES[f].guardada}.`,
  verificacion: (f) =>
    `Google pide verificar la cuenta con un teléfono antes de usar el plan gratis. Entra a aistudio.google.com con la cuenta de la clave y sigue los pasos. ${NOMBRES[f].La} sigue ${NOMBRES[f].guardada}.`,
  region: (f) => `Google no ofrece el plan gratis de Gemini para esta cuenta o país. Hay que activar la facturación en AI Studio. ${NOMBRES[f].La} sigue ${NOMBRES[f].guardada}.`,
  sin_saldo: (f) => `Se acabó el saldo prepagado de Gemini. Hay que cargar saldo en AI Studio. ${NOMBRES[f].La} sigue ${NOMBRES[f].guardada}.`,
  permiso: (f) => `Google no dejó usar Gemini con esta clave (permiso denegado). Revisa la cuenta en aistudio.google.com. ${NOMBRES[f].La} sigue ${NOMBRES[f].guardada}.`,
  cuota_dia: (f, p) => `Se usó la cuota gratis de Gemini de hoy. ${NOMBRES[f].La} está ${NOMBRES[f].guardada} y se procesa ${NOMBRES[f].sola} ${despuesDe(p)}.`,
  ocupado: (f, p) =>
    `Gemini (Google) está saturado en este momento: no es un error del panel. ${NOMBRES[f].La} está ${NOMBRES[f].guardada} y se vuelve a intentar ${NOMBRES[f].sola} ${cercaDe(p)}, o toca «Intentar de nuevo».`,
  se_corto: (f) => `Se cortó mientras Gemini leía. ${NOMBRES[f].La} quedó ${NOMBRES[f].guardada}: toca «Intentar de nuevo».`,
  formato: (f) => `Gemini no pudo leer ${NOMBRES[f].esta}. ${otraForma(f)}`,
  bloqueado: (f) => `Gemini no quiso procesar ${NOMBRES[f].esta}. Puedes intentar de nuevo o escribir la receta a mano.`,
  incompleta: (f) => `La respuesta de Gemini llegó incompleta. Toca «Intentar de nuevo»; si vuelve a pasar: ${otraForma(f).charAt(0).toLowerCase()}${otraForma(f).slice(1)}`,
  audio_perdido: (f) => `${NOMBRES[f].La} ya no está en la nube (la descartaron desde otro equipo).`,
  interno: (f) => `Algo falló en el panel al pedir la receta. ${NOMBRES[f].La} sigue ${NOMBRES[f].guardada}: toca «Intentar de nuevo».`,
};

/** El mensaje del error de un dictado (o "" si no tiene). Con `intentos`, un «ocupado» sin más reintentos solos no los promete. */
export function mensajeError(d: Pick<DictadoPublico, "error"> & { intentos?: number; fuente?: Fuente }): string {
  if (!d.error) return "";
  const sinMas = d.error.codigo === "ocupado" && (d.intentos ?? 0) >= MAX_INTENTOS_SOLOS.ocupado;
  if (d.fuente) {
    const n = NOMBRES[d.fuente];
    if (sinMas)
      return `Gemini (Google) siguió saturado todas las veces que se intentó: no es un error del panel. ${n.La} está ${n.guardada}: toca «Intentar de nuevo» más tarde.`;
    return MENSAJES_IMPORTADA[d.error.codigo](d.fuente, d.error.proximo);
  }
  if (sinMas) return OCUPADO_SIN_REINTENTO;
  return MENSAJES[d.error.codigo](d.error.proximo);
}

// ---------- «Pedir otra versión» que falló ----------

/**
 * Errores que vienen del audio mismo: otra versión da lo mismo (y cada corrida gasta hasta 12 pedidos a
 * Gemini). Antes de pedirla de nuevo se advierte (TEXTOS.confirmarOtraIgual).
 */
export const DA_LO_MISMO: readonly CodigoError[] = ["formato", "bloqueado", "audio_perdido"];

/**
 * El último «Pedir otra versión» falló: el servidor dejó el borrador de antes (estado «listo») y el error
 * como aviso (servidor/dictados.ts, conError). La app no la vuelve a pedir sola (reglas.ts, debeReintentar).
 */
export const otraVersionFallo = (d: Pick<DictadoPublico, "estado" | "error"> | null | undefined): boolean => d?.estado === "listo" && !!d.error;

/** Pedir otra versión de nuevo va a dar lo mismo: se pregunta antes. */
export const otraVersionDaLoMismo = (d: Pick<DictadoPublico, "estado" | "error"> | null | undefined): boolean =>
  otraVersionFallo(d) && DA_LO_MISMO.includes(d!.error!.codigo);

/**
 * Lo que MENSAJES dice pensando en un dictado sin borrador («se procesa solo», «toca «Intentar de nuevo»») no
 * vale con un borrador listo: la app no pide otra versión sola y el botón es «Pedir otra versión».
 */
const OTRA_VERSION: Partial<Record<CodigoError, (proximo?: number) => string>> = {
  sin_clave: () => "Falta conectar Gemini (la clave GEMINI_API_KEY en Netlify).",
  cuota_dia: (p) => `Se usó la cuota gratis de Gemini de hoy. Puedes pedirla de nuevo ${despuesDe(p)}.`,
  ocupado: (p) => `Gemini (Google) está saturado en este momento (no es un error del panel). Puedes pedirla de nuevo ${cercaDe(p)}.`,
  se_corto: () => "Se cortó mientras Gemini escuchaba. Puedes pedirla de nuevo.",
  incompleta: () => "La respuesta de Gemini llegó incompleta. Puedes pedirla de nuevo; si vuelve a pasar, dicta la receta en dos audios más cortos.",
  interno: () => "Algo falló en el panel al pedir la receta. Puedes pedirla de nuevo.",
  formato: () => "Gemini no pudo leer este audio: si la pides de nuevo, va a pasar lo mismo.",
  bloqueado: () => "Gemini no quiso procesar este audio: si la pides de nuevo, va a pasar lo mismo.",
};

const OTRA_VERSION_IMPORTADA: Partial<Record<CodigoError, (f: Fuente, proximo?: number) => string>> = {
  se_corto: () => "Se cortó mientras Gemini leía. Puedes pedirla de nuevo.",
  incompleta: () => "La respuesta de Gemini llegó incompleta. Puedes pedirla de nuevo.",
  formato: (f) => `Gemini no pudo leer ${NOMBRES[f].esta}: si la pides de nuevo, va a pasar lo mismo.`,
  bloqueado: (f) => `Gemini no quiso procesar ${NOMBRES[f].esta}: si la pides de nuevo, va a pasar lo mismo.`,
};

/** «No se pudo hacer otra versión: …» para la ventana de dictar, la fila de 🎙️ Dictadas y la revisión (null: no falló). */
export function textoOtraVersionFallo(d: (Pick<DictadoPublico, "estado" | "error"> & { fuente?: Fuente }) | null | undefined): string | null {
  if (!d?.error || !otraVersionFallo(d)) return null;
  const { codigo, proximo } = d.error;
  const f = d.fuente;
  const motivo = f
    ? (OTRA_VERSION_IMPORTADA[codigo]?.(f, proximo) ?? OTRA_VERSION[codigo]?.(proximo) ?? MENSAJES_IMPORTADA[codigo](f, proximo))
    : (OTRA_VERSION[codigo] ?? MENSAJES[codigo])(proximo);
  return `No se pudo hacer otra versión: ${motivo} Quedó la versión de antes.`;
}

// ---------- Situación de cada dictado (chip, aviso y botones) ----------

export type Situacion =
  | "en_cola" // subido: espera a Gemini
  | "escribiendo" // procesando
  | "lista" // listo para revisar
  | "no_receta" // listo, pero Gemini dice que no parece receta
  | "se_reintenta" // cuota_dia, ocupado, se_corto: la app lo vuelve a pedir sola (hasta MAX_INTENTOS_SOLOS)
  | "esperando_gemini" // sin_clave, solo_ai_gateway: falta la clave en Netlify
  | "necesita_ayuda"; // lo demás: la familia tiene que hacer algo

export function situacion(d: Pick<DictadoPublico, "estado" | "esReceta" | "error" | "intentos">): Situacion {
  if (d.estado === "subido") return "en_cola";
  if (d.estado === "procesando") return "escribiendo";
  if (d.estado === "listo") return d.esReceta === false ? "no_receta" : "lista";
  const c = d.error?.codigo;
  if (c === "sin_clave" || c === "solo_ai_gateway") return "esperando_gemini";
  if (c === "cuota_dia") return "se_reintenta";
  if ((c === "ocupado" || c === "se_corto") && d.intentos < MAX_INTENTOS_SOLOS[c]) return "se_reintenta";
  return "necesita_ayuda";
}

export const CHIPS: Record<Situacion, string> = {
  en_cola: "⏳ En cola",
  escribiendo: "🧑‍🍳 Gemini está escribiendo la receta…",
  lista: "✅ Lista para revisar",
  no_receta: "🤔 No parece receta",
  se_reintenta: "⏳ Se reintenta sola",
  esperando_gemini: "⏳ Esperando a Gemini",
  necesita_ayuda: "⚠️ Necesita ayuda",
};

export const chip = (d: Pick<DictadoPublico, "estado" | "esReceta" | "error" | "intentos">) => CHIPS[situacion(d)];

/** Chip de un audio que todavía está sólo en este equipo. */
export const chipLocal = (p: { subiendo?: boolean; rechazo?: unknown }) =>
  p.subiendo ? "⬆️ Subiendo a la nube…" : p.rechazo ? CHIPS.necesita_ayuda : "📱 En este equipo, sin subir";

/**
 * Qué botones lleva la fila de un dictado en «🎙️ Dictadas» (▶️ y 🗑 Descartar van siempre). Un borrador de
 * rescate (`rescate`: Gemini cortó la respuesta y sólo quedó lo que se dijo) lleva también «Pedir otra versión».
 */
export function botonesDictado(
  d: Pick<DictadoPublico, "estado" | "esReceta" | "error" | "intentos"> & { rescate?: boolean },
): ("revisar" | "revisar_igual" | "otra_version" | "intentar" | "intentar_igual")[] {
  const s = situacion(d);
  if (s === "lista") return d.rescate ? ["revisar", "otra_version"] : ["revisar"];
  if (s === "no_receta") return ["revisar_igual", "otra_version"];
  // Un error que viene del audio mismo (DA_LO_MISMO): «Intentar de nuevo» advierte antes que va a dar lo mismo.
  if (d.estado === "error" && d.error && DA_LO_MISMO.includes(d.error.codigo)) return d.error.codigo === "audio_perdido" ? [] : ["intentar_igual"];
  if (d.estado === "error") return ["intentar"];
  return [];
}

export interface ResumenDictados {
  listas: number; // para revisar
  enCamino: number; // en cola o con Gemini escribiendo
  reintento: number; // Gemini ocupado o se cortó: la app lo vuelve a pedir sola
  cuota: number; // se acabó la cuota del día: se procesa sola después de `cuotaHasta`
  cuotaHasta?: number; // epoch ms: el más tardío de los «después de las HH:MM»
  esperando: number; // falta la clave de Gemini en Netlify
  ayuda: number; // necesitan a alguien (o «no parece receta»)
  locales: number; // audios en este equipo sin subir
}

export function resumir(dictados: Pick<DictadoPublico, "estado" | "esReceta" | "error" | "intentos">[], locales = 0): ResumenDictados {
  const r: ResumenDictados = { listas: 0, enCamino: 0, reintento: 0, cuota: 0, esperando: 0, ayuda: 0, locales };
  for (const d of dictados) {
    const s = situacion(d);
    if (s === "lista") r.listas++;
    else if (s === "no_receta" || s === "necesita_ayuda") r.ayuda++;
    else if (s === "esperando_gemini") r.esperando++;
    else if (s === "se_reintenta" && d.error?.codigo === "cuota_dia") {
      r.cuota++;
      const p = d.error.proximo;
      if (p && (!r.cuotaHasta || p > r.cuotaHasta)) r.cuotaHasta = p;
    } else if (s === "se_reintenta") r.reintento++;
    else r.enCamino++;
  }
  return r;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/**
 * El botón ancho de arriba de Recetas (null: no hay nada que mostrar). Lo más urgente primero, y lo que
 * espera dice qué espera: «Gemini está pasando…» sólo si de verdad está en cola o escribiendo.
 */
export function textoAviso(r: ResumenDictados): string | null {
  if (r.listas) return `🎙️ ${plural(r.listas, "lista", "listas")} para revisar →`;
  if (r.ayuda) return `🎙️ ${plural(r.ayuda, "receta dictada necesita", "recetas dictadas necesitan")} ayuda →`;
  if (r.locales) return `📱 ${plural(r.locales, "audio", "audios")} en este equipo sin subir →`;
  if (r.enCamino) return `🎙️ Gemini está pasando ${plural(r.enCamino, "receta", "recetas")}…`;
  if (r.reintento) return `⏳ ${plural(r.reintento, "receta dictada se reintenta sola", "recetas dictadas se reintentan solas")} en unos minutos →`;
  if (r.cuota) return `⏳ ${plural(r.cuota, "receta dictada espera", "recetas dictadas esperan")} la cuota de Gemini (se pasa sola ${despuesDe(r.cuotaHasta)}) →`;
  if (r.esperando) return `⏳ ${plural(r.esperando, "receta dictada espera", "recetas dictadas esperan")} que conecten Gemini (falta la clave) →`;
  return null;
}

/** El aviso de por qué no se pudo usar el micrófono: los pasos del iPhone o iPad (`ios`) o los de Android y Fire. */
export function textoMicrofono(motivo: "permiso" | "sin_microfono" | "sin_soporte" | "otro" | string, ios: boolean): string {
  if (motivo === "permiso") return ios ? TEXTOS.micDenegadoIphone : TEXTOS.micDenegado;
  if (motivo === "sin_microfono") return TEXTOS.sinMicrofono;
  if (motivo === "sin_soporte") return TEXTOS.sinGrabadora;
  return TEXTOS.micOtro;
}

// ---------- La ventana de dictar: qué se dice en el avance ----------

/** Cómo va la subida a la nube en la ventana de dictar. */
export type SubidaVista =
  | { e: "subiendo" }
  | { e: "ok" }
  | { e: "sin_conexion" }
  | { e: "rechazo"; motivo: "ya_guardada" | "lleno" | "rechazado"; mensaje: string };

export interface VistaAvance {
  /** El paso «nube» del avance: qué dice, si está en curso (late) y su color. */
  nube: { texto: string; actual: boolean; tono?: "alerta" | "espera" };
  /** El audio está sólo en esta ventana (no hay copia en el equipo y no llegó a la nube): cerrar pide confirmar. */
  enRiesgo: boolean;
  /** «Puedes cerrar esta ventana: sigue sola…»: sólo cuando de verdad sigue sola. */
  pie: boolean;
  /** El aviso de sin conexión (sólo dice «a salvo en este equipo» si la copia se guardó), o null. */
  sinConexion: string | null;
  /** Ofrecer «📤 Guardar una copia en Archivos». */
  copia: boolean;
}

/**
 * Qué muestra el avance de la ventana de dictar. `enEquipo`: si la copia en IndexedDB se guardó (null: todavía
 * no se sabe). Nunca dice «a salvo en este equipo» ni «Puedes cerrar» si el audio sólo está en la ventana.
 */
export function vistaAvance(x: {
  enEquipo: boolean | null;
  subida: SubidaVista | null;
  dictado: Pick<DictadoPublico, "estado" | "esReceta" | "error" | "intentos"> | null;
}): VistaAvance {
  const { enEquipo, subida, dictado } = x;
  const enNube = !!dictado || subida?.e === "ok" || (subida?.e === "rechazo" && subida.motivo === "ya_guardada");
  const enRiesgo = enEquipo === false && !enNube;
  let pie = false;
  if (dictado) {
    const s = situacion(dictado);
    pie = s === "en_cola" || s === "escribiendo" || s === "se_reintenta" || s === "esperando_gemini";
  } else if (enEquipo === true) pie = subida?.e === "subiendo" || subida?.e === "sin_conexion" || (subida?.e === "rechazo" && subida.motivo === "lleno");
  // «⬆️ Subiendo a la nube…» sólo mientras de verdad sube: sin internet, con la nube llena o rechazado, lo dice.
  const nube: VistaAvance["nube"] = enNube
    ? { texto: TEXTOS.guardadoNube, actual: false }
    : subida?.e === "sin_conexion"
      ? { texto: TEXTOS.esperaInternet, actual: false, tono: "espera" }
      : subida?.e === "rechazo"
        ? subida.motivo === "lleno"
          ? { texto: TEXTOS.esperaCupo, actual: false, tono: "espera" }
          : { texto: TEXTOS.noSubio, actual: false, tono: "alerta" }
        : { texto: TEXTOS.subiendo, actual: subida?.e === "subiendo" };
  return {
    nube,
    enRiesgo,
    pie,
    sinConexion: subida?.e === "sin_conexion" && !dictado ? (enEquipo === true ? TEXTOS.sinConexion : TEXTOS.sinConexionSinCopia) : null,
    copia: enRiesgo,
  };
}

/** Se puede abrir la revisión sólo con un dictado «listo» que trae su borrador (nunca un borrador vacío). */
export const sePuedeRevisar = (d: Pick<DictadoPublico, "estado" | "borrador"> | null | undefined): boolean => d?.estado === "listo" && !!d.borrador;

/**
 * «Revisar receta» en la ventana de dictar no pudo pedir el dictado fresco (`e`). Sin red, y sólo sin red (si
 * la nube respondió otra cosa, no), se abre igual el que ya está en la ventana si trae su borrador: la revisión
 * se corrige sin red y queda en este equipo (revision.ts) hasta que se pueda guardar.
 */
export const revisarSinRed = (e: unknown, enVentana: Pick<DictadoPublico, "estado" | "borrador"> | null | undefined): boolean =>
  e instanceof SinConexion && sePuedeRevisar(enVentana);

// ---------- Ajustes: «Probar conexión» ----------

export const TEXTOS_GEMINI = {
  titulo: "🎙️ Recetas por audio (Gemini)",
  explicacion:
    "Gemini (Google) escucha las recetas dictadas y las pasa en limpio. Usa el plan gratis: Google puede guardar los audios y personas de Google pueden escucharlos.",
  probar: "Probar conexión",
  probando: "Probando…",
  conectado: (modelo: string) => `✅ Conectado (${modelo}).`,
  faltaClave:
    "Falta la clave de Gemini. 1) En aistudio.google.com → Get API key, crea una clave. 2) En Netlify → Project configuration → Environment variables, agrega GEMINI_API_KEY y marca «Contains secret values». 3) Vuelve a publicar el sitio. Nunca la pegues en un chat ni en el repositorio.",
  soloAiGateway:
    "Netlify está ofreciendo su propia IA (cobra créditos). Para usar el plan gratis de Google, pon la clave de la familia en Netlify.",
  sinRed: "No hay conexión con la nube. Revisa el wifi e inténtalo de nuevo.",
  ocupado: "Gemini (Google) está saturado en este momento: no es un error del panel. Prueba de nuevo en unos minutos; las recetas dictadas se reintentan solas.",
};

/** El resultado de «Probar conexión» (no gasta cuota). */
export function mensajeProbar(r: RespuestaProbar): string {
  if (r.gemini === "ok") return TEXTOS_GEMINI.conectado(r.modelo);
  if (r.gemini === "sin_clave") return TEXTOS_GEMINI.faltaClave;
  if (r.gemini === "solo_ai_gateway") return TEXTOS_GEMINI.soloAiGateway;
  if (r.gemini === "ocupado") return TEXTOS_GEMINI.ocupado; // no hay audio ni hora de reintento que nombrar
  return MENSAJES[r.gemini]();
}

// ---------- Pantallas ----------

/** Textos de las pantallas (§10 del plan), para que los componentes no los repitan a mano. */
export const TEXTOS = {
  // Recetas
  botonDictar: "🎙️ Dictar receta",
  botonDictarCorto: "🎙️ Dictar",
  // Los botones que nombra están en el celular y en la pared («＋ Receta» y el 🎙️ de «Dictar»).
  vacio: "Todavía no hay recetas. Toca ＋ Receta para escribir una o 🎙️ para dictarla. También puedes agregar varias de una vez:",
  tituloDictadas: "🎙️ Dictadas e importadas",
  // Inicio
  tituloDictar: "🎙️ Dictar receta",
  inicio:
    "Cuenta la receta como si se la explicaras a alguien en la cocina: cómo se llama, para cuántos alcanza, los ingredientes con sus cantidades (aunque sea «al ojo») y los pasos. Gemini la pasa en limpio y tú la revisas antes de guardarla.",
  empezar: "⏺ Empezar a grabar",
  subirAudio: "📎 Subir un audio",
  subirAudioLinea: "Nota de voz de WhatsApp, Notas de Voz, m4a, mp3…",
  whatsappTitulo: "¿Cómo saco una nota de voz de WhatsApp?",
  whatsappPasos: [
    "En WhatsApp, mantén apretada la nota de voz.",
    "Toca Reenviar y después Compartir (↑).",
    "Elige «Guardar en Archivos».",
    "Vuelve aquí, toca 📎 Subir un audio y búscala en Archivos.",
  ],
  privacidad:
    "🔒 Con el plan gratis de Gemini, Google puede guardar estos audios y personas de Google pueden escucharlos para mejorar sus productos. No digas datos personales (RUT, dirección, teléfonos).",
  permisoIphone: "El iPhone te va a pedir permiso para usar el micrófono. En la app de la pantalla de inicio lo pide cada vez que se abre: es normal.",
  sinNube:
    "Para dictar recetas, este equipo tiene que estar conectado a la familia: Familia → ☁️ Compartir entre equipos. Gemini escucha el audio desde la nube.",
  entendido: "Entendido",
  geminiNoConectado:
    "Gemini todavía no está conectado (falta la clave en Netlify). Puedes grabar igual: el audio queda guardado en la nube y se pasa a receta solo cuando esté la clave.",
  micDenegadoIphone:
    "No hay permiso para el micrófono. En el iPhone o iPad: Ajustes → Apps → Safari → Micrófono → Preguntar o Permitir. También puedes grabar con Notas de Voz y subirlo con 📎.",
  micDenegado:
    "No hay permiso para el micrófono. En Chrome o Silk (tablet Fire): toca el candado junto a la dirección → Permisos → Micrófono → Permitir; si no aparece, Ajustes del equipo → Apps → el navegador → Permisos → Micrófono. En Fully Kiosk: Settings → Web Content Settings → Enable Microphone Access. También puedes grabar una nota de voz en WhatsApp y subirla con 📎.",
  sinMicrofono: "No se encontró un micrófono en este equipo. Graba con Notas de Voz o WhatsApp y súbelo con 📎.",
  sinGrabadora: "Este navegador no puede grabar. Graba con Notas de Voz o WhatsApp y súbelo con 📎.",
  // Archivo
  archivoGrande: "El audio es muy grande (máximo 4 MB).",
  archivoLargo: "La nota dura más de 15 minutos. Graba una más corta.",
  // Grabando
  grabando: "🔴 Grabando",
  enPausa: "⏸ En pausa",
  maximo: "máximo 15:00",
  pausa: "⏸ Pausa",
  seguir: "▶️ Seguir",
  terminar: "⏹ Terminar",
  silencio: "No se escucha nada. ¿El micrófono está tapado o lejos?",
  quedanDos: "Quedan 2 minutos. Si falta, termina aquí y dicta el resto en otro audio.",
  maximoAlcanzado: "Se completó el máximo y la grabación se guardó.",
  interrumpida:
    "La grabación se pausó porque saliste de la app o entró una llamada. Toca ▶️ Seguir para continuar: lo grabado está a salvo.",
  confirmarTerminar: "¿Terminar la grabación? Lo grabado hasta ahora se guarda.",
  terminarYGuardar: "Terminar y guardar",
  seguirGrabando: "Seguir grabando",
  muyCorta: "La grabación quedó muy corta. Inténtalo de nuevo.",
  guardandoGrabacion: "💾 Guardando la grabación…",
  cortada: "El micrófono se cortó (se desconectó o lo tomó otra app) y la grabación se guardó hasta ahí. Si faltó algo, díctalo en otro audio.",
  // Avance
  guardadoEquipo: (segundos?: number) => `✅ Guardado en este equipo${segundos ? ` (${duracion(segundos)})` : ""}`,
  subiendo: "⬆️ Subiendo a la nube…",
  // El paso de la nube cuando no está subiendo (lib/dictados/textos.ts, vistaAvance).
  esperaInternet: "📶 Se sube cuando vuelva internet",
  esperaCupo: "⏸️ Espera lugar en la nube",
  noSubio: "⚠️ No se pudo subir",
  guardadoNube: "✅ Guardado en la nube",
  escribiendo: "🧑‍🍳 Gemini está escribiendo la receta… (suele tardar menos de un minuto)",
  lista: "✅ ¡Lista!",
  revisarReceta: "Revisar receta",
  pieAvance: "Puedes cerrar esta ventana: sigue sola y la encuentras en Recetas → 🎙️ Dictadas e importadas.",
  sinConexion: "Sin conexión: el audio está a salvo en este equipo y se sube solo cuando vuelva internet.",
  reintentarAhora: "Reintentar ahora",
  // Sin copia en el equipo (IndexedDB falló): el audio sólo está en esta ventana hasta que llegue a la nube.
  sinCopiaLocal: "Este equipo no pudo guardar una copia del audio: por ahora sólo está en esta ventana. No la cierres hasta que llegue a la nube, o guarda una copia en Archivos.",
  sinConexionSinCopia: "Sin conexión: el audio todavía no llega a la nube. Se sube cuando vuelva internet, mientras esta ventana siga abierta.",
  confirmarPerder: "Este audio no quedó guardado en ningún lado (ni en este equipo ni en la nube). Si cierras la ventana, se pierde.",
  cerrarYPerder: "Cerrar y perderlo",
  noCerrar: "No cerrar",
  guardarCopia: "📤 Guardar una copia en Archivos",
  rescate:
    "Gemini no alcanzó a ordenar esta receta: quedó sólo lo que se dijo, sin ingredientes ni pasos. Toca «Pedir otra versión» o complétala a mano.",
  errorTitulo: "😕 No se pudo pasar en limpio",
  loQueSeEscucho: "📝 Lo que se escuchó",
  noReceta: (motivo?: string) =>
    `🤔 Gemini no encontró una receta en este audio${motivo?.trim() ? `: «${motivo.trim()}»` : ""}. Puedes revisarla igual, pedir otra versión o descartarla.`,
  // Lista de dictados y botones
  revisar: "Revisar",
  revisarIgual: "Revisar igual",
  otraVersion: "Pedir otra versión",
  intentar: "Intentar de nuevo",
  subirAhora: "Subir ahora",
  descartar: "🗑 Descartar",
  cerrar: "Cerrar",
  confirmarDescartar: "¿Descartar este audio? Se borra el audio y lo que escribió Gemini. No se puede deshacer.",
  yaGuardadaOtro: "Esta receta ya la guardaron desde otro equipo: está en Recetas y no se borró nada.",
  yaCambio: "Esta receta dictada cambió en otro equipo (por ejemplo, pidieron otra versión). Aquí se ve cómo va ahora.",
  confirmarOtraVersion: "¿Pedir otra versión? Gemini vuelve a escuchar el audio; lo que corregiste aquí se reemplaza por la versión nueva.",
  siOtraVersion: "Sí, pedir otra versión",
  // La otra versión falló por el audio mismo (DA_LO_MISMO): pedirla de nuevo da lo mismo.
  confirmarOtraIgual: "Lo más seguro es que vuelva a pasar lo mismo, y se gasta la cuota gratis de Gemini. ¿Pedir otra versión igual?",
  confirmarOtraIgualCorregida:
    "Lo más seguro es que vuelva a pasar lo mismo, se gasta la cuota gratis de Gemini y lo que corregiste aquí se pierde. ¿Pedir otra versión igual?",
  siOtraIgual: "Sí, pedirla igual",
  // «Intentar de nuevo» con un error del audio mismo (formato, bloqueado): va a dar lo mismo.
  confirmarIntentarIgual: "Lo más seguro es que vuelva a pasar lo mismo, y se gasta la cuota gratis de Gemini. ¿Intentar igual?",
  siIntentarIgual: "Sí, intentar igual",
  siDescartar: "Sí, descartar",
  no: "No",
  // Revisar el borrador
  tituloRevisar: "Revisar receta dictada",
  seguisteDondeQuedaste: "Seguiste donde quedaste.",
  recuadroRevisar:
    "Gemini la escuchó y la pasó en limpio. Revisa sobre todo lo marcado con ≈: son cantidades calculadas a partir de lo que se dijo.",
  escucharAudio: "▶️ Escuchar el audio",
  verLoQueSeDijo: "📝 Ver lo que se dijo",
  dudasTitulo: "❓ Dudas de Gemini",
  dudasAyuda: "Respóndelas corrigiendo la receta y márcalas como resueltas. Las que queden se guardan con la receta.",
  resuelta: "✓ Resuelta",
  estimada: "≈ estimada",
  notaIngrediente: "Nota (picada, opcional…)",
  dijo: (como: string) => `Dijo: «${como}»`,
  // El campo para corregir cómo se dijo la cantidad (editor de la receta).
  dijoEtiqueta: "Dijo:",
  despues: "Después",
  guardarReceta: "Guardar receta",
  guardando: "Guardando…",
  // Detalle y edición de una receta dictada
  porConfirmar: "❓ Por confirmar",
  dictadaEl: (fecha: string) => `🎙️ Dictada el ${fecha}`,
  escucharComo: "▶️ Escuchar cómo la dictaron",
  dijoDetalle: (como: string) => `dijo «${como}»`,
  borrarAudio: "🗑 Borrar el audio (la receta queda)",
  borrarTambienAudio: "Borrar también el audio y lo que se dijo",
  // Escuchar
  audioBorrado: "El audio ya se borró; queda lo que se dijo.",
  noReproduce: "Este equipo no puede reproducir este audio.",
  sinRed: "No hay conexión con la nube.",
  confirmarBorrarAudio: "¿Borrar el audio? La receta queda como está; se borran el audio y lo que se dijo.",
  siBorrarAudio: "Sí, borrar el audio",
  // Escuchar y lo demás de las pantallas
  cargandoAudio: "⏳ Bajando el audio…",
  cargando: "Cargando…",
  textoNoEsta: "Lo que se dijo ya no está en la nube.",
  yaNoExiste: "Esta receta dictada ya no existe (la guardaron o la descartaron desde otro equipo).",
  sinDictados: "No hay recetas dictadas pendientes.",
  algoFallo: "Algo falló. Inténtalo de nuevo.",
  micOtro: "No se pudo usar el micrófono. Graba con Notas de Voz o WhatsApp y súbelo con 📎.",
  abriendoMicrofono: "Abriendo el micrófono…",
  archivoVacio: "El archivo está vacío o incompleto.",
  limites: "Cada audio puede durar hasta 15 minutos (4 MB), y puede haber hasta 20 recetas dictadas sin revisar.",
  // Respaldo
  respaldo: "Los audios de las recetas dictadas y lo que se dijo quedan en la nube; no van en el respaldo.",
};

/** «≈ 125 g»: la cantidad de un ingrediente estimado lleva «≈» delante. */
export const conAprox = (texto: string, estimado?: boolean) => (estimado && texto ? `≈ ${texto}` : texto);

// ---------- «📥 Importar receta» ----------

/** Textos de la ventana de importar (components/ImportarReceta.tsx). */
export const TEXTOS_IMPORTAR = {
  boton: "📥 Importar receta",
  botonCorto: "📥 Importar",
  titulo: "📥 Importar receta",
  inicio: "Trae una receta que ya está escrita: Gemini la lee, la pasa en limpio y tú la revisas antes de guardarla.",
  foto: "📷 Una foto o captura",
  fotoLinea: "La hoja del cuaderno, una captura de Instagram, la página de un libro…",
  tomarFoto: "📸 Sacar una foto",
  elegirFoto: "🖼 Elegir de las fotos",
  enlace: "🔗 Un enlace",
  enlaceLinea: "La dirección de una página de recetas.",
  enlacePista: "https://www.ejemplo.cl/receta",
  enlaceNota: "De YouTube, Instagram, TikTok y Facebook no se puede leer el enlace: sácale una captura o pega el texto.",
  texto: "📋 Un texto",
  textoLinea: "Copiada de WhatsApp, de un correo o de una página.",
  textoPista: "Pega aquí la receta: los ingredientes y la preparación.",
  importar: "Importar",
  volver: "← Volver",
  preparando: "Preparando la foto…",
  subiendo: "⬆️ Subiendo a la nube…",
  leyendoPagina: "🔗 Leyendo la página…",
  fotoNoSirve: "No se pudo abrir esa foto en este equipo. Prueba con una captura de pantalla.",
  fotoGrande: "La foto quedó muy pesada. Prueba con una captura de pantalla o recórtala.",
  textoCorto: "El texto es muy corto para ser una receta.",
  textoLargo: "El texto es muy largo: pega sólo la receta.",
  sinConexion: "Sin conexión: no se pudo subir. Revisa el wifi e inténtalo de nuevo.",
  sinNube: "Para importar recetas, este equipo tiene que estar conectado a la familia: Familia → ☁️ Compartir entre equipos. Gemini lee la receta desde la nube.",
  geminiNoConectado:
    "Gemini todavía no está conectado (falta la clave en Netlify). Puedes importar igual: queda guardada en la nube y se pasa a receta sola cuando esté la clave.",
  privacidad:
    "🔒 Con el plan gratis de Gemini, Google puede guardar lo que se le manda y personas de Google pueden verlo para mejorar sus productos. No subas fotos ni textos con datos personales.",
  limites: "Una receta por foto, texto o enlace. Puede haber hasta 20 recetas sin revisar.",
};

/** Emoji de la fila de un dictado sin borrador todavía. */
export const emojiFuente = (d: { fuente?: Fuente; enlace?: string }) => (d.fuente === "foto" ? "📷" : d.fuente === "texto" ? (d.enlace ? "🔗" : "📋") : "🎙️");

/** Lo que cambia en las pantallas compartidas con los dictados cuando la receta es importada. */
const DE_IMPORTADA = {
  foto: {
    tituloRevisar: "Revisar receta importada",
    recuadroRevisar: "Gemini leyó la foto y la pasó en limpio. Revisa sobre todo lo marcado con ≈ y las dudas: en una foto, un número se puede leer mal.",
    escucharAudio: "📷 Ver la foto",
    verLoQueSeDijo: "📝 Ver lo que se leyó",
    loQueSeEscucho: "📝 Lo que se leyó",
    dijo: (como: string) => `Decía: «${como}»`,
    dijoEtiqueta: "Decía:",
    dijoDetalle: (como: string) => `decía «${como}»`,
    dictadaEl: (fecha: string) => `📷 Importada de una foto el ${fecha}`,
    escucharComo: "📷 Ver la foto original",
    borrarAudio: "🗑 Borrar la foto original (la receta queda)",
    borrarTambienAudio: "Borrar también la foto original y lo que se leyó",
    confirmarBorrarAudio: "¿Borrar la foto original? La receta queda como está; se borran la foto y lo que se leyó.",
    siBorrarAudio: "Sí, borrar la foto",
    audioBorrado: "La foto ya se borró; queda lo que se leyó.",
    noReproduce: "Este equipo no puede mostrar esta foto.",
    cargandoAudio: "⏳ Bajando la foto…",
    textoNoEsta: "Lo que se leyó ya no está en la nube.",
    confirmarDescartar: "¿Descartar esta foto? Se borra la foto y lo que escribió Gemini. No se puede deshacer.",
    confirmarOtraVersion: "¿Pedir otra versión? Gemini vuelve a leer la foto; lo que corregiste aquí se reemplaza por la versión nueva.",
    rescate: "Gemini no alcanzó a ordenar esta receta: quedó sólo lo que se leyó, sin ingredientes ni pasos. Toca «Pedir otra versión» o complétala a mano.",
    noReceta: (motivo?: string) =>
      `🤔 Gemini no encontró una receta en esta foto${motivo?.trim() ? `: «${motivo.trim()}»` : ""}. Puedes revisarla igual, pedir otra versión o descartarla.`,
    yaNoExiste: "Esta receta importada ya no existe (la guardaron o la descartaron desde otro equipo).",
    yaCambio: "Esta receta importada cambió en otro equipo (por ejemplo, pidieron otra versión). Aquí se ve cómo va ahora.",
  },
  texto: {
    tituloRevisar: "Revisar receta importada",
    recuadroRevisar: "Gemini leyó el texto y lo pasó en limpio. Revisa sobre todo lo marcado con ≈ y las dudas.",
    escucharAudio: "📄 Ver el texto original",
    verLoQueSeDijo: "📄 Ver el texto original",
    loQueSeEscucho: "📄 El texto original",
    dijo: (como: string) => `Decía: «${como}»`,
    dijoEtiqueta: "Decía:",
    dijoDetalle: (como: string) => `decía «${como}»`,
    dictadaEl: (fecha: string) => `📥 Importada el ${fecha}`,
    escucharComo: "📄 Ver el texto original",
    borrarAudio: "🗑 Borrar el texto original (la receta queda)",
    borrarTambienAudio: "Borrar también el texto original",
    confirmarBorrarAudio: "¿Borrar el texto original? La receta queda como está; se borra el texto de donde salió.",
    siBorrarAudio: "Sí, borrar el texto",
    audioBorrado: "El texto original ya se borró.",
    noReproduce: "Este equipo no puede mostrar este texto.",
    cargandoAudio: "⏳ Bajando el texto…",
    textoNoEsta: "El texto original ya no está en la nube.",
    confirmarDescartar: "¿Descartar este texto? Se borra el texto y lo que escribió Gemini. No se puede deshacer.",
    confirmarOtraVersion: "¿Pedir otra versión? Gemini vuelve a leer el texto; lo que corregiste aquí se reemplaza por la versión nueva.",
    rescate: "Gemini no alcanzó a ordenar esta receta: quedó sólo el texto original, sin ingredientes ni pasos. Toca «Pedir otra versión» o complétala a mano.",
    noReceta: (motivo?: string) =>
      `🤔 Gemini no encontró una receta en este texto${motivo?.trim() ? `: «${motivo.trim()}»` : ""}. Puedes revisarla igual, pedir otra versión o descartarla.`,
    yaNoExiste: "Esta receta importada ya no existe (la guardaron o la descartaron desde otro equipo).",
    yaCambio: "Esta receta importada cambió en otro equipo (por ejemplo, pidieron otra versión). Aquí se ve cómo va ahora.",
  },
} satisfies Record<Fuente, Partial<typeof TEXTOS>>;

/** TEXTOS para una receta dictada (sin `fuente`) o importada: mismas claves, con las palabras que tocan. */
export function textosDe(fuente?: Fuente): typeof TEXTOS {
  return fuente ? { ...TEXTOS, ...DE_IMPORTADA[fuente] } : TEXTOS;
}

/** «Ver en ejemplo.cl ↗»: el enlace a la página de donde salió la receta. */
export const verPagina = (enlace: string) => `🔗 Ver en ${sitioDe(enlace) || "la página original"} ↗`;
