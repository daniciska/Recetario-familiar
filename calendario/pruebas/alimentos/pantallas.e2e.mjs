// 🥛 Alimentos de la casa, las pantallas (parte 2), en un Chromium de verdad con la nube local (manual: no es *.test,
// correr.sh no la corre). Como pruebas/alimentos/navegador.e2e.mjs: un servidor en este proceso sirve la app compilada
// (out/) y /api/* con las funciones reales (Blobs en memoria, con demoras al azar); con --viejo, otro puerto sirve la
// versión publicada con la MISMA nube.
//
// La familia es una de antes (sin colección «alimentos» ni PIN) con cosas escritas a mano en el menú: «Yogur» en 3
// comidas y «Pera» en 2. Equipos: iPhone 390×844 desde el ícono (zona segura), Android 360×800, chico 320×568 de
// noche, pared 1280×800 y 800×1280, y (con --viejo) un iPhone con la versión publicada. Recorre:
//  1. iPhone: Recetas → «Alimentos · 17», el aviso plegado con lo escrito a mano y la lista por categoría.
//  2. iPhone: «＋ Alimento» «kiwi» (ícono y categoría solos, fracciones); el catálogo se guarda en la nube.
//  3. Android: cambia la leche a ¾ de taza y renombra «Café» (el menú dice el nombre nuevo); doble toque en Guardar.
//  4. Chico (de noche): borra «Galletas» («Está en 1 comida: quedará escrito como texto»).
//  5. Pared: «Revisar» → «Usar «Yogur» en las 3 comidas», «Pera» → «Convertir en alimento» (y en sus 2 comidas),
//     «No es un alimento» con «Deshacer».
//  6. iPhone: la colación del jueves con yogur (doble toque: uno solo) + plátano + «＋ Otro ítem» (kiwi) + manzana;
//     porciones de la última colación; «Más usados en la colación».
//  7. Android: el desayuno del jueves con «leche» buscada y «pan amasado» agregado desde el buscador.
//  8. Pared: el almuerzo del viernes (recetas primero), «agua» y «completos» como texto.
//  9. Pared: Generar lista con los alimentos y las recetas sumados (como lib/compras.ts), el pie «No van a la lista:
//     Agua» y lo escrito a mano sin marcar (un toque lo agrega).
// 10. Pared y iPhone a la vez: catálogo y menú (409 y reintento).
// 11. Sin red: el editor no se cierra y avisa; con red, guarda.
// 12. PIN en la pared (crear, cambiar y borrar lo piden; el teléfono no).
// 13. (--viejo) el equipo publicado guarda el menú y los ajustes: no se pierde ningún alimento ni «No es un alimento».
// En cada pantalla: sin desborde, toques ≥ 44 px, letra ≥ 13 px en el teléfono, sin errores en la consola. Capturas
// con deviceScaleFactor 2.
//
// Desde calendario/, con out/ recién compilado:
//   npm run build && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs \
//     pruebas/alimentos/pantallas.e2e.mjs [--puerto 9014] [--viejo <out de la versión publicada>] [--capturas <carpeta>]
// Usa --puerto y el siguiente (el viejo). Necesita Playwright. Imprime OK/MAL y sale con 1 si hubo algún MAL.

process.env.TZ = "America/Santiago"; // el mismo día que el navegador (timezoneId abajo)

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "../../servidor/comun.ts";
import { CLAVES } from "../../lib/datos/claves.ts";
import { estadoEjemplo } from "../../lib/ejemplo.ts";
import { hoy, lunesDe, sumarDias } from "../../lib/fechas.ts";
import { SEMANAS_TEXTOS, alimentosDe, resumenAlimento, resumenTextos, textoTotal, textosLibres } from "../../lib/alimentos.ts";
import { generarLista, noSeCompranDeSemana, textosSinCantidad } from "../../lib/compras.ts";
import { textoCantidad } from "../../lib/cantidades.ts";

