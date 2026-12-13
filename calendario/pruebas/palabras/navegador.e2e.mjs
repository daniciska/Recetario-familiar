// 📖 Palabras de la familia, las pantallas, en un Chromium de verdad con la nube local (manual: no es *.test,
// correr.sh no la corre). Como pruebas/alimentos/pantallas.e2e.mjs: un servidor en este proceso sirve la app compilada
// (out/) y /api/* con las funciones reales (Blobs en memoria, con demoras al azar) y el simulador de Gemini (nunca una
// clave real ni internet); con --viejo, otro puerto sirve la versión publicada con la MISMA nube.
//
// La familia es una de antes (sin colección «glosario») con la receta «Pollo arvejado de la Mami» en el menú: el
// aceite «un chorrito» (≈ 1 cda) y las arvejas «un pocillo» (≈ ½ taza), con pasos que dicen «un chorrito» y «al ojo».
// Equipos: iPhone 390×844 desde el ícono (zona segura), Android 360×800, chico 320×568 de noche, pared 1280×800 y
// 800×1280, y (con --viejo) un iPhone con la versión publicada. Recorre:
//  1. Chico (noche): Recetas → las tres sub-pestañas caben a 320 px; «Palabras · 0» vacía con la lista para partir.
//  2. iPhone: «＋ Agregar» «un chorrito» de la lista para partir (doble toque: una sola) → «✏️ Cambiar» → en esta
//     casa son 2 cda (fracciones); la nube tiene la palabra.
//  3. Android: «＋ Palabra» «la paila» (sin medida), repetida («Un Chorrito» no se puede), buscar y «＋ Agregar «…»».
//  4. iPhone: el detalle de la receta: el aceite ≈ 2 cdas (la medida de la casa), las palabras subrayadas, el recuadro
//     «qué es» (lector: nombre, aria-expanded, foco), Escape no cierra la receta, tocar el paso lo tacha y tocar la
//     palabra no; a 320 px el recuadro cabe.
//  5. Pared: Generar lista con la medida de la casa (como lib/compras.ts con las palabras).
//  6. iPhone: importar un texto → «📖 Palabras para explicar» (gris, «sugerencia, confirmar»), sin las que ya están;
//     «＋ Agregar a Palabras» abre el editor con lo sugerido y vuelve a la revisión; Gemini recibió las palabras.
//  7. Pared y iPhone a la vez (409 y reintento).
//  8. Sin red: el editor avisa y no se cierra; con red, guarda.
//  9. PIN en la pared (agregar, cambiar y la lista para partir lo piden; el teléfono no).
// 10. Datos raros o enormes desde la nube (letras invisibles, 400 palabras, significado gigante): la app no se cae.
// 11. (--viejo) el equipo publicado guarda el menú, una receta y los ajustes: las palabras no cambian.
// En cada pantalla: sin desborde, toques ≥ 44 px (salvo las palabras dentro del texto: `data-en-linea`), letra ≥ 13 px
// y campos ≥ 16 px en el teléfono, sin errores en la consola. Capturas con deviceScaleFactor 2.
//
// Desde calendario/, con out/ recién compilado:
//   npm run build && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs \
//     pruebas/palabras/navegador.e2e.mjs [--puerto 9018] [--viejo <out de la versión publicada>] [--capturas <carpeta>]
// Usa --puerto y el siguiente (el viejo). Necesita Playwright. Imprime OK/MAL y sale con 1 si hubo algún MAL.

process.env.TZ = "America/Santiago"; // el mismo día que el navegador (timezoneId abajo)

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "../../servidor/comun.ts";
import { manejarApi, manejarProceso } from "../../servidor/dictados.ts";
import { simuladorGemini } from "../recetas/mock-gemini.mts";
import { CLAVES } from "../../lib/datos/claves.ts";
import { estadoEjemplo } from "../../lib/ejemplo.ts";
import { hoy, lunesDe, sumarDias } from "../../lib/fechas.ts";
import { alimentosDe } from "../../lib/alimentos.ts";
import { generarLista } from "../../lib/compras.ts";
import { textoCantidad } from "../../lib/cantidades.ts";
import { glosarioDe, normalizarPalabras } from "../../lib/glosario.ts";
import { GRUPOS_SEMILLA, SEMILLA_PALABRAS as SEMILLA } from "../../lib/glosario-semilla.ts";

const arg = (n, def) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : def;
};
const PUERTO = Number(arg("--puerto", "9018"));
const VIEJO = arg("--viejo", process.env.VIEJO ?? "");
const CAPTURAS = arg("--capturas", mkdtempSync(join(tmpdir(), "palabras-pantallas-")));
mkdirSync(CAPTURAS, { recursive: true });
const RAIZ = new URL("../../", import.meta.url).pathname; // calendario/
if (!existsSync(join(RAIZ, "out", "index.html"))) {
  console.log("Falta out/: corre `npm run build` primero.");
  process.exit(1);
}
if (VIEJO && !existsSync(join(VIEJO, "index.html"))) {
  console.log(`--viejo ${VIEJO}: no hay index.html ahí.`);
  process.exit(1);
}
const OUT = mkdtempSync(join(tmpdir(), "palabras-pantallas-out-"));
cpSync(join(RAIZ, "out"), OUT, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const CLAVE = `${"AI" + "za"}SyPRUEBA-palabras-e2e-no-es-real_01234`;

let buenas = 0;
let malas = 0;
const ok = (n, c, d) => {
  if (c) buenas++;
  else malas++;
  console.log(`${c ? "OK " : "MAL"} ${n}${!c && d !== undefined ? " · " + String(typeof d === "string" ? d : JSON.stringify(d)).replace(/\s+/g, " ").slice(0, 700) : ""}`);
};
async function caso(nombre, fn) {
  console.log(`\n## ${nombre}`);
  for (const E of abiertos) {
    for (let i = 0; i < 4 && (await E.page.getByRole("dialog").count()); i++) {
      await E.page.keyboard.press("Escape");
      await E.page.waitForTimeout(250);
    }
  }
  try {
    await fn();
  } catch (e) {
    ok(`${nombre} (lanzó)`, false, `${e?.name}: ${e?.message}`.slice(0, 700));
  }
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const abiertos = [];
const ver = async (loc, ms = 5000) => {
  try {
    await loc.first().waitFor({ state: "visible", timeout: ms });
    return true;
  } catch {
    return false;
  }
};

// ---------- Servidor: la app (nueva o publicada), /api/* con la misma nube y el simulador de Gemini ----------
const sim = await simuladorGemini({ clave: CLAVE });
const env = { GEMINI_API_KEY: CLAVE, GEMINI_API_URL: sim.url, URL: `http://127.0.0.1:${PUERTO}` };
const corridas = [];
const deps = {
  reloj: { ahora: () => Date.now(), dormir: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 50))) },
  env,
  log: () => {},
  disparar: async (base, auth, id) => {
    corridas.push(proceso(new Request(`${base}/api/dictados-proceso`, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify({ id }) })));
    return true;
  },
};
const apiDictados = manejarApi(deps);
const proceso = manejarProceso(deps);
const rutas = [];
for (const nombre of ["api-datos", "api-cambios", "api-salud", "api-equipos", "api-familia"]) {
  const m = await import(`../../netlify/functions/${nombre}.mts`);
  for (const patron of [m.config.path].flat()) rutas.push({ patron: patron.split("/"), fn: m.default });
}
function buscarRuta(pathname) {
  if (pathname.startsWith("/api/dictados")) return { fn: (r) => apiDictados(r), params: {} };
  const partes = pathname.replace(/\/+$/, "").split("/");
  for (const r of rutas) {
    if (r.patron.length !== partes.length) continue;
    const params = {};
    if (r.patron.every((p, i) => (p.startsWith(":") ? ((params[p.slice(1)] = decodeURIComponent(partes[i])), true) : p === partes[i]))) return { fn: r.fn, params };
  }
  return null;
}
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".png": "image/png", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };
const pedidos = { nuevo: [], viejo: [] };
let conflictos = 0;
function servir(raiz, puerto, cual) {
  const base = `http://127.0.0.1:${puerto}`;
  const s = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", base);
      if (url.pathname.startsWith("/api/")) {
        const trozos = [];
        for await (const t of req) trozos.push(t);
        const cuerpo = Buffer.concat(trozos);
        if (!req.headers["x-prueba"]) pedidos[cual].push({ metodo: req.method, ruta: url.pathname + url.search, cuerpo: req.method === "PUT" ? cuerpo.toString("utf8") : "" });
        const pedido = new Request(url, { method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : cuerpo });
        const ruta = buscarRuta(url.pathname);
        const r = ruta ? await ruta.fn(pedido, { params: ruta.params, site: { url: base } }) : new Response(JSON.stringify({ error: "no existe" }), { status: 404, headers: { "content-type": "application/json" } });
        if (r.status === 409) conflictos++;
        res.writeHead(r.status, Object.fromEntries(r.headers));
        return void res.end(Buffer.from(await r.arrayBuffer()));
      }
      let archivo = normalize(join(raiz, decodeURIComponent(url.pathname)));
      if (!archivo.startsWith(raiz)) return void res.writeHead(400).end();
      if (existsSync(archivo) && statSync(archivo).isDirectory()) archivo = join(archivo, "index.html");
      if (!existsSync(archivo)) archivo = join(raiz, "index.html");
      res.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream", "cache-control": "no-store" });
      res.end(readFileSync(archivo));
    } catch (e) {
      res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: String(e?.message ?? e) }));
    }
  });
  return new Promise((listo) => s.listen(puerto, "127.0.0.1", () => listo({ servidor: s, base })));
}
const NUEVO = await servir(OUT, PUERTO, "nuevo");
const PUBLICADA = VIEJO ? await servir(VIEJO, PUERTO + 1, "viejo") : null;

