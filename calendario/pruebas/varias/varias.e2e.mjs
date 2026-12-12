// «📋 Varias recetas» de punta a punta en un Chromium de verdad (manual: no es *.test, correr.sh no la corre).
//
// Un servidor en este mismo proceso sirve una COPIA de la app compilada (out/) y /api/* con las funciones
// reales (Blobs en memoria, por los ganchos de pruebas/registrar.mjs) y /api/varias contra el simulador de
// Gemini. Nunca usa una clave real ni sale a internet.
//
// Se pegan 10 recetas mezcladas (nombres solos, «Nombre: a, b», «Nombre - 500 g …», un bloque con los
// ingredientes debajo, una línea de WhatsApp, una repetida y una que ya existe), se revisan (lo sugerido se
// acepta o se quita, una se desmarca), se guardan, se deshace, se vuelven a guardar y se buscan en el Menú y
// en «Generar lista de compras».
//
// Desde calendario/, con out/ recién compilado:
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs \
//     pruebas/varias/varias.e2e.mjs [--puerto 8961] [--capturas <carpeta>]
// Necesita Playwright. Imprime OK/MAL y sale con 1 si hubo algún MAL.

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "../../servidor/comun.ts";
import { manejarVarias } from "../../servidor/varias.ts";
import { simuladorGemini } from "../recetas/mock-gemini.mts";

