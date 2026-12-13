// 🥛 Alimentos de la casa en un Chromium de verdad, con la nube local (manual: no es *.test, correr.sh no la corre).
//
// Un servidor en este mismo proceso sirve la app compilada (out/) y /api/* con las funciones reales de
// netlify/functions (Blobs en memoria, por los ganchos de pruebas/registrar.mjs, con demoras al azar para que los
// guardados de dos equipos se crucen). Con --viejo, otro puerto sirve la versión publicada (su out/) con la MISMA
// nube: es «el equipo que todavía no recarga».
//
// La familia es una de antes: en la nube no hay colección «alimentos» (el catálogo base no se guarda hasta que
// alguien lo edita), pero el menú ya tiene alimentos puestos (los del ejemplo). Recorre:
//  1. la pared (nueva) pone «Leche» con el atajo y escribe «plátano»: quedan como alimentos (alimentoId); el texto
//     «Pan con mantequilla», como texto; y el catálogo sigue sin guardarse.
//  2. el celular nuevo los ve (nombre en la celda).
//  3. (--viejo) el equipo viejo cambia las porciones, llena el espacio libre y vacía otro en comidas con alimentos:
//     ningún alimentoId se pierde y nunca guarda «alimentos».
//  4. (--viejo) la pared y el viejo guardan el menú a la vez (con 409 y reintentos): están los cambios de los dos y
//     todos los alimentos.
//  5. un equipo nuevo edita el catálogo (Kiwi) en la nube; el celular nuevo escribe «kiwi» y queda el alimento; el
//     viejo llena otro espacio de esa comida; el catálogo queda igual, byte a byte.
//  6. Generar lista en la pared: las líneas de los alimentos (emoji, cantidad, «N en total») como las calcula
//     lib/compras.ts, la sección «✍️ Escrito a mano», y lo mandado a Compras. Capturas de pared y celular.
//
// Desde calendario/, con out/ recién compilado:
//   npm run build && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs \
//     pruebas/alimentos/navegador.e2e.mjs [--puerto 9012] [--viejo <out de la versión publicada>] [--capturas <carpeta>]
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
import { alimentosBase, alimentosDe } from "../../lib/alimentos.ts";
import { generarLista, textosSinCantidad } from "../../lib/compras.ts";
import { textoCantidad } from "../../lib/cantidades.ts";

const arg = (n, def) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : def;
};
const PUERTO = Number(arg("--puerto", "9012"));
const VIEJO = arg("--viejo", process.env.VIEJO ?? "");
const CAPTURAS = arg("--capturas", mkdtempSync(join(tmpdir(), "alimentos-capturas-")));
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
// Se sirve una copia (el build de otra prueba puede reescribir out/ mientras ésta corre).
const OUT = mkdtempSync(join(tmpdir(), "alimentos-out-"));
cpSync(join(RAIZ, "out"), OUT, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

let buenas = 0;
let malas = 0;
const ok = (n, c, d) => {
  if (c) buenas++;
  else malas++;
  console.log(`${c ? "OK " : "MAL"} ${n}${!c && d !== undefined ? " · " + String(typeof d === "string" ? d : JSON.stringify(d)).replace(/\s+/g, " ").slice(0, 600) : ""}`);
};
async function caso(nombre, fn) {
  try {
    await fn();
  } catch (e) {
    ok(`${nombre} (lanzó)`, false, `${e?.name}: ${e?.message}`.slice(0, 600));
  }
}
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
/** ¿Aparece (visible) antes de `ms`? (`isVisible` no espera). */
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
function buscar(pathname) {
  const partes = pathname.replace(/\/+$/, "").split("/");
  for (const r of rutas) {
    if (r.patron.length !== partes.length) continue;
    const params = {};
    if (r.patron.every((p, i) => (p.startsWith(":") ? ((params[p.slice(1)] = decodeURIComponent(partes[i])), true) : p === partes[i]))) return { fn: r.fn, params };
  }
  return null;
}
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".png": "image/png", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };
/** Pedidos que llegan a la API desde los navegadores, por servidor (los de esta prueba llevan x-prueba y no se anotan). */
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
        const ruta = buscar(url.pathname);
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

// Demoras al azar en Blobs (semilla fija): así los guardados de los dos equipos se cruzan de verdad (409 y reintento).
let semilla = 23;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
globalThis.__blobsHook = async (op) => {
  if (op === "set" || op === "setJSON" || op === "get" || op === "getWithMetadata") await esperar(10 + Math.floor(azar() * 90));
};

