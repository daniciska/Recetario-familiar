// 🍌 Alimentos de la casa: los datos. normalizar (lo que se lee del equipo, de la nube y de un respaldo, también
// lo raro o enorme), «No es un alimento» en los ajustes, el respaldo, «Empezar mi familia», «Volver a los datos de
// ejemplo», el equipo (localStorage) y la nube de verdad (api-datos.mts con Blobs en memoria): dos equipos que
// cambian alimentos y el menú a la vez (409 y reintento sobre lo último, como lib/store.tsx), y doble toque.
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/alimentos/datos.test.ts
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "@/servidor/comun";
import { normalizarGuardado, normalizarRespaldo } from "@/lib/datos/normalizar";
import { CLAVES } from "@/lib/datos/claves";
import { COLECCIONES_OPCIONALES, opcionalesVacias, type Alimento, type EstadoApp, type PlanComidas } from "@/lib/datos/tipos";
import { familiaNueva, opcionalesNuevas } from "@/lib/familiaNueva";
import { estadoEjemplo } from "@/lib/ejemplo";
import { antesDeReemplazar } from "@/lib/respaldo";
import { RepositorioLocal, PREFIJO } from "@/lib/datos/repositorioLocal";
import { RepositorioNube } from "@/lib/datos/repositorioNube";
import { ConflictoVersion } from "@/lib/datos/repositorio";
import {
  ALIMENTOS_BASE,
  alimentosBase,
  borrarAlimento,
  convertirTexto,
  editarCatalogo,
  guardarAlimento,
  ignorarTexto,
  itemDeAlimento,
  nuevoAlimento,
  renombrarEnPlan,
  textosLibres,
} from "@/lib/alimentos";
import { ponerItem } from "@/lib/comidas";
import { caso, fin, igual, igualJSON, json, ok, seccion } from "../comidas/comun";

const ej = estadoEjemplo();
const ajustes = ej.ajustes;
const mismo = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

seccion("1. normalizar: el catálogo");
await caso("catálogo", () => {
  ok("nunca guardado (falta la clave): la lista sugerida", mismo(normalizarGuardado({ recetas: [] }, ajustes).alimentos, ALIMENTOS_BASE));
  ok("null (la nube no la tiene): la lista sugerida", mismo(normalizarGuardado({ alimentos: null }, ajustes).alimentos, ALIMENTOS_BASE));
  igual("guardada vacía: vacía (la familia borró todos)", normalizarGuardado({ alimentos: [] }, ajustes).alimentos, []);
  igual("dañada (no es una lista): vacía, como las demás colecciones", normalizarGuardado({ alimentos: { a: 1 } }, ajustes).alimentos, []);
  const a = normalizarGuardado({}, ajustes).alimentos!;
  a[0].nombre = "Cambiado";
  ok("cada lectura es una copia (cambiarla no toca la sugerida)", ALIMENTOS_BASE[0].nombre === "Plátano" && normalizarGuardado({}, ajustes).alimentos![0].nombre === "Plátano");
  ok("normalizarGuardado(lo que devuelve) da lo mismo (estable)", mismo(normalizarGuardado(json(normalizarGuardado({}, ajustes)), ajustes).alimentos, ALIMENTOS_BASE));
  const r = normalizarRespaldo(json({ ...ej, alimentos: undefined }), ajustes);
  ok("un respaldo sin alimentos: sin la clave (al cargarlo se conservan los de ahora)", "estado" in r && !("alimentos" in r.estado));
});