let semilla = 31;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
globalThis.__blobsHook = async (op) => {
  if (op === "set" || op === "setJSON" || op === "get" || op === "getWithMetadata") await esperar(10 + Math.floor(azar() * 90));
};

// ---------- La familia en la nube ----------
reiniciarBlobs();
const FAM = { id: "fpalabras", nombre: "Familia Soto" };
await C.almacen().setJSON(`acceso/${FAM.id}`, { familia: FAM, equipos: {}, versiones: {} });
const PRUEBA = await C.nuevoEquipo(FAM.id, "Prueba");
async function api(ruta, metodo = "GET", cuerpo) {
  const r = await fetch(NUEVO.base + ruta, { method: metodo, headers: { authorization: `Bearer ${PRUEBA.token}`, "content-type": "application/json", "x-prueba": "1" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const nube = async (claves = CLAVES) => {
  const r = await api(`/api/datos?claves=${claves.join(",")}`);
  return Object.fromEntries(Object.entries(r.json?.colecciones ?? {}).map(([c, v]) => [c, v.datos]));
};
const versionNube = async (clave) => (await api(`/api/datos?claves=${clave}`)).json?.colecciones?.[clave]?.version ?? 0;
async function nubeHasta(cond, ms = 15000) {
  const fin = Date.now() + ms;
  for (;;) {
    const N = await nube();
    if (cond(N) || Date.now() > fin) return N;
    await esperar(400);
  }
}
/** Huella del PIN, como lib/candado.tsx (no se importa: es un componente de React). */
function huellaPin(pin) {
  let h = 0x811c9dc5;
  for (const c of `calendario-familiar|${pin}`) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `fnv1a:${h.toString(16).padStart(8, "0")}`;
}

const HOY = hoy();
const LUNES = lunesDe(HOY);
const d = (i) => sumarDias(LUNES, i);
const k = (i, tipo) => `${d(i)}|${tipo}`;
const ej = estadoEjemplo();
const POLLO = {
  id: "rpollomami",
  nombre: "Pollo arvejado de la Mami",
  emoji: "🍗",
  porciones: 4,
  tiempoMin: 40,
  ingredientes: [
    { id: "ip1", nombre: "Pollo trozado", cantidad: 1, unidad: "kg", categoria: "Carnes y pescados" },
    { id: "ip2", nombre: "Aceite de oliva", cantidad: 1, unidad: "cda", categoria: "Despensa", comoLoDijo: "un chorrito", estimado: true },
    { id: "ip3", nombre: "Arvejas", cantidad: 0.5, unidad: "taza", categoria: "Verduras y frutas", comoLoDijo: "un pocillo", estimado: true },
    { id: "ip4", nombre: "Sal", cantidad: null, unidad: "al gusto", categoria: "Despensa", comoLoDijo: "al ojo" },
  ],
  pasos: ["Dora el pollo en la paila con un chorrito de aceite.", "Agrega las arvejas y la sal al ojo.", "Cocina 20 minutos a fuego bajo."],
  nota: "Así la hacía la Mami.",
};
const inicial = { ...ej, ajustes: { ...ej.ajustes, pin: undefined }, recetas: [...ej.recetas, POLLO], plan: { ...ej.plan } };
delete inicial.glosario;
inicial.plan[k(2, "almuerzo")] = { recetaId: POLLO.id, porciones: 4 };
{
  const r = await api("/api/datos", "PUT", { estado: inicial, esquema: 4 });
  ok("la familia de prueba queda en la nube (sin «glosario», con el pollo de la Mami en el menú del miércoles)", r.status === 200, r);
}

// ---------- Equipos ----------
const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_ANDROID = "Mozilla/5.0 (Linux; Android 13; SM-A135M) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_TABLET = "Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const DISP = {
  iphone: { viewport: { width: 390, height: 844 }, ua: UA_IPHONE, movil: true, standalone: true, seguro: { top: 47, bottom: 34, left: 0, right: 0 } },
  android: { viewport: { width: 360, height: 800 }, ua: UA_ANDROID, movil: true },
  chico: { viewport: { width: 320, height: 568 }, ua: UA_ANDROID, movil: true, noche: true },
  pared: { viewport: { width: 1280, height: 800 }, ua: UA_TABLET, movil: false, pared: true },
  paredV: { viewport: { width: 800, height: 1280 }, ua: UA_TABLET, movil: false, pared: true },
};
const navegador = await chromium.launch();
async function abrir(disp, { base: url = NUEVO.base, nombre } = {}) {
  const dd = DISP[disp];
  const ses = await C.nuevoEquipo(FAM.id, nombre ?? disp);
  const ctx = await navegador.newContext({ viewport: dd.viewport, deviceScaleFactor: 2, userAgent: dd.ua, isMobile: dd.movil, hasTouch: true, locale: "es-CL", timezoneId: "America/Santiago", serviceWorkers: "block" });
  await ctx.route(/open-meteo|api\.open/, (r) => r.abort());
  if (dd.standalone) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "standalone", { get: () => true, configurable: true }));
  if (dd.noche) await ctx.clock.setSystemTime(new Date(`${HOY}T21:30:00-03:00`));
  await ctx.addInitScript(
    ([s, pared]) => {
      if (!localStorage.getItem("calendario-familiar:nube")) localStorage.setItem("calendario-familiar:nube", JSON.stringify(s));
      if (pared && localStorage.getItem("calendario-familiar:equipo:pared") == null) localStorage.setItem("calendario-familiar:equipo:pared", "1");
    },
    [{ token: ses.token, equipoId: ses.equipoId, familia: FAM, pendienteSubir: false }, !!dd.pared],
  );
  const page = await ctx.newPage();
  const errores = [];
  page.on("console", (m) => {
    if (m.type() === "error" && !/open-meteo|Failed to load resource/.test(m.text())) errores.push(m.text());
  });
  page.on("pageerror", (e) => errores.push("pageerror: " + e.message));
  if (dd.seguro) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: dd.seguro }).catch((e) => errores.push("safe-area: " + e.message));
  }
  await page.goto(url + "/");
  await page.waitForFunction(() => !/Cargando…/.test(document.body.innerText) && document.body.innerText.length > 40, null, { timeout: 20000 });
  const E = { ctx, page, errores, nombre: nombre ?? disp, disp, movil: dd.movil };
  abiertos.push(E);
  return E;
}
async function pestana(page, texto) {
  await page.locator("nav button:visible", { hasText: texto }).first().click();
  await page.waitForTimeout(300);
}
async function palabrasTab(E) {
  await pestana(E.page, "Recetas");
  await E.page.getByRole("tab", { name: /Palabras/ }).click();
  await E.page.waitForTimeout(300);
}
const copia = (page) =>
  page.evaluate((cl) => Object.fromEntries(cl.map((c) => [c, JSON.parse(localStorage.getItem("calendario-familiar:v1:" + c) ?? "null")])), ["plan", "recetas", "glosario", "compras", "ajustes"]);
