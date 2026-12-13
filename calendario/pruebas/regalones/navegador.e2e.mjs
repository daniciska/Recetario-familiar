// 🐾 Regalones en un Chromium de verdad, con la nube local (manual: no es *.test, correr.sh no la corre).
//
// Un servidor en este mismo proceso sirve la app compilada (out/) y /api/* con las funciones reales de
// netlify/functions (Blobs en memoria, por los ganchos de pruebas/registrar.mjs, con demoras al azar para que
// los guardados de dos equipos se crucen). Con --viejo, otro puerto sirve otra versión compilada (su out/) con la
// MISMA nube: es «el equipo que todavía no recarga». Si esa versión es anterior a los regalones (como la del 12 dic
// 2026), se revisa que no los conozca ni los borre; si ya los conoce (la publicada el 13 dic 2026, que los trae), se
// revisa que marque y desmarque con energía como un equipo más y que su respaldo los conserve. Se sabe cuál es
// buscando «Regalones» en sus archivos (`VIEJO_CONOCE`).
//
// Recorre: la pared marca las tareas de Sofía mientras el celular marca las de Tomás, al mismo tiempo; el festejo
// «⚡ +energía para …»; «Quien pueda» sin estrellas pregunta quién la hizo (y sin regalones no pregunta, como
// antes); desmarcar a la vez en los dos; un equipo desmarca mientras otro (sin haberlo visto) marca la misma tarea;
// la energía igual en los dos equipos y en la nube. Con --viejo (anterior a los regalones): el
// equipo viejo marca y desmarca tareas y carga un respaldo sin regalones, y los regalones y su energía siguen
// en la nube (lo que marca el viejo no da energía hasta que recargue: límite de la transición, ver README). Con
// --viejo que ya los conoce: lo que marca da energía y su respaldo (con regalones y energía) los deja iguales.
// Y los arreglos de la última verificación: doble toque y borrar sin energía colgando, sin red no festeja ni guarda,
// y adoptar sin red no deja un regalón fantasma (familia de antes, sin «regalones» ni «energia» en la nube).
//
// Desde calendario/, con out/ recién compilado:
//   npm run build && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs \
//     pruebas/regalones/navegador.e2e.mjs [--puerto 8980] [--viejo <out de otra versión>] [--capturas <carpeta>]
// Usa --puerto y el siguiente (el viejo). Necesita Playwright. Imprime OK/MAL y sale con 1 si hubo algún MAL.

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "../../servidor/comun.ts";
import { CLAVES } from "../../lib/datos/claves.ts";
import { familiaNueva } from "../../lib/familiaNueva.ts";
import { estadoEjemplo } from "../../lib/ejemplo.ts";
import { ENERGIA, bajaNocturna, energiaVigente, estadoRegalon, textoFestejo } from "../../lib/regalones.ts";