seccion("2. normalizar: cada alimento (también lo raro o enorme)");
await caso("alimento", () => {
  const l = normalizarGuardado(
    {
      alimentos: [
        { id: "a1", nombre: "  Ki​wi  \u0007 verde ", emoji: "🥝", categoria: "Verduras y frutas", porPersona: 1, unidad: "unidad" },
        { id: "a2", nombre: "Agua de la llave", emoji: "🚰", categoria: "No se compra", porPersona: 1, unidad: "taza" },
        { id: "a3", nombre: "Queso", categoria: "Inventada", porPersona: 0, unidad: "g", compra: { unidad: "kg", trae: 0 } },
        { id: "a4", nombre: "Leche", emoji: "🥛".repeat(20), categoria: "Lácteos y huevos", porPersona: 0.5, unidad: "taza", compra: { unidad: "al gusto" } },
        { id: "a5", nombre: "​  ", emoji: "x" },
        { id: "a6", nombre: "Pan".repeat(40), porPersona: "dos", unidad: "unidad" },
        { id: "a7", nombre: "Sal", unidad: "al gusto", porPersona: 3 },
        { id: "a1", nombre: "Repetido" },
        { nombre: "Sin id" },
      ],
    },
    ajustes,
  ).alimentos!;
  igual("los que sirven, sin ids repetidos (gana el primero), con id si no traían", l.map((a) => a.nombre.slice(0, 12)), ["Kiwi verde", "Agua de la l", "Queso", "Leche", "PanPanPanPan", "Sal", "Sin id"]);
  ok("…el sin id recibe uno «ali…»", l[6].id.startsWith("ali"));
  igualJSON("«No se compra» como categoría → noComprar y la categoría adivinada", [l[1].categoria, l[1].noComprar], ["Bebidas", true]);
  igualJSON("categoría inventada → adivinada; 0 por persona → sin cantidad; trae 0 → fuera", [l[2].categoria, l[2].porPersona, l[2].compra], ["Lácteos y huevos", null, { unidad: "kg" }]);
  ok("emoji enorme recortado sin romper (≤ 16 unidades, pares completos)", l[3].emoji.length <= 16 && !/[\uD800-\uDBFF]$/.test(l[3].emoji) && l[3].emoji.startsWith("🥛"), l[3].emoji);
  ok("«se compra al gusto» no es un envase", !("compra" in l[3]));
  ok("nombre de 120 letras → 60", [...l[4].nombre].length === 60);
  ok("cantidad que no es número → sin cantidad", l[4].porPersona === null);
  ok("«al gusto» nunca tiene cantidad", l[5].porPersona === null && l[5].unidad === "al gusto");
  const enorme = normalizarGuardado({ alimentos: Array.from({ length: 5000 }, (_, i) => ({ id: `x${i}`, nombre: `A${i}`, futuro: "y".repeat(5000) })) }, ajustes).alimentos!;
  ok("5.000 alimentos con campos enormes: 500, sin el campo enorme", enorme.length === 500 && !("futuro" in enorme[0]));
});

seccion("3. «No es un alimento» en los ajustes");
await caso("ignorados", () => {
  const n = (x: unknown) => normalizarGuardado({ ajustes: { ...ajustes, textosIgnorados: x } }, ajustes).ajustes;
  igualJSON("se guardan limpios y sin repetir (sin tildes ni mayúsculas)", n(["  Fruta   picada ", "FRUTA PICADA", "Jalea", 3, null, "​", "Jále​a"]).textosIgnorados, ["Fruta picada", "Jalea"]);
  ok("vacío o dañado: sin la clave", !("textosIgnorados" in n([])) && !("textosIgnorados" in n("Jalea")) && !("textosIgnorados" in n(undefined)));
  const muchos = n(Array.from({ length: 5000 }, (_, i) => `Cosa ${i} ` + "x".repeat(100)));
  ok("como mucho 200 (los últimos), de 60 letras", muchos.textosIgnorados!.length === 200 && muchos.textosIgnorados!.every((t) => [...t].length <= 60) && muchos.textosIgnorados!.at(-1)!.startsWith("Cosa 4999"));
  const r = normalizarRespaldo(json({ ...ej, ajustes: ignorarTexto(ajustes, "Jalea") }), ajustes);
  ok("van en el respaldo", "estado" in r && r.estado.ajustes.textosIgnorados?.[0] === "Jalea");
});