// ---------- La familia en la nube ----------
reiniciarBlobs();
const FAM = { id: "falimentos", nombre: "Familia Rojas" };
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

const LUNES = lunesDe(hoy());
const d = (i) => sumarDias(LUNES, i);
const k = (i, tipo) => `${d(i)}|${tipo}`;
const ej = estadoEjemplo();
// Una familia de antes de los alimentos: sin la colección (el ejemplo sí la trae) y sin PIN en la pared.
const inicial = { ...ej, ajustes: { ...ej.ajustes, pin: undefined } };
delete inicial.alimentos;
{
  const r = await api("/api/datos", "PUT", { estado: inicial, esquema: 3 });
  ok("la familia de prueba queda en la nube (sin «alimentos», con alimentos en el menú)", r.status === 200, r);
}

/** Los espacios de una comida, en orden (el primero va en la comida misma; los demás en `mas`). */
const itemsDe = (c) => (c ? [{ recetaId: c.recetaId, texto: c.texto, alimentoId: c.alimentoId }, ...(c.mas ?? [])] : []);
/** «fecha|tipo#espacio» → alimentoId, de todo el menú. */
const alimentosEnPlan = (plan) => {
  const r = {};
  for (const [clave, c] of Object.entries(plan ?? {})) itemsDe(c).forEach((x, i) => x?.alimentoId && (r[`${clave}#${i}`] = x.alimentoId));
  return r;
};
/** Los alimentos de `antes` que ya no están (o cambiaron) en `despues`. */
const perdidos = (antes, despues) => Object.entries(antes).filter(([c, id]) => despues[c] !== id);
const N0 = await nube();
const ALI0 = alimentosEnPlan(N0.plan);
ok("el menú de la nube tiene alimentos (los del ejemplo) y no hay colección «alimentos»", Object.keys(ALI0).length === 10 && N0.alimentos === undefined, { n: Object.keys(ALI0).length, alimentos: N0.alimentos });

// ---------- Equipos ----------
const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_TABLET = "Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const DISP = {
  pared: { viewport: { width: 1280, height: 800 }, ua: UA_TABLET, movil: false, pared: true },
  iphone: { viewport: { width: 390, height: 844 }, ua: UA_IPHONE, movil: true },
};
const navegador = await chromium.launch();
const abiertos = [];
async function abrir(disp, { base: url = NUEVO.base, nombre } = {}) {
  const dd = DISP[disp];
  const ses = await C.nuevoEquipo(FAM.id, nombre ?? disp);
  const ctx = await navegador.newContext({ viewport: dd.viewport, deviceScaleFactor: 1, userAgent: dd.ua, isMobile: dd.movil, hasTouch: true, locale: "es-CL", timezoneId: "America/Santiago", serviceWorkers: "block" });
  await ctx.route(/open-meteo|api\.open/, (r) => r.abort());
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
  await page.goto(url + "/");
  await page.waitForFunction(() => !/Cargando…/.test(document.body.innerText) && document.body.innerText.length > 40, null, { timeout: 20000 });
  const E = { ctx, page, errores, nombre: nombre ?? disp };
  abiertos.push(E);
  return E;
}
async function pestana(page, texto) {
  await page.locator("nav button:visible", { hasText: texto }).first().click();
  await page.waitForTimeout(300);
}
const NOMBRE_TIPO = { desayuno: "Desayuno", colacion: "Colación", almuerzo: "Almuerzo", once: "Once", cena: "Cena" };
/** La celda (pared) o la fila (celular) de una comida: los días van en orden en los dos diseños. */
const celda = (page, dia, tipo) => page.locator(`main button[aria-label^="${NOMBRE_TIPO[tipo]}:"]:visible`).nth(dia);
async function abrirComida(E, dia, tipo) {
  await celda(E.page, dia, tipo).click();
  const dlg = E.page.getByRole("dialog");
  await dlg.first().waitFor({ state: "visible", timeout: 5000 });
  await E.page.waitForTimeout(250);
  return dlg;
}
const atajo = (dlg, texto) => dlg.getByRole("button", { name: texto, exact: true }).first();
async function escribir(E, dlg, texto) {
  await dlg.locator("form input").first().fill(texto);
  await dlg.getByRole("button", { name: "Poner", exact: true }).click();
  await E.page.waitForTimeout(500);
}
async function listo(E, dlg) {
  if (await dlg.isVisible().catch(() => false)) await dlg.getByRole("button", { name: "Listo", exact: true }).click();
  await E.page.waitForTimeout(500);
}
/** Lo que el equipo tiene guardado (la copia de la nube en su localStorage). */
const copia = (page) =>
  page.evaluate((cl) => Object.fromEntries(cl.map((c) => [c, JSON.parse(localStorage.getItem("calendario-familiar:v1:" + c) ?? "null")])), ["plan", "alimentos", "compras"]);