const arg = (n, def) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : def;
};
const PUERTO = Number(arg("--puerto", "8961"));
const CAPTURAS = arg("--capturas", mkdtempSync(join(tmpdir(), "varias-capturas-")));
mkdirSync(CAPTURAS, { recursive: true });
const RAIZ = new URL("../../", import.meta.url).pathname; // calendario/
if (!existsSync(join(RAIZ, "out", "index.html"))) {
  console.log("Falta out/: corre `npm run build` primero.");
  process.exit(1);
}
// Se sirve una copia (el build de otra prueba puede reescribir out/ mientras ésta corre).
const OUT = mkdtempSync(join(tmpdir(), "varias-out-"));
cpSync(join(RAIZ, "out"), OUT, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const CLAVE = `${"AI" + "za"}SyPRUEBA-varias-e2e-no-es-real_012345`;

let buenas = 0;
let malas = 0;
const ok = (n, c, d) => {
  if (c) buenas++;
  else malas++;
  console.log(`${c ? "OK " : "MAL"} ${n}${!c && d !== undefined ? " · " + String(typeof d === "string" ? d : JSON.stringify(d)).replace(/\s+/g, " ").slice(0, 400) : ""}`);
};
async function caso(nombre, fn) {
  try {
    await fn();
  } catch (e) {
    ok(`${nombre} (lanzó)`, false, `${e?.name}: ${e?.message}`);
  }
}

// Diez recetas, como llegan de verdad: una lista numerada, una repetida, una que ya está en el recetario
// (Charquicán, del ejemplo), un mensaje de WhatsApp y dos bloques con los ingredientes debajo.
export const TEXTO = `Recetas para la semana 😊

1. Cazuela: pollo, zapallo, papas, choclo, arroz
2. Porotos granados - 500 g porotos granados, 1 choclo, ¼ zapallo, 1 cebolla, albahaca
3. Lentejas
4. Charquicán
5. Pastel de papas
6. Cosa rica de la Meche
7. Lentejas

[12/12/26, 10:31] Mamá: Sopa de pollo: pollo, fideos cabello de ángel, zanahoria, papa

Queque de plátano
3 plátanos maduros
2 huevos
1 taza de azúcar
2 tazas de harina
100 g de mantequilla derretida

Ensalada chilena
3 tomates
1 cebolla
y eso que le echaba la abuela al final para que quede rica
Aceite y sal al gusto

Tallarines con salsa`;

// ---------- Servidor ----------
const sim = await simuladorGemini({ clave: CLAVE });
const env = { GEMINI_API_KEY: CLAVE, GEMINI_API_URL: sim.url, URL: `http://127.0.0.1:${PUERTO}` };
const registro = [];
const apiVarias = manejarVarias({
  reloj: { ahora: () => Date.now(), dormir: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 50))) },
  env,
  log: (l) => registro.push(l),
});
const rutas = [];
for (const nombre of ["api-datos", "api-cambios", "api-salud", "api-equipos", "api-fotos", "api-calendario"]) {
  const m = await import(`../../netlify/functions/${nombre}.mts`);
  for (const patron of [m.config.path].flat()) rutas.push({ patron: patron.split("/"), fn: m.default });
}
rutas.push({ patron: "/api/varias".split("/"), fn: (r) => apiVarias(r) });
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
const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${PUERTO}`);
    if (url.pathname.startsWith("/api/")) {
      const trozos = [];
      for await (const t of req) trozos.push(t);
      const cuerpo = Buffer.concat(trozos);
      const pedido = new Request(url, { method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : cuerpo });
      const ruta = buscar(url.pathname);
      const r = ruta ? await ruta.fn(pedido, { params: ruta.params, site: { url: env.URL } }) : new Response(JSON.stringify({ error: "no existe" }), { status: 404, headers: { "content-type": "application/json" } });
      res.writeHead(r.status, Object.fromEntries(r.headers));
      return void res.end(Buffer.from(await r.arrayBuffer()));
    }
    let archivo = normalize(join(OUT, decodeURIComponent(url.pathname)));
    if (!archivo.startsWith(OUT)) return void res.writeHead(400).end();
    if (existsSync(archivo) && statSync(archivo).isDirectory()) archivo = join(archivo, "index.html");
    if (!existsSync(archivo)) archivo = join(OUT, "index.html");
    res.writeHead(200, { "content-type": TIPOS[extname(archivo)] ?? "application/octet-stream", "cache-control": "no-store" });
    res.end(readFileSync(archivo));
  } catch (e) {
    res.writeHead(500, { "content-type": "application/json" }).end(JSON.stringify({ error: String(e?.message ?? e) }));
  }
});
await new Promise((listo) => servidor.listen(PUERTO, "127.0.0.1", listo));

reiniciarBlobs();
await C.almacen().setJSON("acceso/fvar", { familia: { id: "fvar", nombre: "Familia de prueba" }, equipos: {}, versiones: {} });
const pared = await C.nuevoEquipo("fvar", "Tablet de la pared");
const telefono = await C.nuevoEquipo("fvar", "iPhone");

// ---------- Navegador ----------
const navegador = await chromium.launch();
async function abrir(sesion, vista, { movil = false, enPared = false } = {}) {
  const ctx = await navegador.newContext({ viewport: vista, deviceScaleFactor: 1, hasTouch: movil, isMobile: movil, locale: "es-CL", timezoneId: "America/Santiago" });
  await ctx.route("**/api.open-meteo.com/**", (r) => r.fulfill({ status: 503, body: "" }));
  await ctx.addInitScript(
    ({ s, enPared }) => {
      if (!localStorage.getItem("calendario-familiar:nube")) localStorage.setItem("calendario-familiar:nube", JSON.stringify(s));
      if (enPared) localStorage.setItem("calendario-familiar:equipo:pared", "1");
    },
    { s: { token: sesion.token, equipoId: sesion.equipoId, familia: { id: "fvar", nombre: "Familia de prueba" }, pendienteSubir: true }, enPared },
  );
  const p = await ctx.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(String(e)));
  p.on("console", (m) => m.type() === "error" && !/open-meteo|Failed to load resource/.test(m.text()) && errores.push(m.text()));
  await p.goto(`http://127.0.0.1:${PUERTO}/#recetas`);
  await p.getByRole("heading", { name: "Recetario" }).waitFor({ timeout: 20_000 });
  return { p, errores, ctx };
}
const ver = async (loc, ms = 8000) => {
  try {
    await loc.first().waitFor({ state: "visible", timeout: ms });
    return true;
  } catch {
    return false;
  }
};
const dialogo = (p) => p.getByRole("dialog").last();
const captura = async (p, nombre, op = {}) => {
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(CAPTURAS, `${nombre}.png`), ...op });
};
const sinDesborde = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
// Por su aria-label (el nombre de la receta): sirve también mientras se cambia (el título pasa a ser un campo).
const tarjeta = (p, nombre) => dialogo(p).locator(`article[aria-label="${nombre}"]`);
const recetasEnNube = async () => (await C.almacen().get("datos/fvar/recetas", { type: "json" }).catch(() => null)) ?? null;

/** Cierra las ventanas abiertas (con «Cancelar» o «Cerrar»). */
async function cerrarTodo(p) {
  for (let i = 0; i < 5 && (await p.getByRole("dialog").count()) > 0; i++) {
    const d = dialogo(p);
    const b = d.getByRole("button", { name: /^(Cancelar|Cerrar)$/ }).first();
    if (await b.count()) await b.click().catch(() => {});
    else await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
  }
}