seccion("4. Respaldo, familia nueva y «Volver a los datos de ejemplo»");
await caso("respaldo y familia", () => {
  const kiwi = nuevoAlimento("Kiwi", "ali_kiwi")!;
  const ahora: EstadoApp = { ...ej, alimentos: guardarAlimento(alimentosBase(), kiwi) };
  // «Deshacer» después de cargar un respaldo.
  const sinNunca = { ...ej } as EstadoApp;
  delete sinNunca.alimentos;
  ok("antesDeReemplazar: si aquí nunca se guardaron, deshacer deja la sugerida (lo que se veía), no una lista vacía", mismo(antesDeReemplazar(sinNunca, ahora).alimentos, ALIMENTOS_BASE));
  ok("…las palabras y los regalones, vacíos", mismo(antesDeReemplazar(sinNunca, { ...ahora, glosario: [], regalones: [] }).glosario, []));
  ok("…lo que sí había queda tal cual", antesDeReemplazar(ahora, ej).alimentos === ahora.alimentos);

  const f = familiaNueva("Pérez", ["Ana"], { ...ajustes, textosIgnorados: ["Jalea"] });
  ok("familia nueva: una copia nueva de la sugerida (no el Kiwi de este equipo)", mismo(f.alimentos, ALIMENTOS_BASE) && f.alimentos !== ALIMENTOS_BASE);
  ok("…sin «No es un alimento» de la otra familia", !("textosIgnorados" in f.ajustes));
  ok("…y trae todas las colecciones (al reemplazar todo, no se conserva nada de este equipo)", CLAVES.every((c) => c in f));
  const o = opcionalesNuevas();
  ok("opcionalesNuevas: todas las opcionales, vacías menos los alimentos", COLECCIONES_OPCIONALES.every((c) => c in o) && mismo(o.alimentos, ALIMENTOS_BASE) && o.glosario.length === 0 && o.regalones.length === 0);
  ok("…copias nuevas cada vez", opcionalesNuevas().alimentos !== opcionalesNuevas().alimentos);
  ok("opcionalesVacias sigue vacía (la usan otras pruebas y la versión publicada)", opcionalesVacias().alimentos.length === 0);
  const volver = { ...estadoEjemplo(), ...opcionalesNuevas() };
  ok("«Volver a los datos de ejemplo»: la sugerida otra vez", mismo(volver.alimentos, ALIMENTOS_BASE));
  ok("el ejemplo trae los alimentos de su menú", Object.values(volver.plan).flatMap((c) => [c, ...(c.mas ?? [])]).every((x) => !x?.alimentoId || volver.alimentos.some((a) => a.id === x.alimentoId)));
});

seccion("5. El equipo (localStorage)");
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
await caso("local", async () => {
  memoria.clear();
  const repo = new RepositorioLocal();
  const kiwi = nuevoAlimento("Kiwi", "ali_kiwi")!;
  await repo.reemplazarTodo({ ...ej, alimentos: guardarAlimento(alimentosBase(), kiwi) });
  const { alimentos: _a, ...viejo } = json(ej);
  await repo.reemplazarTodo(viejo as EstadoApp); // un respaldo de antes
  ok("cargar un respaldo sin alimentos no borra los de la familia", (await repo.cargar())?.alimentos?.some((a) => a.id === "ali_kiwi") === true);
  await repo.reemplazarTodo({ ...ej, ...opcionalesNuevas() });
  ok("«Volver a los datos de ejemplo» vuelve a la sugerida", mismo((await repo.cargar())?.alimentos, ALIMENTOS_BASE));
  await repo.guardar("alimentos", []);
  ok("guardar una lista vacía queda vacía (no vuelve la sugerida)", normalizarGuardado((await repo.cargar())!, ajustes).alimentos!.length === 0 && memoria.get(PREFIJO + "alimentos") === "[]");
});

