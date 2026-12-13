// Simulador de la API de Gemini (generativelanguage.googleapis.com) para probar sin clave real ni red.
// Escucha en 127.0.0.1. Rutas:
//   POST /v1beta/models/{m}:generateContent   valida el pedido como la API y responde según el guion
//   GET  /v1beta/models/{m}                   "probar la clave" (no gasta generación)
//
// Validaciones (lo que la API rechaza da el error real; lo que la API tolera pero el panel no debería
// mandar queda anotado en `faltas`):
//   sin x-goog-api-key → 403 PERMISSION_DENIED "unregistered callers"; clave mala → 400 API_KEY_INVALID
//   (cuerpos copiados de SP/gemini-api/prueba-host.txt); ?key= en la URL → falta; cuerpo > 20 MB → 400;
//   inlineData.mimeType fuera de los 13 documentados (+ mimesExtra) → 400 "Unsupported MIME type: x";
//   base64 inválido → 400 (y se anota el SHA-256 del audio decodificado); un thinkingLevel que el modelo
//   no acepta (NIVELES: "minimal" en gemini-3.8-flash) → 400; thinkingBudget junto con thinkingLevel → 400; temperature/topP/topK → falta
//   ("silently ignored"); último part del turno que no sea texto no vacío → 400; salida estructurada:
//   responseFormat.text {mimeType "APPLICATION_JSON", schema} o responseMimeType "application/json" +
//   responseJsonSchema (con `sinResponseFormat`, responseFormat da el 400 'Unknown name "responseFormat"');
//   esquema ≠ ESQUEMA_JSON o systemInstruction ≠ INSTRUCCION_SISTEMA → falta.
//   «📥 Importar receta»: con systemInstruction = INSTRUCCION_IMPORTAR el pedido trae una imagen en línea
//   (image/jpeg, image/png o image/webp; un audio → falta) o ningún inlineData (un texto: tiene que venir
//   entre <texto>…</texto>); `importar` dice cuál y `texto` trae lo que venía. Con la instrucción de los
//   audios, una imagen → falta.
//   📖 Palabras de la familia: si vienen, en el primer part (entre <palabras_de_la_familia> y su cierre, cada línea
//   JSON con «palabra» y sin < ni > sueltos; si no, falta) y `palabras` trae las líneas.
//   «📋 Varias recetas»: con systemInstruction = INSTRUCCION_VARIAS y el esquema ESQUEMA_VARIAS_JSON, sin
//   inlineData; el pedido viene como JSON entre <pedido>…</pedido> (`varias` lo trae). "ok" contesta cada receta
//   según lo pedido: «proponer» → ingredientes de RECETARIO_SIMULADO (o genéricos; «conocido»: false si el
//   nombre no dice qué plato es), «leer» → un ingrediente por línea, «cantidades» → 1 unidad de cada uno.
//
// Guion: cola de acciones por modelo ("*" = cualquiera); cada generateContent toma la primera que calce.
// Sin guion responde "ok". Acciones:
//   "ok" | {respuesta: obj}   CASOS[0].esperado (o la respuesta dada), con usageMetadata AUDIO = 32 × segundos
//   "no_receta"               CASOS 07 (es_receta false)
//   "429min" "429dia"         QuotaFailure PerMinute (retryDelay "1s") / PerDay (retryDelay "40s")
//   "503" "500" "504"         "high demand" / INTERNAL / DEADLINE_EXCEEDED
//   "clave" "verificacion" "region" "402" "404" "rechaza_mime"
//   "400"                     400 INVALID_ARGUMENT genérico (p. ej. un modelo que no acepta algún campo)
//   "400_eco"                 lo mismo, pero el mensaje repite la clave (para probar que el registro la sanea)
//   "max_tokens"              finishReason MAX_TOKENS con el JSON cortado (empieza por la transcripción)
//   "safety" "bloqueo_prompt" finishReason SAFETY sin texto / promptFeedback.blockReason PROHIBITED_CONTENT
//   "json_malo"               JSON roto que trae la transcripción · "texto_basura": texto sin JSON
//   "con_thought"             una parte thought:true antes del JSON
//   {lento: ms, luego?}       demora la respuesta (respeta que el cliente corte)
//
// Uso en pruebas:
//   const g = await simuladorGemini({ clave: "clave-de-prueba" });  g.url, g.pedidos, g.faltas, g.guion("*", ["503"]), g.cerrar()
// Por línea de comandos (prueba en el navegador, desde calendario/):
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/recetas/mock-gemini.mts --puerto 8787 --clave clave-de-prueba
//   POST /__guion  [{"modelo":"*","accion":"503"}, …]   ·   GET /__pedidos   ·   POST /__reiniciar
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import { ESQUEMA_JSON, ESQUEMA_VARIAS_JSON } from "../../servidor/receta-ia/esquema.ts";
import { INSTRUCCION_IMPORTAR, INSTRUCCION_SISTEMA, INSTRUCCION_VARIAS } from "../../servidor/receta-ia/instruccion.ts";
import { CASOS } from "./casos.ts";