const arg = (n, def) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : def;
};
const PUERTO = Number(arg("--puerto", "8980"));
const VIEJO = arg("--viejo", process.env.VIEJO ?? "");
const CAPTURAS = arg("--capturas", mkdtempSync(join(tmpdir(), "regalones-capturas-")));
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
/** ¿La versión de --viejo ya conoce los regalones? (la publicada el 13 dic 2026 sí; la del 12 dic, no). */
function conoceRegalones(dir) {
  const chunks = join(dir, "_next", "static", "chunks");
  if (!existsSync(chunks)) return false;
  const ver = (d) =>
    readdirSync(d, { withFileTypes: true }).some((e) =>
      e.isDirectory() ? ver(join(d, e.name)) : e.name.endsWith(".js") && readFileSync(join(d, e.name), "utf8").includes("Regalones"),
    );
  return ver(chunks);
}
const VIEJO_CONOCE = VIEJO ? conoceRegalones(VIEJO) : false;
if (VIEJO) console.log(`   --viejo ${VIEJO}: ${VIEJO_CONOCE ? "ya conoce los regalones" : "anterior a los regalones"}`);
// Se sirve una copia (el build de otra prueba puede reescribir out/ mientras ésta corre).
const OUT = mkdtempSync(join(tmpdir(), "regalones-out-"));
cpSync(join(RAIZ, "out"), OUT, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

let buenas = 0;
let malas = 0;
const ok = (n, c, d) => {
  if (c) buenas++;
  else malas++;
  console.log(`${c ? "OK " : "MAL"} ${n}${!c && d !== undefined ? " · " + String(typeof d === "string" ? d : JSON.stringify(d)).replace(/\s+/g, " ").slice(0, 500) : ""}`);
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
/** Pedidos que llegan a la API, por servidor (para ver qué pide y guarda el equipo viejo). */
const pedidos = { nuevo: [], viejo: [] };
function servir(raiz, puerto, cual) {
  const base = `http://127.0.0.1:${puerto}`;
  const s = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", base);
      if (url.pathname.startsWith("/api/")) {
        const trozos = [];
        for await (const t of req) trozos.push(t);
        const cuerpo = Buffer.concat(trozos);
        pedidos[cual].push({ metodo: req.method, ruta: url.pathname + url.search, cuerpo: req.method === "PUT" ? cuerpo.toString("utf8") : "" });
        const pedido = new Request(url, { method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : cuerpo });
        const ruta = buscar(url.pathname);
        const r = ruta ? await ruta.fn(pedido, { params: ruta.params, site: { url: base } }) : new Response(JSON.stringify({ error: "no existe" }), { status: 404, headers: { "content-type": "application/json" } });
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
let semilla = 11;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
globalThis.__blobsHook = async (op) => {
  if (op === "set" || op === "setJSON" || op === "get" || op === "getWithMetadata") await esperar(10 + Math.floor(azar() * 90));
};

// ---------- La familia en la nube ----------
reiniciarBlobs();
const FAM = { id: "fregalones", nombre: "Familia Rojas" };
await C.almacen().setJSON(`acceso/${FAM.id}`, { familia: FAM, equipos: {}, versiones: {} });
const PRUEBA = await C.nuevoEquipo(FAM.id, "Prueba");
async function api(ruta, metodo = "GET", cuerpo) {
  const r = await fetch(NUEVO.base + ruta, { method: metodo, headers: { authorization: `Bearer ${PRUEBA.token}`, "content-type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const nube = async (claves = CLAVES) => {
  const r = await api(`/api/datos?claves=${claves.join(",")}`);
  return Object.fromEntries(Object.entries(r.json?.colecciones ?? {}).map(([c, v]) => [c, v.datos]));
};

const DIA = 86_400_000;
const ahora = Date.now();
const ajustes = estadoEjemplo().ajustes;
const base = familiaNueva("Familia Rojas", ["Sofía", "Tomás", "Mamá"], { ...ajustes, pin: undefined });
const [sofia, tomas, mama] = base.miembros;
const creada = new Date(ahora - 5 * DIA).toISOString();
const tarea = (id, titulo, miembroId, estrellas, repetir = "diaria") => ({ id, titulo, miembroId, hecha: false, creada, repetir, hechas: [], estrellas });
const TAREAS = [
  tarea("t-cama", "Hacer la cama", sofia.id, 1),
  tarea("t-mesa", "Poner la mesa", sofia.id, 2),
  tarea("t-plantas", "Regar las plantas", sofia.id, 0),
  tarea("t-lapices", "Ordenar los lápices", sofia.id, 1, "nunca"),
  tarea("t-juguetes", "Guardar los juguetes", sofia.id, 0), // para los toques cruzados (al final)
  tarea("t-ropa", "Recoger la ropa", sofia.id, 0, "nunca"), // doble toque y borrar (6)
  tarea("t-flores", "Regar las flores", sofia.id, 0), // sin red no festeja (7)
  tarea("t-tender", "Tender su cama", tomas.id, 1),
  tarea("t-basura", "Sacar la basura", tomas.id, 2, "nunca"),
  tarea("t-perro", "Darle agua al perro", undefined, 0),
  tarea("t-cuentas", "Pagar las cuentas", mama.id, 0),
];
// Adoptados hace dos días (a mediodía): hoy amanecen con 60 → 46 → 33 (la baja de dos noches).
const desde = new Date(ahora - 2 * DIA).toISOString();
const REGALONES = [
  { id: "reg-sofia", miembroId: sofia.id, animal: "pudu", nombre: "Bellotita", desde },
  { id: "reg-tomas", miembroId: tomas.id, animal: "zorro", nombre: "Darwin", desde },
];
const inicial = { ...base, tareas: TAREAS, regalones: REGALONES, energia: [] };
{
  const r = await api("/api/datos", "PUT", { estado: inicial, esquema: 3 });
  ok("la familia de prueba queda en la nube (con regalones)", r.status === 200, r);
}
/** Energía esperada hoy con `n` tareas hechas (sin pasar del máximo); la mañana de hoy viene de 2 noches de baja. */
const esperada = (n) => Math.round(Math.min(ENERGIA.maxima, bajaNocturna(bajaNocturna(ENERGIA.inicial)) + n * ENERGIA.porTarea));

// ---------- Equipos ----------
const UA_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const UA_TABLET = "Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const DISP = {
  pared: { viewport: { width: 1280, height: 800 }, ua: UA_TABLET, movil: false, pared: true },
  iphone: { viewport: { width: 390, height: 844 }, ua: UA_IPHONE, movil: true },
};
const navegador = await chromium.launch();
const abiertos = [];
async function abrir(disp, { base: url = NUEVO.base, familia = FAM, nombre } = {}) {
  const d = DISP[disp];
  const ses = await C.nuevoEquipo(familia.id, nombre ?? disp);
  const ctx = await navegador.newContext({ viewport: d.viewport, deviceScaleFactor: 1, userAgent: d.ua, isMobile: d.movil, hasTouch: true, locale: "es-CL", timezoneId: "America/Santiago", serviceWorkers: "block" });
  await ctx.route(/open-meteo|api\.open/, (r) => r.abort());
  await ctx.addInitScript(
    ([s, pared]) => {
      if (!localStorage.getItem("calendario-familiar:nube")) localStorage.setItem("calendario-familiar:nube", JSON.stringify(s));
      if (pared && localStorage.getItem("calendario-familiar:equipo:pared") == null) localStorage.setItem("calendario-familiar:equipo:pared", "1");
    },
    [{ token: ses.token, equipoId: ses.equipoId, familia, pendienteSubir: false }, !!d.pared],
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
const botonTarea = (page, titulo) => page.locator("main button:visible", { hasText: titulo }).first();
/** Lo que el equipo tiene guardado (la copia de la nube en su localStorage). */
const copia = (page) =>
  page.evaluate((cl) => Object.fromEntries(cl.map((c) => [c, JSON.parse(localStorage.getItem("calendario-familiar:v1:" + c) ?? "null")])), ["tareas", "estrellas", "energia", "regalones", "ajustes"]);
/** Pide al equipo que revise la nube (como al volver a la app) hasta que su copia coincida con `listo`. */
async function sincronizar(E, listo, ms = 25000) {
  const fin = Date.now() + ms;
  for (;;) {
    const c = await copia(E.page);
    if (listo(c)) return c;
    if (Date.now() > fin) return c;
    await E.page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await E.page.waitForTimeout(700);
  }
}
const resumen = (c) => {
  const r = {};
  for (const reg of REGALONES) {
    const e = estadoRegalon(reg, { energia: c.energia ?? [], tareas: c.tareas ?? [], ajustes: c.ajustes ?? ajustes });
    r[reg.nombre] = { energia: e.energia, hoy: e.hoy, nivel: e.nivel };
  }
  return r;
};
const saldo = (c, id) => (c.estrellas ?? []).filter((m) => m.miembroId === id).reduce((s, m) => s + m.cantidad, 0);
async function foto(E, nombre) {
  const archivo = join(CAPTURAS, `${nombre}.png`);
  await E.page.screenshot({ path: archivo });
  console.log("   foto", archivo);
}

// ---------- 1. Dos equipos marcan a la vez ----------
const pared = await abrir("pared", { nombre: "Pared" });
const cel = await abrir("iphone", { nombre: "Celular de la mamá" });
await Promise.all([pestana(pared.page, "Tareas"), pestana(cel.page, "Tareas")]);
await caso("las tareas se ven en los dos equipos", async () => {
  ok("pared: ve «Hacer la cama»", await ver(botonTarea(pared.page, "Hacer la cama")));
  ok("celular: ve «Tender su cama»", await ver(botonTarea(cel.page, "Tender su cama")));
});

const festejos = { pared: [], cel: [] };
/** Anota cada texto nuevo del aviso (el mismo elemento cambia de texto si se marca otra antes de que se vaya). Hay que
 * volver a llamarla después de recargar la página. */
const observarFestejos = (E) =>
  E.page.evaluate(() => {
    if (window.__observando) return;
    window.__observando = true;
    new MutationObserver(() => {
      for (const s of document.querySelectorAll('[role="status"]'))
        if (s.textContent && s.dataset.visto !== s.textContent) ((s.dataset.visto = s.textContent), window.__festejo(s.textContent));
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  });
for (const [E, lista] of [
  [pared, festejos.pared],
  [cel, festejos.cel],
]) {
  await E.page.exposeFunction("__festejo", (t) => lista.push(t));
  await observarFestejos(E);
}

async function marcarEnFila(E, titulos, pausa = 650) {
  for (const t of titulos) {
    await botonTarea(E.page, t).click();
    await E.page.waitForTimeout(pausa);
  }
}

await caso("marcar a la vez: Sofía en la pared y Tomás en el celular", async () => {
  await Promise.all([
    marcarEnFila(pared, ["Hacer la cama", "Poner la mesa", "Regar las plantas", "Ordenar los lápices"]),
    (async () => {
      await esperar(120);
      await marcarEnFila(cel, ["Tender su cama", "Sacar la basura"]);
      // «Quien pueda» sin estrellas: con regalones pregunta quién la hizo.
      await botonTarea(cel.page, "Darle agua al perro").click();
      const dlg = cel.page.getByRole("dialog");
      const pregunta = await ver(dlg.getByText("¿Quién la hizo?"), 4000);
      ok("«Quien pueda» sin estrellas, con regalones: pregunta «¿Quién la hizo?»", pregunta);
      const texto = pregunta ? await dlg.innerText() : "";
      ok("… y no muestra «⭐ 0»", pregunta && !/⭐\s*\+?0\b/.test(texto), texto);
      await cel.page.waitForTimeout(400); // que termine de abrirse
      await foto(cel, "celular-quien-la-hizo");
      await dlg.getByRole("button", { name: /Tomás/ }).click();
      await cel.page.waitForTimeout(650);
    })(),
  ]);
  await foto(pared, "pared-tareas-marcadas");
});

await caso("festejos", async () => {
  await esperar(300);
  const B = textoFestejo("Bellotita");
  const D = textoFestejo("Darwin");
  ok(`pared: «${B}» al marcar las 4 de Sofía`, festejos.pared.length === 4 && festejos.pared.every((t) => t.includes(B)), festejos.pared);
  ok("pared: el de las estrellas sigue igual delante («+2 ⭐ para Sofía · …»)", festejos.pared.includes(`+2 ⭐ para Sofía · ${B}`), festejos.pared);
  ok("pared: la que no da estrellas festeja sólo la energía", festejos.pared.includes(B), festejos.pared);
  ok(`celular: «${D}» en las 3 de Tomás (también «Quien pueda»)`, festejos.cel.length === 3 && festejos.cel.every((t) => t.includes(D)) && festejos.cel.includes(D), festejos.cel);
  ok("nadie festeja a un regalón de otro", ![...festejos.pared, ...festejos.cel].some((t) => (t.includes("Bellotita") && t.includes("Darwin"))));
});

/** La nube, y cada equipo una vez sincronizado, con la energía de `n` tareas para cada uno y las estrellas. */
async function revisarTodos(rotulo, nSofia, nTomas, estrellas) {
  const N = await nube();
  const esperado = { Bellotita: esperada(nSofia), Darwin: esperada(nTomas) };
  const enNube = resumen(N);
  ok(`${rotulo}: en la nube, Bellotita ${esperado.Bellotita} y Darwin ${esperado.Darwin}`, enNube.Bellotita.energia === esperado.Bellotita && enNube.Darwin.energia === esperado.Darwin && enNube.Bellotita.hoy === nSofia && enNube.Darwin.hoy === nTomas, { enNube, esperado });
  if (estrellas) ok(`${rotulo}: estrellas en la nube (Sofía ${estrellas[0]}, Tomás ${estrellas[1]})`, saldo(N, sofia.id) === estrellas[0] && saldo(N, tomas.id) === estrellas[1], [saldo(N, sofia.id), saldo(N, tomas.id)]);
  const vigentes = energiaVigente(N.energia ?? [], N.tareas ?? []);
  ok(`${rotulo}: no quedan movimientos de energía repetidos (persona + tarea + día)`, new Set(vigentes.map((m) => `${m.miembroId}|${m.ref}`)).size === vigentes.length, vigentes);
  for (const E of [pared, cel]) {
    const c = await sincronizar(E, (c) => JSON.stringify(resumen(c)) === JSON.stringify(enNube) && JSON.stringify(c.tareas) === JSON.stringify(N.tareas));
    ok(`${rotulo}: ${E.nombre} ve la misma energía que la nube`, JSON.stringify(resumen(c)) === JSON.stringify(enNube), { equipo: resumen(c), enNube });
  }
  return N;
}

let N1;
await caso("energía después de marcar a la vez", async () => {
  // Sofía: 4 tareas (cama 1, mesa 2, plantas 0, lápices 1 = 4 ⭐). Tomás: 3 (tender 1, basura 2, perro 0 = 3 ⭐).
  N1 = await revisarTodos("marcar", 4, 3, [4, 3]);
  ok("la de Mamá (sin regalón) no se tocó", !(N1.energia ?? []).some((m) => m.miembroId === mama.id));
  ok("«Darle agua al perro» quedó hecha hoy por Tomás (energía de Darwin)", (N1.energia ?? []).some((m) => m.miembroId === tomas.id && m.ref?.startsWith("t-perro")), N1.energia);
});

// ---------- 2. Desmarcar a la vez ----------
await caso("desmarcar a la vez: «Poner la mesa» (pared) y «Tender su cama» (celular)", async () => {
  await Promise.all([marcarEnFila(pared, ["Poner la mesa"]), (async () => (await esperar(40), marcarEnFila(cel, ["Tender su cama"])))()]);
  await revisarTodos("desmarcar", 3, 2, [2, 2]);
});

// ---------- 3. Sin regalones: «Quien pueda» sin estrellas se marca como antes (sin preguntar) ----------
await caso("familia sin regalones: todo como antes", async () => {
  const SIN = { id: "fsinregalones", nombre: "Familia Pérez" };
  await C.almacen().setJSON(`acceso/${SIN.id}`, { familia: SIN, equipos: {}, versiones: {} });
  const ses = await C.nuevoEquipo(SIN.id, "Carga");
  const otra = familiaNueva("Familia Pérez", ["Ana", "Luis"], { ...ajustes, pin: undefined });
  const estadoSin = { ...otra, tareas: [tarea("s-perro", "Darle agua al gato", undefined, 0), tarea("s-loza", "Lavar la loza", undefined, 2)] };
  const r = await fetch(NUEVO.base + "/api/datos", { method: "PUT", headers: { authorization: `Bearer ${ses.token}`, "content-type": "application/json" }, body: JSON.stringify({ estado: estadoSin, esquema: 3 }) });
  ok("familia sin regalones en la nube", r.status === 200);
  const E = await abrir("pared", { familia: SIN, nombre: "Pared sin regalones" });
  await pestana(E.page, "Tareas");
  await botonTarea(E.page, "Darle agua al gato").click();
  await E.page.waitForTimeout(500);
  ok("sin estrellas: no pregunta quién la hizo (como antes)", (await E.page.getByRole("dialog").count()) === 0);
  const c = await copia(E.page);
  const gato = c.tareas.find((t) => t.id === "s-perro");
  ok("… y queda hecha hoy", (gato?.hechas ?? []).length === 1, gato);
  await botonTarea(E.page, "Lavar la loza").click();
  ok("con estrellas: pregunta «¿Quién la hizo?» (como antes)", await ver(E.page.getByRole("dialog").getByText("¿Quién la hizo?"), 4000));
  await E.page.getByRole("dialog").getByRole("button", { name: /Ana/ }).click();
  await E.page.waitForTimeout(500);
  const c2 = await copia(E.page);
  ok("… sin energía ni regalones guardados", (c2.energia ?? []).length === 0 && (c2.regalones ?? []).length === 0, { energia: c2.energia, regalones: c2.regalones });
  ok("… y ningún pedido guardó «energia» ni «regalones»", !pedidos.nuevo.some((p) => p.metodo === "PUT" && /\/api\/datos\/(energia|regalones)/.test(p.ruta) && p.cuerpo.includes("s-")));
  ok("pared sin regalones: sin errores en la consola", E.errores.length === 0, E.errores);
  await E.ctx.close();
  abiertos.splice(abiertos.indexOf(E), 1);
});

// ---------- 4. El equipo con otra versión (--viejo) ----------
if (PUBLICADA && VIEJO_CONOCE) {
  // La versión publicada el 13 dic 2026 ya trae los regalones: es un equipo más (marca con energía) que no recargó.
  await caso("equipo con la versión publicada (ya conoce los regalones): marca, desmarca y carga su respaldo", async () => {
    const antes = await nube(["regalones", "energia"]);
    const viejo = await abrir("iphone", { base: PUBLICADA.base, nombre: "Celular sin recargar" });
    await pestana(viejo.page, "Tareas");
    // Marca «Poner la mesa» (de Sofía) y desmarca «Hacer la cama», que la pared había marcado: los dos con energía.
    await botonTarea(viejo.page, "Poner la mesa").click();
    await viejo.page.waitForTimeout(700);
    await botonTarea(viejo.page, "Hacer la cama").click();
    await viejo.page.waitForTimeout(700);
    await foto(viejo, "viejo-tareas");
    const N = await nube();
    ok("la publicada guardó sus tareas (mesa hecha, cama no)", (N.tareas.find((t) => t.id === "t-mesa")?.hechas ?? []).length === 1 && (N.tareas.find((t) => t.id === "t-cama")?.hechas ?? []).length === 0, N.tareas.filter((t) => t.miembroId === sofia.id).map((t) => [t.id, t.hechas]));
    ok("los regalones siguen en la nube", JSON.stringify(N.regalones) === JSON.stringify(antes.regalones), N.regalones);
    // Sofía: lápices, plantas y mesa (la publicada da energía) → 3. Estrellas: 2 + 2 (mesa) − 1 (cama) = 3.
    await revisarTodos("versión publicada", 3, 2, [3, 2]);

    // Su respaldo trae los regalones y la energía (los conoce): cargarlo para todos los deja iguales.
    const suyas = await viejo.page.evaluate(() => {
      const r = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith("calendario-familiar:v1:")) r[k.slice("calendario-familiar:v1:".length)] = JSON.parse(localStorage.getItem(k));
      }
      return r;
    });
    ok("la publicada tiene los regalones y la energía en su copia", Array.isArray(suyas.regalones) && Array.isArray(suyas.energia), Object.keys(suyas));
    const archivo = join(CAPTURAS, "respaldo-publicada.json");
    writeFileSync(archivo, JSON.stringify(suyas, null, 2));
    const N1b = await nube();
    await pestana(viejo.page, "Familia");
    await viejo.page.locator('input[type="file"]').setInputFiles(archivo);
    const si = viejo.page.getByRole("button", { name: /Sí, cargar para todos/ });
    ok("la publicada pide confirmar la carga para todos", await ver(si, 5000));
    await si.click();
    ok("la publicada cargó el respaldo", await ver(viejo.page.getByText("Respaldo cargado"), 8000));
    const N2 = await nube();
    ok("después de su respaldo los regalones siguen iguales en la nube", JSON.stringify(N2.regalones) === JSON.stringify(N1b.regalones), N2.regalones);
    ok("… y la energía también", JSON.stringify(energiaVigente(N2.energia ?? [], N2.tareas ?? [])) === JSON.stringify(energiaVigente(N1b.energia ?? [], N1b.tareas ?? [])), { antes: N1b.energia, despues: N2.energia });
    ok("versión publicada: sin errores en la consola", viejo.errores.length === 0, viejo.errores);
    await viejo.ctx.close();
    abiertos.splice(abiertos.indexOf(viejo), 1);

    await pared.page.reload();
    await pared.page.waitForFunction(() => !/Cargando…/.test(document.body.innerText) && document.body.innerText.length > 40, null, { timeout: 20000 });
    await revisarTodos("después del respaldo de la publicada", 3, 2, [3, 2]);
    // Al volver a marcar en un equipo nuevo, «Hacer la cama» da energía otra vez (una sola).
    await pestana(pared.page, "Tareas");
    await marcarEnFila(pared, ["Hacer la cama"]);
    await foto(pared, "pared-cama-otra-vez");
    await revisarTodos("cama otra vez", 4, 2, [4, 2]);
  });
} else if (PUBLICADA) {
  await caso("equipo viejo: marca, desmarca y carga un respaldo sin borrar los regalones", async () => {
    const antes = await nube(["regalones", "energia"]);
    const viejo = await abrir("iphone", { base: PUBLICADA.base, nombre: "Celular sin recargar" });
    await pestana(viejo.page, "Tareas");
    const getViejo = pedidos.viejo.filter((p) => p.metodo === "GET" && p.ruta.startsWith("/api/datos"));
    ok("el equipo viejo no pide «regalones» ni «energia»", getViejo.length > 0 && !getViejo.some((p) => /regalones|energia/.test(p.ruta)), getViejo.map((p) => p.ruta));
    // Marca «Poner la mesa» (de Sofía): estrellas sí, energía no (no sabe de regalones).
    await botonTarea(viejo.page, "Poner la mesa").click();
    await viejo.page.waitForTimeout(700);
    // Desmarca «Hacer la cama», que la pared había marcado (con energía).
    await botonTarea(viejo.page, "Hacer la cama").click();
    await viejo.page.waitForTimeout(700);
    await foto(viejo, "viejo-tareas");
    const N = await nube();
    ok("el viejo guardó sus tareas (mesa hecha, cama no)", (N.tareas.find((t) => t.id === "t-mesa")?.hechas ?? []).length === 1 && (N.tareas.find((t) => t.id === "t-cama")?.hechas ?? []).length === 0, N.tareas.filter((t) => t.miembroId === sofia.id).map((t) => [t.id, t.hechas]));
    ok("los regalones siguen en la nube", JSON.stringify(N.regalones) === JSON.stringify(antes.regalones), N.regalones);
    ok("la energía guardada no la tocó el viejo", JSON.stringify(N.energia) === JSON.stringify(antes.energia));
    ok("el viejo nunca guardó «regalones» ni «energia»", !pedidos.viejo.some((p) => p.metodo === "PUT" && (/regalones|energia/.test(p.ruta) || /"(regalones|energia)"\s*:/.test(p.cuerpo))), pedidos.viejo.filter((p) => p.metodo === "PUT").map((p) => p.ruta));
    // Sofía: lápices y plantas (con energía) + mesa (del viejo, sin energía: límite de la transición) → 2.
    // Estrellas: 2 (antes) + 2 (mesa) − 1 (cama) = 3. Tomás sigue igual.
    await revisarTodos("equipo viejo", 2, 2, [3, 2]);

    // Respaldo de antes (sin regalones ni energía): lo que descargaría un equipo viejo.
    const viejas = await viejo.page.evaluate(() => {
      const r = {};
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith("calendario-familiar:v1:")) r[k.slice("calendario-familiar:v1:".length)] = JSON.parse(localStorage.getItem(k));
      }
      return r;
    });
    // El viejo pide /api/datos sin «claves» al abrir, así que recibe (y guarda en su copia) todo lo que hay en la nube,
    // también lo que no conoce; nunca lo devuelve. Un respaldo de antes de los regalones no trae esas colecciones.
    ok("el viejo recibió los regalones en su copia (y no los usa)", Array.isArray(viejas.regalones), Object.keys(viejas));
    delete viejas.regalones;
    delete viejas.energia;
    const archivo = join(CAPTURAS, "respaldo-viejo.json");
    writeFileSync(archivo, JSON.stringify(viejas, null, 2));
    await pestana(viejo.page, "Familia");
    await viejo.page.locator('input[type="file"]').setInputFiles(archivo);
    const si = viejo.page.getByRole("button", { name: /Sí, cargar para todos/ });
    ok("el viejo pide confirmar la carga para todos", await ver(si, 5000));
    await si.click();
    ok("el viejo cargó el respaldo", await ver(viejo.page.getByText("Respaldo cargado"), 8000));
    const putTodo = pedidos.viejo.filter((p) => p.metodo === "PUT" && p.ruta === "/api/datos");
    ok("lo cargó con «reemplazar todo» (PUT /api/datos) sin regalones ni energía", putTodo.length === 1 && !/"regalones"|"energia"/.test(putTodo[0].cuerpo), putTodo.map((p) => p.cuerpo.slice(0, 120)));
    const N2 = await nube();
    ok("después del respaldo los regalones siguen en la nube", JSON.stringify(N2.regalones) === JSON.stringify(antes.regalones), N2.regalones);
    ok("… y la energía también", JSON.stringify(N2.energia) === JSON.stringify(antes.energia));
    ok("equipo viejo: sin errores en la consola", viejo.errores.length === 0, viejo.errores);
    await viejo.ctx.close();
    abiertos.splice(abiertos.indexOf(viejo), 1);

    // Los equipos nuevos, al recargar, siguen con los regalones y la misma energía.
    await pared.page.reload();
    await pared.page.waitForFunction(() => !/Cargando…/.test(document.body.innerText) && document.body.innerText.length > 40, null, { timeout: 20000 });
    await revisarTodos("después del respaldo viejo", 2, 2, [3, 2]);
    // Al volver a marcar en un equipo nuevo, «Hacer la cama» da energía otra vez (una sola).
    await pestana(pared.page, "Tareas");
    await marcarEnFila(pared, ["Hacer la cama"]);
    await foto(pared, "pared-cama-otra-vez");
    await revisarTodos("cama otra vez", 3, 2, [4, 2]);
  });
} else {
  console.log("   (sin --viejo: no se prueba el equipo con la versión publicada)");
}

// ---------- 5. Toques cruzados: la pared desmarca mientras el celular (sin ver eso todavía) marca la misma tarea ----------
await caso("toques cruzados en la misma tarea", async () => {
  await pestana(pared.page, "Tareas");
  await pestana(cel.page, "Tareas");
  const antes = resumen(await nube());
  // La pared la marca; el celular no se entera (no revisa la nube hasta que vuelve a la app o pasan ~20 s).
  await marcarEnFila(pared, ["Guardar los juguetes"], 900);
  const vistaCel = (await copia(cel.page)).tareas.find((t) => t.id === "t-juguetes");
  const cruzado = (vistaCel?.hechas ?? []).length === 0;
  ok("el celular todavía la ve sin marcar (así los toques se cruzan de verdad)", cruzado, vistaCel);
  // A la vez: la pared la desmarca y el celular la marca.
  await Promise.all([marcarEnFila(pared, ["Guardar los juguetes"], 900), (async () => (await esperar(30), marcarEnFila(cel, ["Guardar los juguetes"], 900)))()]);
  await esperar(500);
  const N = await nube();
  const hecha = (N.tareas.find((t) => t.id === "t-juguetes")?.hechas ?? []).length === 1;
  const ref = N.tareas.find((t) => t.id === "t-juguetes") ? `t-juguetes|${N.tareas.find((t) => t.id === "t-juguetes").hechas?.[0] ?? ""}` : "";
  const deJuguetes = (N.energia ?? []).filter((m) => m.ref?.startsWith("t-juguetes|"));
  console.log(`   quedó ${hecha ? "hecha" : "sin marcar"}; ${deJuguetes.length} movimiento(s) de energía guardado(s) para ella`);
  const vale = energiaVigente(N.energia ?? [], N.tareas).filter((m) => m.ref?.startsWith("t-juguetes|"));
  ok(hecha ? "quedó hecha y tiene su energía (una)" : "quedó sin marcar y su energía no vale", hecha ? vale.length === 1 && vale[0].ref === ref : vale.length === 0, { hecha, vale, deJuguetes });
  const nS = antes.Bellotita.hoy + (hecha ? 1 : 0);
  await revisarTodos("toques cruzados", nS, antes.Darwin.hoy);
});

// ---------- 6. Doble toque (marcar y desmarcar a los 90 ms) y borrar la tarea: sin energía colgando ----------
// Con el doble toque la tarea puede quedar hecha o no, según el orden en que la nube recibe los dos guardados (pasa
// igual en la versión publicada). Lo que se prueba: hecha ⇒ una energía que vale; sin marcar ⇒ ninguna guardada. Se
// repite hasta que quede sin marcar (el caso de la verificación), y entonces se borra.
await caso("doble toque y borrar: no queda energía de una tarea que nadie hizo", async () => {
  await pestana(pared.page, "Tareas");
  const b = botonTarea(pared.page, "Recoger la ropa");
  let antes;
  let quedo = null;
  for (let intento = 1; intento <= 5 && quedo !== "sin marcar"; intento++) {
    if (quedo === "hecha") {
      await b.click(); // desmarcarla (un toque) antes de probar otra vez
      await pared.page.waitForTimeout(2000);
    }
    antes = resumen(await nube()).Bellotita;
    await b.click();
    await pared.page.waitForTimeout(90);
    await b.click();
    await pared.page.waitForTimeout(2500);
    const N = await nube();
    const t = N.tareas.find((x) => x.id === "t-ropa");
    quedo = t?.hecha ? "hecha" : "sin marcar";
    const guardadas = (N.energia ?? []).filter((m) => m.ref === "t-ropa");
    const vale = energiaVigente(N.energia ?? [], N.tareas).filter((m) => m.ref === "t-ropa");
    console.log(`   intento ${intento}: quedó ${quedo}; ${guardadas.length} energía(s) guardada(s) para ella`);
    ok(`6a (intento ${intento}) la energía acompaña a la tarea: ${quedo === "hecha" ? "hecha ⇒ una que vale" : "sin marcar ⇒ ninguna guardada"}`, quedo === "hecha" ? vale.length === 1 && guardadas.length === 1 : guardadas.length === 0, { t, guardadas });
  }
  ok("6b quedó sin marcar en algún intento (para probar el borrar)", quedo === "sin marcar", quedo);
  const N = await nube();
  ok("6c la energía de Bellotita no cambió con el doble toque", resumen(N).Bellotita.energia === antes.energia, { antes, despues: resumen(N).Bellotita });
  await pared.page.getByRole("button", { name: "Editar “Recoger la ropa”" }).first().click();
  await pared.page.getByRole("dialog").getByRole("button", { name: "Borrar" }).click();
  await pared.page.waitForTimeout(1500);
  const N2 = await nube();
  const r2 = resumen(N2).Bellotita;
  ok("6d al borrarla, Bellotita no gana energía de una tarea que nadie hizo", !N2.tareas.some((x) => x.id === "t-ropa") && r2.energia === antes.energia && r2.hoy === antes.hoy, { antes, despues: r2 });
  ok("6e … y no queda ningún movimiento suyo", !(N2.energia ?? []).some((m) => m.ref?.startsWith("t-ropa")), N2.energia);
});

// ---------- 7. Sin red: marcar no guarda, no da energía y no festeja ----------
await caso("sin red: no se festeja lo que no se guardó", async () => {
  await pestana(pared.page, "Tareas");
  await observarFestejos(pared); // (con --viejo, la pared se recargó en el caso 4)
  const N0 = await nube();
  const desde = festejos.pared.length;
  await pared.ctx.setOffline(true);
  await botonTarea(pared.page, "Regar las flores").click();
  await pared.page.waitForTimeout(2500);
  const nuevos = festejos.pared.slice(desde);
  ok("7a sin red no aparece «⚡ +energía para Bellotita»", !nuevos.some((t) => t.includes(textoFestejo("Bellotita"))), nuevos);
  ok("7a' … y tampoco hay otro festejo", !nuevos.some((t) => /⭐|⚡/.test(t)), nuevos);
  const c = await copia(pared.page);
  ok("7b la tarea vuelve a quedar sin marcar en la copia", !(c.tareas.find((t) => t.id === "t-flores")?.hechas ?? []).length);
  await pared.ctx.setOffline(false);
  await pared.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await pared.page.waitForTimeout(1500);
  const N = await nube();
  ok("7c la nube no cambió (ni tareas ni energía)", JSON.stringify(N.tareas) === JSON.stringify(N0.tareas) && JSON.stringify(N.energia) === JSON.stringify(N0.energia));
  const desde2 = festejos.pared.length;
  await botonTarea(pared.page, "Regar las flores").click();
  await pared.page.waitForTimeout(2500);
  const N2 = await nube();
  ok("7d con red otra vez: marca y da energía (una)", (N2.energia ?? []).filter((m) => m.ref?.startsWith("t-flores")).length === 1, N2.energia);
  ok("7e … y ahora sí festeja (después de guardar)", festejos.pared.slice(desde2).some((t) => t.includes(textoFestejo("Bellotita"))), festejos.pared.slice(desde2));
});

// ---------- 8. Adoptar sin red, en una familia de antes (sin «regalones» ni «energia» en la nube) ----------
await caso("adoptar sin red: no queda un regalón fantasma", async () => {
  const ANT = { id: "fadoptar", nombre: "Familia Adoptar" };
  await C.almacen().setJSON(`acceso/${ANT.id}`, { familia: ANT, equipos: {}, versiones: {} });
  const ses = await C.nuevoEquipo(ANT.id, "Carga");
  const b0 = familiaNueva("Familia Adoptar", ["Sofía", "Mamá"], { ...ajustes, pin: undefined });
  delete b0.regalones;
  delete b0.energia;
  const sof = b0.miembros[0];
  const estadoAnt = { ...b0, tareas: [tarea("a-platos", "Lavar los platos", sof.id, 0)] };
  const put = await fetch(NUEVO.base + "/api/datos", { method: "PUT", headers: { authorization: `Bearer ${ses.token}`, "content-type": "application/json" }, body: JSON.stringify({ estado: estadoAnt, esquema: 3 }) });
  ok("familia de antes en la nube", put.status === 200);
  const nubeAnt = async () => {
    const r = await fetch(NUEVO.base + "/api/datos?claves=regalones,energia", { headers: { authorization: `Bearer ${ses.token}` } });
    return Object.fromEntries(Object.entries((await r.json())?.colecciones ?? {}).map(([c, v]) => [c, v.datos]));
  };
  const E = await abrir("iphone", { familia: ANT, nombre: "Celular sin red" });
  await pestana(E.page, "Familia");
  await E.ctx.setOffline(true);
  await E.page.getByRole("switch", { name: /Sofía/ }).first().click();
  const d = E.page.getByRole("dialog");
  await d.getByRole("button", { name: "🐾 Adoptar" }).click();
  await E.page.waitForTimeout(2500);
  ok("8a la ventana avisa que no se pudo", (await d.getByRole("alert").count()) > 0);
  await d.getByRole("button", { name: "Cancelar" }).click();
  await E.page.waitForTimeout(500);
  const sw = await E.page.getByRole("switch", { name: /Sofía/ }).first().getAttribute("aria-checked");
  ok("8b después de cerrar, Familia no lo muestra adoptado", sw === "false", `aria-checked=${sw}`);
  await pestana(E.page, "Tareas");
  const txt = await E.page.locator("main").innerText();
  ok("8c Tareas no muestra un regalón que no se guardó", !/⚡/.test(txt), txt.slice(0, 200));
  await E.ctx.setOffline(false);
  await E.page.evaluate(() => window.dispatchEvent(new Event("online")));
  await E.page.waitForTimeout(1000);
  await E.page.getByRole("button", { name: /Sofía/ }).first().click().catch(() => {});
  await E.page.waitForTimeout(400);
  await botonTarea(E.page, "Lavar los platos").click();
  await E.page.waitForTimeout(2500);
  const N = await nubeAnt();
  ok("8d con red: la nube no tiene regalón ni energía", !(N.regalones ?? []).length && !(N.energia ?? []).length, N);
  ok("8e sin errores en la consola", E.errores.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)).length === 0, E.errores);
  await E.ctx.close();
  abiertos.splice(abiertos.indexOf(E), 1);
});

for (const E of [pared, cel]) ok(`${E.nombre}: sin errores en la consola`, E.errores.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)).length === 0, E.errores);
await navegador.close();
NUEVO.servidor.close();
PUBLICADA?.servidor.close();
console.log(`— ${buenas} OK, ${malas} MAL · capturas en ${CAPTURAS}`);
process.exit(malas ? 1 : 0);