seccion("6. La nube de verdad: dos equipos a la vez");
const handler = (await import("@/netlify/functions/api-datos.mts")).default as unknown as (req: Request, ctx: unknown) => Promise<Response>;
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(entrada), "http://sitio.test");
  const req = new Request(url, init);
  const clave = /^\/api\/datos\/([^/]+)$/.exec(url.pathname)?.[1];
  return handler(req, { params: clave ? { clave } : {} });
}) as typeof fetch;
let semilla = 13;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
(globalThis as { __blobsHook?: unknown }).__blobsHook = async () => {
  if (azar() < 0.5) await new Promise((r) => setTimeout(r, Math.floor(azar() * 4)));
};

/** Un equipo con el mismo «actualizar» que lib/store.tsx (409 → se toma lo último y se rehace el cambio encima). */
class Equipo {
  estado!: EstadoApp;
  choques = 0;
  constructor(public repo: RepositorioNube) {}
  async cargar() {
    this.estado = normalizarGuardado((await this.repo.cargar()) ?? {}, ajustes);
  }
  async actualizar<K extends keyof EstadoApp & string>(clave: K, fn: (p: EstadoApp[K]) => EstadoApp[K]) {
    for (let intento = 0; ; intento++) {
      const valor = fn(this.estado[clave]);
      this.estado = { ...this.estado, [clave]: valor };
      try {
        await this.repo.guardar(clave as never, valor as never);
        return true;
      } catch (e) {
        if (e instanceof ConflictoVersion && intento < 30) {
          this.choques++;
          this.estado = { ...this.estado, [clave]: normalizarGuardado({ [clave]: e.datos } as Partial<EstadoApp>, ajustes)[clave] };
          continue;
        }
        throw e;
      }
    }
  }
}