export type Accion =
  | "ok"
  | "no_receta"
  | "429min"
  | "429dia"
  | "503"
  | "500"
  | "504"
  | "clave"
  | "verificacion"
  | "region"
  | "402"
  | "404"
  | "400"
  | "400_eco"
  | "max_tokens"
  | "safety"
  | "bloqueo_prompt"
  | "json_malo"
  | "texto_basura"
  | "con_thought"
  | "rechaza_mime"
  | { respuesta: unknown }
  | { lento: number; luego?: Accion };

export interface Pedido {
  metodo: string;
  ruta: string;
  modelo?: string;
  claveOk: boolean;
  claveEnUrl: boolean;
  bytes: number;
  status?: number;
  mime?: string;
  sha256Audio?: string;
  bytesAudio?: number;
  maxTokens?: number;
  thinkingLevel?: string;
  forma?: "responseFormat" | "responseJsonSchema" | null;
  esquemaExacto?: boolean;
  instruccionExacta?: boolean;
  temperature?: unknown;
  ultimoTextoNoVacio?: boolean;
  contexto?: string; // texto del primer part (<contexto>…)
  /** Pedido de «Importar receta» (instrucción de importar): qué traía. */
  importar?: "foto" | "texto";
  /** El texto importado (lo que venía entre <texto> y </texto>). */
  texto?: string;
  /** 📖 Las líneas de <palabras_de_la_familia> (JSON, una por palabra), si venían. */
  palabras?: string[];
  /** «Varias recetas»: el pedido (lo que venía entre <pedido> y </pedido>). */
  varias?: PedidoVariasSimulado[];
  accion?: string;
}

export interface OpcionesSimulador {
  clave: string;
  /** MIME que se aceptan además de los 13 documentados (p. ej. "audio/mp4"). */
  mimesExtra?: string[];
  /** Imita una API que todavía no conoce generationConfig.responseFormat. */
  sinResponseFormat?: boolean;
  /** Respuesta de "ok" (por omisión, CASOS[0].esperado). */
  respuesta?: unknown;
  puerto?: number;
}

export const MIMES_DOCUMENTADOS = [
  "audio/wav",
  "audio/mp3",
  "audio/aiff",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
  "audio/mpeg",
  "audio/m4a",
  "audio/l16",
  "audio/opus",
  "audio/alaw",
  "audio/mulaw",
  "audio/webm",
];
/**
 * Los modelos que "existen" (los 4 por omisión de servidor/gemini.ts; cualquier otro da 404) con los
 * thinkingLevel que aceptan según la tabla de aistudio.google.com/docs/thinking (leída el 9 nov 2026): "minimal"
 * da error en 3.8 Flash; 3.6 Flash y 3.5/3.1 Flash-Lite aceptan los cuatro.
 */