/** Pide al equipo que revise la nube (como al volver a la app) hasta que su copia coincida con `listoYa`. */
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
async function foto(E, nombre) {
  const archivo = join(CAPTURAS, `${nombre}.png`);
  await E.page.screenshot({ path: archivo });
  console.log("   foto", archivo);
}
const putAlimentos = (P) => P.filter((p) => p.metodo === "PUT" && (/\/api\/datos\/alimentos/.test(p.ruta) || (p.ruta === "/api/datos" && /"alimentos"\s*:/.test(p.cuerpo))));
/** Espera a que la nube cumpla `cond` (los guardados van y vuelven con demoras). */
async function nubeHasta(cond, ms = 15000) {
  const fin = Date.now() + ms;
  for (;;) {
    const N = await nube();
    if (cond(N) || Date.now() > fin) return N;
    await esperar(400);
  }
}

const pared = await abrir("pared", { nombre: "Pared" });
const cel = await abrir("iphone", { nombre: "Celular de la mamá" });
await Promise.all([pestana(pared.page, "Menú"), pestana(cel.page, "Menú")]);

// ---------- 1. La pared pone alimentos (atajo y escrito) ----------
const MARTES_DES = k(1, "desayuno");
await caso("1. la pared pone «Leche» (atajo) y escribe «plátano»", async () => {
  ok("1a la celda del martes parte vacía", /^Desayuno: nada todavía/.test((await celda(pared.page, 1, "desayuno").getAttribute("aria-label")) ?? ""));
  const dlg = await abrirComida(pared, 1, "desayuno");
  await atajo(dlg, "Pan con mantequilla").click();
  await pared.page.waitForTimeout(400);
  await atajo(dlg, "Leche").click();
  await pared.page.waitForTimeout(400);
  await escribir(pared, dlg, "plátano");
  await foto(pared, "pared-1-desayuno");
  await listo(pared, dlg);
  const N = await nubeHasta((N) => itemsDe(N.plan[MARTES_DES]).filter((x) => x?.texto).length === 3);
  const it = itemsDe(N.plan[MARTES_DES]);
  ok("1b «Pan con mantequilla» queda como texto (no es un alimento)", it[0]?.texto === "Pan con mantequilla" && !it[0]?.alimentoId, it);
  ok("1c el atajo «Leche» pone el alimento (con su nombre escrito)", it[1]?.alimentoId === "ali_leche" && it[1]?.texto === "Leche", it);
  ok("1d «plátano» escrito a mano es el alimento «Plátano»", it[2]?.alimentoId === "ali_platano" && it[2]?.texto === "Plátano", it);
  ok("1e el cuarto espacio sigue libre", !it[3], it);
  const etiqueta = (await celda(pared.page, 1, "desayuno").getAttribute("aria-label")) ?? "";
  ok("1f la celda lo dice: «Desayuno: Pan con mantequilla, Leche, Plátano (1 espacio libre)»", etiqueta === "Desayuno: Pan con mantequilla, Leche, Plátano (1 espacio libre)", etiqueta);
  const lunesCol = (await celda(pared.page, 0, "colacion").innerText()).replace(/\s+/g, " ");
  ok("1g las celdas con alimentos muestran su emoji (🍎 🍊 🍪 en la colación del lunes)", ["🍎", "🍊", "🍪"].every((e) => lunesCol.includes(e)), lunesCol);
  ok("1h el catálogo base no se guarda solo (sigue sin colección «alimentos»)", N.alimentos === undefined && putAlimentos(pedidos.nuevo).length === 0, putAlimentos(pedidos.nuevo).map((p) => p.ruta));
  ok("1i no se perdió ningún alimento del menú", perdidos(ALI0, alimentosEnPlan(N.plan)).length === 0, perdidos(ALI0, alimentosEnPlan(N.plan)));
});

