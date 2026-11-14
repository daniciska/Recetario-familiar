// «📥 Importar receta» en el servidor: lo que hace falta además de servidor/dictados.ts para aceptar una
// receta que ya está escrita (una foto, un texto pegado o el enlace de una página) en vez de un audio.
// - detectarFoto: el tipo de la imagen por sus bytes (como detectarAudio en gemini.ts).
// - leerTextoSubido: el texto pegado, validado y limpio.
// - traerPagina + textoDePagina: leer la página de un enlace y dejarla como texto. Lo que llega a Gemini es
//   siempre ese texto (nunca se le pasa la dirección): si la página trae la receta marcada para buscadores
//   (JSON-LD schema.org/Recipe, lo que usan casi todos los sitios de recetas), se usa eso; si no, el texto
//   visible del artículo.
//
// Seguridad de traerPagina (la dirección la escribe quien usa el panel, pero igual no se confía en ella):
// sólo http(s) en los puertos normales, sin usuario ni clave; el nombre tiene que resolver sólo a
// direcciones públicas (nada de 127.0.0.1, 10.x, 169.254.x, fc00::/7…), también en cada redirección (se
// siguen a mano, hasta 4); se lee como máximo MAX_PAGINA y con un plazo total. No se mandan cookies ni
// ningún dato de la familia. Queda una ventana teórica (el nombre podría resolver distinto entre la
// revisión y el pedido); en Netlify Functions no hay una red interna que proteger detrás de ella.

import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { MAX_ENLACE, MAX_TEXTO, MIN_TEXTO } from "../lib/dictados/tipos";

// ---------- Foto ----------

export type FotoDetectada = { ok: true; mime: "image/jpeg" | "image/png" | "image/webp" } | { ok: false; mensaje: string };

const MENSAJE_NO_FOTO = "Ese archivo no es una foto que sirva. Sirven fotos y capturas de pantalla (JPG, PNG o WebP).";

/** Mira los primeros bytes: JPEG, PNG o WebP (el panel siempre manda JPEG; lo demás es por si acaso). */
export function detectarFoto(b: Uint8Array): FotoDetectada {
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length < 16) return { ok: false, mensaje: "La foto llegó vacía o incompleta." };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ok: true, mime: "image/jpeg" };
  if (b[0] === 0x89 && ascii(1, 3) === "PNG") return { ok: true, mime: "image/png" };
  if (ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP") return { ok: true, mime: "image/webp" };
  if (ascii(4, 4) === "ftyp" && /^(heic|heix|hevc|mif1|msf1|avif)$/.test(ascii(8, 4)))
    return { ok: false, mensaje: "Ese formato de foto (HEIC o AVIF) no sirve tal cual. Sácale una captura de pantalla y sube la captura." };
  return { ok: false, mensaje: MENSAJE_NO_FOTO };
}

// ---------- Texto ----------

// Controles (menos tab y salto de línea) y marcas invisibles de dirección del texto.
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;