/** Abre «📋 Varias recetas» desde «📥 Importar», pega el texto y lo lee. */
async function pegarYLeer(p, texto) {
  await p.getByRole("button", { name: /📥 Importar/ }).first().click();
  const opcion = dialogo(p).getByRole("button", { name: /📋 Varias recetas/ });
  ok("«📥 Importar» ofrece «📋 Varias recetas»", await ver(opcion));
  await opcion.click();
  const d = dialogo(p);
  await d.getByRole("textbox", { name: "Las recetas" }).fill(texto);
  await d.getByRole("button", { name: "Leer recetas" }).click();
  return d;
}

const tablet = await abrir(pared, { width: 1280, height: 800 }, { enPared: true });
const p = tablet.p;

await caso("pegar y revisar", async () => {
  console.log("\n## Pared 1280×800: pegar 10 recetas y revisarlas");
  // La primera tanda tarda (para ver el avance).
  sim.guion("*", [{ lento: 1500 }]);
  await p.getByRole("button", { name: /📥 Importar/ }).first().click();
  await dialogo(p).getByRole("button", { name: /📋 Varias recetas/ }).click();
  const d = dialogo(p);
  ok("la ventana se llama «📋 Agregar varias recetas»", await ver(p.getByRole("dialog", { name: "📋 Agregar varias recetas" })));
  ok("Porciones parte en 4 (la familia de ejemplo tiene 4 integrantes)", /Porciones\s*−\s*4\s*\+/.test((await d.innerText()).replace(/\s+/g, " ")) || (await d.getByText("en tu familia son 4").count()) > 0, await d.innerText());
  await d.getByRole("textbox", { name: "Las recetas" }).fill(TEXTO);
  ok("cuenta las letras", await ver(d.getByText(new RegExp(`${TEXTO.length} de 20\\.000 letras`))));
  await captura(p, "pared-1-pegar");
  await d.getByRole("button", { name: "Leer recetas" }).click();
  ok("se ve el avance «✨ Completando recetas: 0 de 5 listas…»", await ver(d.getByText("✨ Completando recetas: 0 de 5 listas…"), 3000));
  ok("…y «Guardar» espera a que termine", await ver(d.getByRole("button", { name: "Espera a que la app termine…" }), 1000));
  await captura(p, "pared-2-completando");
  ok("termina de completar", await ver(d.getByRole("button", { name: /^Guardar \d+ recetas$/ }), 20_000));
  ok("10 tarjetas (la repetida quedó en una)", (await d.locator("article").count()) === 10, await d.locator("article h3").allInnerTexts());
  ok("«Lentejas» venía 2 veces", await ver(tarjeta(p, "Lentejas").getByText("Venía 2 veces: quedó una sola.")));
  ok("el saludo no se usó (y se dice)", (await ver(d.getByText("Estas líneas no son de ninguna receta (no se usaron):"))) && (await ver(d.getByText("Recetas para la semana 😊"))));
  ok("el resumen dice 10 recetas", await ver(d.getByText(/^10 recetas/)));

  // Lo escrito, tal cual. Sin nada que revisar, la tarjeta viene plegada con un resumen de una línea (ronda 3:
  // en el teléfono la revisión era larguísima); se abre al tocarlo.
  const caz = tarjeta(p, "Cazuela");
  const plegada = (t) => t.locator('button[aria-expanded="false"]');
  ok(
    "«Cazuela» viene plegada: «5 ingredientes (5 sin cantidad): Pollo, Zapallo, Papas, Choclo, Arroz»",
    (await caz.locator("li").count()) === 0 && /^5 ingredientes \(5 sin cantidad\): Pollo, Zapallo, Papas, Choclo, Arroz\s*Ver ▾$/.test((await plegada(caz).innerText()).trim()),
    await caz.innerText(),
  );
  for (const n of ["Porotos granados", "Sopa de pollo", "Queque de plátano"]) ok(`«${n}» viene plegada`, (await plegada(tarjeta(p, n)).count()) === 1);
  ok("las que tienen algo que revisar vienen abiertas (Lentejas, Charquicán)", (await plegada(tarjeta(p, "Lentejas")).count()) === 0 && (await plegada(tarjeta(p, "Charquicán")).count()) === 0);
  await plegada(caz).click();
  ok("al tocar el resumen se abre: sus 5 ingredientes, sin «sugerido»", (await caz.locator("li").count()) === 5 && (await caz.getByText("sugerido", { exact: true }).count()) === 0 && (await caz.locator('button[aria-expanded="true"]').count()) === 1);
  await caz.locator('button[aria-expanded="true"]').click();
  ok("«Ocultar ▴» la vuelve a plegar", (await caz.locator("li").count()) === 0);
  for (const n of ["Porotos granados", "Sopa de pollo", "Queque de plátano"]) await plegada(tarjeta(p, n)).click();
  const por = tarjeta(p, "Porotos granados");
  ok("«Porotos granados - 500 g …»: con sus cantidades", (await ver(por.getByText("500 g"))) && (await ver(por.getByText("¼"))));
  const sopa = tarjeta(p, "Sopa de pollo");
  ok("la línea de WhatsApp: «Sopa de pollo» con 4 ingredientes", (await sopa.locator("li").count()) === 4);
  const queque = tarjeta(p, "Queque de plátano");
  ok("el bloque «Queque de plátano»: 5 ingredientes con sus cantidades", (await queque.locator("li").count()) === 5 && (await ver(queque.getByText("1 taza"))) && (await ver(queque.getByText("100 g"))));

  // Lo que completó la app: marcado «sugerido».
  const len = tarjeta(p, "Lentejas");
  ok("«Lentejas» (sólo el nombre): la app propuso 6 ingredientes, todos «sugerido»", (await len.locator("li").count()) === 6 && (await len.getByText("sugerido", { exact: true }).count()) === 6, await len.innerText());
  ok("…para 4 porciones (≈ 300 g de lentejas: lo propuesto se redondea como en la cocina)", await ver(len.getByText("≈ 300 g")), await len.innerText());
  const pedidas = sim.generar().flatMap((x) => x.varias ?? []);
  ok("a la app sólo se le pidió lo que faltaba (5 recetas, en una tanda)", sim.generar().length === 1 && pedidas.length === 5, pedidas.map((x) => x.nombre));
  ok("…para las porciones de arriba", pedidas.every((x) => x.porciones === 4));
  ok("…la línea que no se entendió se mandó a leer", pedidas.some((x) => x.nombre === "Ensalada chilena" && x.pedido.includes("leer") && x.lineas?.length === 1));
  ok("…y nunca se le pidió «Cazuela» ni «Charquicán»", !pedidas.some((x) => /Cazuela|Charquic/.test(x.nombre)));
  // Sólo el nombre y la app no lo conoce: probablemente no es un plato (queda sin marcar, se puede marcar).
  ok("«Cosa rica de la Meche»: avisa que no parece un plato y queda sin marcar", (await ver(tarjeta(p, "Cosa rica de la Meche").getByText("No parece un plato (¿un saludo?): no se agrega. Márcala si sí es una receta."))) && (await tarjeta(p, "Cosa rica de la Meche").getByRole("checkbox").getAttribute("aria-checked")) === "false");
  ok("arriba explica «sugerido» y «≈»", await ver(d.getByText(/lo propuso la app: se guarda así si no lo quitas con ✕/)));
  ok("…sin ofrecer «Reintentar» (daría lo mismo), ni «✨ Completar» arriba", (await tarjeta(p, "Cosa rica de la Meche").getByRole("button", { name: "↻ Reintentar" }).count()) === 0 && (await d.getByRole("button", { name: /✨ Completar/ }).count()) === 0);
  const charq = tarjeta(p, "Charquicán");
  ok("«Charquicán» ya existe: «No agregar» viene elegido", (await ver(charq.getByText("Ya tienes una receta «Charquicán».") )) && (await charq.getByRole("radio", { name: "No agregar" }).getAttribute("aria-checked")) === "true");
  await captura(p, "pared-3-revisar", { fullPage: true });

  // Quitar una sugerencia, aceptar el resto.
  await len.getByRole("button", { name: "Quitar: Longaniza" }).click();
  ok("se quitó «Longaniza»", (await len.locator("li").count()) === 5);
  await len.getByRole("button", { name: "✓ Aceptar lo sugerido" }).click();
  ok("«✓ Aceptar lo sugerido» deja las demás sin la marca", (await len.getByText("sugerido", { exact: true }).count()) === 0);
  // La de la tía: se puede marcar (queda para escribir sus ingredientes a mano) y volver a desmarcar.
  await tarjeta(p, "Cosa rica de la Meche").getByRole("checkbox").click();
  ok("al marcarla queda para completarla a mano", (await tarjeta(p, "Cosa rica de la Meche").getByRole("checkbox").getAttribute("aria-checked")) === "true" && (await ver(tarjeta(p, "Cosa rica de la Meche").getByText("La app no reconoció este plato: escribe sus ingredientes a mano."))));
  await tarjeta(p, "Cosa rica de la Meche").getByRole("checkbox").click();
  ok("se puede desmarcar una receta", (await tarjeta(p, "Cosa rica de la Meche").getByRole("checkbox").getAttribute("aria-checked")) === "false");
  // Cambiar algo a mano: el nombre y una cantidad.
  await queque.getByRole("button", { name: "✏️ Cambiar" }).click();
  ok("«✏️ Cambiar» muestra el nombre en un campo", await ver(queque.getByRole("textbox", { name: "Nombre de la receta" })));
  await queque.getByRole("textbox", { name: "Nombre de la receta" }).fill("Queque de plátano de la Meche");
  const qq = tarjeta(p, "Queque de plátano de la Meche");
  const cantHarina = qq.getByLabel("Cantidad", { exact: true }).nth(3);
  await cantHarina.click();
  ok("al tocar una cantidad aparecen ¼ ⅓ ½ ⅔ ¾", (await qq.getByRole("group", { name: "Fracciones" }).locator("button").allInnerTexts()).join(" ") === "¼ ⅓ ½ ⅔ ¾");
  await cantHarina.fill("2,5,1");
  ok("una cantidad que no se entiende se avisa y no deja guardar", (await ver(qq.getByText(/⚠/))) && (await d.getByRole("button", { name: /^Guardar \d+ recetas$/ }).isDisabled()));
  await captura(p, "pared-4-cambiar");
  await cantHarina.fill("2 ½");
  await qq.getByRole("button", { name: "✓ Listo" }).click();
  ok("«2 ½ tazas» de harina", await ver(qq.getByText("2 ½ tazas")));
  // Proponer cantidades para lo escrito sin cantidad (Cazuela, Sopa, la albahaca).
  const proponer = d.getByRole("button", { name: /✨ Proponer cantidades/ });
  ok("ofrece «✨ Proponer cantidades (10 ingredientes)»", (await proponer.innerText()).includes("10 ingredientes"), await proponer.innerText());
  await proponer.click();
  const cz = tarjeta(p, "Cazuela");
  ok("las propone (Cazuela: «≈ 1» pollo)", await ver(cz.locator("li").filter({ hasText: "Pollo" }).getByText(/≈/), 15_000), await cz.innerText());
  ok("…marcadas «sugerido» (los ingredientes son los escritos)", (await cz.getByText("sugerido", { exact: true }).count()) === 5 && (await cz.locator("li").count()) === 5);
  await cz.getByRole("button", { name: "Quitar la cantidad: Arroz" }).click();
  ok("«Quitar la cantidad» deja el arroz como estaba escrito (sin cantidad)", /^—/.test((await cz.locator("li").filter({ hasText: "Arroz" }).innerText()).trim()) && (await cz.locator("li").count()) === 5, await cz.locator("li").filter({ hasText: "Arroz" }).innerText());
  await cz.getByRole("button", { name: "✓ Aceptar lo sugerido" }).click();
  ok("«✓ Aceptar lo sugerido» deja las cantidades con «≈»", (await cz.getByText("sugerido", { exact: true }).count()) === 0 && (await ver(cz.locator("li").filter({ hasText: "Pollo" }).getByText(/≈/))));
  const ultimo = sim.generar().at(-1)?.varias ?? [];
  ok("…pidiendo sólo cantidades, con los nombres tal cual", ultimo.length === 3 && ultimo.every((x) => x.pedido.join() === "cantidades" && x.sin_cantidad?.length), ultimo);
  await captura(p, "pared-5-cantidades", { fullPage: true });
});