await caso("dos equipos", async () => {
  reiniciarBlobs();
  const FAM = "falimentos";
  await C.almacen().setJSON(`acceso/${FAM}`, { familia: { id: FAM, nombre: "Familia de prueba" }, equipos: {}, versiones: {} });
  const sesion = async (n: string) => {
    const { token, equipoId } = await C.nuevoEquipo(FAM, n);
    return { token, equipoId, familia: { id: FAM, nombre: "Familia de prueba" } };
  };
  const pared = new Equipo(new RepositorioNube(await sesion("Pared")));
  const celu = new Equipo(new RepositorioNube(await sesion("Celular")));
  // Una familia que se pasó a la nube con la versión publicada: sin alimentos guardados.
  const { alimentos: _a, ...sinAlimentos } = json(ej);
  await pared.repo.reemplazarTodo(sinAlimentos as EstadoApp);
  ok("la nube no tiene alimentos", (await C.leerColeccion(FAM, "alimentos")) == null);
  await pared.cargar();
  await celu.cargar();
  ok("los dos equipos ven la misma lista sugerida (mismos ids) sin que nadie la guarde", mismo(pared.estado.alimentos, ALIMENTOS_BASE) && mismo(celu.estado.alimentos, ALIMENTOS_BASE));

  // A la vez: la pared agrega Kiwi y Frutillas; el celular borra Café y le cambia el nombre al Plátano (primer cambio
  // de los dos: cada uno parte de la sugerida y guarda la lista entera; el 409 rehace el cambio sobre lo último).
  const kiwi = nuevoAlimento("Kiwi", "ali_kiwi")!;
  const frut = nuevoAlimento("Frutillas", "ali_frut")!;
  await Promise.all([
    (async () => {
      await pared.actualizar("alimentos", editarCatalogo((l) => guardarAlimento(l, kiwi)));
      await pared.actualizar("alimentos", editarCatalogo((l) => guardarAlimento(l, frut)));
    })(),
    (async () => {
      await celu.actualizar("alimentos", editarCatalogo((l) => borrarAlimento(l, "ali_cafe")));
      await celu.actualizar("alimentos", editarCatalogo((l) => l.map((a) => (a.id === "ali_platano" ? { ...a, nombre: "Banana" } : a))));
    })(),
  ]);
  const nube = (await C.leerColeccion(FAM, "alimentos"))!.datos as Alimento[];
  ok(`nadie pisó al otro (${pared.choques + celu.choques} choques): Kiwi y Frutillas están, Café no, el Plátano se llama Banana`, nube.some((a) => a.id === "ali_kiwi") && nube.some((a) => a.id === "ali_frut") && !nube.some((a) => a.id === "ali_cafe") && nube.find((a) => a.id === "ali_platano")?.nombre === "Banana", nube.map((a) => a.nombre));
  igual("…y el resto de la sugerida sigue (18 = 17 + 2 − 1)", nube.length, 18);

  // Doble toque: guardar el mismo alimento nuevo dos veces seguidas (mismo id) deja uno.
  const uva = nuevoAlimento("Uva verde", "ali_uva_verde")!;
  await Promise.all([pared.actualizar("alimentos", editarCatalogo((l) => guardarAlimento(l, uva))), pared.actualizar("alimentos", editarCatalogo((l) => guardarAlimento(l, uva)))]);
  igual("doble toque: un solo «Uva verde»", ((await C.leerColeccion(FAM, "alimentos"))!.datos as Alimento[]).filter((a) => a.id === "ali_uva_verde").length, 1);

  // El menú a la vez: el celular convierte «Yogur» escrito a mano mientras la pared pone un plátano y renombra.
  await pared.cargar();
  await celu.cargar();
  const desde = "2000-01-01";
  await pared.actualizar("plan", (p) => ({ ...p, "2026-12-20|colacion": { texto: "Yogur", porciones: 2, mas: [{ texto: "yogur " }] }, "2026-12-21|colacion": { texto: "Yogur", porciones: 2 } }));
  await celu.cargar();
  const banana = celu.estado.alimentos!.find((a) => a.id === "ali_platano")!;
  await Promise.all([
    celu.actualizar("plan", (p) => convertirTexto(p, "Yogur", { id: "ali_yogur", nombre: "Yogur" }, { desde, alimentos: celu.estado.alimentos! }).plan),
    pared.actualizar("plan", (p) => ponerItem(p, "2026-12-22|colacion", "colacion", 0, itemDeAlimento(banana), 3)),
    pared.actualizar("plan", (p) => renombrarEnPlan(p, banana)),
  ]);
  const plan = (await C.leerColeccion(FAM, "plan"))!.datos as PlanComidas;
  igualJSON(
    "el menú quedó con las tres cosas (convertido, el plátano puesto y el nombre)",
    [plan["2026-12-20|colacion"].alimentoId, plan["2026-12-20|colacion"].mas?.[0], plan["2026-12-21|colacion"].alimentoId, plan["2026-12-22|colacion"].alimentoId, plan["2026-12-22|colacion"].texto],
    ["ali_yogur", { alimentoId: "ali_yogur", texto: "Yogur" }, "ali_yogur", "ali_platano", "Banana"],
  );
  igual("…y ya no se ofrece «Yogur» escrito a mano", textosLibres(plan, nube, { desde }).filter((t) => t.texto === "Yogur").length, 0);

  // 60 cambios al azar de los dos equipos, de a 6 sin esperar: ningún alimento agregado se pierde.
  const agregados = new Set<string>();
  for (let k = 0; k < 10; k++) {
    await pared.cargar();
    await celu.cargar();
    const tandas = Array.from({ length: 6 }, (_, i) => {
      const e = i % 2 ? pared : celu;
      const id = `ali_r${k}_${i}`;
      agregados.add(id);
      return e.actualizar("alimentos", editarCatalogo((l) => guardarAlimento(l, nuevoAlimento(`Cosa ${k} ${i}`, id)!)));
    });
    await Promise.all(tandas);
  }
  const fin1 = (await C.leerColeccion(FAM, "alimentos"))!.datos as Alimento[];
  ok(`60 alimentos agregados desde dos equipos a la vez: están todos (${pared.choques + celu.choques} choques en total)`, [...agregados].every((id) => fin1.some((a) => a.id === id)), [...agregados].filter((id) => !fin1.some((a) => a.id === id)));
});

fin();