/** Deja un texto parejo: NFC, sin caracteres de control, espacios y líneas en blanco de más. */
export function limpiarTexto(t: string): string {
  return t
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(CONTROL, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type TextoLeido = { ok: true; texto: string } | { ok: false; mensaje: string; status: number };

/** El texto pegado que subió el equipo (UTF-8). */
export function leerTextoSubido(bytes: Uint8Array): TextoLeido {
  let crudo: string;
  try {
    crudo = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, mensaje: "Ese texto no se pudo leer. Cópialo de nuevo y pégalo.", status: 415 };
  }
  const texto = limpiarTexto(crudo);
  if (texto.length < MIN_TEXTO) return { ok: false, mensaje: "El texto es muy corto para ser una receta. Pega los ingredientes y la preparación.", status: 400 };
  if (texto.length > MAX_TEXTO)
    return { ok: false, mensaje: `El texto es muy largo (máximo ${MAX_TEXTO.toLocaleString("es-CL")} caracteres). Pega sólo la receta.`, status: 413 };
  return { ok: true, texto };
}

// ---------- Enlace ----------

/** Tamaño máximo que se lee de una página. */
export const MAX_PAGINA = 2_500_000;
/** Plazo total para leer la página (redirecciones incluidas). */
export const PLAZO_PAGINA_MS = 8_000;
const MAX_SALTOS = 4;

const ALTERNATIVA = "Sácale una captura a la receta y súbela como foto, o copia el texto y pégalo.";
export const MENSAJE_ENLACE_MALO = "Esa dirección no sirve. Tiene que ser el enlace de una página, como https://www.ejemplo.cl/receta.";
export const MENSAJE_RED_SOCIAL = `De YouTube, Instagram, TikTok, Facebook y otras redes todavía no se puede leer el enlace. ${ALTERNATIVA}`;
export const MENSAJE_NO_SE_PUDO = `No se pudo leer esa página (no respondió o no deja que la lean). ${ALTERNATIVA}`;
export const MENSAJE_SIN_RECETA = `En esa página no se encontró texto que parezca una receta. ${ALTERNATIVA}`;

/** Sitios donde la receta va en un video o detrás de un inicio de sesión: su página no trae el texto. */
const REDES = /(^|\.)(youtube\.com|youtu\.be|instagram\.com|tiktok\.com|facebook\.com|fb\.watch|fb\.com|x\.com|twitter\.com|threads\.net|threads\.com|whatsapp\.com|wa\.me|t\.me)$/;

export type EnlaceValidado = { ok: true; url: string } | { ok: false; mensaje: string };

/** Revisa la dirección que escribió la familia (sin tocar la red) y la deja en su forma normal. */
export function validarEnlace(crudo: string): EnlaceValidado {
  let t = crudo.trim();
  if (!t || t.length > MAX_ENLACE || /\s/.test(t)) return { ok: false, mensaje: MENSAJE_ENLACE_MALO };
  if (!/^[a-z][a-z0-9+.-]*:/i.test(t)) t = `https://${t}`; // «www.ejemplo.cl/receta», pegado sin el https
  let u: URL;
  try {
    u = new URL(t);
  } catch {
    return { ok: false, mensaje: MENSAJE_ENLACE_MALO };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, mensaje: MENSAJE_ENLACE_MALO };
  if (u.username || u.password || u.port) return { ok: false, mensaje: MENSAJE_ENLACE_MALO };
  const host = u.hostname.toLowerCase();
  // Un nombre de verdad (con punto) o nada: ni «localhost», ni nombres de una red interna, ni direcciones IP.
  if (!host.includes(".") || isIP(host.replace(/^\[|\]$/g, "")) || /\.(local|localhost|internal|lan|home|test|invalid)$/.test(host))
    return { ok: false, mensaje: MENSAJE_ENLACE_MALO };
  if (REDES.test(host)) return { ok: false, mensaje: MENSAJE_RED_SOCIAL };
  u.hash = "";
  return { ok: true, url: u.toString() };
}

/** ¿Es una dirección de internet (no de la propia máquina ni de una red privada)? */
export function esIpPublica(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) {
    const [a, b, c] = ip.split(".").map(Number);
    if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a === 169 && b === 254) return false; // enlace local (y los metadatos de las nubes)
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
    if (a === 198 && (b === 18 || b === 19)) return false;
    if (a === 198 && b === 51 && c === 100) return false;
    if (a === 203 && b === 0 && c === 113) return false;
    return true;
  }
  if (v === 6) {
    const x = ip.toLowerCase();
    const mapeada = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    if (mapeada) return esIpPublica(mapeada[1]);
    if (x === "::" || x === "::1") return false;
    if (/^::ffff:/.test(x) || /^64:ff9b:/.test(x)) return false; // IPv4 escrita en hexadecimal dentro de IPv6
    if (/^f[cd]/.test(x)) return false; // fc00::/7
    if (/^fe[89ab]/.test(x)) return false; // fe80::/10
    if (/^ff/.test(x)) return false; // multidifusión
    if (/^2001:0?db8:/.test(x)) return false; // documentación
    return true;
  }
  return false;
}