// ---------- 2. El celular nuevo los ve ----------
await caso("2. el celular nuevo ve los alimentos", async () => {
  await sincronizar(cel, (c) => itemsDe(c.plan?.[MARTES_DES]).filter((x) => x?.alimentoId).length === 2);
  await cel.page.waitForTimeout(400);
  const etiqueta = (await celda(cel.page, 1, "desayuno").getAttribute("aria-label")) ?? "";
  ok("2a «Desayuno: Pan con mantequilla, Leche, Plátano (1 espacio libre)» en el celular", etiqueta === "Desayuno: Pan con mantequilla, Leche, Plátano (1 espacio libre)", etiqueta);
  await celda(cel.page, 1, "desayuno").scrollIntoViewIfNeeded();
  await foto(cel, "celular-2-menu");
});

// ---------- 3. El equipo viejo guarda comidas con alimentos ----------
let viejo = null;
if (PUBLICADA) {
  viejo = await abrir("iphone", { base: PUBLICADA.base, nombre: "Celular sin recargar" });
  await pestana(viejo.page, "Menú");
  await caso("3. el equipo viejo cambia comidas con alimentos sin borrarlos", async () => {
    const antes = alimentosEnPlan((await nube()).plan);
    const etiqueta = (await celda(viejo.page, 1, "desayuno").getAttribute("aria-label")) ?? "";
    ok("3a el viejo ve los nombres (van escritos junto al alimento)", etiqueta === "Desayuno: Pan con mantequilla, Leche, Plátano (1 espacio libre)", etiqueta);
    // Martes: más porciones y llena el espacio libre con «Té» (en el viejo, un atajo es texto: límite de la transición).
    let dlg = await abrirComida(viejo, 1, "desayuno");
    const p0 = (await nube()).plan[MARTES_DES].porciones;
    await dlg.getByRole("button", { name: "Más porciones" }).click();
    await viejo.page.waitForTimeout(200);
    await atajo(dlg, "Té").click(); // era el último espacio libre: se cierra solo
    await viejo.page.waitForTimeout(600);
    await listo(viejo, dlg);
    // Lunes, colación (los 3 son alimentos): sólo las porciones.
    const LUNES_COL = k(0, "colacion");
    const pc = (await nube()).plan[LUNES_COL].porciones;
    dlg = await abrirComida(viejo, 0, "colacion");
    await dlg.getByRole("button", { name: "Más porciones" }).click();
    await viejo.page.waitForTimeout(200);
    await listo(viejo, dlg);
    // Sábado, desayuno: vacía «Fruta picada» (el 2.º); el yogur y el café quedan en sus espacios.
    const SAB_DES = k(5, "desayuno");
    dlg = await abrirComida(viejo, 5, "desayuno");
    await dlg.getByRole("button", { name: "Vaciar ítem 2" }).click();
    await viejo.page.waitForTimeout(500);
    await foto(viejo, "viejo-3-desayuno-sabado");
    await listo(viejo, dlg);
    const N = await nubeHasta((N) => N.plan[MARTES_DES]?.porciones === p0 + 1 && N.plan[LUNES_COL]?.porciones === pc + 1 && itemsDe(N.plan[SAB_DES])[1] == null && itemsDe(N.plan[MARTES_DES])[3]?.texto === "Té");
    const mar = itemsDe(N.plan[MARTES_DES]);
    ok("3b martes: más porciones y «Té» en el espacio libre", N.plan[MARTES_DES].porciones === p0 + 1 && mar[3]?.texto === "Té", { porciones: N.plan[MARTES_DES].porciones, mar });
    ok("3c martes: la leche y el plátano siguen siendo alimentos", mar[1]?.alimentoId === "ali_leche" && mar[2]?.alimentoId === "ali_platano", mar);
    ok("3d (límite) el atajo «Té» del viejo queda como texto, sin alimento", !mar[3]?.alimentoId, mar[3]);
    const col = itemsDe(N.plan[LUNES_COL]);
    ok("3e lunes: la colación con más porciones y sus 3 alimentos", N.plan[LUNES_COL].porciones === pc + 1 && col.map((x) => x?.alimentoId).join() === "ali_manzana,ali_mandarina,ali_galletas", { porciones: N.plan[LUNES_COL].porciones, col });
    const sab = itemsDe(N.plan[SAB_DES]);
    ok("3f sábado: vació «Fruta picada» y el yogur y el café quedan en su lugar", sab[0]?.recetaId && sab[1] == null && sab[2]?.alimentoId === "ali_yogur" && sab[3]?.alimentoId === "ali_cafe", sab);
    const desp = alimentosEnPlan(N.plan);
    ok("3g ningún alimento del menú se perdió", perdidos(antes, desp).length === 0, perdidos(antes, desp));
    ok("3h el viejo nunca guardó «alimentos» y la nube sigue sin la colección", putAlimentos(pedidos.viejo).length === 0 && N.alimentos === undefined, { puts: putAlimentos(pedidos.viejo).map((p) => p.ruta), alimentos: N.alimentos });
    ok("3i el viejo guarda el menú por colección (no todo de una vez)", pedidos.viejo.some((p) => p.metodo === "PUT" && p.ruta === "/api/datos/plan") && !pedidos.viejo.some((p) => p.metodo === "PUT" && p.ruta === "/api/datos"));
    await foto(viejo, "viejo-3-menu");
  });

  // ---------- 4. La pared y el viejo guardan el menú a la vez ----------
  await caso("4. la pared y el viejo guardan el menú al mismo tiempo", async () => {
    const antes = alimentosEnPlan((await nube()).plan);
    const c0 = conflictos;
    await Promise.all([
      (async () => {
        // Jueves, once (un solo espacio): el atajo «Café» pone la comida entera, y se cierra.
        let dlg = await abrirComida(pared, 3, "once");
        await atajo(dlg, "Café").click();
        await pared.page.waitForTimeout(500);
        await listo(pared, dlg);
        // Viernes, colación: «Galletas» y «Barra de cereal» con los atajos.
        dlg = await abrirComida(pared, 4, "colacion");
        await atajo(dlg, "Galletas").click();
        await pared.page.waitForTimeout(350);
        await atajo(dlg, "Barra de cereal").click();
        await pared.page.waitForTimeout(350);
        await listo(pared, dlg);
      })(),
      (async () => {
        await esperar(150);
        let dlg = await abrirComida(viejo, 3, "cena");
        await escribir(viejo, dlg, "Completos");
        await listo(viejo, dlg);
        dlg = await abrirComida(viejo, 4, "cena");
        await escribir(viejo, dlg, "Sopa de verduras");
        await listo(viejo, dlg);
      })(),
    ]);
    const N = await nubeHasta((N) => N.plan[k(3, "once")]?.alimentoId && itemsDe(N.plan[k(4, "colacion")]).filter((x) => x?.alimentoId).length === 2 && N.plan[k(3, "cena")]?.texto && N.plan[k(4, "cena")]?.texto);
    console.log(`   (${conflictos - c0} conflicto(s) 409 en la nube durante el caso)`);
    ok("4a jueves: once «Café» es el alimento", N.plan[k(3, "once")]?.alimentoId === "ali_cafe" && N.plan[k(3, "once")]?.texto === "Café", N.plan[k(3, "once")]);
    const vie = itemsDe(N.plan[k(4, "colacion")]);
    ok("4b viernes: «Galletas» y «Barra de cereal» son alimentos", vie[0]?.alimentoId === "ali_galletas" && vie[1]?.alimentoId === "ali_barra_cereal", vie);
    ok("4c el viejo dejó «Completos» y «Sopa de verduras» (texto)", N.plan[k(3, "cena")]?.texto === "Completos" && N.plan[k(4, "cena")]?.texto === "Sopa de verduras", [N.plan[k(3, "cena")], N.plan[k(4, "cena")]]);
    const desp = alimentosEnPlan(N.plan);
    ok("4d ningún alimento del menú se perdió", perdidos(antes, desp).length === 0, perdidos(antes, desp));
    // Los tres equipos terminan con el mismo menú que la nube.
    const igual = (c) => JSON.stringify(alimentosEnPlan(c.plan)) === JSON.stringify(desp) && c.plan?.[k(4, "cena")]?.texto === "Sopa de verduras";
    for (const E of [pared, cel, viejo]) ok(`4e ${E.nombre}: su copia tiene los mismos alimentos y textos que la nube`, igual(await sincronizar(E, igual)));
    ok("4f nadie guardó «alimentos»", putAlimentos([...pedidos.nuevo, ...pedidos.viejo]).length === 0 && N.alimentos === undefined);
  });
} else console.log("   (sin --viejo: no se prueba el equipo con la versión publicada)");

