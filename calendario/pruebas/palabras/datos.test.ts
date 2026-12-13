// 📖 Palabras de la familia: los datos. normalizar (lo que se lee del equipo, de la nube y de un respaldo), el respaldo
// viejo (sin palabras) y el nuevo, «Deshacer», «Empezar mi familia», «Volver a los datos de ejemplo», el equipo
// (localStorage), Generar lista con y sin medidas de la casa (sin medidas, idéntica a la de antes) y la nube de verdad
// (api-datos.mts con Blobs en memoria): dos equipos que cambian las palabras a la vez (409 y reintento sobre lo último,
// como lib/store.tsx), doble toque, un equipo con la versión publicada que carga un respaldo o guarda otras cosas.
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/palabras/datos.test.ts
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "@/servidor/comun";
import { normalizarGuardado, normalizarRespaldo } from "@/lib/datos/normalizar";
import { CLAVES } from "@/lib/datos/claves";
import { COLECCIONES_OPCIONALES, type EstadoApp, type PalabraFamilia, type Receta } from "@/lib/datos/tipos";
import { familiaNueva, opcionalesNuevas } from "@/lib/familiaNueva";
import { estadoEjemplo } from "@/lib/ejemplo";
import { antesDeReemplazar } from "@/lib/respaldo";
import { RepositorioLocal, PREFIJO } from "@/lib/datos/repositorioLocal";
import { RepositorioNube } from "@/lib/datos/repositorioNube";
import { ConflictoVersion } from "@/lib/datos/repositorio";
import { alimentosDe } from "@/lib/alimentos";
import { generarLista } from "@/lib/compras";
import { lunesDe, hoy, sumarDias } from "@/lib/fechas";
import { MAX_PALABRAS, borrarPalabra, editarGlosario, glosarioDe, guardarPalabra, mismaPalabra, nuevaPalabra, palabraDeSemilla } from "@/lib/glosario";
import { SEMILLA_PALABRAS } from "@/lib/glosario-semilla";
import { caso, fin, igual, igualJSON, json, ok, seccion } from "../comidas/comun";

const ej = estadoEjemplo();
const ajustes = ej.ajustes;
const mismo = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const p = (palabra: string, id: string, mas: Partial<PalabraFamilia> = {}) => ({ ...nuevaPalabra({ palabra }, id)!, ...mas });
const CHORRITO = p("un chorrito", "pal_chorrito", { significado: "Lo que cae al inclinar la botella.", cantidad: 2, unidad: "cda" });
const PAILA = p("la paila", "pal_paila", { significado: "La sartén honda." });

seccion("1. normalizar: la colección");
await caso("colección", () => {
  ok("nunca guardada (falta la clave): sin la clave (ninguna palabra, sin inventar)", !("glosario" in normalizarGuardado({ recetas: [] }, ajustes)) && glosarioDe(normalizarGuardado({}, ajustes)).length === 0);
  igual("guardada vacía: vacía", normalizarGuardado({ glosario: [] }, ajustes).glosario, []);
  igual("dañada (no es una lista): vacía", normalizarGuardado({ glosario: { a: 1 } }, ajustes).glosario, []);
  igual("null (la nube no la tiene): vacía", normalizarGuardado({ glosario: null }, ajustes).glosario, []);
  const g = normalizarGuardado({ glosario: [CHORRITO, PAILA, { ...PAILA, id: "otro" }, { id: "x", palabra: "​ ​" }] }, ajustes).glosario!;
  igualJSON("las que sirven, sin repetidas ni vacías, con todo lo suyo", g, [CHORRITO, PAILA]);
  ok("estable: normalizar lo normalizado da lo mismo", mismo(normalizarGuardado(json({ glosario: g }), ajustes).glosario, g));
  const futuro = normalizarGuardado({ glosario: [{ ...CHORRITO, pronunciacion: "chorrito", nivel: 3, enorme: "x".repeat(5000) }] }, ajustes).glosario![0] as PalabraFamilia & Record<string, unknown>;
  ok("campos de una versión futura: se conservan los chicos, no los enormes", futuro.pronunciacion === "chorrito" && futuro.nivel === 3 && !("enorme" in futuro), futuro);
  const muchas = normalizarGuardado({ glosario: Array.from({ length: 2000 }, (_, i) => ({ id: `g${i}`, palabra: `palabra ${i}`, significado: "s".repeat(3000) })) }, ajustes).glosario!;
  ok(`2.000 palabras con significados enormes: ${MAX_PALABRAS}, de ≤ 300 letras`, muchas.length === MAX_PALABRAS && muchas.every((x) => [...(x.significado ?? "")].length <= 300));
});