/** Lo que traerPagina necesita de la red (las pruebas ponen otra). */
export interface Red {
  /** Todas las direcciones IP del nombre. */
  resolver: (host: string) => Promise<string[]>;
  pedir: (url: string, init: RequestInit) => Promise<Response>;
  ahora: () => number;
}

export const redReal: Red = {
  resolver: async (host) => (await lookup(host, { all: true })).map((d) => d.address),
  pedir: (url, init) => fetch(url, init),
  ahora: () => Date.now(),
};

export type PaginaLeida = { ok: true; texto: string; url: string } | { ok: false; mensaje: string };
/** Lee la página de un enlace y la deja como texto para Gemini. Nunca lanza. */
export type TraerPagina = (enlace: string) => Promise<PaginaLeida>;

async function leerHasta(r: Response, max: number): Promise<Uint8Array | null> {
  const lector = r.body?.getReader();
  if (!lector) return new Uint8Array(await r.arrayBuffer()).subarray(0, max);
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value);
    total += value.byteLength;
    if (total >= max) {
      await lector.cancel().catch(() => {});
      break;
    }
  }
  const todo = new Uint8Array(Math.min(total, max));
  let i = 0;
  for (const t of trozos) {
    const cabe = t.subarray(0, Math.max(0, todo.length - i));
    todo.set(cabe, i);
    i += cabe.length;
  }
  return todo;
}

function decodificar(bytes: Uint8Array, tipo: string): string {
  const cabeza = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const nombre = /charset=["']?([\w-]+)/i.exec(tipo)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(cabeza)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(nombre).decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

export function crearTraerPagina(red: Red = redReal): TraerPagina {
  return async (enlace) => {
    const noSePudo: PaginaLeida = { ok: false, mensaje: MENSAJE_NO_SE_PUDO };
    try {
      const hasta = red.ahora() + PLAZO_PAGINA_MS;
      let actual = enlace;
      for (let salto = 0; salto <= MAX_SALTOS; salto++) {
        // Cada dirección (también la de una redirección) pasa por lo mismo que la que escribió la familia.
        const v = validarEnlace(actual);
        if (!v.ok) return salto === 0 || v.mensaje === MENSAJE_RED_SOCIAL ? v : noSePudo;
        const u = new URL(v.url);
        const ips = await red.resolver(u.hostname);
        if (!ips.length || !ips.every(esIpPublica)) return noSePudo;
        const queda = hasta - red.ahora();
        if (queda < 500) return noSePudo;
        const r = await red.pedir(v.url, {
          method: "GET",
          redirect: "manual",
          headers: {
            "user-agent": "Mozilla/5.0 (compatible; PanelFamiliar/1.0; lector de recetas)",
            accept: "text/html,application/xhtml+xml,text/plain;q=0.8",
            "accept-language": "es-CL,es;q=0.9,en;q=0.5",
          },
          signal: AbortSignal.timeout(queda),
        });
        if (r.status >= 300 && r.status < 400) {
          const destino = r.headers.get("location");
          await r.body?.cancel().catch(() => {});
          if (!destino) return noSePudo;
          actual = new URL(destino, v.url).toString();
          continue;
        }
        if (r.status !== 200) {
          await r.body?.cancel().catch(() => {});
          return noSePudo;
        }
        const tipo = r.headers.get("content-type") ?? "";
        if (!/^(text\/html|application\/xhtml\+xml|text\/plain)\b/i.test(tipo.trim())) {
          await r.body?.cancel().catch(() => {});
          return noSePudo;
        }
        const bytes = await leerHasta(r, MAX_PAGINA);
        if (!bytes?.byteLength) return noSePudo;
        const crudo = decodificar(bytes, tipo);
        const texto = /^text\/plain/i.test(tipo.trim()) ? limpiarTexto(crudo).slice(0, MAX_TEXTO) : textoDePagina(crudo);
        if (!texto || texto.length < MIN_TEXTO * 4) return { ok: false, mensaje: MENSAJE_SIN_RECETA };
        return { ok: true, texto, url: v.url };
      }
      return noSePudo; // demasiadas redirecciones
    } catch {
      return noSePudo; // sin respuesta, plazo, nombre que no existe, certificado malo…
    }
  };
}

// ---------- De HTML a texto ----------

const ENTIDADES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", deg: "°", ordm: "º", ordf: "ª",
  frac12: "½", frac14: "¼", frac34: "¾", iquest: "¿", iexcl: "¡", laquo: "«", raquo: "»", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", Uuml: "Ü", times: "×", bull: "•", middot: "·",
};

const punto = (n: number) => (Number.isFinite(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : "");

export function decodificarEntidades(t: string): string {
  return t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,10});/gi, (todo, e: string) => {
    if (e[0] === "#") return punto(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENTIDADES[e] ?? ENTIDADES[e.toLowerCase()] ?? todo;
  });
}

