// 🥛 Alimentos de la casa, lo que agregan las pantallas (parte 2): el nombre de un alimento nuevo escrito en un
// buscador («kiwi» → «Kiwi»), la frase del aviso de lo escrito a mano («Yogur · 3, Manzana · 2…») y que lo marcado
// «No es un alimento» (ajustes.textosIgnorados) no lo borre un equipo con la versión publicada (esquema 3) al
// guardar los ajustes: servidor/conservar.ts y api-datos.mts de verdad, con Blobs en memoria.
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/alimentos/pantallas.test.ts
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "@/servidor/comun";
import { CAMPOS_AJUSTES_NUEVOS, conservarAjustesNuevos, reponerSegunEsquema, tablaReponer } from "@/servidor/conservar";
import { conservarAlimentosPlan, conservarItemsPlan } from "@/lib/comidas";
import { esAguaDeLaCasa } from "@/lib/compras";
import { normalizarGuardado } from "@/lib/datos/normalizar";
import { RepositorioNube } from "@/lib/datos/repositorioNube";
import type { Ajustes } from "@/lib/datos/tipos";
import { estadoEjemplo } from "@/lib/ejemplo";
import { dejarDeIgnorar, ignorarTexto, nombreDesdeBusqueda, nuevoAlimento, resumenTextos } from "@/lib/alimentos";
import { caso, fin, igual, igualJSON, json, ok, seccion } from "../comidas/comun";

seccion("1. El nombre de un alimento nuevo escrito en un buscador");
await caso("nombreDesdeBusqueda", () => {
  igual("«kiwi» → «Kiwi»", nombreDesdeBusqueda("kiwi"), "Kiwi");
  igual("espacios de más: «  pan   amasado » → «Pan amasado»", nombreDesdeBusqueda("  pan   amasado "), "Pan amasado");
  igual("con tilde y eñe: «ñoquis» → «Ñoquis», «óvalos» → «Óvalos»", [nombreDesdeBusqueda("ñoquis"), nombreDesdeBusqueda("óvalos")], ["Ñoquis", "Óvalos"]);
  igual("lo que ya viene con mayúscula queda igual («Té», «KIWI»)", [nombreDesdeBusqueda("Té"), nombreDesdeBusqueda("KIWI")], ["Té", "KIWI"]);
  igual("«iPad» (segunda letra en mayúscula) queda igual", nombreDesdeBusqueda("iPad"), "iPad");
  igual("empieza con número o emoji: igual («2 manzanas», «🥝 kiwi»)", [nombreDesdeBusqueda("2 manzanas"), nombreDesdeBusqueda("🥝 kiwi")], ["2 manzanas", "🥝 kiwi"]);
  igual("caracteres invisibles: «k​iwi» → «Kiwi»", nombreDesdeBusqueda("k​iwi"), "Kiwi");
  igual("sin letras ni números: vacío («😀», «   », «...»)", [nombreDesdeBusqueda("😀"), nombreDesdeBusqueda("   "), nombreDesdeBusqueda("...")], ["", "", ""]);
  igual("una sola letra: «a» → «A»", nombreDesdeBusqueda("a"), "A");
  ok("hasta 60 letras (como cualquier nombre)", [...nombreDesdeBusqueda("x".repeat(200))].length === 60);
  const a = nuevoAlimento(nombreDesdeBusqueda("kiwi"));
  ok("el alimento nuevo queda «Kiwi» con su emoji y en frutas", a?.nombre === "Kiwi" && a.emoji === "🥝" && a.categoria === "Verduras y frutas", a);
  ok("«agua» → «Agua», que no se compra", nuevoAlimento(nombreDesdeBusqueda("agua"))?.noComprar === true);
});

seccion("2. La frase del aviso de lo escrito a mano");
await caso("resumenTextos", () => {
  igual("ninguno: vacío", resumenTextos([]), "");
  igual("uno: con punto", resumenTextos([{ texto: "Yogur", n: 3 }]), "Yogur · 3.");
  igual("tres: todos, con punto", resumenTextos([{ texto: "Yogur", n: 3 }, { texto: "Manzana", n: 2 }, { texto: "Pan", n: 1 }]), "Yogur · 3, Manzana · 2, Pan · 1.");
  igual("cuatro o más: los tres primeros y «…»", resumenTextos([{ texto: "Yogur", n: 3 }, { texto: "Manzana", n: 2 }, { texto: "Pan", n: 1 }, { texto: "Kiwi", n: 1 }]), "Yogur · 3, Manzana · 2, Pan · 1…");
  igual("con otro tope (n = 2)", resumenTextos([{ texto: "Yogur", n: 3 }, { texto: "Manzana", n: 2 }, { texto: "Pan", n: 1 }], 2), "Yogur · 3, Manzana · 2…");
});