seccion("2. Respaldo (viejo y nuevo), «Deshacer», familia nueva y «Volver a los datos de ejemplo»");
await caso("respaldo", () => {
  const ahora: EstadoApp = { ...ej, glosario: [CHORRITO, PAILA] };
  const r = normalizarRespaldo(json(ahora), ajustes);
  ok("un respaldo nuevo trae las palabras (con la medida y el significado)", "estado" in r && mismo(r.estado.glosario, [CHORRITO, PAILA]));
  const { glosario: _g, ...viejo } = json(ahora);
  const rv = normalizarRespaldo(viejo, ajustes);
  ok("un respaldo de antes (sin palabras): sin la clave (al cargarlo se conservan las de ahora)", "estado" in rv && !("glosario" in rv.estado));
  const rd = normalizarRespaldo({ ...json(ahora), glosario: "dañado" }, ajustes);
  ok("un respaldo con las palabras dañadas: vacías (no se cae)", "estado" in rd && mismo(rd.estado.glosario, []));
  // «Deshacer» después de cargar un respaldo.
  const sinNunca = { ...ej } as EstadoApp;
  delete sinNunca.glosario;
  ok("antesDeReemplazar: si aquí nunca se guardaron, deshacer deja una lista vacía (lo que se veía)", mismo(antesDeReemplazar(sinNunca, ahora).glosario, []));
  ok("…si había, quedan tal cual", antesDeReemplazar(ahora, ej).glosario === ahora.glosario);
  ok("…con un respaldo de antes (sin palabras), deshacer no las toca (no venían)", !("glosario" in antesDeReemplazar(sinNunca, viejo as EstadoApp)));

  const f = familiaNueva("Pérez", ["Ana"], ajustes);
  ok("«Empezar mi familia»: sin palabras (no las de esta familia ni las de la lista para partir)", mismo(f.glosario, []));
  ok("…y trae todas las colecciones (al reemplazar todo, no se conserva nada de este equipo)", CLAVES.every((c) => c in f));
  ok("el ejemplo no trae palabras", glosarioDe(estadoEjemplo()).length === 0);
  const volver = { ...estadoEjemplo(), ...opcionalesNuevas() };
  ok("«Volver a los datos de ejemplo»: sin palabras (la clave viene vacía: se reemplaza)", "glosario" in volver && mismo(volver.glosario, []));
  ok("opcionalesNuevas trae todas las opcionales", COLECCIONES_OPCIONALES.every((c) => c in opcionalesNuevas()));
});

seccion("3. El equipo (localStorage)");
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
  await repo.reemplazarTodo({ ...ej, glosario: [CHORRITO, PAILA] });
  const { glosario: _g, ...viejo } = json({ ...ej, glosario: [CHORRITO] });
  await repo.reemplazarTodo(viejo as EstadoApp); // un respaldo de antes
  ok("cargar un respaldo sin palabras no borra las de la familia", mismo((await repo.cargar())?.glosario, [CHORRITO, PAILA]));
  await repo.reemplazarTodo({ ...ej, glosario: [PAILA] }); // un respaldo nuevo
  ok("cargar un respaldo con palabras las reemplaza", mismo((await repo.cargar())?.glosario, [PAILA]));
  await repo.reemplazarTodo({ ...ej, ...opcionalesNuevas() });
  ok("«Volver a los datos de ejemplo» las deja vacías", mismo((await repo.cargar())?.glosario, []) && memoria.get(PREFIJO + "glosario") === "[]");
});