/** Lo que no se ve en la página, o no es parte de la receta: se salta entero, con su contenido. */
const OCULTAS = new Set(["script", "style", "noscript", "template", "svg", "iframe", "select", "button", "form", "nav", "footer", "aside", "header", "head", "title", "figure", "video", "audio", "canvas", "object", "math"]);
/** Al cerrarse dejan un salto de línea. */
const BLOQUES = new Set(["p", "div", "section", "article", "main", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "tr", "table", "blockquote", "figcaption", "dd", "dt", "pre"]);
/** Tope para buscar dónde termina una etiqueta mirando sus comillas (un atributo puede traer un «>» adentro). */
const MAX_ETIQUETA = 20_000;

/**
 * Quita las etiquetas de un trozo de HTML dejando saltos de línea donde los hay a la vista. Recorre el
 * texto una sola vez (sin expresiones regulares que puedan demorarse con una página rota o hecha a
 * propósito): una etiqueta termina en el primer «>» que no esté entre comillas; si las comillas de una
 * etiqueta no cierran, desde ahí se deja de mirar comillas.
 */
function sinEtiquetas(html: string): string {
  const n = html.length;
  const bajo = html.replace(/[A-Z]/g, (c) => c.toLowerCase()); // mismo largo que `html`
  let mirarComillas = true;
  const finEtiqueta = (desde: number): number => {
    if (mirarComillas) {
      let comilla = 0;
      const hasta = Math.min(n, desde + MAX_ETIQUETA);
      for (let k = desde + 1; k < hasta; k++) {
        const c = html.charCodeAt(k);
        if (comilla) {
          if (c === comilla) comilla = 0;
        } else if (c === 34 || c === 39) comilla = c;
        else if (c === 62) return k;
      }
      mirarComillas = false; // comillas sin cerrar: página rota
    }
    return html.indexOf(">", desde);
  };
  const nombreEn = /<(\/?)([a-z][a-z0-9]*)/y;
  const trozos: string[] = [];
  let i = 0;
  while (i < n) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      trozos.push(html.slice(i));
      break;
    }
    trozos.push(html.slice(i, lt));
    if (bajo.startsWith("<!--", lt)) {
      const fin = html.indexOf("-->", lt + 4);
      i = fin < 0 ? n : fin + 3;
      trozos.push(" ");
      continue;
    }
    nombreEn.lastIndex = lt;
    const m = nombreEn.exec(bajo);
    if (!m) {
      // Un «<» suelto ("2 < 3"), o <!doctype…> y <?xml…?>.
      if (html[lt + 1] === "!" || html[lt + 1] === "?") {
        const fin = html.indexOf(">", lt);
        i = fin < 0 ? n : fin + 1;
      } else {
        trozos.push("<");
        i = lt + 1;
      }
      continue;
    }
    const cierra = m[1] === "/";
    const nombre = m[2];
    const gt = finEtiqueta(lt);
    if (gt < 0) break; // etiqueta sin terminar: lo que sigue no es texto
    i = gt + 1;
    if (!cierra && OCULTAS.has(nombre)) {
      const fin = bajo.indexOf(`</${nombre}`, i);
      if (fin < 0) break;
      const gt2 = html.indexOf(">", fin);
      i = gt2 < 0 ? n : gt2 + 1;
      trozos.push(" ");
    } else if (nombre === "li" && !cierra) trozos.push("\n- ");
    else if (nombre === "br" || nombre === "hr") trozos.push("\n");
    else if (/^h[1-6]$/.test(nombre) && !cierra) trozos.push("\n\n");
    else if (cierra && BLOQUES.has(nombre)) trozos.push("\n");
    else trozos.push(" ");
  }
  return decodificarEntidades(trozos.join(""));
}