const arg = (n, def) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : def;
};
const PUERTO = Number(arg("--puerto", "9014"));
const VIEJO = arg("--viejo", process.env.VIEJO ?? "");
const CAPTURAS = arg("--capturas", mkdtempSync(join(tmpdir(), "alimentos-pantallas-")));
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
const OUT = mkdtempSync(join(tmpdir(), "alimentos-pantallas-out-"));
cpSync(join(RAIZ, "out"), OUT, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

let buenas = 0;
let malas = 0;
const ok = (n, c, d) => {
  if (c) buenas++;
  else malas++;
  console.log(`${c ? "OK " : "MAL"} ${n}${!c && d !== undefined ? " · " + String(typeof d === "string" ? d : JSON.stringify(d)).replace(/\s+/g, " ").slice(0, 700) : ""}`);
};
async function caso(nombre, fn) {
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

// ---------- Servidor: la app (nueva o publicada) y /api/* con la misma nube ----------
const rutas = [];
for (const nombre of ["api-datos", "api-cambios", "api-salud", "api-equipos", "api-familia"]) {
  const m = await import(`../../netlify/functions/${nombre}.mts`);
  for (const patron of [m.config.path].flat()) rutas.push({ patron: patron.split("/"), fn: m.default });
}
function buscarRuta(pathname) {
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

let semilla = 29;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
globalThis.__blobsHook = async (op) => {
  if (op === "set" || op === "setJSON" || op === "get" || op === "getWithMetadata") await esperar(10 + Math.floor(azar() * 90));
};

// ---------- La familia en la nube ----------
reiniciarBlobs();
const FAM = { id: "fpantallas", nombre: "Familia Rojas" };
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
const inicial = { ...ej, ajustes: { ...ej.ajustes, pin: undefined }, plan: { ...ej.plan } };
delete inicial.alimentos;
// Lo escrito a mano antes de los alimentos: «Yogur» en 3 comidas (una con minúscula) y «Pera» en 2.
inicial.plan[k(1, "colacion")] = { texto: "Yogur", porciones: 2 };
inicial.plan[k(4, "colacion")] = { texto: "Yogur", porciones: 2 };
inicial.plan[k(3, "once")] = { texto: "yogur", porciones: 4 };
inicial.plan[k(1, "desayuno")] = { texto: "Pera", porciones: 4 };
inicial.plan[k(4, "desayuno")] = { texto: "Pera", porciones: 4 };
{
  const r = await api("/api/datos", "PUT", { estado: inicial, esquema: 4 });
  ok("la familia de prueba queda en la nube (sin «alimentos», con «Yogur» y «Pera» escritos a mano)", r.status === 200, r);
}
const itemsDe = (c) => (c ? [{ recetaId: c.recetaId, texto: c.texto, alimentoId: c.alimentoId }, ...(c.mas ?? [])] : []);
const alimentosEnPlan = (plan) => {
  const r = {};
  for (const [clave, c] of Object.entries(plan ?? {})) itemsDe(c).forEach((x, i) => x?.alimentoId && (r[`${clave}#${i}`] = x.alimentoId));
  return r;
};
const perdidos = (antes, despues) => Object.entries(antes).filter(([c, id]) => despues[c] !== id);
const desdeTextos = () => sumarDias(hoy(), -7 * SEMANAS_TEXTOS);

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
  // De noche (21:30 de hoy): el tema «auto» de la familia se pone oscuro.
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
async function alimentosTab(E) {
  await pestana(E.page, "Recetas");
  await E.page.getByRole("tab", { name: /Alimentos/ }).click();
  await E.page.waitForTimeout(300);
}
const NOMBRE_TIPO = { desayuno: "Desayuno", colacion: "Colación", almuerzo: "Almuerzo", once: "Once", cena: "Cena" };
const celda = (page, dia, tipo) => page.locator(`main button[aria-label^="${NOMBRE_TIPO[tipo]}:"]:visible`).nth(dia);
async function abrirComida(E, dia, tipo) {
  await celda(E.page, dia, tipo).click();
  const dlg = E.page.getByRole("dialog");
  await dlg.first().waitFor({ state: "visible", timeout: 5000 });
  await E.page.waitForTimeout(250);
  return dlg;
}
const copia = (page) =>
  page.evaluate((cl) => Object.fromEntries(cl.map((c) => [c, JSON.parse(localStorage.getItem("calendario-familiar:v1:" + c) ?? "null")])), ["plan", "alimentos", "compras", "ajustes"]);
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
  if (loc) await loc.screenshot({ path: archivo });
  else await E.page.screenshot({ path: archivo });
  console.log("   foto", archivo);
}
/** Desborde, toques chicos y letra chica (en el teléfono) de lo que se ve: el diálogo abierto o la pantalla. */
async function medir(E, nombre) {
  const r = await E.page.evaluate((movil) => {
    const raiz = [...document.querySelectorAll('[role="dialog"]')].pop() ?? document.querySelector("main") ?? document.body;
    const chicos = [];
    for (const el of raiz.querySelectorAll("button, a, [role=button], select, input")) {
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
        const b = el.getBoundingClientRect();
        if (!b.width || !b.height) continue;
        const fs = parseFloat(getComputedStyle(el).fontSize);
        if (fs < 13) letra.push(`${fs}px «${n.textContent.trim().slice(0, 30)}»`);
      }
    }
    const entradas = movil ? [...raiz.querySelectorAll("input, select, textarea")].filter((el) => el.getBoundingClientRect().width && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => el.getAttribute("aria-label") || el.placeholder || el.tagName) : [];
    return { desborde: document.documentElement.scrollWidth - window.innerWidth, chicos, letra: [...new Set(letra)], entradas };
  }, E.movil);
  ok(`${E.nombre} · ${nombre}: sin desborde, toques ≥ 44 px${E.movil ? ", letra ≥ 13 px y campos ≥ 16 px" : ""}`, r.desborde <= 0 && !r.chicos.length && !r.letra.length && !r.entradas.length, r);
}

const cel = await abrir("iphone", { nombre: "iPhone" });
const android = await abrir("android", { nombre: "Android" });
const chico = await abrir("chico", { nombre: "Celular chico (noche)" });
const pared = await abrir("pared", { nombre: "Pared" });
const paredV = await abrir("paredV", { nombre: "Pared vertical" });

// ---------- 1. iPhone: la sub-pestaña Alimentos ----------
await caso("1. iPhone: Recetas → Alimentos", async () => {
  const p = cel.page;
  await pestana(p, "Recetas");
  const tabs = p.getByRole("tab");
  const nombres = (await tabs.allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
  ok("1a sub-pestañas: «Recetas · 6», «Alimentos · 17» y (desde Palabras de la familia) «Palabras · 0»", nombres.length === 3 && /Recetas · 6$/.test(nombres[0]) && /Alimentos · 17$/.test(nombres[1]) && /Palabras · 0$/.test(nombres[2]), nombres);
  ok("1b el grupo de pestañas tiene nombre para el lector", (await p.getByRole("tablist").getAttribute("aria-label")) === "Qué ver en el Recetario");
  await p.getByRole("tab", { name: /Alimentos/ }).click();
  await p.waitForTimeout(300);
  ok("1c «Alimentos» queda elegida (aria-selected) y su panel visible", (await p.getByRole("tab", { name: /Alimentos/ }).getAttribute("aria-selected")) === "true" && (await ver(p.locator("#panel-alimentos"))));
  const N = await nube();
  const textos = textosLibres(N.plan, alimentosDe(N), { desde: desdeTextos(), ignorados: N.ajustes.textosIgnorados });
  const resumen = (await p.locator("#aviso-escritos").innerText()).replace(/\s+/g, " ").trim();
  ok(`1d el aviso plegado: «…podrían ser alimentos: ${resumenTextos(textos)}»`, resumen.endsWith(`podrían ser alimentos: ${resumenTextos(textos)}`) && textos.some((t) => t.texto === "Yogur" && t.n === 3) && textos.some((t) => t.texto === "Pera" && t.n === 2), { resumen, textos: textos.map((t) => `${t.texto}·${t.n}`) });
  ok("1e «Revisar» (plegado: aria-expanded=false) y sin filas a la vista", (await p.getByRole("button", { name: "Revisar" }).getAttribute("aria-expanded")) === "false" && !(await p.getByRole("button", { name: "No es un alimento" }).count()));
  const leche = alimentosDe(N).find((a) => a.id === "ali_leche");
  ok(`1f la leche: «${resumenAlimento(leche)}» (botón para cambiarla)`, await ver(p.getByRole("button", { name: `Leche: ${resumenAlimento(leche)}. Cambiar` })));
  ok("1g el agua dice «no va a la lista»", await ver(p.getByRole("button", { name: /^Agua: .*, no va a la lista\. Cambiar$/ })));
  const cats = await p.locator("#panel-alimentos section h2").allInnerTexts();
  ok("1h agrupados por categoría (Verduras y frutas primero)", cats.length >= 4 && /VERDURAS Y FRUTAS|Verduras y frutas/i.test(cats[0]), cats);
  await foto(cel, "iphone-1-alimentos");
  await medir(cel, "Alimentos");
  await p.getByRole("button", { name: "Revisar" }).click();
  await p.waitForTimeout(300);
  ok("1i «Revisar» abre las filas («Usar «Yogur»» para el que ya es alimento)", await ver(p.getByRole("button", { name: "Usar «Yogur»" })));
  await foto(cel, "iphone-1b-aviso-abierto");
  await medir(cel, "Aviso abierto");
  await p.getByRole("button", { name: "Ocultar" }).click();
});

// ---------- 2. iPhone: «＋ Alimento» ----------
let KIWI = null;
await caso("2. iPhone: «＋ Alimento» kiwi", async () => {
  const p = cel.page;
  await p.getByRole("button", { name: "＋ Alimento" }).click();
  const dlg = p.getByRole("dialog", { name: "Nuevo alimento" });
  ok("2a se abre «Nuevo alimento» (sin PIN en el teléfono)", await ver(dlg));
  await dlg.getByPlaceholder("Ej.: Kiwi").fill("kiwi");
  await p.waitForTimeout(200);
  ok("2b el ícono 🥝 se elige solo", (await dlg.getByRole("button", { name: "Ícono 🥝" }).getAttribute("aria-pressed")) === "true");
  ok("2c la categoría se adivina: Verduras y frutas", (await dlg.locator("select").first().inputValue()) === "Verduras y frutas");
  const cant = dlg.getByLabel("Cantidad por persona");
  await cant.fill("");
  await cant.focus();
  ok("2d al tocar la cantidad aparecen ¼ ⅓ ½ ⅔ ¾", await ver(dlg.getByRole("group", { name: "Fracciones" })));
  await cant.fill("1");
  await dlg.getByRole("button", { name: "un medio" }).click();
  ok("2e «1» + ½ → «1 ½»", (await cant.inputValue()) === "1 ½");
  await foto(cel, "iphone-2-editor-kiwi");
  await medir(cel, "Editor nuevo");
  await cant.fill("1");
  await dlg.getByRole("button", { name: "Guardar", exact: true }).click();
  ok("2f guarda y se cierra", await dlg.waitFor({ state: "hidden", timeout: 8000 }).then(() => true, () => false));
  ok("2g avisa «quedó en tus alimentos» (con mayúscula: «kiwi» → «Kiwi»)", await ver(p.getByText(/^«Kiwi» quedó en tus alimentos\.$/)));
  const N = await nubeHasta((N) => (N.alimentos ?? []).some((a) => a.nombre === "Kiwi"));
  KIWI = (N.alimentos ?? []).find((a) => a.nombre === "Kiwi");
  ok("2h la nube tiene el catálogo: los 17 de siempre + Kiwi (🥝, 1 por persona, frutas)", N.alimentos?.length === 18 && KIWI?.emoji === "🥝" && KIWI.porPersona === 1 && KIWI.unidad === "unidad" && KIWI.categoria === "Verduras y frutas", { n: N.alimentos?.length, KIWI });
  ok("2i la pestaña dice «Alimentos · 18»", /Alimentos · 18/.test((await p.getByRole("tab", { name: /Alimentos/ }).innerText()).replace(/\s+/g, " ")));
});

// ---------- 3. Android: cambiar la leche y renombrar el café ----------
await caso("3. Android: cambiar y renombrar", async () => {
  const p = android.page;
  await sincronizar(android, (c) => (c.alimentos ?? []).some((a) => a.nombre === "Kiwi"));
  await alimentosTab(android);
  ok("3a el Android ve el kiwi", await ver(p.getByRole("button", { name: /^Kiwi: / })));
  await p.getByRole("button", { name: /^Leche: / }).click();
  let dlg = p.getByRole("dialog", { name: "Cambiar «Leche»" });
  ok("3b se abre «Cambiar «Leche»»", await ver(dlg));
  const cant = dlg.getByLabel("Cantidad por persona");
  await cant.fill("");
  await cant.focus();
  await dlg.getByRole("button", { name: "tres cuartos" }).click();
  ok("3c ¾ con el botón", (await cant.inputValue()) === "¾");
  await foto(android, "android-3-editor-leche");
  await medir(android, "Editor leche");
  // Doble toque en Guardar: un solo cambio.
  const v0 = await versionNube("alimentos");
  await dlg.getByRole("button", { name: "Guardar", exact: true }).dblclick();
  let N = await nubeHasta((N) => N.alimentos?.find((a) => a.id === "ali_leche")?.porPersona === 0.75);
  ok("3d la leche queda en ¾ de taza por persona (se compra en litros)", N.alimentos.find((a) => a.id === "ali_leche")?.porPersona === 0.75 && N.alimentos.find((a) => a.id === "ali_leche")?.compra?.unidad === "l");
  await esperar(800);
  ok("3e doble toque: un solo guardado", (await versionNube("alimentos")) === v0 + 1, { v0, v: await versionNube("alimentos") });
  await p.getByRole("button", { name: /^Café: / }).click();
  dlg = p.getByRole("dialog", { name: "Cambiar «Café»" });
  await dlg.getByPlaceholder("Ej.: Kiwi").fill("Café de grano");
  await dlg.getByRole("button", { name: "Guardar", exact: true }).click();
  N = await nubeHasta((N) => N.alimentos?.find((a) => a.id === "ali_cafe")?.nombre === "Café de grano" && itemsDe(N.plan[k(5, "desayuno")])[3]?.texto === "Café de grano");
  ok("3f «Café» → «Café de grano» en el catálogo", N.alimentos.find((a) => a.id === "ali_cafe")?.nombre === "Café de grano");
  ok("3g …y el menú dice el nombre nuevo (sábado, desayuno)", itemsDe(N.plan[k(5, "desayuno")])[3]?.alimentoId === "ali_cafe" && itemsDe(N.plan[k(5, "desayuno")])[3]?.texto === "Café de grano", itemsDe(N.plan[k(5, "desayuno")]));
});

// ---------- 4. Chico, de noche: borrar «Galletas» ----------
await caso("4. Chico (noche): borrar Galletas", async () => {
  const p = chico.page;
  ok("4a está de noche", (await p.evaluate(() => document.documentElement.dataset.tema)) === "noche");
  await sincronizar(chico, (c) => (c.alimentos ?? []).some((a) => a.nombre === "Café de grano"));
  await alimentosTab(chico);
  await foto(chico, "chico-4-alimentos");
  await medir(chico, "Alimentos");
  await p.getByRole("button", { name: /^Galletas: / }).click();
  const dlg = p.getByRole("dialog", { name: "Cambiar «Galletas»" });
  await dlg.getByRole("button", { name: "🗑 Borrar" }).click();
  ok("4b pregunta: «Está en 1 comida: quedará escrito como texto. ¿Borrar?»", await ver(dlg.getByText("Está en 1 comida: quedará escrito como texto. ¿Borrar?")));
  await foto(chico, "chico-4-borrar");
  await medir(chico, "Confirmar borrar");
  await dlg.getByRole("button", { name: "Sí", exact: true }).click();
  const N = await nubeHasta((N) => N.alimentos && !N.alimentos.some((a) => a.id === "ali_galletas"));
  ok("4c el catálogo ya no tiene galletas", !N.alimentos.some((a) => a.id === "ali_galletas"));
  const col = itemsDe(N.plan[k(0, "colacion")]);
  ok("4d en el menú queda escrito «Galletas» (como texto)", col[2]?.texto === "Galletas", col);
  await pestana(p, "Menú");
  const etiqueta = (await celda(p, 0, "colacion").getAttribute("aria-label")) ?? "";
  ok("4e la celda del lunes sigue diciendo «Galletas»", /Galletas/.test(etiqueta), etiqueta);
});

// ---------- 5. Pared: el aviso de lo escrito a mano ----------
let PERA = null;
await caso("5. Pared: convertir lo escrito a mano", async () => {
  const p = pared.page;
  await sincronizar(pared, (c) => (c.alimentos ?? []).length > 0 && !c.alimentos.some((a) => a.id === "ali_galletas"));
  await alimentosTab(pared);
  await foto(pared, "pared-5-alimentos");
  await p.getByRole("button", { name: "Revisar" }).click();
  await p.waitForTimeout(300);
  const sec = p.locator('section[aria-labelledby="aviso-escritos"]');
  if (await sec.getByRole("button", { name: /^Ver los \d+$/ }).count()) await sec.getByRole("button", { name: /^Ver los \d+$/ }).click();
  await foto(pared, "pared-5-aviso");
  // «Usar «Yogur»» en las 3 comidas.
  await sec.getByRole("button", { name: "Usar «Yogur»" }).click();
  const q = p.getByRole("dialog", { name: "🥣 Yogur" });
  ok("5a pregunta «Usar «Yogur» en las 3 comidas donde está escrito»", await ver(q.getByRole("button", { name: "Usar «Yogur» en las 3 comidas donde está escrito" })));
  await foto(pared, "pared-5-usar-yogur");
  await q.getByRole("button", { name: "Usar «Yogur» en las 3 comidas donde está escrito" }).dblclick();
  let N = await nubeHasta((N) => [k(1, "colacion"), k(4, "colacion"), k(3, "once")].every((c) => N.plan[c]?.alimentoId === "ali_yogur"));
  ok("5b las 3 comidas quedan con el alimento (la de minúscula dice «Yogur»)", [k(1, "colacion"), k(4, "colacion"), k(3, "once")].every((c) => N.plan[c]?.alimentoId === "ali_yogur" && N.plan[c]?.texto === "Yogur"), [k(1, "colacion"), k(4, "colacion"), k(3, "once")].map((c) => N.plan[c]));
  ok("5c avisa «Listo: «Yogur» quedó en 3 comidas del menú.»", await ver(p.getByText("Listo: «Yogur» quedó en 3 comidas del menú.")));
  // «Pera» → «Convertir en alimento».
  await sec.locator("li").filter({ hasText: /^Pera/ }).getByRole("button", { name: "Convertir en alimento" }).click();
  const ed = p.getByRole("dialog", { name: "Nuevo alimento" });
  ok("5d el editor parte con «Pera» y 🍐", (await ed.getByPlaceholder("Ej.: Kiwi").inputValue()) === "Pera" && (await ed.getByRole("button", { name: "Ícono 🍐" }).getAttribute("aria-pressed")) === "true");
  await ed.getByRole("button", { name: "Guardar", exact: true }).click();
  const q2 = p.getByRole("dialog", { name: "🍐 Pera" });
  ok("5e al guardar ofrece «Usar «Pera» en las 2 comidas donde está escrito»", await ver(q2.getByRole("button", { name: "Usar «Pera» en las 2 comidas donde está escrito" })));
  await q2.getByRole("button", { name: "Usar «Pera» en las 2 comidas donde está escrito" }).click();
  N = await nubeHasta((N) => (N.alimentos ?? []).some((a) => a.nombre === "Pera") && N.plan[k(1, "desayuno")]?.alimentoId && N.plan[k(4, "desayuno")]?.alimentoId);
  PERA = N.alimentos.find((a) => a.nombre === "Pera");
  ok("5f «Pera» en el catálogo y en sus 2 comidas", !!PERA && N.plan[k(1, "desayuno")]?.alimentoId === PERA.id && N.plan[k(4, "desayuno")]?.alimentoId === PERA.id, { PERA, a: N.plan[k(1, "desayuno")], b: N.plan[k(4, "desayuno")] });
  // «No es un alimento» con «Deshacer».
  const fila = sec.locator("li").filter({ hasText: /^Ensalada chilena ·/ });
  await fila.getByRole("button", { name: "No es un alimento" }).click();
  ok("5g avisa con «↩ Deshacer»", await ver(p.getByText("«Ensalada chilena» ya no aparece aquí.")));
  N = await nubeHasta((N) => N.ajustes?.textosIgnorados?.includes("Ensalada chilena"));
  ok("5h queda en los ajustes de la familia", N.ajustes.textosIgnorados?.join() === "Ensalada chilena", N.ajustes.textosIgnorados);
  await p.getByRole("button", { name: "↩ Deshacer" }).click();
  N = await nubeHasta((N) => !N.ajustes?.textosIgnorados);
  ok("5i «Deshacer» lo vuelve a ofrecer", !N.ajustes.textosIgnorados && (await ver(sec.locator("li").filter({ hasText: /^Ensalada chilena ·/ }))));
  await sec.locator("li").filter({ hasText: /^Ensalada chilena ·/ }).getByRole("button", { name: "No es un alimento" }).click();
  N = await nubeHasta((N) => N.ajustes?.textosIgnorados?.includes("Ensalada chilena"));
  ok("5j otra vez «No es un alimento»: ya no está en el aviso", N.ajustes.textosIgnorados?.join() === "Ensalada chilena" && !(await sec.locator("li").filter({ hasText: /^Ensalada chilena ·/ }).count()));
  const resumen = (await p.locator("#aviso-escritos").innerText()).replace(/\s+/g, " ");
  ok("5k el aviso ya no tiene Yogur, Pera ni Ensalada chilena", !/Yogur ·|Pera ·|Ensalada chilena ·/.test(resumen), resumen);
  await foto(pared, "pared-5-aviso-despues");
});

// ---------- 6. iPhone: la colación del jueves ----------
const JUE_COL = k(3, "colacion");
await caso("6. iPhone: colación con yogur, plátano, kiwi y manzana", async () => {
  const p = cel.page;
  await sincronizar(cel, (c) => (c.alimentos ?? []).some((a) => a.nombre === "Pera"));
  await pestana(p, "Menú");
  const dlg = await abrirComida(cel, 3, "colacion");
  ok("6a parte con las porciones de la última colación (2)", (await dlg.getByRole("group", { name: /^porciones: / }).getAttribute("aria-label")) === "porciones: 2");
  ok("6b «Más usados en la colación» con alimentos (antes que las recetas)", await ver(dlg.getByText("Más usados en la colación")));
  const orden = await dlg.evaluate((el) => {
    const t = el.innerText;
    return [t.indexOf("Más usados en la colación"), t.indexOf("📖 Recetas")];
  });
  ok("6c alimentos primero en la colación", orden[0] >= 0 && (orden[1] < 0 || orden[0] < orden[1]), orden);
  await foto(cel, "iphone-6-colacion");
  await medir(cel, "Colación");
  // Doble toque rápido en «Yogur» (verificación final): el primero lo pone y pasa al ítem 2, y el botón queda en el
  // mismo lugar; el segundo no lo pone también ahí (la lista lo contaría doble).
  await dlg.getByRole("button", { name: "Yogur", exact: true }).dblclick();
  await p.waitForTimeout(400);
  await nubeHasta((N) => itemsDe(N.plan[JUE_COL]).some((x) => x?.alimentoId === "ali_yogur"));
  await esperar(1500); // por si el segundo toque guardó después
  const N0 = await nube();
  ok("6c2 doble toque en «Yogur»: queda en un solo espacio", itemsDe(N0.plan[JUE_COL]).filter((x) => x?.alimentoId === "ali_yogur").length === 1, itemsDe(N0.plan[JUE_COL]));
  ok("6c3 …y el ítem 2 sigue elegido y vacío", (await dlg.getByRole("button", { name: /Plátano/ }).count()) > 0 && !itemsDe(N0.plan[JUE_COL])[1]?.alimentoId, itemsDe(N0.plan[JUE_COL]));
  await dlg.getByRole("button", { name: "Plátano", exact: true }).click();
  await p.waitForTimeout(400);
  await dlg.getByRole("button", { name: "＋ Otro ítem" }).click();
  await p.waitForTimeout(300);
  await dlg.getByRole("searchbox", { name: "Buscar receta o alimento" }).fill("kiw");
  await p.waitForTimeout(300);
  await dlg.getByRole("button", { name: "Kiwi", exact: true }).click();
  await p.waitForTimeout(400);
  const txt = (await dlg.innerText()).replace(/\s+/g, " ");
  ok("6d los espacios muestran «2 en total» para cada alimento", (txt.match(/2 en total/g) ?? []).length >= 3, txt.slice(0, 400));
  await foto(cel, "iphone-6-colacion-llena");
  await dlg.getByRole("button", { name: "Manzana", exact: true }).click(); // el último espacio libre: se cierra sola
  const N = await nubeHasta((N) => itemsDe(N.plan[JUE_COL]).filter((x) => x?.alimentoId).length === 4);
  const it = itemsDe(N.plan[JUE_COL]);
  ok("6e la colación: yogur, plátano, manzana, kiwi (4 espacios, para 2)", it.map((x) => x?.alimentoId).join() === `ali_yogur,ali_platano,ali_manzana,${KIWI?.id}` && N.plan[JUE_COL].porciones === 2, { it, p: N.plan[JUE_COL]?.porciones });
  const etiqueta = (await celda(p, 3, "colacion").getAttribute("aria-label")) ?? "";
  ok("6f la fila dice «Colación: Yogur, Plátano, Manzana, Kiwi»", etiqueta.startsWith("Colación: Yogur, Plátano, Manzana, Kiwi"), etiqueta);
  await celda(p, 3, "colacion").scrollIntoViewIfNeeded();
  await foto(cel, "iphone-6-menu");
  await medir(cel, "Menú");
});

// ---------- 7. Android: el desayuno del jueves ----------
const JUE_DES = k(3, "desayuno");
let PAN = null;
await caso("7. Android: desayuno con leche y «pan amasado» nuevo", async () => {
  const p = android.page;
  await sincronizar(android, (c) => itemsDe(c.plan?.[JUE_COL]).filter((x) => x?.alimentoId).length === 4);
  await pestana(p, "Menú");
  const dlg = await abrirComida(android, 3, "desayuno");
  ok("7a parte con las porciones del último desayuno (4)", (await dlg.getByRole("group", { name: /^porciones: / }).getAttribute("aria-label")) === "porciones: 4");
  const buscar = dlg.getByRole("searchbox", { name: "Buscar receta o alimento" });
  await buscar.fill("lech");
  await p.waitForTimeout(300);
  ok("7b «lech» encuentra el alimento «Leche» (grupo 🥛 Alimentos)", (await ver(dlg.getByText("🥛 Alimentos"))) && (await ver(dlg.getByRole("button", { name: "Leche", exact: true }))));
  await dlg.getByRole("button", { name: "Leche", exact: true }).click();
  await p.waitForTimeout(400);
  await buscar.fill("pan amasado");
  await p.waitForTimeout(300);
  ok("7c sin resultados: «＋ Agregar «Pan amasado» a los alimentos» y «Ponerlo como texto»", (await ver(dlg.getByRole("button", { name: "＋ Agregar «Pan amasado» a los alimentos" }))) && (await ver(dlg.getByRole("button", { name: "Ponerlo como texto" }))));
  await foto(android, "android-7-sin-resultados");
  await medir(android, "Sin resultados");
  await dlg.getByRole("button", { name: "＋ Agregar «Pan amasado» a los alimentos" }).click();
  const ed = p.getByRole("dialog", { name: "Nuevo alimento" });
  ok("7d el editor parte con «Pan amasado» y en Panadería", (await ed.getByPlaceholder("Ej.: Kiwi").inputValue()) === "Pan amasado" && (await ed.locator("select").first().inputValue()) === "Panadería");
  await ed.getByLabel("Cantidad por persona").fill("2");
  await ed.getByRole("button", { name: "Guardar", exact: true }).click();
  await p.waitForTimeout(600);
  const asignar = p.getByRole("dialog").filter({ hasText: "¿Para cuántos?" });
  await asignar.getByRole("button", { name: "Más porciones" }).click();
  await p.waitForTimeout(200);
  await foto(android, "android-7-desayuno");
  await asignar.getByRole("button", { name: "Listo", exact: true }).click();
  const N = await nubeHasta((N) => (N.alimentos ?? []).some((a) => a.nombre === "Pan amasado") && itemsDe(N.plan[JUE_DES]).filter((x) => x?.alimentoId).length === 2 && N.plan[JUE_DES]?.porciones === 5);
  PAN = N.alimentos.find((a) => a.nombre === "Pan amasado");
  const it = itemsDe(N.plan[JUE_DES]);
  ok("7e el desayuno: leche y pan amasado (el alimento nuevo), para 5", it[0]?.alimentoId === "ali_leche" && it[1]?.alimentoId === PAN?.id && N.plan[JUE_DES].porciones === 5, { it, porciones: N.plan[JUE_DES]?.porciones, PAN });
});

// ---------- 8. Pared: el almuerzo del viernes ----------
const VIE_ALM = k(4, "almuerzo");
await caso("8. Pared: almuerzo con agua y un texto", async () => {
  const p = pared.page;
  await pestana(p, "Menú");
  const dlg = await abrirComida(pared, 4, "almuerzo");
  const orden = await dlg.evaluate((el) => {
    const t = el.innerText;
    return [t.indexOf("Cazuela de vacuno"), t.indexOf("Más usados en el almuerzo")];
  });
  ok("8a en el almuerzo van primero las recetas", orden[0] >= 0 && orden[1] > orden[0], orden);
  await foto(pared, "pared-8-almuerzo");
  await dlg.getByRole("button", { name: /Cazuela de vacuno/ }).click();
  await p.waitForTimeout(400);
  await dlg.getByRole("searchbox", { name: "Buscar receta o alimento" }).fill("agua");
  await p.waitForTimeout(300);
  await dlg.getByRole("button", { name: "Agua", exact: true }).click();
  await p.waitForTimeout(400);
  await dlg.getByRole("searchbox", { name: "Buscar receta o alimento" }).fill("completos");
  await p.waitForTimeout(300);
  await dlg.getByRole("button", { name: "Ponerlo como texto" }).click();
  await p.waitForTimeout(400);
  await foto(pared, "pared-8-almuerzo-lleno");
  await dlg.getByRole("button", { name: "Listo", exact: true }).click();
  const N = await nubeHasta((N) => itemsDe(N.plan[VIE_ALM]).filter(Boolean).filter((x) => x.recetaId || x.texto || x.alimentoId).length === 3);
  const it = itemsDe(N.plan[VIE_ALM]);
  ok("8b cazuela, agua (alimento) y «completos» (texto)", it[0]?.recetaId === "rec_cazuela" && it[1]?.alimentoId === "ali_agua" && it[2]?.texto === "completos" && !it[2]?.alimentoId, it);
});

// ---------- 9. Pared: Generar lista ----------
await caso("9. Pared: Generar lista con alimentos y recetas", async () => {
  const p = pared.page;
  const N = await nube();
  const catalogo = alimentosDe({ alimentos: N.alimentos });
  const lineas = generarLista(N.plan, N.recetas, LUNES, N.compras, catalogo);
  const escritos = textosSinCantidad(N.plan, LUNES, catalogo, N.compras, lineas);
  const noCompran = noSeCompranDeSemana(N.plan, N.recetas, LUNES, catalogo);
  await sincronizar(pared, (c) => JSON.stringify(c.plan) === JSON.stringify(N.plan) && JSON.stringify(c.alimentos) === JSON.stringify(N.alimentos));
  await p.getByRole("button", { name: "Generar lista de compras" }).click();
  const dlg = p.getByRole("dialog", { name: /Compras del menú/ });
  ok("9a se abre «Compras del menú»", await ver(dlg));
  await p.waitForTimeout(400);
  const txt = (await dlg.innerText()).replace(/[ \t]+/g, " ");
  for (const id of ["ali_yogur", "ali_leche", KIWI?.id, PERA?.id, PAN?.id, "ali_platano"]) {
    const l = lineas.find((x) => x.alimentoId === id);
    const nombre = l && `${l.emoji} ${l.nombre}`;
    ok(`9b «${nombre} ${l && textoCantidad(l.cantidad, l.unidad)}» con «${l?.recetas.join(" · ")}»`, !!l && txt.includes(nombre) && txt.includes(textoCantidad(l.cantidad, l.unidad)) && l.recetas.every((e) => txt.includes(e)), { l });
  }
  const yogur = lineas.find((x) => x.alimentoId === "ali_yogur");
  ok("9c el yogur dice de qué comidas («Colación ×3 (2 c/u)» o parecido)", yogur?.recetas.some((e) => /^Colación ×\d+ \(.+ c\/u\)$|^Colación ×\d+$|^Colación \(.+\)$/.test(e)), yogur?.recetas);
  const leche = lineas.find((x) => x.alimentoId === "ali_leche");
  ok("9d la leche en litros, sumando los desayunos y la receta (Pastel de choclo)", leche?.unidad === "l" && leche.recetas.some((e) => /^Desayuno/.test(e)) && leche.recetas.includes("Pastel de choclo"), leche);
  const cebolla = lineas.find((x) => !x.alimentoId && /cebolla/i.test(x.nombre));
  ok("9e las recetas siguen sumando igual (cebolla de las recetas)", !!cebolla && txt.includes(`${cebolla.nombre} ${textoCantidad(cebolla.cantidad, cebolla.unidad)}`), cebolla);
  ok(`9f pie: «🚰 No van a la lista (no se compran): ${noCompran.join(", ")}.»`, noCompran.includes("Agua") && txt.includes(`🚰 No van a la lista (no se compran): ${noCompran.join(", ")}.`), noCompran);
  ok("9g sin línea de agua", !lineas.some((l) => l.alimentoId === "ali_agua"));
  const faltan = escritos.filter((l) => !txt.includes(l.nombre)).map((l) => l.nombre);
  ok("9h lo escrito a mano (sin cantidad) va aparte y sin marcar («completos», «Galletas»…)", escritos.some((l) => l.nombre.toLowerCase() === "completos") && !faltan.length && /escrito a mano en el menú \(sin cantidad\)/i.test(txt), { faltan, escritos: escritos.map((l) => l.nombre) });
  await foto(pared, "pared-9-generar-lista");
  await dlg.locator("h3", { hasText: /Escrito a mano/i }).scrollIntoViewIfNeeded();
  await foto(pared, "pared-9-generar-lista-abajo");
  const boton = dlg.getByRole("button", { name: /^Mandar \d+ a la lista$/ });
  const n0 = Number((await boton.innerText()).match(/\d+/)?.[0] ?? 0);
  await dlg.getByRole("button", { name: /completos/ }).click();
  const n1 = Number((await boton.innerText()).match(/\d+/)?.[0] ?? 0);
  ok("9i un toque agrega «completos» (uno más)", n1 === n0 + 1, { n0, n1 });
  await boton.click();
  const C2 = (await nubeHasta((N) => (N.compras ?? []).filter((c) => c.origen === "menu" && c.semana === LUNES).length === n1)).compras.filter((c) => c.origen === "menu" && c.semana === LUNES);
  ok(`9j mandó ${n1} a Compras, con «completos» y el yogur`, C2.length === n1 && C2.some((c) => c.nombre === "completos") && C2.some((c) => c.nombre === "Yogur" && c.cantidad === yogur.cantidad), C2.map((c) => `${c.nombre}:${c.cantidad}`));
  // El celular: la misma lista (ya mandada).
  await sincronizar(cel, (c) => (c.compras ?? []).filter((x) => x.origen === "menu" && x.semana === LUNES).length === n1);
  await pestana(cel.page, "Menú");
  await cel.page.getByRole("button", { name: "Generar lista de compras" }).click();
  const dc = cel.page.getByRole("dialog", { name: /Compras/ });
  await ver(dc);
  await cel.page.waitForTimeout(400);
  await foto(cel, "iphone-9-generar-lista");
  await medir(cel, "Generar lista");
  await dc.getByRole("button", { name: "Cancelar" }).click();
});

// ---------- 10. Pared e iPhone a la vez ----------
await caso("10. Pared e iPhone cambian el catálogo y el menú a la vez", async () => {
  const c0 = conflictos;
  await sincronizar(pared, (c) => (c.alimentos ?? []).some((a) => a.nombre === "Pan amasado"));
  await sincronizar(cel, (c) => (c.alimentos ?? []).some((a) => a.nombre === "Pan amasado"));
  await alimentosTab(pared);
  await alimentosTab(cel);
  await Promise.all([
    (async () => {
      const p = pared.page;
      await p.getByRole("button", { name: "＋ Alimento" }).click();
      const ed = p.getByRole("dialog", { name: "Nuevo alimento" });
      await ed.getByPlaceholder("Ej.: Kiwi").fill("Frutillas");
      await ed.getByLabel("Cantidad por persona").fill("100");
      await ed.getByLabel("Unidad").selectOption("g");
      await ed.getByRole("button", { name: "Guardar", exact: true }).click();
    })(),
    (async () => {
      const p = cel.page;
      await p.getByRole("button", { name: /^Pan: / }).click();
      const ed = p.getByRole("dialog", { name: "Cambiar «Pan»" });
      await ed.getByLabel("Cantidad por persona").fill("2");
      await ed.getByRole("button", { name: "Guardar", exact: true }).click();
    })(),
  ]);
  let N = await nubeHasta((N) => N.alimentos?.some((a) => a.nombre === "Frutillas") && N.alimentos.find((a) => a.id === "ali_pan")?.porPersona === 2);
  ok("10a quedan los dos cambios del catálogo (Frutillas nuevas y el pan en 2)", N.alimentos.some((a) => a.nombre === "Frutillas" && a.porPersona === 100 && a.unidad === "g") && N.alimentos.find((a) => a.id === "ali_pan")?.porPersona === 2);
  // El menú a la vez: el domingo, colación (pared) y desayuno (iPhone).
  await Promise.all([pestana(pared.page, "Menú"), pestana(cel.page, "Menú")]);
  await Promise.all([
    (async () => {
      const dlg = await abrirComida(pared, 6, "colacion");
      await dlg.getByRole("button", { name: "Frutillas", exact: true }).click().catch(async () => {
        await dlg.getByRole("searchbox", { name: "Buscar receta o alimento" }).fill("frut");
        await dlg.getByRole("button", { name: "Frutillas", exact: true }).click();
      });
      await pared.page.waitForTimeout(300);
      await dlg.getByRole("button", { name: "Listo", exact: true }).click();
    })(),
    (async () => {
      const dlg = await abrirComida(cel, 6, "desayuno");
      await dlg.getByRole("searchbox", { name: "Buscar receta o alimento" }).fill("pan");
      await cel.page.waitForTimeout(250);
      await dlg.getByRole("button", { name: "Pan", exact: true }).click();
      await cel.page.waitForTimeout(300);
      await dlg.getByRole("button", { name: "Listo", exact: true }).click();
    })(),
  ]);
  const FRUT = N.alimentos.find((a) => a.nombre === "Frutillas");
  N = await nubeHasta((N) => N.plan[k(6, "colacion")]?.alimentoId === FRUT.id && N.plan[k(6, "desayuno")]?.alimentoId === "ali_pan");
  console.log(`   (${conflictos - c0} conflicto(s) 409 durante el caso)`);
  ok("10b quedan los dos cambios del menú (frutillas en la colación, pan en el desayuno)", N.plan[k(6, "colacion")]?.alimentoId === FRUT.id && N.plan[k(6, "desayuno")]?.alimentoId === "ali_pan", [N.plan[k(6, "colacion")], N.plan[k(6, "desayuno")]]);
});

// ---------- 11. Sin red ----------
await caso("11. iPhone sin red: el editor avisa y no se cierra", async () => {
  const p = cel.page;
  await alimentosTab(cel);
  await p.getByRole("button", { name: /^Kiwi: / }).click();
  const ed = p.getByRole("dialog", { name: "Cambiar «Kiwi»" });
  await ed.getByLabel("Cantidad por persona").fill("2");
  await cel.ctx.setOffline(true);
  await ed.getByRole("button", { name: "Guardar", exact: true }).click();
  ok("11a sin red: «No se pudo guardar: no hay conexión…» y el editor sigue abierto", (await ver(ed.getByRole("alert"), 15000)) && /no hay conexión/.test(await ed.getByRole("alert").innerText()) && (await ed.isVisible()));
  await foto(cel, "iphone-11-sin-red");
  const N0 = await nube();
  ok("11b la nube no cambió", N0.alimentos.find((a) => a.id === KIWI.id)?.porPersona === 1);
  await cel.ctx.setOffline(false);
  await p.waitForTimeout(500);
  await ed.getByRole("button", { name: "Guardar", exact: true }).click();
  const N = await nubeHasta((N) => N.alimentos.find((a) => a.id === KIWI.id)?.porPersona === 2);
  // Se espera a que se cierre: la nube tiene el cambio antes de que la respuesta (con demora al azar) llegue al editor.
  const cerrado = await ed.waitFor({ state: "hidden", timeout: 8000 }).then(() => true, () => false);
  ok("11c con red: guarda (2 kiwis por persona) y se cierra", N.alimentos.find((a) => a.id === KIWI.id)?.porPersona === 2 && cerrado, { nube: N.alimentos.find((a) => a.id === KIWI.id)?.porPersona, cerrado });
  cel.errores.splice(0, cel.errores.length, ...cel.errores.filter((e) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|net::/i.test(e)));
});

// ---------- 12. PIN en la pared ----------
await caso("12. PIN en la pared", async () => {
  const r = await api("/api/datos/ajustes", "PUT", { datos: { ...(await nube(["ajustes"])).ajustes, pin: huellaPin("2468") }, versionBase: await versionNube("ajustes"), esquema: 4 });
  ok("12a el PIN queda en la nube", r.status === 200, r);
  await sincronizar(pared, (c) => !!c.ajustes?.pin);
  await sincronizar(cel, (c) => !!c.ajustes?.pin);
  const p = pared.page;
  await alimentosTab(pared);
  await p.getByRole("button", { name: "＋ Alimento" }).click();
  const pin = p.getByRole("dialog", { name: "Ingresa el PIN" });
  ok("12b «＋ Alimento» pide el PIN", await ver(pin));
  await foto(pared, "pared-12-pin");
  await p.keyboard.type("0000");
  ok("12c PIN equivocado: «PIN incorrecto»", await ver(pin.getByText("PIN incorrecto")));
  await p.keyboard.type("2468");
  ok("12d con el PIN se abre el editor", await ver(p.getByRole("dialog", { name: "Nuevo alimento" })));
  await p.getByRole("dialog", { name: "Nuevo alimento" }).getByRole("button", { name: "Cancelar" }).click();
  // En el teléfono no se pide.
  await alimentosTab(cel);
  await cel.page.getByRole("button", { name: /^Frutillas: / }).click();
  ok("12e en el iPhone cambiar no pide PIN", (await ver(cel.page.getByRole("dialog", { name: "Cambiar «Frutillas»" }))) && !(await cel.page.getByRole("dialog", { name: "Ingresa el PIN" }).count()));
  await cel.page.getByRole("dialog", { name: "Cambiar «Frutillas»" }).getByRole("button", { name: "Cancelar" }).click();
  // La pared vertical (sin destrabar): borrar pide el PIN.
  await sincronizar(paredV, (c) => !!c.ajustes?.pin);
  await alimentosTab(paredV);
  await paredV.page.getByRole("button", { name: /^Frutillas: / }).click();
  ok("12f en la pared vertical, tocar un alimento pide el PIN", await ver(paredV.page.getByRole("dialog", { name: "Ingresa el PIN" })));
  await paredV.page.keyboard.type("2468");
  const ed = paredV.page.getByRole("dialog", { name: "Cambiar «Frutillas»" });
  await ed.getByRole("button", { name: "🗑 Borrar" }).click();
  ok("12g «Está en 1 comida…» (la colación del domingo)", await ver(ed.getByText("Está en 1 comida: quedará escrito como texto. ¿Borrar?")));
  await foto(paredV, "paredV-12-borrar");
  await ed.getByRole("button", { name: "No", exact: true }).click();
  await ed.getByRole("button", { name: "Cancelar" }).click();
  await foto(paredV, "paredV-12-alimentos");
  await medir(paredV, "Alimentos");
});

// ---------- 13. El equipo con la versión publicada ----------
if (PUBLICADA) {
  const viejo = await abrir("iphone", { base: PUBLICADA.base, nombre: "iPhone sin recargar" });
  await caso("13. El equipo publicado guarda el menú y los ajustes", async () => {
    const antes = await nube();
    const aliAntes = alimentosEnPlan(antes.plan);
    const catalogo = JSON.stringify(antes.alimentos);
    await pestana(viejo.page, "Menú");
    // Jueves, colación (4 alimentos): más porciones.
    let dlg = await abrirComida(viejo, 3, "colacion");
    await dlg.getByRole("button", { name: "Más porciones" }).click();
    await viejo.page.waitForTimeout(200);
    await dlg.getByRole("button", { name: "Listo", exact: true }).click();
    await viejo.page.waitForTimeout(400);
    // Jueves, desayuno (leche y pan amasado): escribe «Té» en el tercer espacio.
    dlg = await abrirComida(viejo, 3, "desayuno");
    await dlg.locator("form input").first().fill("Té");
    await dlg.getByRole("button", { name: "Poner", exact: true }).click();
    await viejo.page.waitForTimeout(400);
    await dlg.getByRole("button", { name: "Listo", exact: true }).click().catch(() => {});
    let N = await nubeHasta((N) => N.plan[JUE_COL]?.porciones === 3 && itemsDe(N.plan[JUE_DES]).some((x) => x?.texto === "Té"));
    ok("13a la colación con 3 porciones y sus 4 alimentos", N.plan[JUE_COL].porciones === 3 && itemsDe(N.plan[JUE_COL]).map((x) => x?.alimentoId).join() === `ali_yogur,ali_platano,ali_manzana,${KIWI.id}`, itemsDe(N.plan[JUE_COL]));
    ok("13b el desayuno con «Té» y la leche y el pan amasado siguen siendo alimentos", itemsDe(N.plan[JUE_DES])[0]?.alimentoId === "ali_leche" && itemsDe(N.plan[JUE_DES])[1]?.alimentoId === PAN.id, itemsDe(N.plan[JUE_DES]));
    ok("13c ningún alimento del menú se perdió", perdidos(aliAntes, alimentosEnPlan(N.plan)).length === 0, perdidos(aliAntes, alimentosEnPlan(N.plan)));
    // Los ajustes: cambia los colores (y los deja como estaban).
    await pestana(viejo.page, "Familia");
    await viejo.page.getByRole("button", { name: "☀️ Claro" }).click();
    await viejo.page.waitForTimeout(800);
    await viejo.page.getByRole("button", { name: "🌗 Auto" }).click();
    N = await nubeHasta((N) => N.ajustes.tema === "auto" && pedidos.viejo.filter((x) => x.metodo === "PUT" && x.ruta === "/api/datos/ajustes").length >= 2);
    const puts = pedidos.viejo.filter((x) => x.metodo === "PUT" && x.ruta === "/api/datos/ajustes");
    ok("13d el publicado guardó los ajustes sin «No es un alimento» (no lo conoce)", puts.length >= 2 && puts.every((x) => !/textosIgnorados/.test(x.cuerpo)), puts.map((x) => x.cuerpo.slice(0, 120)));
    ok("13e …y en la nube sigue «Ensalada chilena» como «No es un alimento» (esquema 4)", N.ajustes.textosIgnorados?.join() === "Ensalada chilena", N.ajustes);
    ok("13f el catálogo quedó igual, byte a byte (el publicado no lo guarda)", JSON.stringify(N.alimentos) === catalogo && !pedidos.viejo.some((x) => x.metodo === "PUT" && /alimentos/.test(x.ruta)));
    await foto(viejo, "viejo-13-familia");
  });
  ok("equipo publicado: sin errores en la consola", viejo.errores.length === 0, viejo.errores);
}

for (const E of [cel, android, chico, pared, paredV]) ok(`${E.nombre}: sin errores en la consola`, E.errores.length === 0, E.errores);
console.log(`   (${conflictos} conflicto(s) 409 en total)`);
await navegador.close();
NUEVO.servidor.close();
PUBLICADA?.servidor.close();
console.log(`— ${buenas} OK, ${malas} MAL · capturas en ${CAPTURAS}`);
process.exit(malas ? 1 : 0);