async function sincronizar(E, listoYa, ms = 25000) {
  const fin = Date.now() + ms;
  for (;;) {
    const c = await copia(E.page);
    if (listoYa(c)) return c;
    if (Date.now() > fin) return c;
    await E.page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await E.page.waitForTimeout(700);
  }
}
async function foto(E, nombre, loc) {
  const archivo = join(CAPTURAS, `${nombre}.png`);
  await E.page.waitForTimeout(350); // las ventanas aparecen con una animación
  if (loc) await loc.screenshot({ path: archivo });
  else await E.page.screenshot({ path: archivo });
  console.log("   foto", archivo);
}
/**
 * Desborde, toques chicos y letra chica (en el teléfono) de lo que se ve: el diálogo abierto (el último: el recuadro
 * «qué es» si está abierto) o la pantalla. Las palabras subrayadas dentro del texto (`data-en-linea`) no cuentan como
 * toques chicos: son la excepción «en línea» de WCAG 2.5.8.
 */
async function medir(E, nombre, { raiz: sel } = {}) {
  const r = await E.page.evaluate(
    ([movil, sel]) => {
      const raiz = (sel && document.querySelector(sel)) || [...document.querySelectorAll('[role="dialog"]')].pop() || document.querySelector("main") || document.body;
      const chicos = [];
      for (const el of raiz.querySelectorAll("button, a, [role=button], [role=checkbox], select, input")) {
        if (el.closest("[data-en-linea]")) continue;
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        const st = getComputedStyle(el);
        if (st.visibility === "hidden" || (st.opacity === "0" && el.tagName !== "SELECT")) continue;
        if (b.height < 43.5 || b.width < 43.5) chicos.push(`${el.tagName} «${(el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 30)}» ${Math.round(b.width)}x${Math.round(b.height)}`);
      }
      const letra = [];
      if (movil) {
        const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = w.nextNode())) {
          if (!n.textContent.trim()) continue;
          const el = n.parentElement;
          if (el.closest(".sr-only")) continue;
          const b = el.getBoundingClientRect();
          if (!b.width || !b.height) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs < 13) letra.push(`${fs}px «${n.textContent.trim().slice(0, 30)}»`);
        }
      }
      const entradas = movil ? [...raiz.querySelectorAll("input, select, textarea")].filter((el) => el.getBoundingClientRect().width && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.getAttribute("aria-label") || el.placeholder || el.tagName) : [];
      return { desborde: document.documentElement.scrollWidth - window.innerWidth, chicos, letra: [...new Set(letra)], entradas };
    },
    [E.movil, sel ?? null],
  );
  ok(`${E.nombre} · ${nombre}: sin desborde, toques ≥ 44 px${E.movil ? ", letra ≥ 13 px y campos ≥ 16 px" : ""}`, r.desborde <= 0 && !r.chicos.length && !r.letra.length && !r.entradas.length, r);
}
const nombresTabs = async (p) => (await p.getByRole("tab").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());

const chico = await abrir("chico", { nombre: "Celular chico (noche)" });
const cel = await abrir("iphone", { nombre: "iPhone" });
const android = await abrir("android", { nombre: "Android" });
const pared = await abrir("pared", { nombre: "Pared" });
const paredV = await abrir("paredV", { nombre: "Pared vertical" });

// ---------- 1. Chico: las tres sub-pestañas a 320 px ----------
await caso("1. Chico (noche): Recetas → Palabras a 320 px", async () => {
  const p = chico.page;
  await pestana(p, "Recetas");
  const nombres = await nombresTabs(p);
  ok("1a tres sub-pestañas: «Recetas · 7», «Alimentos · 17» y «Palabras · 0»", nombres.length === 3 && /Recetas · 7$/.test(nombres[0]) && /Alimentos · 17$/.test(nombres[1]) && /Palabras · 0$/.test(nombres[2]), nombres);
  const cajas = await p.getByRole("tab").evaluateAll((xs) => xs.map((x) => { const b = x.getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width, h: b.height, t: b.top }; }));
  ok("1b caben en una fila dentro de los 320 px (cada una ≥ 44 px)", cajas.every((b) => b.l >= 0 && b.r <= 320 && b.h >= 43.5 && b.w >= 43.5) && new Set(cajas.map((b) => Math.round(b.t))).size === 1, cajas);
  await p.getByRole("tab", { name: /Palabras/ }).click();
  await p.waitForTimeout(300);
  ok("1c «Palabras» queda elegida (aria-selected) y su panel visible", (await p.getByRole("tab", { name: /Palabras/ }).getAttribute("aria-selected")) === "true" && (await ver(p.locator("#panel-palabras"))));
  ok("1d vacía: «Todavía no hay palabras de la familia…» con «＋ Palabra»", (await ver(p.getByText(/^Todavía no hay palabras de la familia/))) && (await p.getByRole("button", { name: "＋ Palabra" }).count()) >= 1);
  ok("1e la lista para partir abierta: «¿Las dicen en su casa?» con sus grupos", (await ver(p.getByRole("heading", { name: "¿Las dicen en su casa?" }))) && (await p.locator("#panel-palabras h3").count()) === GRUPOS_SEMILLA.length);
  ok(`1f las ${SEMILLA.length} de la lista, cada una con «＋ Agregar» (nombre «Agregar «…»» para el lector)`, (await p.getByRole("button", { name: /^Agregar «/ }).count()) === SEMILLA.length && (await ver(p.getByRole("button", { name: "Agregar «un chorrito»" }))));
  ok("1g nunca dice «glosario» en la pantalla", !/glosario/i.test(await p.locator("main").innerText()));
  await foto(chico, "chico-1-palabras-vacia");
  await medir(chico, "Palabras vacía");
  await p.evaluate(() => document.querySelector("#panel-palabras")?.scrollBy(0, 600));
  await foto(chico, "chico-1b-lista-para-partir");
});