seccion("4. Generar lista con y sin medidas de la casa");
await caso("lista", () => {
  const LUNES = lunesDe(hoy());
  const POLLO: Receta = {
    id: "rpollo",
    nombre: "Pollo arvejado",
    emoji: "🍗",
    porciones: 4,
    ingredientes: [
      { id: "i1", nombre: "Aceite de oliva", cantidad: 1, unidad: "cda", categoria: "Despensa", comoLoDijo: "un chorrito", estimado: true },
      { id: "i2", nombre: "Arvejas", cantidad: 0.5, unidad: "taza", categoria: "Verduras y frutas", comoLoDijo: "dos pocillos", estimado: true },
      { id: "i3", nombre: "Vinagre", cantidad: 1, unidad: "cda", categoria: "Despensa", comoLoDijo: "un chorrito" }, // escrito por la familia: manda
      { id: "i4", nombre: "Pollo", cantidad: 1, unidad: "kg", categoria: "Carnes y pescados" },
    ],
    pasos: [],
  };
  const recetas = [...ej.recetas, POLLO];
  const plan = { ...ej.plan, [`${sumarDias(LUNES, 2)}|almuerzo`]: { recetaId: POLLO.id, porciones: 8 } };
  const cat = alimentosDe(ej);
  const antes = generarLista(plan, recetas, LUNES, ej.compras, cat);
  ok("sin palabras ([]): idéntica a la de antes", mismo(generarLista(plan, recetas, LUNES, ej.compras, cat, []), antes));
  ok("con palabras sin medida (la paila): idéntica", mismo(generarLista(plan, recetas, LUNES, ej.compras, cat, [PAILA, p("al ojo", "pal_ojo")]), antes));
  ok("con medidas que no se dijeron en el menú («una taza grande»): idéntica", mismo(generarLista(plan, recetas, LUNES, ej.compras, cat, [p("una taza grande", "pal_tg", { cantidad: 1.5, unidad: "taza" })]), antes));
  const POCILLO = p("un pocillo", "pal_pocillo", { cantidad: 1 / 3, unidad: "taza" });
  const con = generarLista(plan, recetas, LUNES, ej.compras, cat, [CHORRITO, POCILLO]);
  const linea = (l: typeof con, n: string) => l.find((x) => x.nombre === n);
  // 8 porciones de una receta de 4: 2 cda (30 ml) → 40 ml redondeado; con la medida de la casa, 4 cda (60 ml) → 70 ml.
  igualJSON("con «un chorrito» = 2 cda: el aceite de oliva del pollo pasa de ≈ 40 ml a ≈ 70 ml", [linea(antes, "Aceite de oliva")?.cantidad, linea(con, "Aceite de oliva")?.cantidad, linea(con, "Aceite de oliva")?.estimado], [40, 70, true]);
  ok("«dos pocillos» con un pocillo = ⅓ taza: ⅔ taza por 4 porciones (y no ½)", linea(con, "Arvejas")!.cantidad !== linea(antes, "Arvejas")!.cantidad, [linea(antes, "Arvejas"), linea(con, "Arvejas")]);
  ok("el vinagre (cantidad escrita, sin «≈») no cambia", mismo(linea(con, "Vinagre"), linea(antes, "Vinagre")));
  const otras = (l: typeof con) => l.filter((x) => !["Aceite de oliva", "Arvejas"].includes(x.nombre));
  ok("todas las demás líneas, idénticas", mismo(otras(con), otras(antes)));
});

seccion("5. La nube de verdad: dos equipos a la vez y la versión publicada");
const handler = (await import("@/netlify/functions/api-datos.mts")).default as unknown as (req: Request, ctx: unknown) => Promise<Response>;
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(entrada), "http://sitio.test");
  const req = new Request(url, init);
  const clave = /^\/api\/datos\/([^/]+)$/.exec(url.pathname)?.[1];
  return handler(req, { params: clave ? { clave } : {} });
}) as typeof fetch;
let semilla = 17;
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