seccion("3. Reponer «No es un alimento» en los ajustes que guarda un equipo viejo");
const TABLA = tablaReponer({ conservarItemsPlan, conservarAlimentosPlan, esNoSeCompra: esAguaDeLaCasa });
await caso("conservarAjustesNuevos", () => {
  igual("los campos nuevos de los ajustes", [...CAMPOS_AJUSTES_NUEVOS], ["textosIgnorados"]);
  const previo = { nombreFamilia: "Rojas", tema: "auto", textosIgnorados: ["Fruta picada", "Jalea"] };
  const llega = { nombreFamilia: "Rojas Soto", tema: "noche" };
  const r = conservarAjustesNuevos(previo, llega) as Record<string, unknown>;
  igualJSON("falta y estaba: se repone (y se respeta el cambio del equipo viejo)", r, { nombreFamilia: "Rojas Soto", tema: "noche", textosIgnorados: ["Fruta picada", "Jalea"] });
  ok("no cambia lo que llega ni lo guardado", !("textosIgnorados" in llega) && previo.textosIgnorados.length === 2);
  ok("si viene, se respeta (aunque sea otra lista)", (conservarAjustesNuevos(previo, { ...llega, textosIgnorados: ["Jalea"] }) as Ajustes).textosIgnorados?.join() === "Jalea");
  ok("si no estaba, nada", conservarAjustesNuevos({ nombreFamilia: "Rojas" }, llega) === llega);
  ok("datos raros: pasan tal cual", conservarAjustesNuevos(null, llega) === llega && conservarAjustesNuevos(previo, null) === null && conservarAjustesNuevos(previo, [1]) instanceof Array);
  ok("la tabla: sólo a esquemas menores que 4", reponerSegunEsquema(TABLA, "ajustes", 4, previo, llega) === llega && (reponerSegunEsquema(TABLA, "ajustes", 3, previo, llega) as Ajustes).textosIgnorados?.length === 2 && (reponerSegunEsquema(TABLA, "ajustes", 0, previo, llega) as Ajustes).textosIgnorados?.length === 2);
});

seccion("4. La nube de verdad: el equipo publicado (esquema 3) cambia los ajustes");
/** Copia de `ajustes()` de lib/datos/normalizar.ts tal como está publicada (13 dic 2026): arma los ajustes campo por campo. */
function ajustesPublicado(x: Record<string, unknown>, base: Ajustes): Ajustes {
  return {
    nombreFamilia: typeof x.nombreFamilia === "string" ? x.nombreFamilia : base.nombreFamilia,
    ciudad: typeof x.ciudad === "string" ? x.ciudad : base.ciudad,
    latitud: typeof x.latitud === "number" ? x.latitud : base.latitud,
    longitud: typeof x.longitud === "number" ? x.longitud : base.longitud,
    tema: x.tema === "auto" || x.tema === "claro" || x.tema === "noche" ? x.tema : base.tema,
    nocheDesde: typeof x.nocheDesde === "string" ? x.nocheDesde : base.nocheDesde,
    nocheHasta: typeof x.nocheHasta === "string" ? x.nocheHasta : base.nocheHasta,
    pin: typeof x.pin === "string" && /^fnv1a:[0-9a-f]{8}$/.test(x.pin) ? x.pin : undefined,
  };
}
// La copia del equipo (RepositorioNube la guarda en localStorage): en memoria.
const memoria = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => void memoria.set(k, String(v)),
    removeItem: (k: string) => void memoria.delete(k),
    get length() {
      return memoria.size;
    },
    key: (i: number) => [...memoria.keys()][i] ?? null,
  },
});
const handler = (await import("@/netlify/functions/api-datos.mts")).default as unknown as (req: Request, ctx: unknown) => Promise<Response>;
const enviados: { ruta: string; cuerpo: Record<string, unknown> | null; status: number }[] = [];
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(entrada), "http://sitio.test");
  const req = new Request(url, init);
  const clave = /^\/api\/datos\/([^/]+)$/.exec(url.pathname)?.[1];
  const r = await handler(req, { params: clave ? { clave } : {} });
  enviados.push({ ruta: url.pathname, cuerpo: init?.body ? JSON.parse(String(init.body)) : null, status: r.status });
  return r;
}) as typeof fetch;

