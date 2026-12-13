// "🎙️ Dictar receta": tipos y topes que comparten el servidor (servidor/dictados.ts) y la app (lib/dictados/*).
// Sin dependencias de ejecución: el servidor lo importa con ruta relativa y la app con "@/lib/dictados/tipos".

import type { Receta } from "../datos/tipos";
import type { PalabraSugerida } from "../glosario";

// ---------- Topes ----------

/** Bytes por audio. Netlify acepta ≈ 4,5 MB binarios por pedido (6 MB en base64). */
export const MAX_AUDIO = 4_000_000;
/**
 * 15 minutos. El servidor saca la duración de los bytes del audio cuando puede (servidor/gemini.ts,
 * duracionAudio); si no, usa la que mandó el equipo (`?segundos=`); y si tampoco, aplica MAX_AUDIO_SIN_DURACION.
 */
export const MAX_SEGUNDOS = 900;
/** Sin ninguna duración conocida: 15 minutos a 16 kbps (una nota de voz bien comprimida), ≈ 1,8 MB. */
export const MAX_AUDIO_SIN_DURACION = MAX_SEGUNDOS * 2_000;
/**
 * «📥 Importar receta»: una receta que ya está escrita entra por el mismo camino que un dictado (misma cola,
 * mismos reintentos, misma revisión), pero en vez de un audio lleva una foto (captura de Instagram, hoja del
 * cuaderno) o un texto (pegado, o sacado de la página de un enlace). Sin `fuente`: un audio.
 */
export type Fuente = "foto" | "texto";
/** Cómo sube el equipo lo que importa (`?fuente=` del PUT). "enlace": el cuerpo es la dirección y el servidor lee la página. */
export type FuenteSubida = Fuente | "enlace";
/** Caracteres de un texto importado (pegado o leído de una página). */
export const MAX_TEXTO = 20_000;
/** Menos que esto no alcanza a ser una receta. */
export const MIN_TEXTO = 30;
/** Largo de la dirección de un enlace. */
export const MAX_ENLACE = 2_000;
/** Lado más largo, en píxeles, de la foto que sube el equipo (se reduce antes de subir). */
export const FOTO_LADO_MAX = 2_000;

/** Dictados sin guardar ni descartar por familia. */
export const MAX_PENDIENTES = 20;
/** Lo genera el equipo (subida idempotente): 24 caracteres del alfabeto de idAzar() de servidor/comun.ts. */
export const ID_DICTADO = /^[a-km-z2-9]{24}$/;
export const ALFABETO_ID = "abcdefghijkmnopqrstuvwxyz23456789";

// Grabadora del panel (lib/dictados/grabadora.ts).
export const GRABACION_MAX_SEG = 900;
export const GRABACION_AVISO_SEG = 780;
export const GRABACION_MAX_BYTES = 3_900_000;
/** Menos que esto es un toque sin querer: «La grabación quedó muy corta». */
export const GRABACION_MIN_SEG = 3;
/** Sin sonido durante esto: «No se escucha nada…». */
export const GRABACION_SILENCIO_SEG = 10;

// ---------- Estados y errores ----------

/**
 * subido: el audio está en la nube y espera a Gemini · procesando: la función en segundo plano lo tiene ·
 * listo: hay borrador para revisar (o "no parece receta") · error: ver `error.codigo`; el audio sigue guardado.
 */
export type EstadoDictado = "subido" | "procesando" | "listo" | "error";

export type CodigoError =
  | "sin_clave" // falta GEMINI_API_KEY en Netlify
  | "solo_ai_gateway" // sólo está la clave que inyecta Netlify AI Gateway (cobra créditos): no se usa sin permiso
  | "clave_invalida"
  | "verificacion" // Google pide verificar la cuenta (FREE_TIER_VERIFICATION_REQUIRED)
  | "region" // plan gratis no disponible en el país o la cuenta
  | "sin_saldo" // prepago agotado (402)
  | "permiso" // otro 403
  | "cuota_dia" // se acabó la cuota diaria de todos los modelos: se reintenta después de `proximo`
  | "ocupado" // Google saturado (503 «high demand», otro 5xx, 429 por minuto, red o demora) en todos los modelos: se reintenta cerca de `proximo`
  | "se_corto" // la corrida no terminó dentro de su plazo
  | "formato" // Gemini no pudo leer el audio
  | "bloqueado" // filtros de seguridad de Gemini
  | "incompleta" // respuesta cortada o dañada sin nada que rescatar
  | "audio_perdido" // el audio (o la foto o el texto importado) ya no está en Blobs (lo descartaron)
  | "interno"; // error del panel (pedido mal armado, modelos mal escritos…)

/** Los que se arreglan solos o reintentando (la app vuelve a pedir `procesar`); el resto necesita a la familia. */
export const ERRORES_REINTENTABLES: readonly CodigoError[] = ["sin_clave", "solo_ai_gateway", "cuota_dia", "ocupado", "se_corto", "incompleta", "interno"];
export const esReintentable = (c: CodigoError) => ERRORES_REINTENTABLES.includes(c);

/** Lo que dicen /api/salud y GET /api/dictados de la clave de Gemini (nunca su valor). */
export type EstadoGemini = "ok" | "sin_clave" | "solo_ai_gateway";