let antes = 0;
await caso("guardar y deshacer", async () => {
  console.log("\n## Guardar y deshacer");
  antes = (await recetasEnNube())?.datos?.length ?? 0;
  const d = dialogo(p);
  const guardar = d.getByRole("button", { name: /^Guardar \d+ recetas$/ });
  ok("el botón dice «Guardar 8 recetas»", (await guardar.innerText()) === "Guardar 8 recetas", await guardar.innerText());
  await guardar.click();
  ok("aviso «Se agregaron 8 recetas» con «Deshacer»", (await ver(p.getByRole("status").filter({ hasText: "Se agregaron 8 recetas" }))) && (await ver(p.getByRole("button", { name: "Deshacer" }))));
  await captura(p, "pared-6-guardadas");
  ok("están en el recetario", (await ver(p.getByRole("button", { name: /Porotos granados/ }))) && (await ver(p.getByRole("button", { name: /Queque de plátano de la Meche/ }))));
  let nube = null;
  for (let i = 0; i < 20 && (nube?.datos?.length ?? 0) !== antes + 8; i++) {
    await p.waitForTimeout(150);
    nube = await recetasEnNube();
  }
  ok("…y en la nube (8 más)", nube?.datos?.length === antes + 8, nube?.datos?.length);
  const len = nube?.datos?.find((r) => r.nombre === "Lentejas");
  ok("las guardadas son recetas normales: sin pasos ni marcas de la revisión", len && len.pasos.length === 0 && len.ingredientes.every((i) => !("sugerido" in i)) && len.porciones === 4, len);
  const ens = nube?.datos?.find((r) => r.nombre === "Ensalada chilena");
  ok("«Ensalada chilena» guardó «Aceite» y «Sal» al gusto, como estaba escrito", ens?.ingredientes.some((i) => i.nombre === "Aceite" && i.unidad === "al gusto") && ens.ingredientes.some((i) => i.nombre === "Sal"), ens?.ingredientes);
  ok("…y la línea que se leyó con la app queda (no se pierde)", ens?.ingredientes.length === 5, ens?.ingredientes.map((i) => i.nombre));
  ok("«Charquicán» (saltado) sigue siendo una sola", nube?.datos?.filter((r) => r.nombre === "Charquicán").length === 1);
  const cazN = nube?.datos?.find((r) => r.nombre === "Cazuela");
  const ingN = (n) => cazN?.ingredientes.find((i) => i.nombre === n);
  ok("«Cazuela»: la cantidad aceptada con «≈», la quitada sin cantidad", ingN("Pollo")?.cantidad === 1 && ingN("Pollo")?.estimado === true && ingN("Arroz")?.cantidad === null && !ingN("Arroz")?.estimado, cazN?.ingredientes);
  await p.getByRole("button", { name: "Deshacer" }).click();
  ok("«Deshacer» las quita y lo dice", await ver(p.getByRole("status").filter({ hasText: "Listo: se quitaron 8 recetas." })));
  ok("…y dice que lo revisado sigue en «📋 Varias recetas»", await ver(p.getByRole("status").filter({ hasText: "Lo que revisaste sigue en «📋 Varias recetas»." })));
  ok("ya no están en el recetario", (await p.getByRole("button", { name: /Porotos granados/ }).count()) === 0);
  await p.waitForTimeout(1500);
  ok("…ni en la nube", (await recetasEnNube())?.datos?.length === antes);
});