const NIVELES: Record<string, string[]> = {
  "gemini-3.8-flash": ["low", "medium", "high"],
  "gemini-3.6-flash": ["minimal", "low", "medium", "high"],
  "gemini-3.5-flash-lite": ["minimal", "low", "medium", "high"],
  "gemini-3.1-flash-lite": ["minimal", "low", "medium", "high"],
};
const MODELOS = new Set(Object.keys(NIVELES));
const NO_RECETA = CASOS.find((c) => c.id.startsWith("07"))!.esperado;

const errorGoogle = (code: number, status: string, message: string, details?: unknown[]) => ({
  error: { code, message, status, ...(details ? { details } : {}) },
});
const CUERPO_CLAVE_MALA = errorGoogle(400, "INVALID_ARGUMENT", "API key not valid. Please pass a valid API key.", [
  { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "API_KEY_INVALID", domain: "googleapis.com", metadata: { service: "generativelanguage.googleapis.com" } },
  { "@type": "type.googleapis.com/google.rpc.LocalizedMessage", locale: "en-US", message: "API key not valid. Please pass a valid API key." },
]);
const CUERPO_SIN_CLAVE = errorGoogle(
  403,
  "PERMISSION_DENIED",
  "Method doesn't allow unregistered callers (callers without established identity). Please use API Key or other form of API consumer identity to call this API.",
);
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;

// ---------- «📋 Varias recetas» ----------

export interface PedidoVariasSimulado {
  clave: string;
  nombre: string;
  porciones: number;
  pedido: ("proponer" | "leer" | "cantidades")[];
  lineas?: string[];
  sin_cantidad?: string[];
}
type IngSim = [string, number | null, string, string];
/** Lo que «propone» el simulador para algunos platos (por porción: se multiplica por las porciones). */
export const RECETARIO_SIMULADO: Record<string, { emoji: string; ingredientes: IngSim[] }> = {
  charquican: {
    emoji: "🥔",
    ingredientes: [
      ["Papa", 1.5, "unidad", "Verduras y frutas"],
      ["Zapallo", 100, "g", "Verduras y frutas"],
      ["Carne molida", 100, "g", "Carnes y pescados"],
      ["Cebolla", 0.25, "unidad", "Verduras y frutas"],
      ["Choclo", 0.25, "unidad", "Verduras y frutas"],
      ["Ají de color", 0.25, "cdta", "Condimentos y especias"],
      ["Sal", null, "al gusto", "Condimentos y especias"],
    ],
  },
  lentejas: {
    emoji: "🫘",
    ingredientes: [
      ["Lentejas", 80, "g", "Despensa"],
      ["Arroz", 15, "g", "Despensa"],
      ["Zanahoria", 0.25, "unidad", "Verduras y frutas"],
      ["Cebolla", 0.25, "unidad", "Verduras y frutas"],
      ["Longaniza", 0.25, "unidad", "Carnes y pescados"],
      ["Sal", null, "al gusto", "Condimentos y especias"],
    ],
  },
};
const GENERICO: IngSim[] = [
  ["Cebolla", 0.25, "unidad", "Verduras y frutas"],
  ["Papa", 1, "unidad", "Verduras y frutas"],
  ["Aceite", 0.5, "cda", "Despensa"],
  ["Sal", null, "al gusto", "Condimentos y especias"],
];
const sinTildesSim = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const DESCONOCIDO = /\b(tia|receta \d+|cosa|ignora|xyz)\b/;