export interface ErrorDictado {
  codigo: CodigoError;
  reintentable: boolean;
  /** epoch ms: no antes de esto (cuota_dia: medianoche del Pacífico + 5 min; ocupado: esperaOcupadoMs). */
  proximo?: number;
}

/**
 * «ocupado»: en cuántos minutos queda `proximo` (cuándo la app vuelve a pedir la receta sola) según la corrida
 * que terminó así (`intentos` del dictado, desde 1). La primera vuelve pronto, porque los picos de demanda de
 * Google suelen pasar en minutos; las siguientes, cada vez más espaciadas, para no insistir en vano. Con las
 * 8 corridas de MAX_INTENTOS_SOLOS.ocupado (lib/dictados/reglas.ts) cubre unas 2 horas y media.
 */
export const ESPERAS_OCUPADO_MIN = [3, 10, 20, 30] as const;
export const esperaOcupadoMs = (corrida: number): number =>
  ESPERAS_OCUPADO_MIN[Math.min(Math.max(1, Math.floor(corrida) || 1), ESPERAS_OCUPADO_MIN.length) - 1] * 60_000;

/** Un dictado como lo ven los equipos de la familia. */
export interface DictadoPublico {
  id: string;
  estado: EstadoDictado;
  creado: string; // ISO
  actualizado: string; // ISO
  equipoId: string; // equipo que lo subió
  mime: string; // lo que se detectó en los bytes (lo que va a Gemini)
  bytes: number;
  segundos?: number;
  archivo?: string; // nombre del archivo, si se subió uno
  origen: "grabacion" | "archivo";
  /** Receta importada (no dictada): qué se guardó en vez del audio. Sin valor: un audio. */
  fuente?: Fuente;
  /** Importada desde un enlace: la dirección de la página (el texto guardado es lo que se leyó de ella). */
  enlace?: string;
  intentos: number; // corridas de Gemini
  modelo?: string;
  ms?: number; // lo que tardó Gemini
  nombre?: string; // del borrador
  emoji?: string;
  esReceta?: boolean; // false: "no parece receta"
  motivo?: string; // por qué no parece receta
  /**
   * true: el borrador es el del rescate (Gemini cortó la respuesta y sólo se salvó lo que se dijo: sin
   * ingredientes ni pasos). La app ofrece «Pedir otra versión» (POST procesar {otraVez: true}).
   */
  rescate?: boolean;
  /**
   * En "listo": el último «Pedir otra versión» falló con este error y quedó el borrador anterior. En
   * "error": por qué no hay borrador.
   */
  error?: ErrorDictado;
  // Sólo en GET /api/dictados/:id:
  borrador?: Receta; // id "rec_<id>", con comoLoDijo/estimado/nota/dudas/dictado
  avisos?: string[]; // para la familia ("No venían las porciones: quedó en 4.")
  revisar?: Record<string, string>; // id del ingrediente → por qué revisarlo
  transcripcion?: string;
  /** 📖 «Palabras para explicar» que propuso Gemini (sugerencias: nunca se guardan solas). Sin valor en los dictados de antes. */
  palabras?: PalabraSugerida[];
}

// ---------- Respuestas de la API ----------

/**
 * Por qué PUT /api/dictados/:id respondió 409 (va en `motivo`, junto al `error` para mostrar), para que el
 * equipo sepa qué hacer con su copia del audio: "ya_guardada" → la nube ya lo tiene y la receta está en
 * Recetas (la copia sobra); "lleno" → hay MAX_PENDIENTES sin revisar (se reintenta cuando haya cupo);
 * "otro_audio" → ese id ya es de otro audio (no se reintenta).
 */
export type MotivoRechazo = "ya_guardada" | "lleno" | "otro_audio";

/**
 * DELETE /api/dictados/:id[?borrador=1] → 200. Con ?borrador=1 (descartar un BORRADOR) no se borra nada si
 * la receta ya se guardó (desde otro equipo): responde `guardada: true`. Sin el parámetro (quitar el audio
 * de una receta guardada, o borrar la receta) borra el registro, el audio y lo que se dijo.
 */
export interface RespuestaDescartar {
  ok: true;
  guardada?: true;
}

/**
 * POST /api/dictados/:id/guardado → 409 con este `codigo` si la colección «recetas» de la familia todavía
 * no tiene la receta (el PUT de la colección no ha llegado): el equipo reintenta más tarde, sin mostrar error.
 */
export const RECETA_NO_GUARDADA = "RECETA_NO_GUARDADA";

/** GET /api/dictados */
export interface ListaDictados {
  dictados: DictadoPublico[]; // del más nuevo al más viejo, sin borrador, avisos, revisar ni transcripción
  gemini: EstadoGemini;
}

/** GET /api/dictados/:id/texto */
export interface TextoDictado {
  transcripcion: string;
  modelo?: string;
  fecha: string; // ISO: cuándo se subió el audio
  segundos?: number;
  recetaId?: string;
}

/** POST /api/dictados/probar */
export type RespuestaProbar = { gemini: "ok"; modelo: string } | { gemini: Exclude<CodigoError, "se_corto" | "audio_perdido"> };

/** GET /api/salud */
export interface Salud {
  blobs: boolean;
  gemini: EstadoGemini;
}