await caso("de nuevo, y en el Menú", async () => {
  console.log("\n## Otra vez (con lo revisado de vuelta) y al Menú");
  // Después de «Deshacer», lo revisado vuelve a la ventana: no hay que pegarlo ni revisarlo de nuevo.
  await p.getByRole("button", { name: /📥 Importar/ }).first().click();
  await dialogo(p).getByRole("button", { name: /📋 Varias recetas/ }).click();
  const d = dialogo(p);
  ok("al abrir, sigue la revisión de antes", (await ver(d.getByText("Seguías con lo que habías pegado."))) && (await ver(d.getByRole("button", { name: "Guardar 8 recetas" }))));
  ok("…con lo que se cambió a mano («Queque de plátano de la Meche»)", await ver(tarjeta(p, "Queque de plátano de la Meche")));
  await d.getByRole("button", { name: "Guardar 8 recetas" }).click();
  ok("se agregaron de nuevo (8)", await ver(p.getByRole("status").filter({ hasText: "Se agregaron 8 recetas" })));
  // Detalle de una sin pasos.
  await p.getByRole("button", { name: /Porotos granados/ }).first().click();
  const det = dialogo(p);
  ok("el detalle dice «Sin preparación escrita.» y ofrece «✏️ Agregar pasos»", (await ver(det.getByText("Sin preparación escrita."))) && (await ver(det.getByRole("button", { name: "✏️ Agregar pasos" }))));
  await captura(p, "pared-7-detalle-sin-pasos");
  await det.getByRole("button", { name: "✏️ Agregar pasos" }).click();
  ok("«✏️ Agregar pasos» abre el editor, que explica que no hacen falta", await ver(dialogo(p).getByText("Sin pasos todavía: no hacen falta para el menú ni para la lista de compras.")));
  await captura(p, "pared-8-editor-sin-pasos");
  await cerrarTodo(p);

  // Menú: buscarla y ponerla.
  await p.getByRole("button", { name: /Menú$/ }).first().click();
  await p.locator('[aria-label^="Almuerzo:"]:visible').first().waitFor({ timeout: 15_000 });
  await p.locator('[aria-label^="Almuerzo:"]:visible').first().click();
  const m = dialogo(p);
  await m.waitFor();
  await m.getByPlaceholder("🔎 Buscar receta…").fill("queque");
  ok("en el Menú se encuentra «Queque de plátano» buscando «queque»", await ver(m.getByRole("button", { name: /Queque de plátano/ })));
  await m.getByPlaceholder("🔎 Buscar receta…").fill("porotos gra");
  const baldosa = m.getByRole("button", { name: /Porotos granados/ });
  ok("en el Menú se encuentra buscando «porotos gra»", await ver(baldosa));
  await captura(p, "pared-9-menu-buscar");
  await baldosa.first().click();
  // (Con todos los espacios llenos, la ventana se cierra sola al elegir.)
  await p.waitForTimeout(500);
  if ((await p.getByRole("dialog").count()) > 0) await m.getByRole("button", { name: "Listo" }).click();
  ok("quedó en el menú", await ver(p.locator('[aria-label^="Almuerzo:"][aria-label*="Porotos granados"]')));
  await p.waitForTimeout(600);
  await p.getByRole("button", { name: "Generar lista de compras" }).first().click();
  const g = dialogo(p);
  ok("«Generar lista» trae sus ingredientes («Porotos granados» con 500 g)", await ver(g.locator("button").filter({ hasText: "Porotos granados" }).filter({ hasText: "500 g" })), await g.innerText().catch(() => ""));
  const albahaca = g.locator("button").filter({ hasText: /Albahaca/ });
  ok("…y la albahaca (escrita sin cantidad) también, sin inventar cuánto ni decir «al gusto»", (await ver(albahaca)) && !/\d|al gusto/.test((await albahaca.first().innerText()).split("\n")[0]), await albahaca.first().innerText().catch(() => ""));
  await captura(p, "pared-10-generar-lista");
  ok("sin errores de JavaScript en la pared", tablet.errores.length === 0, tablet.errores);
  await cerrarTodo(p);
});