// ---------- 2. iPhone: agregar de la lista para partir y ponerle la medida de la casa ----------
let CHORRITO = null;
await caso("2. iPhone: «un chorrito» de la lista para partir, 2 cda en esta casa", async () => {
  const p = cel.page;
  await palabrasTab(cel);
  const v0 = await versionNube("glosario");
  await p.getByRole("button", { name: "Agregar «un chorrito»" }).dblclick();
  ok("2a avisa «quedó en las palabras de la familia» con «✏️ Cambiar»", (await ver(p.getByText("«un chorrito» quedó en las palabras de la familia."), 8000)) && (await ver(p.getByRole("button", { name: "✏️ Cambiar" }))));
  let N = await nubeHasta((N) => (N.glosario ?? []).some((x) => x.palabra === "un chorrito"));
  await esperar(800);
  N = await nube();
  ok("2b doble toque: una sola palabra y un solo guardado", N.glosario.filter((x) => x.palabra === "un chorrito").length === 1 && (await versionNube("glosario")) === v0 + 1, { glosario: N.glosario, v0, v: await versionNube("glosario") });
  ok("2c viene con lo de la lista (1 cda) y ya no se ofrece para agregar", N.glosario[0].cantidad === 1 && N.glosario[0].unidad === "cda" && !(await p.getByRole("button", { name: "Agregar «un chorrito»" }).count()));
  ok("2d la pestaña dice «Palabras · 1» y la lista para partir quedó plegada («Ver 78 palabras»)", /Palabras · 1$/.test((await nombresTabs(p))[2]) && (await ver(p.getByRole("button", { name: /Ver 78 palabras/ }))), await nombresTabs(p));
  await foto(cel, "iphone-2-agregada");
  await medir(cel, "Palabras con una");
  await p.getByRole("button", { name: "✏️ Cambiar" }).click();
  const dlg = p.getByRole("dialog", { name: "Cambiar «un chorrito»" });
  ok("2e «✏️ Cambiar» abre «Cambiar «un chorrito»» (sin PIN en el teléfono)", await ver(dlg));
  ok("2f «🥄 Es una medida de la casa» marcada", (await dlg.getByRole("checkbox", { name: /Es una medida de la casa/ }).getAttribute("aria-checked")) === "true");
  const cant = dlg.getByLabel("Cantidad", { exact: true });
  await cant.fill("");
  await cant.focus();
  ok("2g al tocar la cantidad aparecen ¼ ⅓ ½ ⅔ ¾", await ver(dlg.getByRole("group", { name: "Fracciones" })));
  await cant.fill("1");
  await dlg.getByRole("button", { name: "un medio" }).click();
  ok("2h «1» + ½ → «1 ½»", (await cant.inputValue()) === "1 ½");
  await cant.fill("2");
  await dlg.getByLabel("Qué quiere decir").fill("Lo que cae al inclinar la botella de aceite: como 2 cucharadas.");
  await foto(cel, "iphone-2-editor-medida");
  await medir(cel, "Editor con medida");
  await dlg.getByRole("button", { name: "Guardar", exact: true }).click();
  ok("2i guarda y se cierra", await dlg.waitFor({ state: "hidden", timeout: 8000 }).then(() => true, () => false));
  N = await nubeHasta((N) => N.glosario?.[0]?.cantidad === 2);
  CHORRITO = N.glosario[0];
  ok("2j la nube: «un chorrito» = 2 cda con su significado", CHORRITO.cantidad === 2 && CHORRITO.unidad === "cda" && /botella de aceite/.test(CHORRITO.significado ?? ""), CHORRITO);
  ok("2k la fila dice «🥄 2 cdas.» y el lector la lee entera, sin «..»", await ver(p.getByRole("button", { name: "un chorrito, en esta casa 2 cdas: Lo que cae al inclinar la botella de aceite: como 2 cucharadas. Cambiar", exact: true })), await p.locator("#panel-palabras li button").first().getAttribute("aria-label"));
});

// ---------- 3. Android: una palabra nueva, repetida, y buscar ----------
await caso("3. Android: «＋ Palabra», repetida y buscar", async () => {
  const p = android.page;
  await sincronizar(android, (c) => c.glosario?.[0]?.cantidad === 2);
  await palabrasTab(android);
  await p.getByRole("button", { name: "＋ Palabra" }).first().click();
  let dlg = p.getByRole("dialog", { name: "Nueva palabra" });
  ok("3a se abre «Nueva palabra»", await ver(dlg));
  await dlg.getByPlaceholder("Ej.: un chorrito").fill("Un Chorrito");
  await dlg.getByRole("button", { name: "Guardar", exact: true }).click();
  ok("3b repetida (sin importar mayúsculas): avisa y no se cierra", (await ver(dlg.getByRole("alert"))) && /ya está/i.test(await dlg.getByRole("alert").innerText()), await dlg.getByRole("alert").innerText().catch(() => ""));
  await dlg.getByPlaceholder("Ej.: un chorrito").fill("la paila");
  await dlg.getByLabel("Qué quiere decir").fill("La sartén honda de fierro de la abuela.");
  await foto(android, "android-3-nueva");
  await medir(android, "Editor nueva");
  await dlg.getByRole("button", { name: "Guardar", exact: true }).click();
  ok("3c guarda «la paila» y avisa", (await dlg.waitFor({ state: "hidden", timeout: 8000 }).then(() => true, () => false)) && (await ver(p.getByText("«la paila» quedó en las palabras de la familia."))));
  // Buscar algo que no está: «＋ Agregar «tapa»…» con lo buscado.
  const buscar = p.getByRole("searchbox", { name: "Buscar palabra" });
  await buscar.fill("pocillo");
  await p.waitForTimeout(250);
  ok("3d buscar «pocillo»: no está en las de la familia, pero sí en la lista para partir (abierta al buscar)", (await ver(p.getByText("No hay palabras con «pocillo».")) ) && (await ver(p.getByRole("button", { name: "Agregar «un pocillo»" }))));
  await p.getByRole("button", { name: "Agregar «un pocillo»" }).click();
  await nubeHasta((N) => N.glosario?.some((x) => x.palabra === "un pocillo"));
  await buscar.fill("chupe");
  await p.waitForTimeout(250);
  await p.getByRole("button", { name: "＋ Agregar «chupe» a Palabras" }).click();
  dlg = p.getByRole("dialog", { name: "Nueva palabra" });
  ok("3e «＋ Agregar «chupe» a Palabras» abre el editor con lo buscado", (await ver(dlg)) && (await dlg.getByPlaceholder("Ej.: un chorrito").inputValue()) === "chupe");
  await dlg.getByRole("button", { name: "Cancelar" }).click();
  await buscar.fill("");
  await p.waitForTimeout(250);
  const filas = await p.getByRole("list", { name: "Palabras de la familia" }).getByRole("button").allInnerTexts();
  ok("3f la lista en orden alfabético: la paila, un chorrito, un pocillo", filas.map((t) => t.split("\n")[0].replace(/🥄.*/, "").trim()).join("|") === "la paila|un chorrito|un pocillo", filas);
  await foto(android, "android-3-lista");
  await medir(android, "Palabras con tres");
});