type Obj = Record<string, unknown>;
const esObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const esTipo = (x: Obj, tipo: string) => (Array.isArray(x["@type"]) ? x["@type"].includes(tipo) : x["@type"] === tipo);

/** Busca el primer schema.org/Recipe dentro de un JSON-LD (suelto, en una lista o en @graph). */
function buscarReceta(x: unknown, hondo = 0): Obj | null {
  if (hondo > 6) return null;
  if (Array.isArray(x)) {
    for (const y of x) {
      const r = buscarReceta(y, hondo + 1);
      if (r) return r;
    }
    return null;
  }
  if (!esObj(x)) return null;
  if (esTipo(x, "Recipe")) return x;
  return buscarReceta(x["@graph"], hondo + 1) ?? buscarReceta(x.mainEntity, hondo + 1) ?? buscarReceta(x.mainEntityOfPage, hondo + 1);
}

const plano = (x: unknown, max = 2_000): string => (typeof x === "string" || typeof x === "number" ? limpiarTexto(sinEtiquetas(String(x))).slice(0, max) : "");

/** "PT1H30M" → "1 h 30 min" (lo que no calza se deja como viene). */
export function duracionIso(x: unknown): string {
  const t = plano(x, 40);
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+(?:\.\d+)?S)?)?$/i.exec(t);
  // Con forma de duración ISO pero mal hecha (hay sitios que publican «PT-498519H37M55S»): mejor nada.
  if (!m || (!m[1] && !m[2] && !m[3])) return /^-?P[\dA-Z.,:-]*$/i.test(t) ? "" : t;
  const horas = Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0);
  const min = Number(m[3] ?? 0);
  return [horas ? `${horas} h` : "", min ? `${min} min` : ""].filter(Boolean).join(" ");
}

/** recipeInstructions viene como texto, lista de textos, HowToStep o HowToSection con sus pasos. */
function pasosDe(x: unknown, salida: string[], hondo = 0): void {
  if (hondo > 4 || salida.length >= 80) return;
  if (typeof x === "string") {
    for (const l of plano(x, 8_000).split("\n")) if (l.trim()) salida.push(l.trim());
  } else if (Array.isArray(x)) {
    for (const y of x) pasosDe(y, salida, hondo + 1);
  } else if (esObj(x)) {
    if (Array.isArray(x.itemListElement)) {
      const titulo = plano(x.name, 200);
      if (titulo) salida.push(`[${titulo}]`);
      pasosDe(x.itemListElement, salida, hondo + 1);
    } else {
      const t = plano(x.text, 2_000) || plano(x.name, 2_000);
      if (t) salida.push(t);
    }
  }
}