await caso("nube", async () => {
  reiniciarBlobs();
  const FAM = "fpantallas";
  await C.almacen().setJSON(`acceso/${FAM}`, { familia: { id: FAM, nombre: "Familia de prueba" }, equipos: {}, versiones: {} });
  const sesion = async (n: string) => {
    const { token, equipoId } = await C.nuevoEquipo(FAM, n);
    return { token, equipoId, familia: { id: FAM, nombre: "Familia de prueba" } };
  };
  const ej = estadoEjemplo();
  const nuevo = new RepositorioNube(await sesion("Celular al día"));
  const s = await sesion("Pared publicada");
  await nuevo.reemplazarTodo(json(ej));
  const leer = async () => (await C.leerColeccion(FAM, "ajustes"))!;
  // El equipo al día marca «No es un alimento» (esquema 4).
  await nuevo.cargar();
  const marcados = ignorarTexto(ignorarTexto(ej.ajustes, "Fruta picada"), "Jalea");
  await nuevo.guardar("ajustes", marcados);
  ok("4.1 el equipo al día guarda con esquema 4", enviados.at(-1)?.cuerpo?.esquema === 4 && enviados.at(-1)?.status === 200, enviados.at(-1));
  igual("4.2 en la nube quedan los dos marcados", (await leer()).datos.textosIgnorados, ["Fruta picada", "Jalea"]);

  // El equipo publicado lee los ajustes (los ve sin textosIgnorados), cambia el tema y manda los ajustes enteros.
  const putPublicado = async (cambio: (a: Ajustes) => Ajustes, versionBase?: number) => {
    const col = await leer();
    const lectura = ajustesPublicado(col.datos, ej.ajustes);
    ok("   (el equipo publicado no ve lo marcado)", !("textosIgnorados" in lectura));
    const r = await fetch(`/api/datos/ajustes`, {
      method: "PUT",
      headers: { authorization: `Bearer ${s.token}`, "content-type": "application/json" },
      body: JSON.stringify({ datos: cambio(lectura), versionBase: versionBase ?? col.version, esquema: 3 }),
    });
    return r.status;
  };
  ok("4.3 el equipo publicado guarda (cambia el tema a «noche»)", (await putPublicado((a) => ({ ...a, tema: "noche" }))) === 200);
  const tras = (await leer()).datos;
  ok("4.4 …el tema cambió y lo marcado sigue en la nube", tras.tema === "noche" && tras.textosIgnorados?.join() === "Fruta picada,Jalea", tras);
  ok("4.5 …y otra vez (nombre de la familia y PIN): sigue", (await putPublicado((a) => ({ ...a, nombreFamilia: "Rojas Soto", pin: "fnv1a:0badf00d" }))) === 200 && (await leer()).datos.textosIgnorados?.length === 2);
  // Desde una versión vieja (otro equipo guardó entremedio): 409 y no se toca nada.
  const v = (await leer()).version;
  await nuevo.cargar();
  await nuevo.guardar("ajustes", dejarDeIgnorar(normalizarGuardado({ ajustes: (await leer()).datos }, ej.ajustes).ajustes, "Jalea"));
  ok("4.6 el equipo al día quita «Jalea» (Deshacer): queda sólo «Fruta picada»", (await leer()).datos.textosIgnorados?.join() === "Fruta picada");
  ok("4.7 el publicado guarda desde la versión de antes: 409 (lo vuelve a mandar sobre lo último)", (await putPublicado((a) => ({ ...a, tema: "claro" }), v)) === 409 && (await leer()).datos.tema === "noche");
  ok("4.8 …y sobre lo último: no vuelve «Jalea» y sigue «Fruta picada»", (await putPublicado((a) => ({ ...a, tema: "claro" }))) === 200 && (await leer()).datos.textosIgnorados?.join() === "Fruta picada" && (await leer()).datos.tema === "claro");
  // Un equipo al día deja la lista vacía (sin la clave): con esquema 4 se respeta.
  await nuevo.cargar();
  await nuevo.guardar("ajustes", dejarDeIgnorar(normalizarGuardado({ ajustes: (await leer()).datos }, ej.ajustes).ajustes, "Fruta picada"));
  ok("4.9 el equipo al día quita el último: la nube queda sin la clave", !("textosIgnorados" in (await leer()).datos), (await leer()).datos);
  ok("4.10 el publicado guarda otra vez: no vuelve nada", (await putPublicado((a) => ({ ...a, tema: "auto" }))) === 200 && !("textosIgnorados" in (await leer()).datos));
  // Sin esquema (equipo de antes de las recetas dictadas): también se repone.
  await nuevo.cargar();
  await nuevo.guardar("ajustes", ignorarTexto(normalizarGuardado({ ajustes: (await leer()).datos }, ej.ajustes).ajustes, "Sopaipillas"));
  const col = await leer();
  const r = await fetch(`/api/datos/ajustes`, {
    method: "PUT",
    headers: { authorization: `Bearer ${s.token}`, "content-type": "application/json" },
    body: JSON.stringify({ datos: { ...ajustesPublicado(col.datos, ej.ajustes), tema: "claro" }, versionBase: col.version }),
  });
  ok("4.11 sin esquema: guarda y repone «Sopaipillas»", r.status === 200 && (await leer()).datos.textosIgnorados?.join() === "Sopaipillas");
  // «Reemplazar todo» del publicado (datos de ejemplo, un respaldo): empieza de nuevo, sin reponer los ajustes.
  const r2 = await fetch(`/api/datos`, {
    method: "PUT",
    headers: { authorization: `Bearer ${s.token}`, "content-type": "application/json" },
    body: JSON.stringify({ estado: { ...json(ej), ajustes: ajustesPublicado(json(ej.ajustes) as unknown as Record<string, unknown>, ej.ajustes) }, esquema: 3 }),
  });
  ok("4.12 «reemplazar todo» del publicado no repone lo marcado (es empezar de nuevo)", r2.status === 200 && !("textosIgnorados" in (await leer()).datos));
});

fin();