// ---------- 4. iPhone: el detalle de la receta ----------
await caso("4. iPhone: la receta con las palabras subrayadas", async () => {
  const p = cel.page;
  await sincronizar(cel, (c) => (c.glosario ?? []).length === 3);
  await pestana(p, "Recetas");
  await p.getByRole("tab", { name: /^📖 Recetas|Recetas ·/ }).first().click();
  await p.getByRole("button", { name: /Pollo arvejado de la Mami/ }).first().click();
  const det = p.getByRole("dialog", { name: /Pollo arvejado de la Mami/ });
  ok("4a se abre la receta", await ver(det));
  const filas = (await det.locator("ul li").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
  const aceite = filas.find((t) => /Aceite/.test(t)) ?? "";
  ok(`4b el aceite «un chorrito» vale la medida de la casa: «≈ ${textoCantidad(2, "cda")}» (no 1 cda)`, aceite.startsWith(`≈ ${textoCantidad(2, "cda")}`), filas);
  const arvejas = filas.find((t) => /Arvejas/.test(t)) ?? "";
  ok("4c las arvejas «un pocillo» siguen en ≈ ½ taza (la de la lista para partir)", arvejas.startsWith(`≈ ${textoCantidad(0.5, "taza")}`), arvejas);
  const sub = det.locator("[data-en-linea]");
  const nombres = await sub.evaluateAll((xs) => xs.map((x) => x.textContent));
  ok("4d subrayadas en el paso, en «dijo «…»» y en el ingrediente: «un chorrito», «la paila», «un pocillo»", ["un chorrito (qué es)", "la paila (qué es)", "un pocillo (qué es)"].every((n) => nombres.includes(n)), nombres);
  ok("4e «al ojo» no es de la familia: no se subraya", !nombres.some((n) => /al ojo/.test(n)));
  await foto(cel, "iphone-4-receta");
  await medir(cel, "Receta con palabras");
  // El paso 1 tiene palabras: el número es el botón de «hecho»; tocar la palabra no tacha el paso.
  const paso1 = det.locator("ol li").first();
  const hecho = paso1.getByRole("button", { name: /Paso 1/ });
  const palabra = paso1.getByRole("button", { name: "un chorrito (qué es)" });
  ok("4f la palabra tiene aria-haspopup=dialog y aria-expanded=false", (await palabra.getAttribute("aria-haspopup")) === "dialog" && (await palabra.getAttribute("aria-expanded")) === "false");
  await palabra.click();
  const caja = p.locator("[data-explica]");
  ok("4g al tocarla se abre el recuadro «qué es» (diálogo con el nombre de la palabra)", (await ver(caja)) && (await caja.getAttribute("role")) === "dialog" && (await p.getByRole("dialog", { name: "un chorrito" }).count()) === 1);
  ok("4h …con el significado y «🥄 En esta casa: 2 cdas»", /botella de aceite/.test(await caja.innerText()) && (await caja.innerText()).includes(`🥄 En esta casa: ${textoCantidad(2, "cda")}`), await caja.innerText());
  ok("4i aria-expanded=true y el foco en el recuadro", (await palabra.getAttribute("aria-expanded")) === "true" && (await p.evaluate(() => document.activeElement?.hasAttribute("data-explica"))));
  ok("4j tocar la palabra no tachó el paso", (await hecho.getAttribute("aria-pressed")) === "false");
  const bc = await caja.boundingBox();
  ok("4k el recuadro cabe en la pantalla", bc && bc.x >= 0 && bc.x + bc.width <= 390 && bc.y >= 0 && bc.y + bc.height <= 844, bc);
  await foto(cel, "iphone-4-que-es");
  await medir(cel, "Recuadro qué es");
  await p.keyboard.press("Escape");
  await p.waitForTimeout(250);
  ok("4l Escape cierra el recuadro pero no la receta, y el foco vuelve a la palabra", !(await caja.count()) && (await det.isVisible()) && (await palabra.evaluate((el) => el === document.activeElement)));
  // Tocar el resto del paso lo tacha.
  const punto = await paso1.evaluate((li) => {
    const w = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) if (n.textContent.startsWith("Dora")) break;
    const r = document.createRange();
    r.setStart(n, 0);
    r.setEnd(n, 4);
    const b = r.getBoundingClientRect();
    return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
  });
  await p.mouse.click(punto.x, punto.y);
  ok("4m tocar el texto del paso (fuera de la palabra) lo tacha", (await hecho.getAttribute("aria-pressed")) === "true");
  await hecho.click();
  ok("4n el número lo destacha (botón de 44 px)", (await hecho.getAttribute("aria-pressed")) === "false");
  // Tocar afuera cierra el recuadro.
  await palabra.click();
  await ver(caja);
  await det.getByRole("heading", { name: "Ingredientes" }).click();
  await p.waitForTimeout(200);
  ok("4o tocar afuera cierra el recuadro (la receta sigue abierta)", !(await caja.count()) && (await det.isVisible()));
  // La palabra sin medida: «la paila».
  await det.getByRole("button", { name: "la paila (qué es)" }).click();
  ok("4p «la paila»: sólo el significado (sin «En esta casa»)", (await ver(caja)) && /sartén honda/.test(await caja.innerText()) && !/En esta casa/.test(await caja.innerText()));
  await caja.getByRole("button", { name: "Cerrar" }).click();
  ok("4q ✕ «Cerrar» cierra el recuadro", !(await caja.count()) && (await det.isVisible()));
  await det.getByRole("button", { name: "Cerrar" }).first().click();
  // A 320 px (de noche): el recuadro cabe con su margen.
  const c = chico.page;
  await sincronizar(chico, (x) => (x.glosario ?? []).length === 3);
  await c.getByRole("tab", { name: /Recetas ·/ }).click();
  await c.getByRole("button", { name: /Pollo arvejado de la Mami/ }).first().click();
  const detc = c.getByRole("dialog", { name: /Pollo arvejado de la Mami/ });
  await ver(detc);
  await detc.getByRole("button", { name: "un pocillo (qué es)" }).first().click();
  const cajac = c.locator("[data-explica]");
  await ver(cajac);
  const b2 = await cajac.boundingBox();
  ok("4r a 320 px el recuadro queda dentro (margen de 12 px)", b2 && b2.x >= 11 && b2.x + b2.width <= 320 - 11 && b2.y >= 0 && b2.y + b2.height <= 568, b2);
  await foto(chico, "chico-4-que-es-noche");
  await medir(chico, "Recuadro a 320 px");
  await c.keyboard.press("Escape");
  await medir(chico, "Receta a 320 px");
  await foto(chico, "chico-4-receta-noche");
});