await caso("celular", async () => {
  console.log("\n## iPhone 390×844");
  const cel = await abrir(telefono, { width: 390, height: 844 }, { movil: true });
  const c = cel.p;
  ok("las recetas de la pared se ven en el teléfono", await ver(c.getByRole("button", { name: /Porotos granados/ }), 15_000));
  const d = await pegarYLeer(c, "Pantrucas\nCharquicán\nHumitas: 10 choclos, 1 cebolla, albahaca, 2 cdas de manteca\nArroz con leche");
  ok("revisa en el teléfono", await ver(d.getByRole("button", { name: /^Guardar \d+ recetas?$/ }), 20_000));
  ok("sin desborde", await sinDesborde(c));
  await captura(c, "cel-1-revisar");
  // Ronda 3: la revisión más corta en el teléfono. Lo sugerido va en una sola fila (cantidad, ingrediente, ✓ y ✕
  // juntos) y una tarjeta sin nada que revisar («Humitas», con todo escrito) viene plegada en una línea.
  const unaFila = async (ancho) => {
    const filas = await tarjeta(c, "Pantrucas").locator("li").evaluateAll((lis) =>
      lis.map((li) => {
        const b = li.querySelector("button")?.getBoundingClientRect();
        const cant = li.querySelector("span")?.getBoundingClientRect();
        const r = li.getBoundingClientRect();
        return { alto: Math.round(r.height), boton: b ? Math.round(b.top - r.top) : null, mismaFila: b && cant ? Math.abs(b.top + b.height / 2 - (cant.top + cant.height / 2)) < 14 : false };
      }),
    );
    ok(`${ancho}: lo sugerido de «Pantrucas» va en una fila (${filas.length} ingredientes)`, filas.length > 0 && filas.every((f) => f.mismaFila && f.boton !== null && f.alto <= 60), filas);
  };
  await unaFila("390");
  const hum = tarjeta(c, "Humitas");
  const resumen = hum.locator('button[aria-expanded="false"]');
  const altoResumen = (await resumen.boundingBox())?.height ?? 0;
  ok("«Humitas» viene plegada: una línea de resumen", (await hum.locator("li").count()) === 0 && altoResumen >= 44 && altoResumen < 56 && /^4 ingredientes \(1 sin cantidad\): /.test((await resumen.innerText()).trim()), { altoResumen, texto: await resumen.innerText() });
  await c.setViewportSize({ width: 320, height: 568 });
  await c.waitForTimeout(300);
  await unaFila("320");
  ok("320: sin desborde", await sinDesborde(c));
  await captura(c, "cel-1b-revisar-320");
  await c.setViewportSize({ width: 390, height: 844 });
  await c.waitForTimeout(300);
  await tarjeta(c, "Humitas").getByRole("button", { name: "✏️ Cambiar" }).click();
  await tarjeta(c, "Humitas").getByLabel("Cantidad", { exact: true }).first().click();
  ok("editar una receta en el teléfono no se desborda", await sinDesborde(c));
  await captura(c, "cel-2-cambiar");
  const alturas = await d.locator("button:visible").evaluateAll((xs) => xs.map((x) => Math.round(x.getBoundingClientRect().height)).filter((h) => h > 0));
  ok("botones de al menos 44 px", alturas.every((h) => h >= 44), alturas);
  const letras = await d.locator("input:visible, textarea:visible, select:visible").evaluateAll((xs) => xs.map((x) => parseFloat(getComputedStyle(x).fontSize)));
  ok("campos con letra de 16 px o más", letras.every((f) => f >= 16), letras);
  ok("sin errores de JavaScript en el teléfono", cel.errores.length === 0, cel.errores);
  await cel.ctx.close();
});

