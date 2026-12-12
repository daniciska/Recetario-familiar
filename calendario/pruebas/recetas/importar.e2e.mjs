// «📥 Importar receta» de punta a punta en un Chromium de verdad (manual: no es *.test, correr.sh no la corre).
//
// Un servidor en este mismo proceso sirve la app ya compilada (out/) y /api/* con las funciones reales de
// netlify/functions (Blobs en memoria, por los ganchos de pruebas/registrar.mjs) y el simulador de Gemini.
// Lo único que no es de verdad: la página del «enlace» (el lector real no acepta direcciones locales, así
// que se inyecta uno que entrega una página de prueba) y Gemini. Nunca usa una clave real ni sale a internet.
//
// Desde calendario/, con out/ recién compilado:
//   npm run build && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs \
//     pruebas/recetas/importar.e2e.mjs [--puerto 8911] [--capturas <carpeta>]
// Necesita Playwright (global) y ffmpeg (para fabricar la foto). Imprime OK/MAL y sale con 1 si hubo algún MAL.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "../../servidor/comun.ts";
import { manejarApi, manejarProceso } from "../../servidor/dictados.ts";
import { textoDePagina } from "../../servidor/importar.ts";
import { simuladorGemini } from "./mock-gemini.mts";

const arg = (n, def) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : def;
};
const PUERTO = Number(arg("--puerto", "8911"));
const CAPTURAS = arg("--capturas", mkdtempSync(join(tmpdir(), "importar-capturas-")));
mkdirSync(CAPTURAS, { recursive: true });
const RAIZ = new URL("../../", import.meta.url).pathname; // calendario/
if (!existsSync(join(RAIZ, "out", "index.html"))) {
  console.log("Falta out/: corre `npm run build` primero.");
  process.exit(1);
}
// Se sirve una copia (el build de otra prueba puede reescribir out/ mientras ésta corre).
const OUT = mkdtempSync(join(tmpdir(), "importar-out-"));
cpSync(join(RAIZ, "out"), OUT, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const CLAVE = `${"AI" + "za"}SyPRUEBA-importar-e2e-no-es-real_0123`;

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

// ---------- Lo que «responde Gemini» y la página del enlace ----------
const TEXTO = `Queque de plátano de la tía Meche

Ingredientes:
3 plátanos maduros
2 huevos
1 taza de azúcar
2 tazas de harina con polvos
100 g de mantequilla derretida

Preparación:
Moler los plátanos, mezclar con los huevos, el azúcar y la mantequilla. Agregar la harina.
Hornear a 180 grados por 45 minutos.`;
const receta = (nombre, transcripcion) => ({
  transcripcion,
  es_receta: true,
  motivo: null,
  nombre,
  emoji: "🍰",
  porciones: 8,
  porciones_estimadas: true,
  tiempo_min: 60,
  tiempo_estimado: false,
  ingredientes: [
    { nombre: "Plátano", como_lo_dijo: "3", cantidad: 3, unidad: "unidad", estimado: false, categoria: "Verduras y frutas", nota: "maduros" },
    { nombre: "Huevo", como_lo_dijo: "2", cantidad: 2, unidad: "unidad", estimado: false, categoria: "Lácteos y huevos", nota: null },
    { nombre: "Azúcar", como_lo_dijo: "1 taza", cantidad: 1, unidad: "taza", estimado: false, categoria: "Despensa", nota: null },
    { nombre: "Harina con polvos", como_lo_dijo: "2 tazas", cantidad: 2, unidad: "taza", estimado: false, categoria: "Despensa", nota: null },
    { nombre: "Mantequilla", como_lo_dijo: "100 g", cantidad: 100, unidad: "g", estimado: false, categoria: "Lácteos y huevos", nota: "derretida" },
  ],
  pasos: ["Muele los plátanos y mézclalos con los huevos, el azúcar y la mantequilla.", "Agrega la harina.", "Hornea a 180 °C por 45 minutos."],
  secretos: [],
  nota: "De la tía Meche.",
  dudas: ["¿Para cuántas personas alcanza?"],
});
const PAGINA = `<html><head><title>Queque de la abuela | Cocina de prueba</title>
<script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", name: "Queque de la abuela", recipeYield: "8", totalTime: "PT1H", recipeIngredient: ["3 plátanos maduros", "2 huevos", "1 taza de azúcar", "2 tazas de harina con polvos", "100 g de mantequilla"], recipeInstructions: [{ "@type": "HowToStep", text: "Moler los plátanos y mezclar." }, { "@type": "HowToStep", text: "Hornear a 180 grados por 45 minutos." }] })}</script>
</head><body><nav>Menú</nav><p>Historia larga</p></body></html>`;
const ENLACE = "https://www.cocinadeprueba.cl/recetas/queque";

// ---------- Servidor ----------
const sim = await simuladorGemini({ clave: CLAVE });
const env = { GEMINI_API_KEY: CLAVE, GEMINI_API_URL: sim.url, URL: `http://127.0.0.1:${PUERTO}` };
const corridas = [];
const leidas = [];
const deps = {
  reloj: { ahora: () => Date.now(), dormir: (ms) => new Promise((r) => setTimeout(r, Math.min(ms, 50))) },
  env,
  log: () => {},
  traerPagina: async (enlace) => {
    leidas.push(enlace);
    return enlace === ENLACE ? { ok: true, url: enlace, texto: textoDePagina(PAGINA) } : { ok: false, mensaje: "No se pudo leer esa página (no respondió o no deja que la lean). Sácale una captura a la receta y súbela como foto, o copia el texto y pégalo." };
  },
  disparar: async (base, auth, id) => {
    corridas.push(proceso(new Request(`${base}/api/dictados-proceso`, { method: "POST", headers: { authorization: auth, "content-type": "application/json" }, body: JSON.stringify({ id }) })));
    return true;
  },
};
const apiDictados = manejarApi(deps);
const proceso = manejarProceso(deps);

// Las demás funciones, tal como las llama Netlify: por la ruta de su `config.path`, con `context.params`.
const rutas = [];
for (const nombre of ["api-datos", "api-cambios", "api-salud", "api-equipos", "api-fotos", "api-calendario"]) {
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
const servidor = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${PUERTO}`);
    if (url.pathname.startsWith("/api/")) {
      const trozos = [];
      for await (const t of req) trozos.push(t);
      const cuerpo = Buffer.concat(trozos);
      const pedido = new Request(url, { method: req.method, headers: req.headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : cuerpo });
      const ruta = url.pathname.startsWith("/api/dictados") ? { fn: (r) => apiDictados(r), params: {} } : buscar(url.pathname);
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
await C.almacen().setJSON("acceso/fimp", { familia: { id: "fimp", nombre: "Familia de prueba" }, equipos: {}, versiones: {} });
const equipo = await C.nuevoEquipo("fimp", "Tablet de la pared");
const telefono = await C.nuevoEquipo("fimp", "iPhone");

// La foto: un «cuaderno» de 3000×2000 (para ver que el equipo la reduce antes de subirla).
const dir = mkdtempSync(join(tmpdir(), "importar-e2e-"));
const FOTO = join(dir, "cuaderno.png");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=3000x2000:rate=1", "-frames:v", "1", FOTO]);

// ---------- Navegador ----------
const navegador = await chromium.launch();
async function abrir(sesion, vista, movil) {
  const ctx = await navegador.newContext({ viewport: vista, deviceScaleFactor: 1, hasTouch: movil, isMobile: movil, locale: "es-CL", timezoneId: "America/Santiago" });
  await ctx.addInitScript((s) => localStorage.setItem("calendario-familiar:nube", JSON.stringify(s)), { token: sesion.token, equipoId: sesion.equipoId, familia: { id: "fimp", nombre: "Familia de prueba" }, pendienteSubir: true });
  const p = await ctx.newPage();
  const errores = [];
  p.on("pageerror", (e) => errores.push(String(e)));
  await p.goto(`http://127.0.0.1:${PUERTO}/`);
  await p.getByRole("button", { name: /Recetas/ }).first().click();
  await p.getByRole("heading", { name: "Recetario" }).waitFor();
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
// Medio segundo antes: las ventanas aparecen con una animación y la captura saldría a medio dibujar.
const captura = async (p, nombre) => {
  await p.waitForTimeout(500);
  await p.screenshot({ path: join(CAPTURAS, `${nombre}.png`) });
};

const tablet = await abrir(equipo, { width: 1366, height: 1024 }, false);
const p = tablet.p;

await caso("texto", async () => {
  console.log("\n## Tablet: importar un texto pegado");
  ok("el botón «📥 Importar receta» está junto a Dictar", await ver(p.getByRole("button", { name: "📥 Importar receta" })));
  await p.getByRole("button", { name: "📥 Importar receta" }).click();
  const d = dialogo(p);
  ok("la ventana ofrece foto, enlace y texto", (await ver(d.getByText("📷 Una foto o captura"))) && (await ver(d.getByText("🔗 Un enlace"))) && (await ver(d.getByText("📋 Un texto"))));
  ok("…y avisa de la privacidad del plan gratis", await ver(d.getByText(/Google puede guardar lo que se le manda/)));
  await captura(p, "tablet-1-importar");
  await d.getByRole("button", { name: /📋 Un texto/ }).click();
  await d.getByRole("textbox").fill("hola");
  await d.getByRole("button", { name: "Importar", exact: true }).click();
  ok("un texto muy corto se avisa sin subir nada", (await ver(d.getByText("El texto es muy corto para ser una receta."))) && sim.generar().length === 0);
  sim.guion("*", [{ respuesta: receta("Queque de plátano", "") }]);
  await d.getByRole("textbox").fill(TEXTO);
  await captura(p, "tablet-2-texto");
  await d.getByRole("button", { name: "Importar", exact: true }).click();
  ok("al subir se abre la lista «Dictadas e importadas»", await ver(p.getByRole("dialog", { name: "🎙️ Dictadas e importadas" })));
  const fila = dialogo(p).locator("li").filter({ hasText: "Queque de plátano" });
  ok("la fila queda «✅ Lista para revisar» con el nombre de la receta", (await ver(fila, 15_000)) && (await ver(fila.getByText("✅ Lista para revisar"))));
  ok("una importada de un texto no ofrece ▶️ (no hay audio)", (await fila.getByRole("button", { name: /Escuchar|▶️/ }).count()) === 0);
  await captura(p, "tablet-3-lista");
  await fila.getByRole("button", { name: "Revisar", exact: true }).click();
  const rev = p.getByRole("dialog", { name: "Revisar receta importada" });
  ok("la revisión se llama «Revisar receta importada»", await ver(rev));
  ok("…dice que Gemini leyó el texto (no «la escuchó»)", (await ver(rev.getByText(/Gemini leyó el texto y lo pasó en limpio/))) && (await rev.getByText(/la escuchó/).count()) === 0);
  // «Decía:» es una etiqueta con un campo que se puede corregir (VistaRecetas.tsx): se mira el valor del campo.
  const decia = rev.locator("label", { hasText: "Decía:" }).locator("input");
  ok(
    "…y «Decía: «1 taza»» en el ingrediente",
    (await ver(decia.first())) && (await decia.evaluateAll((xs) => xs.map((x) => x.value))).includes("1 taza"),
    await decia.evaluateAll((xs) => xs.map((x) => x.value)).catch(() => []),
  );
  await rev.getByText("📄 Ver el texto original").click();
  ok("«Ver el texto original» muestra lo que se pegó", await ver(rev.getByText(/Queque de plátano de la tía Meche/)));
  await captura(p, "tablet-4-revisar");
  await rev.getByRole("button", { name: "Guardar receta" }).click();
  const tarjeta = p.getByRole("button", { name: /Queque de plátano/ });
  ok("guardada: aparece en el recetario con la marca 📥", (await ver(tarjeta)) && /📥/.test(await tarjeta.first().innerText()), await tarjeta.first().innerText().catch(() => ""));
  await tarjeta.first().click();
  const det = dialogo(p);
  ok("el detalle dice «📥 Importada el …» y deja ver el texto original", (await ver(det.getByText(/📥 Importada el \d+ de/))) && (await ver(det.getByText("📄 Ver el texto original"))));
  ok("…y «decía «1 taza»»", await ver(det.getByText("decía «1 taza»")));
  await captura(p, "tablet-5-detalle");
  await det.getByRole("button", { name: "Cerrar" }).click();
});

await caso("foto", async () => {
  console.log("\n## Tablet: importar una foto");
  sim.guion("*", [{ respuesta: receta("Queque del cuaderno", "Queque de plátano\n3 plátanos maduros\n2 huevos\n1 taza de azúcar\n2 tazas de harina con polvos\n100 g de mantequilla derretida") }]);
  const antes = sim.generar().length;
  await p.getByRole("button", { name: "📥 Importar receta" }).click();
  await dialogo(p).getByLabel("🖼 Elegir de las fotos").setInputFiles(FOTO);
  const fila = p.getByRole("dialog", { name: "🎙️ Dictadas e importadas" }).locator("li").filter({ hasText: "Queque del cuaderno" });
  ok("la foto sube y queda lista para revisar", await ver(fila.getByText("✅ Lista para revisar"), 20_000));
  const pedido = sim.generar()[antes];
  ok("a Gemini le llegó un JPEG (la captura PNG se convirtió en el equipo)", pedido?.importar === "foto" && pedido.mime === "image/jpeg", pedido);
  ok("…reducido: la foto de 3000×2000 pesa menos de 4 MB", (pedido?.bytesAudio ?? 9e9) < 3_900_000 && (pedido?.bytesAudio ?? 0) > 5_000, pedido?.bytesAudio);
  await fila.getByRole("button", { name: "📷 Ver la foto" }).click();
  const img = fila.locator("img");
  ok("«📷» muestra la foto original en la fila", (await ver(img)) && (await img.evaluate((i) => i.naturalWidth)) === 2000, await img.evaluate((i) => i.naturalWidth).catch(() => 0));
  await captura(p, "tablet-6-foto-lista");
  await fila.getByRole("button", { name: "Revisar", exact: true }).click();
  const rev = p.getByRole("dialog", { name: "Revisar receta importada" });
  ok("la revisión de una foto ofrece «📷 Ver la foto» y «📝 Ver lo que se leyó»", (await ver(rev.getByRole("button", { name: "📷 Ver la foto" }))) && (await ver(rev.getByText("📝 Ver lo que se leyó"))));
  await rev.getByRole("button", { name: "Guardar receta" }).click();
  ok("guardada", await ver(p.getByRole("button", { name: /Queque del cuaderno/ })));
});

await caso("enlace", async () => {
  console.log("\n## Tablet: importar un enlace");
  await p.getByRole("button", { name: "📥 Importar receta" }).click();
  let d = dialogo(p);
  await d.getByRole("button", { name: /🔗 Un enlace/ }).click();
  await d.getByRole("textbox").fill("https://www.youtube.com/watch?v=abc");
  await d.getByRole("button", { name: "Importar", exact: true }).click();
  ok("YouTube: explica que no se puede y qué hacer, sin cerrar la ventana", await ver(d.getByRole("alert").filter({ hasText: /De YouTube, Instagram, TikTok, Facebook y otras redes todavía no se puede leer el enlace/ })));
  await captura(p, "tablet-7-enlace-youtube");
  await d.getByRole("textbox").fill("https://www.cocinadeprueba.cl/caida");
  await d.getByRole("button", { name: "Importar", exact: true }).click();
  ok("una página que no se puede leer: lo dice y ofrece la foto o el texto", await ver(d.getByRole("alert").filter({ hasText: /No se pudo leer esa página/ })));
  sim.guion("*", [{ respuesta: receta("Queque de la abuela", "") }]);
  const antes = sim.generar().length;
  await d.getByRole("textbox").fill("www.cocinadeprueba.cl/recetas/queque");
  await d.getByRole("button", { name: "Importar", exact: true }).click();
  const fila = p.getByRole("dialog", { name: "🎙️ Dictadas e importadas" }).locator("li").filter({ hasText: "Queque de la abuela" });
  ok("la página buena queda lista para revisar", await ver(fila.getByText("✅ Lista para revisar"), 20_000));
  const pedido = sim.generar()[antes];
  ok("a Gemini le llegó el texto de la receta de la página (sin el menú ni la historia)", pedido?.importar === "texto" && /Receta: Queque de la abuela/.test(pedido.texto ?? "") && !/Menú|Historia/.test(pedido.texto ?? ""), pedido?.texto);
  ok("la fila enlaza a la página original", (await fila.getByRole("link", { name: "🔗 Ver en cocinadeprueba.cl ↗" }).getAttribute("href")) === ENLACE);
  await fila.getByRole("button", { name: "Revisar", exact: true }).click();
  const rev = p.getByRole("dialog", { name: "Revisar receta importada" });
  await rev.getByRole("button", { name: "Guardar receta" }).click();
  await p.getByRole("button", { name: /Queque de la abuela/ }).first().click();
  d = dialogo(p);
  const enlace = d.getByRole("link", { name: "🔗 Ver en cocinadeprueba.cl ↗" });
  ok("el detalle de la receta guarda el enlace (se abre en otra pestaña, sin referente)", (await enlace.getAttribute("href")) === ENLACE && (await enlace.getAttribute("target")) === "_blank" && /noopener/.test((await enlace.getAttribute("rel")) ?? ""));
  await captura(p, "tablet-8-detalle-enlace");
  await d.getByRole("button", { name: "Cerrar" }).click();
  ok("la lista de pendientes quedó vacía (las tres se guardaron)", (await p.getByText(/para revisar →/).count()) === 0);
  ok("sin errores de JavaScript en el tablet", tablet.errores.length === 0, tablet.errores);
});

await caso("celular", async () => {
  console.log("\n## iPhone 390×844: el mismo recorrido cabe en la pantalla");
  const cel = await abrir(telefono, { width: 390, height: 844 }, true);
  const c = cel.p;
  ok("las recetas importadas en el tablet se ven en el teléfono", await ver(c.getByRole("button", { name: /Queque de plátano/ }), 15_000));
  const sinDesborde = () => c.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  ok("la barra de Recetas no se desborda con el botón nuevo", await sinDesborde());
  await captura(c, "cel-1-recetas");
  await c.getByRole("button", { name: "📥 Importar receta" }).click();
  ok("la ventana de importar abre y no se desborda", (await ver(dialogo(c).getByText("📷 Una foto o captura"))) && (await sinDesborde()));
  ok("ofrece la cámara y las fotos", (await ver(dialogo(c).getByText("📸 Sacar una foto"))) && (await ver(dialogo(c).getByText("🖼 Elegir de las fotos"))));
  await captura(c, "cel-2-importar");
  await dialogo(c).getByRole("button", { name: /📋 Un texto/ }).click();
  await dialogo(c).getByRole("textbox").fill(TEXTO);
  await captura(c, "cel-3-texto");
  sim.guion("*", [{ respuesta: receta("Queque desde el teléfono", "") }]);
  await dialogo(c).getByRole("button", { name: "Importar", exact: true }).click();
  const fila = c.getByRole("dialog", { name: "🎙️ Dictadas e importadas" }).locator("li").filter({ hasText: "Queque desde el teléfono" });
  ok("importa desde el teléfono", await ver(fila.getByText("✅ Lista para revisar"), 20_000));
  await captura(c, "cel-4-lista");
  await fila.getByRole("button", { name: "Revisar", exact: true }).click();
  ok("la revisión abre en el teléfono sin desbordarse", (await ver(c.getByRole("dialog", { name: "Revisar receta importada" }))) && (await sinDesborde()));
  await captura(c, "cel-5-revisar");
  ok("sin errores de JavaScript en el teléfono", cel.errores.length === 0, cel.errores);
  await cel.ctx.close();
});

await caso("dictada", async () => {
  console.log("\n## Tablet: una receta dictada (audio) se sigue viendo como antes");
  const AUDIO = join(dir, "PTT-20261114-WA0007.opus");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=330:duration=12", "-ac", "1", "-c:a", "libopus", "-b:a", "16k", "-f", "ogg", AUDIO]);
  await p.getByRole("button", { name: "🎙️ Dictar receta" }).click();
  await dialogo(p).getByLabel("📎 Subir un audio").setInputFiles(AUDIO);
  ok("el audio se sube y queda «✅ ¡Lista!»", await ver(dialogo(p).getByText("✅ ¡Lista!"), 30_000));
  await dialogo(p).getByRole("button", { name: "Revisar receta" }).click();
  const rev = p.getByRole("dialog", { name: "Revisar receta dictada" });
  ok("la revisión sigue llamándose «Revisar receta dictada»", await ver(rev));
  ok("…con «▶️ Escuchar el audio» y «📝 Ver lo que se dijo»", (await ver(rev.getByRole("button", { name: "▶️ Escuchar el audio" }))) && (await ver(rev.getByText("📝 Ver lo que se dijo"))));
  // «Dijo:» es una etiqueta con un campo que se puede corregir: se mira que haya alguno con algo escrito.
  const dijo = rev.locator("label", { hasText: "Dijo:" }).locator("input");
  ok(
    "…y «Dijo: «…»» en los ingredientes (no «Decía»)",
    (await ver(dijo.first())) && (await dijo.evaluateAll((xs) => xs.some((x) => x.value.trim()))) && (await rev.locator("label", { hasText: "Decía:" }).count()) === 0,
    await dijo.evaluateAll((xs) => xs.map((x) => x.value)).catch(() => []),
  );
  await rev.getByRole("button", { name: "▶️ Escuchar el audio" }).click();
  ok("el audio se toca en un reproductor (no como imagen)", (await ver(rev.locator("audio"))) && (await rev.locator("img[alt='▶️ Escuchar el audio']").count()) === 0);
  await rev.getByRole("button", { name: "Guardar receta" }).click();
  const tarjeta = p.getByRole("button", { name: /Pastel de choclo.*🎙️/s });
  ok("guardada con la marca 🎙️ (no 📥)", await ver(tarjeta));
  await tarjeta.first().click();
  const det = dialogo(p);
  ok("el detalle dice «🎙️ Dictada el …» y ofrece escucharla", (await ver(det.getByText(/🎙️ Dictada el \d+ de/))) && (await ver(det.getByRole("button", { name: "▶️ Escuchar cómo la dictaron" }))) && (await ver(det.getByText("📝 Ver lo que se dijo"))));
  await captura(p, "tablet-9-dictada-detalle");
  await det.getByRole("button", { name: "Cerrar" }).click();
  ok("sin errores de JavaScript", tablet.errores.length === 0, tablet.errores);
});

ok("el simulador de Gemini no anotó faltas", sim.faltas.length === 0, sim.faltas);
await Promise.allSettled(corridas);
await navegador.close();
await sim.cerrar();
await new Promise((listo) => servidor.close(listo));
console.log(`\n— ${buenas} OK, ${malas} MAL · capturas en ${CAPTURAS}`);
process.exit(malas ? 1 : 0);