// ---------- 5. Un equipo nuevo edita el catálogo; el celular usa el alimento nuevo; el viejo no lo toca ----------
const KIWI = { id: "ali_kiwi_prueba", nombre: "Kiwi", emoji: "🥝", categoria: "Verduras y frutas", porPersona: 1, unidad: "unidad" };
const DOM_COL = k(6, "colacion");
await caso("5. catálogo editado: «kiwi» escrito en el celular es el alimento; el viejo no toca el catálogo", async () => {
  const catalogo = [...alimentosBase(), KIWI];
  const r = await api("/api/datos/alimentos", "PUT", { datos: catalogo, versionBase: await versionNube("alimentos"), esquema: 3 });
  ok("5a el catálogo con «Kiwi» queda en la nube", r.status === 200, r);
  const guardado = JSON.stringify((await nube(["alimentos"])).alimentos);
  await sincronizar(cel, (c) => (c.alimentos ?? []).some((a) => a.id === KIWI.id));
  const dlg = await abrirComida(cel, 6, "colacion");
  await escribir(cel, dlg, "kiwi");
  await foto(cel, "celular-5-colacion");
  await listo(cel, dlg);
  let N = await nubeHasta((N) => N.plan[DOM_COL]?.alimentoId);
  ok("5b «kiwi» escrito en el celular quedó como el alimento «Kiwi»", N.plan[DOM_COL]?.alimentoId === KIWI.id && N.plan[DOM_COL]?.texto === "Kiwi", N.plan[DOM_COL]);
  if (viejo) {
    const antes = alimentosEnPlan(N.plan);
    await sincronizar(viejo, (c) => c.plan?.[DOM_COL]?.alimentoId === KIWI.id);
    await viejo.page.waitForTimeout(300);
    const dv = await abrirComida(viejo, 6, "colacion");
    await atajo(dv, "Yogur").click();
    await viejo.page.waitForTimeout(400);
    await listo(viejo, dv);
    N = await nubeHasta((N) => itemsDe(N.plan[DOM_COL])[1]?.texto === "Yogur");
    const it = itemsDe(N.plan[DOM_COL]);
    ok("5c el viejo agregó «Yogur» y el kiwi sigue siendo el alimento", it[0]?.alimentoId === KIWI.id && it[1]?.texto === "Yogur", it);
    ok("5d ningún alimento del menú se perdió", perdidos(antes, alimentosEnPlan(N.plan)).length === 0, perdidos(antes, alimentosEnPlan(N.plan)));
    const vc = await copia(viejo.page);
    ok("5e el viejo recibió el catálogo en su copia (y no lo usa)", Array.isArray(vc.alimentos), Object.keys(vc));
  }
  ok("5f el catálogo de la nube quedó igual, byte a byte", JSON.stringify((await nube(["alimentos"])).alimentos) === guardado);
  ok("5g ningún equipo (nuevo o viejo) guardó «alimentos»", putAlimentos([...pedidos.nuevo, ...pedidos.viejo]).length === 0, putAlimentos([...pedidos.nuevo, ...pedidos.viejo]).map((p) => p.ruta));
});