function recetaEnTexto(r: Obj): string {
  const lineas: string[] = [];
  const dato = (etiqueta: string, v: string) => v && lineas.push(`${etiqueta}: ${v}`);
  dato("Receta", plano(r.name, 300));
  dato("Descripción", plano(r.description, 1_500));
  const rinde = Array.isArray(r.recipeYield) ? r.recipeYield.map((y) => plano(y, 100)).filter(Boolean).join(" / ") : plano(r.recipeYield, 100);
  dato("Rinde", rinde);
  dato("Tiempo de preparación", duracionIso(r.prepTime));
  dato("Tiempo de cocción", duracionIso(r.cookTime));
  dato("Tiempo total", duracionIso(r.totalTime));
  const ingredientes = (Array.isArray(r.recipeIngredient) ? r.recipeIngredient : Array.isArray(r.ingredients) ? r.ingredients : [])
    .map((i) => plano(i, 400))
    .filter(Boolean)
    .slice(0, 120);
  if (ingredientes.length) lineas.push("", "Ingredientes:", ...ingredientes.map((i) => `- ${i}`));
  const pasos: string[] = [];
  pasosDe(r.recipeInstructions, pasos);
  let n = 0;
  if (pasos.length) lineas.push("", "Preparación:", ...pasos.map((p) => (p.startsWith("[") ? p : `${++n}. ${p}`)));
  if (!ingredientes.length && !pasos.length) return "";
  return lineas.join("\n");
}

/** Lo que hay entre la primera <etiqueta …> y la última </etiqueta> (hasta el final si no cierra); undefined si no está. */
function entre(html: string, etiqueta: string): string | undefined {
  const abre = new RegExp(`<${etiqueta}\\b[^>]{0,5000}>`, "i").exec(html);
  if (!abre) return undefined;
  const desde = abre.index + abre[0].length;
  const hasta = html.toLowerCase().lastIndexOf(`</${etiqueta}`);
  return html.slice(desde, hasta > desde ? hasta : undefined);
}

/** El contenido de cada <script type="application/ld+json"> (hasta 30). */
function bloquesJsonLd(html: string): string[] {
  const bajo = html.replace(/[A-Z]/g, (c) => c.toLowerCase());
  const salida: string[] = [];
  let i = 0;
  while (salida.length < 30) {
    const abre = bajo.indexOf("<script", i);
    if (abre < 0) break;
    const gt = html.indexOf(">", abre);
    if (gt < 0) break;
    const fin = bajo.indexOf("</script", gt);
    if (fin < 0) break;
    if (/type\s*=\s*["']?application\/ld\+json/.test(bajo.slice(abre, gt))) salida.push(html.slice(gt + 1, fin));
    i = fin + 8;
  }
  return salida;
}

/**
 * El texto de una página de recetas, de a lo más MAX_TEXTO caracteres: la receta marcada para buscadores
 * (JSON-LD schema.org/Recipe) si viene completa; si no, el título y el texto visible del artículo (sin
 * menús, pie, formularios ni código). "" si no hay nada que leer.
 */
export function textoDePagina(html: string): string {
  const titulo = limpiarTexto(decodificarEntidades(/<title\b[^>]*>([^<]{0,500})<\/title\s*>/i.exec(html.slice(0, 200_000))?.[1] ?? "")).slice(0, 300);
  for (const crudo of bloquesJsonLd(html)) {
    let datos: unknown;
    try {
      datos = JSON.parse(crudo.trim());
    } catch {
      continue; // un JSON-LD mal escrito no impide leer el resto
    }
    const receta = buscarReceta(datos);
    const texto = receta ? recetaEnTexto(receta) : "";
    if (texto) return texto.slice(0, MAX_TEXTO);
  }
  // El artículo si se distingue (así no entran el menú ni los comentarios); si no, todo el cuerpo.
  const cuerpo = entre(html, "body") ?? html;
  const articulo = entre(cuerpo, "article") ?? entre(cuerpo, "main");
  let texto = limpiarTexto(sinEtiquetas(articulo ?? cuerpo));
  if (articulo && texto.length < 1_500) {
    // Un «artículo» tan corto puede ser otra cosa (los titulares de al lado): si el cuerpo trae harto más, vale el cuerpo.
    const todo = limpiarTexto(sinEtiquetas(cuerpo));
    if (todo.length > texto.length * 2) texto = todo;
  }
  if (!texto) return "";
  return [titulo ? `Página: ${titulo}` : "", texto].filter(Boolean).join("\n\n").slice(0, MAX_TEXTO);
}