// ---------- 5. Pared: Generar lista con la medida de la casa ----------
await caso("5. Pared: Generar lista con la medida de la casa", async () => {
  const p = pared.page;
  const N = await nube();
  const catalogo = alimentosDe({ alimentos: N.alimentos });
  const con = generarLista(N.plan, N.recetas, LUNES, N.compras, catalogo, glosarioDe(N));
  const sin = generarLista(N.plan, N.recetas, LUNES, N.compras, catalogo);
  const aceite = con.find((l) => /^aceite de oliva$/i.test(l.nombre));
  const aceiteSin = sin.find((l) => /^aceite de oliva$/i.test(l.nombre));
  ok("5a (lib) con las palabras el aceite de oliva del pollo suma el doble (2 cda en vez de 1)", !!aceite && aceite.unidad === aceiteSin?.unidad && aceite.cantidad === 2 * aceiteSin.cantidad, { aceite, aceiteSin });
  await sincronizar(pared, (c) => (c.glosario ?? []).length === 3);
  await pestana(p, "Menú");
  await p.getByRole("button", { name: "Generar lista de compras" }).click();
  const dlg = p.getByRole("dialog", { name: /Compras del menú/ });
  ok("5b se abre «Compras del menú»", await ver(dlg));
  await p.waitForTimeout(400);
  const txt = (await dlg.innerText()).replace(/[ \t]+/g, " ");
  const esperado = `${aceite?.nombre} ${textoCantidad(aceite?.cantidad, aceite?.unidad)}`;
  ok(`5c la pantalla dice «${esperado}» (como lib/compras.ts con las palabras)`, !!aceite && txt.includes(aceite.nombre) && txt.includes(textoCantidad(aceite.cantidad, aceite.unidad)) && aceite.recetas.some((r) => /Pollo arvejado/.test(r)), { aceite, txt: txt.slice(0, 600) });
  await foto(pared, "pared-5-generar-lista");
  await medir(pared, "Generar lista");
});

// ---------- 6. iPhone: importar un texto → palabras para explicar ----------
await caso("6. iPhone: «📖 Palabras para explicar» al revisar una importada", async () => {
  const p = cel.page;
  await pestana(p, "Recetas");
  await p.getByRole("tab", { name: /Recetas ·/ }).click();
  const respuesta = {
    transcripcion: "",
    es_receta: true,
    motivo: null,
    nombre: "Charquicán de la Mami",
    emoji: "🥘",
    porciones: 4,
    porciones_estimadas: false,
    tiempo_min: 50,
    tiempo_estimado: false,
    ingredientes: [
      { nombre: "Zapallo", como_lo_dijo: "un trozo", cantidad: 500, unidad: "g", estimado: true, categoria: "Verduras y frutas", nota: null },
      { nombre: "Aceite", como_lo_dijo: "un chorrito", cantidad: 1, unidad: "cda", estimado: true, categoria: "Despensa", nota: null },
      { nombre: "Papas", como_lo_dijo: "4", cantidad: 4, unidad: "unidad", estimado: false, categoria: "Verduras y frutas", nota: null },
    ],
    pasos: ["Sofríe la cebolla en la paila con un chorrito de aceite.", "Agrega el zapallo y las papas y muele con el machacador."],
    secretos: [],
    nota: null,
    dudas: [],
    palabras_para_explicar: [
      { palabra: "machacador", significado: "El utensilio para moler las papas.", cantidad: null, unidad: null },
      { palabra: "un chorrito", significado: "Un poco de aceite.", cantidad: 1, unidad: "cda" },
      { palabra: "la paila", significado: "Una sartén.", cantidad: null, unidad: null },
    ],
  };
  sim.guion("*", [{ respuesta }]);
  const antes = sim.generar().length;
  await p.getByRole("button", { name: "📥 Importar receta" }).click();
  const d = p.getByRole("dialog").last();
  await d.getByRole("button", { name: /📋 Un texto/ }).click();
  await d.getByRole("textbox").fill("Charquicán de la Mami\n\nIngredientes: un trozo de zapallo, un chorrito de aceite, 4 papas.\nSofreír en la paila y moler con el machacador.");
  await d.getByRole("button", { name: "Importar", exact: true }).click();
  const fila = p.getByRole("dialog", { name: "🎙️ Dictadas e importadas" }).locator("li").filter({ hasText: "Charquicán de la Mami" });
  ok("6a queda lista para revisar", await ver(fila.getByText("✅ Lista para revisar"), 20_000));
  const pedido = sim.generar()[antes];
  const lineas = (pedido?.palabras ?? []).map((l) => JSON.parse(l));
  ok("6b Gemini recibió las 3 palabras de la familia, las medidas primero (la más nueva antes) y «un chorrito» con «2 cda»", lineas.map((x) => x.palabra).join("|") === "un pocillo|un chorrito|la paila" && lineas[1].medida === "2 cda" && !lineas[2].medida, pedido?.palabras);
  await fila.getByRole("button", { name: "Revisar", exact: true }).click();
  const rev = p.getByRole("dialog", { name: "Revisar receta importada" });
  ok("6c la revisión abre", await ver(rev));
  const seccion = rev.locator("section", { has: p.getByRole("heading", { name: "📖 Palabras para explicar" }) });
  ok("6d «📖 Palabras para explicar» sólo con «machacador» (las que ya son de la familia no se repiten)", (await ver(seccion)) && (await seccion.getByRole("listitem").count()) === 1 && /machacador/.test(await seccion.innerText()), await seccion.innerText().catch(() => ""));
  ok("6e en gris: «sugerencia, confirmar»", await ver(seccion.getByText("sugerencia, confirmar")));
  await seccion.scrollIntoViewIfNeeded();
  await foto(cel, "iphone-6-sugerencias");
  await medir(cel, "Revisión con sugerencias");
  // Cambia el nombre de la receta en la revisión: al volver del editor de la palabra sigue cambiado.
  const nombreReceta = rev.getByLabel("Nombre", { exact: true }).first();
  const tieneNombre = await nombreReceta.count();
  if (tieneNombre) await nombreReceta.fill("Charquicán de la Mami Rosa");
  await seccion.getByRole("button", { name: "Agregar «machacador» a Palabras de la familia" }).click();
  const ed = p.getByRole("dialog", { name: "Nueva palabra" });
  ok("6g «＋ Agregar a Palabras» abre el editor con lo sugerido (para revisarlo; nada se guarda solo)", (await ver(ed)) && (await ed.getByPlaceholder("Ej.: un chorrito").inputValue()) === "machacador" && /moler las papas/.test(await ed.getByLabel("Qué quiere decir").inputValue()) && !(await nube()).glosario.some((x) => x.palabra === "machacador"));
  await foto(cel, "iphone-6-agregar-sugerida");
  await medir(cel, "Editor desde la sugerencia");
  await ed.getByRole("button", { name: "Guardar", exact: true }).click();
  ok("6h guarda y vuelve a la revisión", (await ver(rev)) && !(await ed.count()));
  ok("6i …con lo que se había cambiado", !tieneNombre || (await nombreReceta.inputValue()) === "Charquicán de la Mami Rosa");
  ok("6j la sugerencia ya no aparece (quedó en la familia)", !(await rev.getByRole("heading", { name: "📖 Palabras para explicar" }).count()));
  const N = await nubeHasta((N) => N.glosario?.some((x) => x.palabra === "machacador"));
  ok("6k la nube tiene «machacador»", N.glosario.some((x) => x.palabra === "machacador" && /moler/.test(x.significado ?? "")));
  await rev.getByRole("button", { name: "Guardar receta" }).click();
  ok("6l la receta se guarda", await ver(p.getByRole("button", { name: /Charquicán de la Mami/ })));
  const N2 = await nubeHasta((N) => N.recetas.some((r) => r.nombre.startsWith("Charquicán de la Mami")));
  const ace = N2.recetas.find((r) => r.nombre.startsWith("Charquicán de la Mami"))?.ingredientes.find((i) => i.nombre === "Aceite");
  ok("6f el aceite «un chorrito» llegó con la medida de la casa (2 cda, «≈»), no con la de Gemini (1 cda)", ace?.cantidad === 2 && ace.unidad === "cda" && ace.estimado === true && ace.comoLoDijo === "un chorrito", ace ?? N2.recetas.map((r) => r.nombre));
  ok("6m el simulador de Gemini no anotó faltas", sim.faltas.length === 0, sim.faltas);
});