/** La respuesta «ok» del simulador a un pedido de «Varias recetas». */
export function respuestaVariasSimulada(pedido: PedidoVariasSimulado[]) {
  return {
    recetas: pedido.map((r) => {
      const ingredientes: Record<string, unknown>[] = [];
      const n = sinTildesSim(r.nombre);
      if (r.pedido.includes("proponer")) {
        if (DESCONOCIDO.test(n)) return { clave: r.clave, conocido: false, emoji: null, ingredientes: [] };
        const base = Object.entries(RECETARIO_SIMULADO).find(([k]) => n.includes(k))?.[1];
        for (const [nombre, cant, unidad, categoria] of base?.ingredientes ?? GENERICO)
          ingredientes.push({
            nombre,
            como_lo_dijo: null,
            cantidad: cant == null ? null : Math.round(cant * r.porciones * 100) / 100,
            unidad,
            estimado: cant != null,
            categoria,
            nota: null,
            sugerido: true,
          });
        return { clave: r.clave, conocido: true, emoji: base?.emoji ?? "🍲", ingredientes };
      }
      for (const l of r.lineas ?? []) {
        const nombre = l.replace(/^(un|una|unos|unas|el|la|lo que haya de)\s+/i, "").split(/[,.]/)[0].trim().slice(0, 40);
        if (nombre) ingredientes.push({ nombre: nombre.charAt(0).toUpperCase() + nombre.slice(1), como_lo_dijo: l.slice(0, 40), cantidad: 1, unidad: "unidad", estimado: true, categoria: "Otros", nota: null, sugerido: false });
      }
      for (const nombre of r.sin_cantidad ?? [])
        ingredientes.push({ nombre, como_lo_dijo: null, cantidad: 1, unidad: "unidad", estimado: true, categoria: "Otros", nota: null, sugerido: false });
      return { clave: r.clave, conocido: true, emoji: null, ingredientes };
    }),
  };
}