await caso("sin la app", async () => {
  console.log("\n## Si Gemini falla");
  await cerrarTodo(p);
  await p.getByRole("button", { name: /Recetas$/ }).first().click();
  sim.guion("*", ["clave", "clave", "clave", "clave", "clave", "clave"]);
  const d = await pegarYLeer(p, "Empanadas de pino\nPure de papas\nMote con huesillo");
  ok("lo dice claro y deja las recetas para completar a mano", await ver(d.getByText("La clave de Gemini no sirve (hay que cambiarla en Netlify). Escribe los ingredientes a mano.").first(), 15_000));
  ok("…con «↻ Reintentar»", await ver(d.getByRole("button", { name: "↻ Reintentar" })));
  ok("…y se pueden guardar igual", (await d.getByRole("button", { name: "Guardar 3 recetas" }).isEnabled()));
  ok("el registro del servidor no tiene la clave", !registro.join("\n").includes(CLAVE));
  await captura(p, "pared-11-sin-gemini");
  sim.reiniciar();
  await d.getByRole("button", { name: "↻ Reintentar" }).first().click();
  ok("«↻ Reintentar» la completa cuando la app vuelve", await ver(d.locator("article").first().getByText("sugerido", { exact: true }), 15_000));
  await d.getByRole("button", { name: "Cerrar" }).first().click();
  await p.waitForTimeout(300);
  // Al abrir de nuevo, sigue donde iba.
  await p.getByRole("button", { name: /📥 Importar/ }).first().click();
  await dialogo(p).getByRole("button", { name: /📋 Varias recetas/ }).click();
  ok("al volver a abrir sigue donde iba (borrador en el equipo)", (await ver(dialogo(p).getByText("Seguías con lo que habías pegado."))) && (await dialogo(p).locator("article").count()) === 3);
  await dialogo(p).getByRole("button", { name: "Empezar de nuevo" }).click();
  ok("«Empezar de nuevo» limpia", (await dialogo(p).getByRole("textbox", { name: "Las recetas" }).inputValue()) === "");
  ok("sin errores de JavaScript", tablet.errores.length === 0, tablet.errores);
});

ok("el simulador de Gemini no anotó faltas", sim.faltas.length === 0, sim.faltas);
await navegador.close();
await sim.cerrar();
await new Promise((listo) => servidor.close(listo));
rmSync(OUT, { recursive: true, force: true });
console.log(`\n— ${buenas} OK, ${malas} MAL · capturas en ${CAPTURAS}`);
process.exit(malas ? 1 : 0);