// ---------- 6. Generar lista en la pared (y el celular) ----------
await caso("6. Generar lista: los alimentos suman, con su emoji y su envase", async () => {
  const N = await nube();
  const catalogo = alimentosDe({ alimentos: N.alimentos });
  const lineas = generarLista(N.plan, N.recetas, LUNES, N.compras, catalogo);
  const escritos = textosSinCantidad(N.plan, LUNES, catalogo, N.compras, lineas);
  await sincronizar(pared, (c) => JSON.stringify(c.plan) === JSON.stringify(N.plan) && JSON.stringify(c.alimentos) === JSON.stringify(N.alimentos));
  await pared.page.getByRole("button", { name: "Generar lista de compras" }).click();
  const dlg = pared.page.getByRole("dialog");
  ok("6a se abre «Compras del menú»", await ver(dlg.getByText(/Compras del menú/)));
  await pared.page.waitForTimeout(400);
  const txt = (await dlg.innerText()).replace(/[ \t]+/g, " ");
  for (const id of ["ali_leche", "ali_galletas", "ali_platano", KIWI.id]) {
    const l = lineas.find((x) => x.alimentoId === id);
    const esperado = l && `${l.emoji} ${l.nombre}`;
    ok(`6b «${esperado}» con «${l && textoCantidad(l.cantidad, l.unidad)}» (como lo calcula generarLista)`, !!l && txt.includes(esperado) && txt.includes(textoCantidad(l.cantidad, l.unidad)), { l, txt: txt.slice(0, 300) });
  }
  const galletas = lineas.find((x) => x.alimentoId === "ali_galletas");
  ok(`6c las galletas van en paquetes y dicen «${galletas?.necesario} en total»`, galletas?.unidad === "paquete" && !!galletas?.necesario && txt.includes(`${galletas.necesario} en total`), galletas);
  const etiquetas = lineas.filter((x) => x.alimentoId).flatMap((x) => x.recetas);
  ok("6d las líneas de alimentos dicen de qué comidas («Desayuno ×2 (2 tazas c/u)», «Colación (2)»…)", etiquetas.some((e) => /^(Desayuno|Colación|Almuerzo|Once|Cena)( ×\d+)? \(.+\)$/.test(e)) && etiquetas.every((e) => txt.includes(e)), etiquetas);
  const faltan = escritos.filter((l) => !txt.includes(l.nombre)).map((l) => l.nombre);
  ok("6e la sección «✍️ Escrito a mano en el menú (sin cantidad)» con lo escrito («Completos»…)", escritos.length > 0 && /escrito a mano en el menú \(sin cantidad\)/i.test(txt) && !faltan.length, { faltan, escritos: escritos.length }); // (el título va en mayúsculas por CSS)
  ok("6f «Agua» no va (no se compra): sin línea de agua", !lineas.some((l) => l.alimentoId === "ali_agua"));
  await foto(pared, "pared-6-generar-lista");
  const boton = dlg.getByRole("button", { name: /^Mandar \d+ a la lista$/ });
  const n = Number((await boton.innerText()).match(/\d+/)?.[0] ?? 0);
  await boton.click();
  const C2 = (await nubeHasta((N) => (N.compras ?? []).filter((c) => c.origen === "menu" && c.semana === LUNES).length === n)).compras.filter((c) => c.origen === "menu" && c.semana === LUNES);
  const leche = lineas.find((x) => x.alimentoId === "ali_leche");
  const enCompras = C2.find((c) => c.nombre === leche.nombre);
  ok(`6g mandó ${n} a Compras, con la leche en litros (${textoCantidad(leche.cantidad, leche.unidad)})`, C2.length === n && enCompras?.unidad === leche.unidad && enCompras?.cantidad === leche.cantidad, { n, enCompras, leche });
  ok("6h lo escrito a mano parte sin marcar (no se mandó «Completos»)", !C2.some((c) => c.nombre === "Completos"), C2.map((c) => c.nombre));
  await pared.page.waitForTimeout(500);
  await foto(pared, "pared-6-compras");

  // En el celular: la misma lista, con lo ya mandado.
  await pestana(cel.page, "Menú");
  await sincronizar(cel, (c) => (c.compras ?? []).filter((x) => x.origen === "menu" && x.semana === LUNES).length === n);
  await cel.page.getByRole("button", { name: "Generar lista de compras" }).click();
  const dc = cel.page.getByRole("dialog");
  ok("6i el celular abre la lista (ya mandada: avisa)", await ver(dc.getByText(/Ya habías mandado la lista/)));
  await cel.page.waitForTimeout(400);
  await foto(cel, "celular-6-generar-lista");
  const tc = await dc.innerText();
  ok("6j … con los emojis de los alimentos", ["🥛", "🍪", "🍌", "🥝"].every((e) => tc.includes(e)), tc.slice(0, 300));
  await dc.getByRole("button", { name: "Cancelar" }).click();
});

if (viejo) {
  ok("equipo viejo: sin errores en la consola", viejo.errores.length === 0, viejo.errores);
  await viejo.ctx.close();
}
for (const E of [pared, cel]) ok(`${E.nombre}: sin errores en la consola`, E.errores.length === 0, E.errores);
console.log(`   (${conflictos} conflicto(s) 409 en total)`);
await navegador.close();
NUEVO.servidor.close();
PUBLICADA?.servidor.close();
console.log(`— ${buenas} OK, ${malas} MAL · capturas en ${CAPTURAS}`);
process.exit(malas ? 1 : 0);