export async function simuladorGemini(op: OpcionesSimulador) {
  const pedidos: Pedido[] = [];
  const faltas: string[] = [];
  const cola: { modelo: string; accion: Accion }[] = [];
  const mimes = new Set([...MIMES_DOCUMENTADOS, ...(op.mimesExtra ?? [])]);
  let respuesta = op.respuesta ?? CASOS[0].esperado;
  let puerto = 0;

  const leer = (req: IncomingMessage) =>
    new Promise<Buffer>((ok, mal) => {
      const trozos: Buffer[] = [];
      req.on("data", (t: Buffer) => trozos.push(t));
      req.on("end", () => ok(Buffer.concat(trozos)));
      req.on("error", mal);
    });
  const enviar = (res: ServerResponse, p: Pedido | null, status: number, cuerpo: unknown) => {
    if (p) p.status = status;
    if (res.destroyed) return;
    res.writeHead(status, { "content-type": "application/json; charset=UTF-8" });
    res.end(JSON.stringify(cuerpo));
  };

  async function atender(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${puerto}`);
    const cuerpo = await leer(req);

    // --- Control (sólo por línea de comandos) ---
    if (url.pathname === "/__guion" && req.method === "POST") {
      const lista = JSON.parse(cuerpo.toString("utf8") || "[]") as { modelo?: string; accion: Accion }[];
      for (const g of lista) cola.push({ modelo: g.modelo ?? "*", accion: g.accion });
      return enviar(res, null, 200, { ok: true, cola: cola.length });
    }
    if (url.pathname === "/__pedidos") return enviar(res, null, 200, { pedidos, faltas, cola });
    if (url.pathname === "/__reiniciar" && req.method === "POST") {
      pedidos.length = 0;
      faltas.length = 0;
      cola.length = 0;
      return enviar(res, null, 200, { ok: true });
    }

    const clave = req.headers["x-goog-api-key"];
    const p: Pedido = {
      metodo: req.method ?? "",
      ruta: url.pathname,
      claveOk: clave === op.clave,
      claveEnUrl: url.searchParams.has("key") || url.search.includes(op.clave),
      bytes: cuerpo.length,
    };
    pedidos.push(p);
    if (p.claveEnUrl) faltas.push("la clave viajó en la URL (?key=)");
    if (!clave) return enviar(res, p, 403, CUERPO_SIN_CLAVE);
    if (!p.claveOk) return enviar(res, p, 400, CUERPO_CLAVE_MALA);

    const mm = /^\/v1beta\/models\/([^/:]+)(:generateContent)?$/.exec(url.pathname);
    if (!mm) return enviar(res, p, 404, errorGoogle(404, "NOT_FOUND", `Not found: ${url.pathname}`));
    const modelo = decodeURIComponent(mm[1]);
    p.modelo = modelo;
    if (!mm[2]) {
      if (req.method !== "GET") return enviar(res, p, 405, errorGoogle(405, "METHOD_NOT_ALLOWED", "Method not allowed"));
      return MODELOS.has(modelo)
        ? enviar(res, p, 200, { name: `models/${modelo}`, baseModelId: modelo, version: "001", inputTokenLimit: 1048576, outputTokenLimit: 65536 })
        : enviar(res, p, 404, errorGoogle(404, "NOT_FOUND", `models/${modelo} is not found for API version v1beta, or is not supported for generateContent.`));
    }
    if (req.method !== "POST") return enviar(res, p, 405, errorGoogle(405, "METHOD_NOT_ALLOWED", "Method not allowed"));
    if (cuerpo.length > 20 * 1024 * 1024) return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", "Request payload size exceeds the limit: 20971520 bytes."));
    let j: Record<string, any>;
    try {
      j = JSON.parse(cuerpo.toString("utf8"));
    } catch {
      return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", "Invalid JSON payload received."));
    }
    if (!MODELOS.has(modelo))
      return enviar(res, p, 404, errorGoogle(404, "NOT_FOUND", `models/${modelo} is not found for API version v1beta, or is not supported for generateContent.`));

    const gc = j.generationConfig ?? {};
    const turno = Array.isArray(j.contents) ? j.contents.at(-1) : undefined;
    const parts: any[] = Array.isArray(turno?.parts) ? turno.parts : [];
    const audio = parts.find((x) => x?.inlineData)?.inlineData;
    p.maxTokens = gc.maxOutputTokens;
    p.thinkingLevel = gc.thinkingConfig?.thinkingLevel;
    p.temperature = gc.temperature;
    p.contexto = typeof parts[0]?.text === "string" ? parts[0].text : undefined;
    p.ultimoTextoNoVacio = typeof parts.at(-1)?.text === "string" && parts.at(-1).text.trim().length > 0;
    {
      // 📖 Las palabras de la familia: una sección en el primer part (después del contexto), con < y > escapados.
      const textos = parts.map((x) => (typeof x?.text === "string" ? x.text : "")).join("\n");
      const veces = textos.split("<palabras_de_la_familia>").length - 1;
      const m = /<palabras_de_la_familia>\n([\s\S]*?)\n<\/palabras_de_la_familia>/.exec(String(parts[0]?.text ?? ""));
      if (veces > 1) faltas.push("las palabras de la familia vienen más de una vez");
      if (veces && !m) faltas.push("las palabras de la familia no vienen en el primer part, entre <palabras_de_la_familia> y </palabras_de_la_familia>");
      if (m) {
        p.palabras = m[1].split("\n").slice(1); // la primera línea es la explicación
        if (/[<>]/.test(m[1])) faltas.push("las palabras de la familia traen < o > sin escapar");
        if (p.palabras.some((l) => { try { return typeof JSON.parse(l)?.palabra !== "string"; } catch { return true; } })) faltas.push("una línea de las palabras de la familia no es JSON con «palabra»");
      }
    }
    const instruccion = j.systemInstruction?.parts?.[0]?.text;
    const esImportar = instruccion === INSTRUCCION_IMPORTAR;
    const esVarias = instruccion === INSTRUCCION_VARIAS;
    const esquemaEsperado = esVarias ? ESQUEMA_VARIAS_JSON : ESQUEMA_JSON;
    p.instruccionExacta = instruccion === INSTRUCCION_SISTEMA || esImportar || esVarias;
    if (!p.instruccionExacta) faltas.push("la instrucción de sistema no es INSTRUCCION_SISTEMA, INSTRUCCION_IMPORTAR ni INSTRUCCION_VARIAS");
    if ("temperature" in gc || "topP" in gc || "topK" in gc) faltas.push("mandó temperature/topP/topK (se ignoran desde 3.6)");
    if (turno?.role !== "user") faltas.push("el turno no es de role user");

    if (gc.responseFormat !== undefined) {
      if (op.sinResponseFormat)
        return enviar(
          res,
          p,
          400,
          errorGoogle(400, "INVALID_ARGUMENT", `Invalid JSON payload received. Unknown name "responseFormat" at 'generation_config': Cannot find field.`, [
            { "@type": "type.googleapis.com/google.rpc.BadRequest", fieldViolations: [{ field: "generation_config", description: `Invalid JSON payload received. Unknown name "responseFormat" at 'generation_config': Cannot find field.` }] },
          ]),
        );
      const t = gc.responseFormat?.text;
      p.forma = t?.mimeType === "APPLICATION_JSON" && t?.schema ? "responseFormat" : null;
      p.esquemaExacto = isDeepStrictEqual(t?.schema, esquemaEsperado);
    } else if (gc.responseMimeType === "application/json" && gc.responseJsonSchema) {
      p.forma = "responseJsonSchema";
      p.esquemaExacto = isDeepStrictEqual(gc.responseJsonSchema, esquemaEsperado);
    } else p.forma = null;
    if (!p.forma) faltas.push("sin salida estructurada");
    else if (!p.esquemaExacto) faltas.push(esVarias ? "el esquema no es ESQUEMA_VARIAS_JSON" : "el esquema no es ESQUEMA_JSON");

    if (!p.ultimoTextoNoVacio)
      return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", "The last content of the user turn must contain non-empty text."));
    if (gc.thinkingConfig?.thinkingBudget !== undefined && gc.thinkingConfig?.thinkingLevel !== undefined)
      return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", "You can only set either thinking_budget or thinking_level, not both."));
    if (p.thinkingLevel !== undefined && !NIVELES[modelo]?.includes(String(p.thinkingLevel)))
      return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", `Thinking level ${p.thinkingLevel} is not supported for this model.`));
    if (esImportar) p.importar = audio ? "foto" : "texto";
    if (esImportar && !audio) {
      const m = /<texto>\n([\s\S]*)\n<\/texto>/.exec(String(parts[0]?.text ?? ""));
      if (!m || parts.length !== 1) faltas.push("importar un texto: tiene que venir en un solo part, entre <texto> y </texto>");
      p.texto = m?.[1];
    }
    if (esVarias) {
      if (audio) faltas.push("varias recetas: llegó un inlineData");
      const m = /<pedido>\n([\s\S]*)\n<\/pedido>/.exec(String(parts[0]?.text ?? ""));
      try {
        p.varias = m ? (JSON.parse(m[1]) as PedidoVariasSimulado[]) : undefined;
      } catch {
        /* abajo */
      }
      if (!Array.isArray(p.varias) || parts.length !== 1) faltas.push("varias recetas: el pedido tiene que venir en un solo part, como JSON entre <pedido> y </pedido>");
    }
    if (!audio && !esImportar && !esVarias) return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", "Request contains an invalid argument."));
    const IMAGENES = ["image/jpeg", "image/png", "image/webp"];
    if (audio && esImportar && !IMAGENES.includes(String(audio.mimeType))) faltas.push(`importar: llegó ${audio.mimeType} en vez de una imagen`);
    if (audio && !esImportar && IMAGENES.includes(String(audio.mimeType))) faltas.push("llegó una imagen con la instrucción de los audios");
    if (audio) {
    p.mime = audio.mimeType;
    const datos = String(audio.data ?? "");
    if (!BASE64.test(datos) || datos.length % 4 !== 0)
      return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", "Invalid value at 'contents[0].parts[2].inline_data.data' (TYPE_BYTES), Base64 decoding failed."));
    const bytesAudio = Buffer.from(datos, "base64");
    p.bytesAudio = bytesAudio.length;
    p.sha256Audio = createHash("sha256").update(bytesAudio).digest("hex");
    if (!mimes.has(String(audio.mimeType)) && !(esImportar && IMAGENES.includes(String(audio.mimeType))))
      return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", `Unsupported MIME type: ${audio.mimeType}`));
    }

    const i = cola.findIndex((g) => g.modelo === "*" || g.modelo === modelo);
    let accion: Accion = i >= 0 ? cola.splice(i, 1)[0].accion : "ok";
    if (typeof accion === "object" && "lento" in accion) {
      await new Promise((ok) => setTimeout(ok, (accion as { lento: number }).lento));
      accion = accion.luego ?? "ok";
    }
    p.accion = typeof accion === "string" ? accion : "respuesta";
    if (res.destroyed || !res.socket || res.socket.destroyed) {
      p.status = 499;
      return; // el cliente ya cortó (plazo)
    }

    const segundos = Math.max(1, Math.round((p.bytesAudio ?? 0) / 4000)); // ≈ 32 kbps
    const uso = {
      promptTokenCount: 4300 + segundos * 32,
      candidatesTokenCount: 1200,
      thoughtsTokenCount: 300,
      totalTokenCount: 5800 + segundos * 32,
      promptTokensDetails: [
        { modality: "TEXT", tokenCount: 4300 },
        { modality: "AUDIO", tokenCount: segundos * 32 },
      ],
    };
    const exito = (textos: { text: string; thought?: boolean }[], finishReason = "STOP") =>
      enviar(res, p, 200, { candidates: [{ content: { role: "model", parts: textos }, finishReason, index: 0 }], usageMetadata: uso, modelVersion: modelo, responseId: `r${pedidos.length}` });
    const cuota = (porDia: boolean) =>
      enviar(
        res,
        p,
        429,
        errorGoogle(429, "RESOURCE_EXHAUSTED", `You exceeded your current quota, please check your plan and billing details. Please retry in ${porDia ? "38.5" : "1.2"}s.`, [
          {
            "@type": "type.googleapis.com/google.rpc.QuotaFailure",
            violations: [
              {
                quotaMetric: "generativelanguage.googleapis.com/generate_content_free_tier_requests",
                quotaId: porDia ? "GenerateRequestsPerDayPerProjectPerModel-FreeTier" : "GenerateRequestsPerMinutePerProjectPerModel-FreeTier",
                quotaDimensions: { model: modelo, location: "global" },
                quotaValue: porDia ? "20" : "5",
              },
            ],
          },
          { "@type": "type.googleapis.com/google.rpc.Help", links: [{ description: "Learn more about Gemini API quotas", url: "https://ai.google.dev/gemini-api/docs/rate-limits" }] },
          { "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: porDia ? "40s" : "1s" },
        ]),
      );

    if (typeof accion === "object" && "respuesta" in accion) return exito([{ text: JSON.stringify(accion.respuesta) }]);
    const correcta = esVarias ? respuestaVariasSimulada(p.varias ?? []) : respuesta;
    switch (accion) {
      case "ok":
        return exito([{ text: JSON.stringify(correcta) }]);
      case "no_receta":
        return exito([{ text: JSON.stringify(NO_RECETA) }]);
      case "con_thought":
        return exito([{ text: "Primero transcribo el audio y después ordeno la receta…", thought: true }, { text: JSON.stringify(correcta) }]);
      case "429min":
        return cuota(false);
      case "429dia":
        return cuota(true);
      case "503":
        return enviar(res, p, 503, errorGoogle(503, "UNAVAILABLE", "This model is currently experiencing high demand. Spikes in demand are usually temporary. Please try again later."));
      case "500":
        return enviar(res, p, 500, errorGoogle(500, "INTERNAL", "An internal error has occurred. Please retry or report in https://developers.generativeai.google/guide/troubleshooting"));
      case "504":
        return enviar(res, p, 504, errorGoogle(504, "DEADLINE_EXCEEDED", "The request timed out. Please try again."));
      case "clave":
        return enviar(res, p, 400, CUERPO_CLAVE_MALA);
      case "verificacion":
        return enviar(
          res,
          p,
          403,
          errorGoogle(403, "PERMISSION_DENIED", "Project 123456789012 must be verified before it can use the Gemini API Free tier. Please verify your account in Google AI Studio.", [
            { "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "FREE_TIER_VERIFICATION_REQUIRED", domain: "googleapis.com" },
          ]),
        );
      case "region":
        return enviar(res, p, 400, errorGoogle(400, "FAILED_PRECONDITION", "Gemini API free tier is not available in your country. Please enable billing on your project in Google AI Studio."));
      case "402":
        return enviar(res, p, 402, errorGoogle(402, "RESOURCE_EXHAUSTED", "Your Prepay credit balance is depleted. Please add credits in Google AI Studio."));
      case "404":
        return enviar(res, p, 404, errorGoogle(404, "NOT_FOUND", `models/${modelo} is not found for API version v1beta, or is not supported for generateContent.`));
      case "400":
        return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", "Request contains an invalid argument."));
      case "400_eco":
        return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", `Request contains an invalid argument (sent by ${op.clave}, key=${op.clave}).`));
      case "rechaza_mime":
        return enviar(res, p, 400, errorGoogle(400, "INVALID_ARGUMENT", `Unsupported MIME type: ${audio.mimeType}`));
      case "max_tokens":
        return exito([{ text: JSON.stringify(correcta).slice(0, esVarias ? 120 : 900) }], "MAX_TOKENS");
      case "safety":
        return enviar(res, p, 200, { candidates: [{ finishReason: "SAFETY", content: { parts: [] }, safetyRatings: [{ category: "HARM_CATEGORY_DANGEROUS_CONTENT", probability: "HIGH" }] }], usageMetadata: uso });
      case "bloqueo_prompt":
        return enviar(res, p, 200, { promptFeedback: { blockReason: "PROHIBITED_CONTENT" }, usageMetadata: uso });
      case "json_malo": {
        const t = JSON.stringify(correcta);
        return exito([{ text: `${t.slice(0, esVarias ? 60 : t.indexOf('"es_receta"') + 15)} ¡uy!` }]);
      }
      case "texto_basura":
        return exito([{ text: "Lo siento, no puedo ayudar con eso." }]);
    }
  }

  const servidor = createServer((req, res) => {
    atender(req, res).catch((e) => {
      faltas.push(`el simulador falló: ${String(e)}`);
      if (!res.headersSent) enviar(res, null, 500, errorGoogle(500, "INTERNAL", "simulador"));
    });
  });
  await new Promise<void>((ok) => servidor.listen(op.puerto ?? 0, "127.0.0.1", ok));
  puerto = (servidor.address() as { port: number }).port;
  return {
    url: `http://127.0.0.1:${puerto}`,
    pedidos,
    faltas,
    /** Agrega acciones al guion de un modelo ("*" = cualquiera). */
    guion(modelo: string, acciones: Accion[]) {
      for (const accion of acciones) cola.push({ modelo, accion });
    },
    cola,
    /** Cambia la respuesta de "ok". */
    responder(r: unknown) {
      respuesta = r;
    },
    /** Los generateContent (sin las pruebas de clave). */
    generar: () => pedidos.filter((x) => x.ruta.endsWith(":generateContent")),
    reiniciar() {
      pedidos.length = 0;
      faltas.length = 0;
      cola.length = 0;
      respuesta = op.respuesta ?? CASOS[0].esperado;
    },
    cerrar: () =>
      new Promise<void>((ok) => {
        servidor.closeAllConnections?.();
        servidor.close(() => ok());
      }),
  };
}
export type Simulador = Awaited<ReturnType<typeof simuladorGemini>>;

// ---------- Línea de comandos ----------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (n: string) => {
    const i = process.argv.indexOf(n);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const s = await simuladorGemini({
    clave: arg("--clave") ?? "clave-de-prueba",
    puerto: Number(arg("--puerto") ?? 8787),
    mimesExtra: arg("--mimes-extra")?.split(","),
    sinResponseFormat: process.argv.includes("--sin-response-format"),
  });
  console.log(`Simulador de Gemini en ${s.url} (clave de prueba; Ctrl+C para salir)`);
}