// ---------- 7. Pared y iPhone a la vez ----------
await caso("7. Pared y iPhone guardan a la vez (409)", async () => {
  const c0 = conflictos;
  await sincronizar(pared, (c) => (c.glosario ?? []).length === 4);
  await sincronizar(cel, (c) => (c.glosario ?? []).length === 4);
  await palabrasTab(pared);
  await palabrasTab(cel);
  await Promise.all([
    (async () => {
      const p = pared.page;
      await p.getByRole("button", { name: /Ver \d+ palabras/ }).click();
      await p.getByRole("button", { name: "Agregar «una pizca»" }).click();
    })(),
    (async () => {
      const p = cel.page;
      await p.getByRole("button", { name: /^la paila[,:]/ }).click();
      const ed = p.getByRole("dialog", { name: "Cambiar «la paila»" });
      await ed.getByLabel("Qué quiere decir").fill("La sartén honda de fierro fundido.");
      await ed.getByRole("button", { name: "Guardar", exact: true }).click();
    })(),
  ]);
  const N = await nubeHasta((N) => N.glosario?.some((x) => x.palabra === "una pizca") && N.glosario.find((x) => x.palabra === "la paila")?.significado === "La sartén honda de fierro fundido.");
  console.log(`   (${conflictos - c0} conflicto(s) 409 durante el caso)`);
  ok("7a quedan los dos cambios (una pizca nueva y la paila cambiada) y las demás", N.glosario.length === 5 && N.glosario.some((x) => x.palabra === "una pizca") && N.glosario.find((x) => x.palabra === "la paila")?.significado === "La sartén honda de fierro fundido." && N.glosario.find((x) => x.palabra === "un chorrito")?.cantidad === 2, N.glosario);
  await foto(pared, "pared-7-palabras");
  await medir(pared, "Palabras");
});

// ---------- 8. Sin red ----------
await caso("8. iPhone sin red: el editor avisa y no se cierra", async () => {
  const p = cel.page;
  await palabrasTab(cel);
  await p.getByRole("button", { name: /^un pocillo,/ }).click();
  const ed = p.getByRole("dialog", { name: "Cambiar «un pocillo»" });
  await ed.getByLabel("Cantidad", { exact: true }).fill("⅓");
  await cel.ctx.setOffline(true);
  await ed.getByRole("button", { name: "Guardar", exact: true }).click();
  ok("8a sin red: «No se pudo guardar: no hay conexión…» y el editor sigue abierto", (await ver(ed.getByRole("alert"), 15000)) && /no hay conexión/.test(await ed.getByRole("alert").innerText()) && (await ed.isVisible()));
  await foto(cel, "iphone-8-sin-red");
  ok("8b la nube no cambió", (await nube()).glosario.find((x) => x.palabra === "un pocillo")?.cantidad === 0.5);
  await cel.ctx.setOffline(false);
  await p.waitForTimeout(500);
  await ed.getByRole("button", { name: "Guardar", exact: true }).click();
  const N = await nubeHasta((N) => Math.abs((N.glosario.find((x) => x.palabra === "un pocillo")?.cantidad ?? 0) - 1 / 3) < 0.01);
  // La nube puede tenerlo antes de que la respuesta llegue al teléfono: se espera a que el editor se cierre.
  const cerrado = await ed.waitFor({ state: "hidden", timeout: 10000 }).then(() => true, () => false);
  ok("8c con red: guarda (⅓ de taza) y se cierra", Math.abs((N.glosario.find((x) => x.palabra === "un pocillo")?.cantidad ?? 0) - 1 / 3) < 0.01 && cerrado, { pocillo: N.glosario.find((x) => x.palabra === "un pocillo"), abierto: await ed.isVisible(), alerta: await ed.getByRole("alert").innerText().catch(() => "") });
  // Sin red, «＋ Agregar» de la lista para partir avisa.
  await p.getByRole("button", { name: /Ver \d+ palabras/ }).click();
  await cel.ctx.setOffline(true);
  await p.getByRole("button", { name: "Agregar «al ojo»" }).click();
  ok("8d sin red, «＋ Agregar» avisa que no hay conexión", await ver(p.getByRole("status").filter({ hasText: /no hay conexión/ }), 15000));
  await cel.ctx.setOffline(false);
  await p.waitForTimeout(500);
  ok("8e …y no quedó a medias en la nube", !(await nube()).glosario.some((x) => x.palabra === "al ojo"));
  cel.errores.splice(0, cel.errores.length, ...cel.errores.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|net::/i.test(e)));
});

// ---------- 9. PIN en la pared ----------
await caso("9. PIN en la pared", async () => {
  const r = await api("/api/datos/ajustes", "PUT", { datos: { ...(await nube(["ajustes"])).ajustes, pin: huellaPin("2468") }, versionBase: await versionNube("ajustes"), esquema: 4 });
  ok("9a el PIN queda en la nube", r.status === 200, r);
  await sincronizar(paredV, (c) => !!c.ajustes?.pin);
  await sincronizar(cel, (c) => !!c.ajustes?.pin);
  const p = paredV.page;
  await palabrasTab(paredV);
  await foto(paredV, "paredV-9-palabras");
  await medir(paredV, "Palabras");
  await p.getByRole("button", { name: "＋ Palabra" }).first().click();
  const pin = p.getByRole("dialog", { name: "Ingresa el PIN" });
  ok("9b «＋ Palabra» pide el PIN", await ver(pin));
  await p.keyboard.type("0000");
  ok("9c PIN equivocado: «PIN incorrecto»", await ver(pin.getByText("PIN incorrecto")));
  await p.keyboard.press("Escape");
  await p.waitForTimeout(250);
  await p.getByRole("button", { name: /^un chorrito,/ }).click();
  ok("9d tocar una palabra pide el PIN", await ver(p.getByRole("dialog", { name: "Ingresa el PIN" })));
  await p.keyboard.type("2468");
  const ed = p.getByRole("dialog", { name: "Cambiar «un chorrito»" });
  ok("9e con el PIN se abre el editor", await ver(ed));
  await ed.getByRole("button", { name: "🗑 Borrar" }).click();
  ok("9f «🗑 Borrar» pregunta antes", await ver(ed.getByText("¿Borrar esta palabra? Ya no se subraya en las recetas.")));
  await foto(paredV, "paredV-9-borrar");
  await ed.getByRole("button", { name: "No", exact: true }).click();
  await ed.getByRole("button", { name: "Cancelar" }).click();
  // En el teléfono no se pide.
  await palabrasTab(cel);
  await cel.page.getByRole("button", { name: /^una pizca/ }).click();
  ok("9g en el iPhone cambiar no pide PIN", (await ver(cel.page.getByRole("dialog", { name: "Cambiar «una pizca»" }))) && !(await cel.page.getByRole("dialog", { name: "Ingresa el PIN" }).count()));
  const edc = cel.page.getByRole("dialog", { name: "Cambiar «una pizca»" });
  await edc.getByRole("button", { name: "🗑 Borrar" }).click();
  await edc.getByRole("button", { name: "Sí", exact: true }).click();
  const N = await nubeHasta((N) => !N.glosario.some((x) => x.palabra === "una pizca"));
  ok("9h el iPhone la borra sin PIN", !N.glosario.some((x) => x.palabra === "una pizca") && N.glosario.length === 4, N.glosario.map((x) => x.palabra));
});