/** El normalizar de las palabras de la versión publicada (13 dic 2026, lib/datos/normalizar.ts), resumido: conserva todo. */
function palabraVieja(x: unknown): Record<string, unknown> | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  if (typeof o.palabra !== "string" || !o.palabra.trim()) return null;
  return { ...o, palabra: o.palabra.trim().slice(0, 80) };
}

await caso("dos equipos", async () => {
  reiniciarBlobs();
  const FAM = "fpalabras";
  await C.almacen().setJSON(`acceso/${FAM}`, { familia: { id: FAM, nombre: "Familia de prueba" }, equipos: {}, versiones: {} });
  const sesion = async (n: string) => {
    const { token, equipoId } = await C.nuevoEquipo(FAM, n);
    return { token, equipoId, familia: { id: FAM, nombre: "Familia de prueba" } };
  };
  const pared = new Equipo(new RepositorioNube(await sesion("Pared")));
  const celu = new Equipo(new RepositorioNube(await sesion("Celular")));
  // Una familia que se pasó a la nube con la versión publicada: sin palabras guardadas.
  const { glosario: _g, ...sinPalabras } = json(ej);
  await pared.repo.reemplazarTodo(sinPalabras as EstadoApp);
  ok("la nube no tiene palabras", (await C.leerColeccion(FAM, "glosario")) == null);
  await pared.cargar();
  await celu.cargar();
  ok("los dos equipos ven «ninguna palabra» sin que nadie guarde", glosarioDe(pared.estado).length === 0 && glosarioDe(celu.estado).length === 0);

  // A la vez: la pared agrega dos de la lista para partir; el celular crea una y le cambia la medida.
  const s = (t: string) => palabraDeSemilla(SEMILLA_PALABRAS.find((x) => x.palabra === t)!, `pal_${t.replace(/\W/g, "")}`);
  await Promise.all([
    (async () => {
      await pared.actualizar("glosario", editarGlosario((l) => (mismaPalabra(l, "un pocillo") ? l : guardarPalabra(l, s("un pocillo")))));
      await pared.actualizar("glosario", editarGlosario((l) => (mismaPalabra(l, "al ojo") ? l : guardarPalabra(l, s("al ojo")))));
    })(),
    (async () => {
      await celu.actualizar("glosario", editarGlosario((l) => guardarPalabra(l, PAILA)));
      await celu.actualizar("glosario", editarGlosario((l) => guardarPalabra(l, CHORRITO)));
    })(),
  ]);
  let nube = (await C.leerColeccion(FAM, "glosario"))!.datos as PalabraFamilia[];
  ok(`nadie pisó al otro (${pared.choques + celu.choques} choques): las cuatro están`, ["un pocillo", "al ojo", "la paila", "un chorrito"].every((w) => nube.some((x) => x.palabra === w)) && nube.length === 4, nube.map((x) => x.palabra));
  // Cambiar y borrar a la vez.
  await pared.cargar();
  await celu.cargar();
  await Promise.all([
    pared.actualizar("glosario", editarGlosario((l) => guardarPalabra(l, { ...CHORRITO, cantidad: 3 }))),
    celu.actualizar("glosario", editarGlosario((l) => borrarPalabra(l, PAILA.id))),
  ]);
  nube = (await C.leerColeccion(FAM, "glosario"))!.datos as PalabraFamilia[];
  ok("cambiar «un chorrito» (3 cda) y borrar «la paila» a la vez: quedan las dos cosas", nube.find((x) => x.id === CHORRITO.id)?.cantidad === 3 && !nube.some((x) => x.id === PAILA.id) && nube.length === 3, nube);

  // Doble toque: «＋ Agregar» de la lista para partir dos veces seguidas (como useEdicionPalabras: si ya está, no se repite).
  await Promise.all([
    pared.actualizar("glosario", editarGlosario((l) => (mismaPalabra(l, "una pizca") ? l : guardarPalabra(l, s("una pizca"))))),
    pared.actualizar("glosario", editarGlosario((l) => (mismaPalabra(l, "una pizca") ? l : guardarPalabra(l, s("una pizca"))))),
  ]);
  igual("doble toque: una sola «una pizca»", ((await C.leerColeccion(FAM, "glosario"))!.datos as PalabraFamilia[]).filter((x) => x.palabra === "una pizca").length, 1);
  // Doble toque desde dos equipos con ids distintos: el reintento ve la del otro y no la repite.
  await pared.cargar();
  await celu.cargar();
  await Promise.all([
    pared.actualizar("glosario", editarGlosario((l) => (mismaPalabra(l, "harto") ? l : guardarPalabra(l, p("harto", "pal_harto_a"))))),
    celu.actualizar("glosario", editarGlosario((l) => (mismaPalabra(l, "Harto") ? l : guardarPalabra(l, p("Harto", "pal_harto_b"))))),
  ]);
  igual("«harto» agregado a la vez en dos equipos: una sola", ((await C.leerColeccion(FAM, "glosario"))!.datos as PalabraFamilia[]).filter((x) => /^harto$/i.test(x.palabra)).length, 1);

  // 60 cambios al azar de los dos equipos, de a 6 sin esperar: ninguna palabra agregada se pierde.
  const agregadas = new Set<string>();
  for (let k = 0; k < 10; k++) {
    await pared.cargar();
    await celu.cargar();
    await Promise.all(
      Array.from({ length: 6 }, (_, i) => {
        const e = i % 2 ? pared : celu;
        const id = `pal_r${k}_${i}`;
        agregadas.add(id);
        return e.actualizar("glosario", editarGlosario((l) => guardarPalabra(l, p(`palabra ${k} ${i}`, id))));
      }),
    );
  }
  nube = (await C.leerColeccion(FAM, "glosario"))!.datos as PalabraFamilia[];
  ok(`60 palabras agregadas desde dos equipos a la vez: están todas (${pared.choques + celu.choques} choques en total)`, [...agregadas].every((id) => nube.some((x) => x.id === id)), [...agregadas].filter((id) => !nube.some((x) => x.id === id)));
  const antes = json(nube);

  // La versión publicada: guarda recetas, menú y ajustes (no conoce la pantalla de palabras: nunca guarda «glosario»).
  const viejo = new Equipo(new RepositorioNube(await sesion("iPhone sin recargar")));
  await viejo.cargar();
  await viejo.actualizar("ajustes", (a) => ({ ...a, tema: "oscuro" }));
  await viejo.actualizar("recetas", (r) => r.map((x, i) => (i === 0 ? { ...x, porciones: x.porciones + 1 } : x)));
  ok("el equipo publicado guarda otras cosas: las palabras quedan igual, byte a byte", mismo((await C.leerColeccion(FAM, "glosario"))!.datos, antes));
  // …y carga un respaldo (reemplazar todo) de antes de las palabras: sin la clave, se conservan.
  const { glosario: _x, ...respaldoViejo } = json(viejo.estado);
  await viejo.repo.reemplazarTodo(respaldoViejo as EstadoApp);
  ok("el publicado carga un respaldo de antes (sin palabras): se conservan", mismo((await C.leerColeccion(FAM, "glosario"))!.datos, antes));
  // …y uno de ahora, normalizado con su normalizar (conserva la medida, el significado y lo que no conoce).
  const conSuNormalizar = { ...json(viejo.estado), glosario: antes.map(palabraVieja).filter(Boolean) };
  await viejo.repo.reemplazarTodo(conSuNormalizar as EstadoApp);
  ok("el publicado carga un respaldo con palabras: quedan con su medida", mismo(normalizarGuardado({ glosario: (await C.leerColeccion(FAM, "glosario"))!.datos }, ajustes).glosario, normalizarGuardado({ glosario: antes }, ajustes).glosario));
  // «Volver a los datos de ejemplo» en un equipo al día: vacías (es empezar de nuevo).
  await pared.repo.reemplazarTodo({ ...estadoEjemplo(), ...opcionalesNuevas() });
  igual("«Volver a los datos de ejemplo» en la nube: sin palabras", (await C.leerColeccion(FAM, "glosario"))!.datos, []);
});

fin();