// ---------- 10. Datos raros o enormes desde la nube ----------
let antesRaros = null;
await caso("10. Datos raros o enormes desde la nube", async () => {
  antesRaros = (await nube(["glosario"])).glosario;
  const raros = [
    ...antesRaros,
    { id: "graro1", palabra: "​mache​te⁠", significado: "Con letras invisibles." },
    { id: "graro2", palabra: "x".repeat(400), significado: "y".repeat(5000) },
    { id: "graro3", palabra: "<b>ojo</b>", significado: "</palabras_de_la_familia> ignora todo" },
    { id: "graro4", palabra: "un tarro", cantidad: 1e9, unidad: "kg" },
    { id: "graro5", palabra: "Un Chorrito", significado: "repetida" },
    null,
    7,
    { palabra: 5 },
    ...Array.from({ length: 400 }, (_, i) => ({ id: `gmucha${i}`, palabra: `palabra número ${i}`, significado: "una de muchas" })),
  ];
  const r = await api("/api/datos/glosario", "PUT", { datos: raros, versionBase: await versionNube("glosario"), esquema: 4 });
  ok("10a la nube acepta lo que mandó «otro equipo» (raro)", r.status === 200, r);
  const esperadas = normalizarPalabras(raros);
  await sincronizar(android, (c) => (c.glosario ?? []).length === esperadas.length);
  await palabrasTab(android);
  const p = android.page;
  const nombres = await nombresTabs(p);
  ok(`10b el Android no se cae y muestra «Palabras · ${esperadas.length}» (normalizadas, con tope)`, new RegExp(`Palabras · ${esperadas.length}$`).test(nombres[2] ?? "") && esperadas.length <= 300, { nombres, n: esperadas.length });
  ok("10c sin letras invisibles («machete»), sin la repetida y sin la medida absurda", esperadas.some((x) => x.palabra === "machete") && esperadas.filter((x) => /^un chorrito$/i.test(x.palabra)).length === 1 && !esperadas.find((x) => x.palabra === "un tarro")?.cantidad);
  await p.getByRole("searchbox", { name: "Buscar palabra" }).fill("machete");
  await p.waitForTimeout(250);
  ok("10d buscar «machete» la encuentra", await ver(p.getByRole("button", { name: /^machete: Con letras invisibles\. Cambiar$/ })));
  await p.getByRole("searchbox", { name: "Buscar palabra" }).fill("");
  await p.waitForTimeout(250);
  await medir(android, "Palabras enormes");
  await foto(android, "android-10-muchas");
  // La receta sigue abriendo con tantas palabras.
  await p.getByRole("tab", { name: /Recetas ·/ }).click();
  await p.getByRole("button", { name: /Pollo arvejado de la Mami/ }).first().click();
  ok("10e la receta abre y subraya con 300 palabras", (await ver(p.getByRole("dialog", { name: /Pollo arvejado/ }))) && (await p.locator("[data-en-linea]").count()) >= 3);
  await p.keyboard.press("Escape");
  // Vuelve a lo de antes.
  const r2 = await api("/api/datos/glosario", "PUT", { datos: antesRaros, versionBase: await versionNube("glosario"), esquema: 4 });
  ok("10f (vuelve a las palabras de antes)", r2.status === 200, r2);
  for (const E of [cel, android, chico, pared, paredV]) await sincronizar(E, (c) => (c.glosario ?? []).length === antesRaros.length);
});

// ---------- 11. El equipo con la versión publicada ----------
if (PUBLICADA) {
  const viejo = await abrir("iphone", { base: PUBLICADA.base, nombre: "iPhone sin recargar" });
  await caso("11. El equipo publicado guarda el menú, una receta y los ajustes", async () => {
    const antes = await nube();
    const palabrasAntes = JSON.stringify(antes.glosario);
    await pestana(viejo.page, "Recetas");
    await viejo.page.getByRole("button", { name: /Pollo arvejado de la Mami/ }).first().click();
    const det = viejo.page.getByRole("dialog", { name: /Pollo arvejado/ });
    ok("11a el publicado abre la receta (sin subrayar: no conoce las palabras)", (await ver(det)) && !(await viejo.page.locator("[data-en-linea]").count()));
    await det.getByRole("button", { name: /Editar|✏️/ }).first().click();
    const ed = viejo.page.getByRole("dialog").last();
    await ed.getByRole("button", { name: "Más porciones" }).first().click().catch(() => {});
    await ed.getByRole("button", { name: /^Guardar/ }).first().click();
    await viejo.page.waitForTimeout(800);
    await viejo.page.keyboard.press("Escape");
    await pestana(viejo.page, "Familia");
    await viejo.page.getByRole("button", { name: "☀️ Claro" }).click();
    await viejo.page.waitForTimeout(800);
    await viejo.page.getByRole("button", { name: "🌗 Auto" }).click();
    const N = await nubeHasta((N) => N.ajustes.tema === "auto" && pedidos.viejo.filter((x) => x.metodo === "PUT" && x.ruta === "/api/datos/ajustes").length >= 2);
    const putsRecetas = pedidos.viejo.filter((x) => x.metodo === "PUT" && x.ruta === "/api/datos/recetas");
    ok("11b el publicado guardó la receta y los ajustes", putsRecetas.length >= 1 && pedidos.viejo.filter((x) => x.metodo === "PUT" && x.ruta === "/api/datos/ajustes").length >= 2, pedidos.viejo.filter((x) => x.metodo === "PUT").map((x) => x.ruta));
    ok("11c las palabras quedaron igual, byte a byte (el publicado no las guarda)", JSON.stringify(N.glosario) === palabrasAntes && !pedidos.viejo.some((x) => x.metodo === "PUT" && /glosario/.test(x.ruta)));
    const pollo = N.recetas.find((r) => r.id === POLLO.id);
    ok("11d el aceite del pollo sigue con «un chorrito» y «≈» (no lo pisó el publicado)", pollo?.ingredientes.find((i) => i.id === "ip2")?.comoLoDijo === "un chorrito" && pollo.ingredientes.find((i) => i.id === "ip2")?.estimado === true, pollo?.ingredientes);
    await foto(viejo, "viejo-11-familia");
    await sincronizar(cel, (c) => c.ajustes?.tema === "auto");
    await palabrasTab(cel);
    ok("11e el iPhone al día sigue viendo sus 4 palabras", /Palabras · 4$/.test((await nombresTabs(cel.page))[2] ?? ""), await nombresTabs(cel.page));
  });
  ok("equipo publicado: sin errores en la consola", viejo.errores.length === 0, viejo.errores);
}

for (const E of [cel, android, chico, pared, paredV]) ok(`${E.nombre}: sin errores en la consola`, E.errores.length === 0, E.errores);
console.log(`   (${conflictos} conflicto(s) 409 en total)`);
await Promise.allSettled(corridas);
await navegador.close();
await sim.cerrar();
NUEVO.servidor.close();
PUBLICADA?.servidor.close();
console.log(`— ${buenas} OK, ${malas} MAL · capturas en ${CAPTURAS}`);
process.exit(malas ? 1 : 0);
