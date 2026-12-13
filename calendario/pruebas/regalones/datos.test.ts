// 🐾 Regalones: los datos. normalizar (lo que se lee del equipo, de la nube y de un respaldo), respaldo, «Empezar mi
// familia», «Volver a los datos de ejemplo», el equipo (localStorage) y la nube de verdad (api-datos.mts con Blobs en
// memoria): dos equipos que marcan tareas de dos niños a la vez, y un equipo con la versión publicada (que no conoce
// las colecciones nuevas) que guarda tareas y reemplaza todo sin borrarlas.
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/regalones/datos.test.ts
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "@/servidor/comun";
import { normalizarGuardado, normalizarRespaldo } from "@/lib/datos/normalizar";
import { CLAVES } from "@/lib/datos/claves";
import { COLECCIONES_OPCIONALES, opcionalesVacias, type EstadoApp, type MovimientoEnergia, type Regalon, type Tarea } from "@/lib/datos/tipos";
import { familiaNueva } from "@/lib/familiaNueva";
import { estadoEjemplo } from "@/lib/ejemplo";
import { NOMBRES_COLECCION, cambiadasDesde } from "@/lib/respaldo";
import { RepositorioLocal, PREFIJO } from "@/lib/datos/repositorioLocal";
import { RepositorioNube } from "@/lib/datos/repositorioNube";
import { ConflictoVersion } from "@/lib/datos/repositorio";
import { GUARDAR_DIAS, MAX_NOMBRE_REGALON, energiaDe, energiaVigente, estadoRegalon, idResumen, regalonesActivos, tareasHechas } from "@/lib/regalones";
import { planMarcar, hechaEn } from "@/lib/tareas";
import { sumarDias } from "@/lib/fechas";
import { caso, fin, igual, json, ok, seccion } from "../comidas/comun";

const ej = estadoEjemplo();
const ajustes = ej.ajustes;
const MIEMBROS = [
  { id: "sofi", nombre: "Sofía", color: "#F4B6C2", emoji: "👧" },
  { id: "tomi", nombre: "Tomás", color: "#B5D8F0", emoji: "👦" },
];
const AHORA = Date.parse("2026-12-12T12:00:00-03:00");
const PUDU: Regalon = { id: "reg_1", miembroId: "sofi", animal: "pudu", nombre: "Pudú", desde: "2026-12-01T10:00:00-03:00" };
const ZORRO: Regalon = { id: "reg_2", miembroId: "tomi", animal: "zorro", nombre: "Darwin", desde: "2026-12-01T10:00:00-03:00" };

seccion("1. normalizar: regalones");
await caso("regalones", () => {
  const crudo = {
    miembros: MIEMBROS,
    regalones: [
      { id: "r1", miembroId: "sofi", animal: "dinosaurio", nombre: "  ", desde: "2026-12-01T10:00:00-03:00" },
      { id: "r1", miembroId: "tomi", animal: "zorro", nombre: "Z".repeat(60), desde: "no es fecha" },
      { id: "r3", miembroId: "sofi", animal: "chinchilla", nombre: "Otra de Sofía", desde: "2026-12-02T10:00:00-03:00" },
      { id: "r4", miembroId: "alguien-que-ya-no-esta", animal: "pudu", nombre: "Huérfano", desde: "2026-12-02T10:00:00-03:00" },
      { miembroId: 3 },
      "basura",
      null,
    ],
  };
  const n = normalizarGuardado(crudo, ajustes, AHORA).regalones!;
  igual("animal desconocido → pudú; nombre vacío → «Pudú»", [n[0].animal, n[0].nombre], ["pudu", "Pudú"]);
  ok("ids únicos (el repetido recibe uno nuevo, sacado del mismo id)", n.length === 2 && n[0].id === "r1" && n[1].id === "r1-2", n.map((r) => r.id));
  igual("nombre con tope", n[1].nombre.length, MAX_NOMBRE_REGALON);
  igual("fecha inválida → una fija (leer dos veces da lo mismo)", n[1].desde, normalizarGuardado(crudo, ajustes, AHORA + 5000).regalones![1].desde);
  ok("uno por persona (gana el primero)", n.filter((r) => r.miembroId === "sofi").length === 1 && n[0].nombre === "Pudú");
  ok("los de alguien que ya no está se quitan (vienen los integrantes)", !n.some((r) => r.miembroId === "alguien-que-ya-no-esta"));
  const sola = normalizarGuardado({ regalones: crudo.regalones }, ajustes, AHORA).regalones!;
  ok("leyendo sólo esa colección (el reintento de un guardado que chocó) no se sabe quién está: se dejan", sola.some((r) => r.miembroId === "alguien-que-ya-no-esta"));
  igual("leer dos veces da lo mismo", json(normalizarGuardado(crudo, ajustes, AHORA)), json(normalizarGuardado(json(normalizarGuardado(crudo, ajustes, AHORA)), ajustes, AHORA)));
  const sin = normalizarGuardado({ miembros: MIEMBROS, tareas: [] }, ajustes, AHORA);
  ok("sin regalones ni energía guardados: las claves no existen (no se crean vacías)", !("regalones" in sin) && !("energia" in sin));
  ok("una colección dañada (no es lista) queda vacía", normalizarGuardado({ regalones: "x", energia: {} }, ajustes, AHORA).regalones?.length === 0);
});

seccion("2. normalizar: energía");
await caso("energia", () => {
  const corte = sumarDias("2026-12-12", -GUARDAR_DIAS);
  const crudo = {
    miembros: MIEMBROS,
    energia: [
      { id: "e1", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "tarA" },
      { id: "e2", miembroId: "sofi", fecha: "2026-12-12T10:01:00-03:00", ref: "tarA" }, // repetida: fuera
      { id: "e3", miembroId: "tomi", fecha: "2026-12-12T10:01:00-03:00", ref: "tarA" }, // otra persona, misma tarea: queda
      { id: "e4", miembroId: "sofi", fecha: "ayer", ref: "tarB" }, // sin fecha válida: fuera
      { id: "e5", miembroId: "sofi", fecha: `${sumarDias(corte, -1)}T10:00:00-03:00`, ref: "tarC" }, // vieja: al resumen
      { id: "e6", miembroId: "sofi", fecha: `${sumarDias(corte, -5)}T10:00:00-03:00`, ref: "tarD" }, // vieja: al resumen
      { id: "e7", miembroId: "nadie", fecha: "2026-12-12T10:00:00-03:00", ref: "tarE" }, // persona que no está: fuera
      { id: "e8", miembroId: "sofi", fecha: "2026-12-11T10:00:00-03:00", ref: "x".repeat(500), n: 7 }, // n sólo en resúmenes
      { id: "e1", miembroId: "tomi", fecha: "2026-12-11T10:00:00-03:00", ref: "tarF" }, // id repetido
    ],
  };
  const l = normalizarGuardado(crudo, ajustes, AHORA).energia!;
  const resumen = l.find((m) => m.id === idResumen("sofi"));
  ok("las de hace más de 90 días se juntan en un resumen (n = 2), primero en la lista", l[0] === resumen && resumen?.n === 2 && !resumen.ref, l[0]);
  ok("la misma tarea de la misma persona, una sola vez", l.filter((m) => m.ref === "tarA" && m.miembroId === "sofi").length === 1);
  ok("la misma tarea de otra persona queda", l.some((m) => m.ref === "tarA" && m.miembroId === "tomi"));
  ok("sin fecha válida, fuera", !l.some((m) => m.ref === "tarB"));
  ok("de alguien que no está, fuera", !l.some((m) => m.miembroId === "nadie"));
  const e8 = l.find((m) => m.id === "e8")!;
  ok("ref con tope y sin `n` (sólo los resúmenes juntan varias)", e8.ref!.length === 200 && e8.n === undefined, e8);
  ok("ids únicos", new Set(l.map((m) => m.id)).size === l.length);
  igual("leer dos veces da lo mismo (compactar es idempotente)", json(normalizarGuardado(json({ ...crudo, energia: l }), ajustes, AHORA).energia), json(l));
  const muchas = Array.from({ length: 3500 }, (_, i) => ({ id: `m${i}`, miembroId: "sofi", fecha: new Date(AHORA - i * 60_000).toISOString(), ref: `t${i}` }));
  const topada = normalizarGuardado({ miembros: MIEMBROS, energia: muchas }, ajustes, AHORA).energia!;
  ok("tope de tamaño: 3.000 sueltas y el resto en el resumen (no se pierde lo que creció)", topada.filter((m) => m.ref).length === 3000 && topada[0].n === 500 && tareasHechas({ miembroId: "sofi", desde: "2026-12-01T00:00:00-03:00" }, topada) === 3500);
});

seccion("3. Respaldo");
await caso("respaldo", () => {
  const conRegalones: EstadoApp = { ...ej, miembros: [...ej.miembros], regalones: [{ ...PUDU, miembroId: "mie_sofi" }], energia: [{ id: "e1", miembroId: "mie_sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "tarA" }] };
  const r = normalizarRespaldo(json(conRegalones), ajustes, AHORA);
  ok("el respaldo nuevo lleva los regalones y su energía", "estado" in r && r.estado.regalones?.[0]?.nombre === "Pudú" && r.estado.energia?.length === 1, "estado" in r && r.estado.regalones);
  const viejo = normalizarRespaldo(json(ej), ajustes, AHORA);
  ok("un respaldo de antes (sin regalones) no trae las claves: al cargarlo se conservan las de ahora", "estado" in viejo && !("regalones" in viejo.estado) && !("energia" in viejo.estado));
  const otraFamilia = normalizarRespaldo(json({ ...conRegalones, miembros: [{ id: "otra", nombre: "Ana" }] }), ajustes, AHORA);
  ok("los regalones de personas que no están en el respaldo se quitan", "estado" in otraFamilia && otraFamilia.estado.regalones?.length === 0 && otraFamilia.estado.energia?.length === 0);
  ok("nombres para los avisos", NOMBRES_COLECCION.regalones === "los regalones" && NOMBRES_COLECCION.energia === "la energía de los regalones");
  igual("«Deshacer» del respaldo ve un cambio en la energía", cambiadasDesde(conRegalones, { ...conRegalones, energia: [] }), ["energia"]);
});

seccion("4. «Empezar mi familia», «Volver a los datos de ejemplo» y el ejemplo");
await caso("familia", () => {
  ok("son opcionales (si no vienen, se conservan) y claves de datos", ["regalones", "energia"].every((c) => (COLECCIONES_OPCIONALES as readonly string[]).includes(c) && (CLAVES as readonly string[]).includes(c)));
  const f = familiaNueva("Familia Pérez", ["Ana", "Juan"], ajustes);
  ok("familia nueva: regalones y energía vacíos (no hereda los de este equipo)", f.regalones?.length === 0 && f.energia?.length === 0);
  // Alimentos de la casa (13 dic 2026): menos los alimentos, que parten con la lista sugerida (opcionalesNuevas).
  ok("familia nueva: todas las opcionales con valor; vacías menos los alimentos", COLECCIONES_OPCIONALES.every((c) => Array.isArray(f[c]) && (c === "alimentos" ? f[c]!.length > 0 : f[c]!.length === 0)));
  igual("opcionalesVacias trae todas las opcionales (lo usa «Volver a los datos de ejemplo»)", Object.keys(opcionalesVacias()).sort(), [...COLECCIONES_OPCIONALES].sort());
  ok("los datos de ejemplo NO traen regalones (apagado)", !("regalones" in ej) && !("energia" in ej) && regalonesActivos(ej).length === 0);
  const volver = { ...ej, ...opcionalesVacias() };
  ok("«Volver a los datos de ejemplo» los deja vacíos", volver.regalones.length === 0 && volver.energia.length === 0);
});

seccion("5. El equipo (localStorage) y reemplazar todo");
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
  await repo.reemplazarTodo({ ...ej, regalones: [PUDU], energia: [] });
  ok("se guardan en el equipo", memoria.has(PREFIJO + "regalones") && memoria.has(PREFIJO + "energia"));
  await repo.reemplazarTodo(json(ej)); // un respaldo de antes
  const cargado = await repo.cargar();
  ok("cargar un respaldo sin regalones no los borra", cargado?.regalones?.[0]?.nombre === "Pudú", cargado && Object.keys(cargado));
  await repo.reemplazarTodo({ ...ej, ...opcionalesVacias() });
  ok("«Volver a los datos de ejemplo» los vacía", (await repo.cargar())?.regalones?.length === 0);
});

seccion("6. La nube de verdad: dos equipos marcan tareas de dos niños a la vez");
const handler = (await import("@/netlify/functions/api-datos.mts")).default as unknown as (req: Request, ctx: unknown) => Promise<Response>;
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(entrada), "http://sitio.test");
  const req = new Request(url, init);
  const clave = /^\/api\/datos\/([^/]+)$/.exec(url.pathname)?.[1];
  return handler(req, { params: clave ? { clave } : {} });
}) as typeof fetch;
// Demoras al azar en Blobs: así los dos equipos se cruzan de verdad (uno lee mientras el otro escribe).
let semilla = 5;
const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
(globalThis as { __blobsHook?: unknown }).__blobsHook = async () => {
  if (azar() < 0.5) await new Promise((r) => setTimeout(r, Math.floor(azar() * 4)));
};

/** Un equipo: su repositorio de la nube y su estado, con el mismo «actualizar» que lib/store.tsx (409 → rehacer encima). */
class Equipo {
  estado!: EstadoApp;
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
        if (e instanceof ConflictoVersion && intento < 30) { // (la app reintenta 4 veces; aquí hay 10 toques a la vez)
          this.estado = { ...this.estado, [clave]: normalizarGuardado({ [clave]: e.datos } as Partial<EstadoApp>, ajustes)[clave] };
          continue;
        }
        throw e;
      }
    }
  }
  /** Lo que hace VistaTareas → marcar. */
  async marcar(t: Tarea, hoy: string, quienId?: string) {
    const p = planMarcar(this.estado, this.estado.tareas.find((x) => x.id === t.id)!, hoy, { quienId, ahoraIso: new Date().toISOString(), nuevoId: (x) => `${x}_${Math.random().toString(36).slice(2, 9)}` });
    if (p.preguntar) return "preguntar";
    // Como VistaTareas: tareas y estrellas a la vez; la energía, cuando la tarea quedó guardada.
    const guardada = this.actualizar("tareas", p.tareas);
    const estrellas = p.estrellas && this.actualizar("estrellas", p.estrellas);
    if ((await guardada) && p.energia) await this.actualizar("energia", p.energia);
    await estrellas;
    return p.festejo ?? "";
  }
}

const HOY = new Date().toLocaleDateString("en-CA", { timeZone: "America/Santiago" });
await caso("dos equipos", async () => {
  reiniciarBlobs();
  const FAM = "fregalones";
  await C.almacen().setJSON(`acceso/${FAM}`, { familia: { id: FAM, nombre: "Familia de prueba" }, equipos: {}, versiones: {} });
  const sesion = async (n: string) => {
    const { token, equipoId } = await C.nuevoEquipo(FAM, n);
    return { token, equipoId, familia: { id: FAM, nombre: "Familia de prueba" } };
  };
  const pared = new Equipo(new RepositorioNube(await sesion("Pared")));
  const celu = new Equipo(new RepositorioNube(await sesion("Celular")));
  const tareas: Tarea[] = [];
  for (let i = 0; i < 6; i++) {
    tareas.push({ id: `ts${i}`, titulo: `Sofía ${i}`, miembroId: "sofi", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: i % 2 ? "diaria" : "nunca", hechas: i % 2 ? [] : undefined });
    tareas.push({ id: `tt${i}`, titulo: `Tomás ${i}`, miembroId: "tomi", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: i % 2 ? "nunca" : "diaria", hechas: i % 2 ? undefined : [], estrellas: i % 3 ? 1 : undefined });
  }
  const desde = new Date(Date.now() - 3600_000).toISOString();
  await pared.repo.reemplazarTodo({ ...ej, miembros: MIEMBROS, tareas, estrellas: [], regalones: [{ ...PUDU, desde }, { ...ZORRO, desde }], energia: [] });
  await pared.cargar();
  await celu.cargar();
  ok("los dos equipos ven los dos regalones", regalonesActivos(pared.estado).length === 2 && regalonesActivos(celu.estado).length === 2);

  // Sofía en la pared y Tomás en el celular marcan sus 6 tareas a la vez (cada uno, una tras otra en su equipo).
  const serie = async (e: Equipo, l: Tarea[]) => {
    for (const t of l) await e.marcar(t, HOY);
  };
  await Promise.all([serie(pared, tareas.filter((t) => t.miembroId === "sofi")), serie(celu, tareas.filter((t) => t.miembroId === "tomi"))]);
  await pared.cargar();
  await celu.cargar();
  const nube = (await C.leerColeccion(FAM, "energia"))!.datos as MovimientoEnergia[];
  igual("en la nube: 6 de energía para cada uno (nadie pisó al otro)", [nube.filter((m) => m.miembroId === "sofi").length, nube.filter((m) => m.miembroId === "tomi").length], [6, 6]);
  const tNube = (await C.leerColeccion(FAM, "tareas"))!.datos as Tarea[];
  ok("y las 12 tareas quedaron hechas", tNube.every((t) => hechaEn(t, HOY)), tNube.filter((t) => !hechaEn(t, HOY)).map((t) => t.id));
  const eP = [energiaDe(PUDU && { ...PUDU, desde }, pared.estado.energia!), energiaDe({ ...ZORRO, desde }, pared.estado.energia!)];
  const eC = [energiaDe({ ...PUDU, desde }, celu.estado.energia!), energiaDe({ ...ZORRO, desde }, celu.estado.energia!)];
  igual("la energía queda igual en los dos equipos (100 y 100: 60 + 6 × 15, hasta 100)", [eP, eC], [
    [100, 100],
    [100, 100],
  ]);
  const est = (await C.leerColeccion(FAM, "estrellas"))!.datos as { miembroId: string; cantidad: number }[];
  igual("las estrellas, como siempre (sólo las de Tomás con ⭐)", est.reduce((s, m) => s + m.cantidad, 0), tareas.filter((t) => t.estrellas).length);

  // Ahora desmarcan 3 cada uno a la vez: la energía cuadra en los dos.
  await Promise.all([serie(pared, tareas.filter((t) => t.miembroId === "sofi").slice(0, 3)), serie(celu, tareas.filter((t) => t.miembroId === "tomi").slice(0, 3))]);
  await pared.cargar();
  await celu.cargar();
  const nube2 = (await C.leerColeccion(FAM, "energia"))!.datos as MovimientoEnergia[];
  igual("desmarcar a la vez quita justo esa energía (3 y 3)", [nube2.filter((m) => m.miembroId === "sofi").length, nube2.filter((m) => m.miembroId === "tomi").length], [3, 3]);
  igual("los dos equipos ven la misma energía", JSON.stringify(pared.estado.energia), JSON.stringify(celu.estado.energia));

  // La misma tarea de «Quien pueda» marcada en los dos equipos para Sofía: una sola vez.
  const qp: Tarea = { id: "tq", titulo: "Sacar la basura", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: "diaria", hechas: [] };
  await pared.actualizar("tareas", (l) => [...l, qp]);
  await celu.cargar();
  const [r1, r2] = await Promise.all([pared.marcar(qp, HOY), celu.marcar(qp, HOY)]);
  igual("«Quien pueda» sin estrellas con regalones pregunta quién la hizo (en los dos)", [r1, r2], ["preguntar", "preguntar"]);
  await Promise.all([pared.marcar(qp, HOY, "sofi"), celu.marcar(qp, HOY, "sofi")]);
  const nube3 = (await C.leerColeccion(FAM, "energia"))!.datos as MovimientoEnergia[];
  igual("marcada para Sofía en dos equipos a la vez: le da energía una sola vez", nube3.filter((m) => m.ref === `tq|${HOY}`).length, 1);

  // 60 marcas y desmarcas al azar desde los dos equipos, de a 10 toques sin esperar (también la misma tarea dos veces
  // seguidas): al final, la energía de cada uno corresponde a sus tareas hechas.
  for (let k = 0; k < 6; k++) {
    await pared.cargar();
    await celu.cargar();
    const lote = Array.from({ length: 10 }, () => tareas[Math.floor(azar() * tareas.length)]);
    await Promise.all(lote.map((t, i) => (i % 2 ? pared : celu).marcar(t, HOY)));
  }
  const tFin = (await C.leerColeccion(FAM, "tareas"))!.datos as Tarea[];
  const eFin = (await C.leerColeccion(FAM, "energia"))!.datos as MovimientoEnergia[];
  const esperado = (quien: string) => tFin.filter((t) => t.miembroId === quien && hechaEn(t, HOY)).length;
  // Lo que vale: la energía de tareas que siguen hechas (si dos toques de la misma tarea se cruzan, la tarea y su
  // energía pueden quedar en distinto orden en la nube; energiaVigente lo deja cuadrado).
  const vale = energiaVigente(eFin, tFin);
  const tiene = (quien: string) => vale.filter((m) => m.miembroId === quien && m.ref !== `tq|${HOY}`).length;
  igual("después de 60 toques al azar en los dos equipos: una energía por cada tarea hecha", [tiene("sofi"), tiene("tomi")], [esperado("sofi"), esperado("tomi")]);
  const sobran = eFin.length - vale.length;
  ok(`…(${sobran} movimientos de toques cruzados quedaron guardados sin valer)`, sobran >= 0);
  await pared.cargar();
  await celu.cargar();
  const ver = (e: Equipo) => ["sofi", "tomi"].map((q) => estadoRegalon(regalonesActivos(e.estado).find((r) => r.miembroId === q)!, e.estado).hoy);
  igual("y los dos equipos muestran lo mismo (tareas de hoy de cada regalón)", ver(pared), ver(celu));
  const tq = tFin.find((t) => t.id === "tq")!;
  igual("…que son las tareas hechas hoy de cada uno (Sofía, también la de «Quien pueda»)", ver(pared), [esperado("sofi") + (hechaEn(tq, HOY) ? 1 : 0), esperado("tomi")]);
});

seccion("7. Un equipo con la versión publicada (no conoce los regalones)");
await caso("viejo", async () => {
  const FAM = "fregalones";
  const { token } = await C.nuevoEquipo(FAM, "Pared publicada");
  const auth = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  const antesReg = JSON.stringify((await C.leerColeccion(FAM, "regalones"))!.datos);
  const antesEne = JSON.stringify((await C.leerColeccion(FAM, "energia"))!.datos);
  // Lee como la versión publicada: las colecciones de su lista (sin regalones ni energía).
  const viejas = CLAVES.filter((c) => c !== "regalones" && c !== "energia");
  const g = (await (await fetch(`/api/datos?claves=${viejas.join(",")}`, { headers: auth })).json()) as { colecciones: Record<string, { datos: unknown; version: number }> };
  ok("pide sólo lo que conoce y no recibe regalones", !("regalones" in g.colecciones) && !("energia" in g.colecciones));
  // Marca una tarea (guarda la colección entera de tareas, con esquema 3 como la versión publicada).
  const t = g.colecciones.tareas;
  const tareas = (t.datos as Tarea[]).map((x) => (x.id === "ts0" ? { ...x, hecha: !x.hecha } : x));
  const r = await fetch("/api/datos/tareas", { method: "PUT", headers: auth, body: JSON.stringify({ datos: tareas, versionBase: t.version, esquema: 3 }) });
  ok("guarda sus tareas (200)", r.status === 200, r.status);
  // Reemplaza todo (cargar un respaldo, datos de ejemplo): manda sólo sus colecciones.
  const todo: Record<string, unknown> = {};
  for (const c of viejas) todo[c] = (g.colecciones[c]?.datos ?? (c === "ajustes" ? ajustes : c === "plan" ? {} : [])) as unknown;
  const r2 = await fetch("/api/datos", { method: "PUT", headers: auth, body: JSON.stringify({ estado: todo, esquema: 3 }) });
  ok("reemplaza todo (200)", r2.status === 200, r2.status);
  ok("los regalones y su energía siguen intactos", JSON.stringify((await C.leerColeccion(FAM, "regalones"))!.datos) === antesReg && JSON.stringify((await C.leerColeccion(FAM, "energia"))!.datos) === antesEne);
  const sinClaves = (await (await fetch("/api/datos", { headers: auth })).json()) as { colecciones: Record<string, unknown> };
  ok("si pide todo (sin lista), recibe también las nuevas (su normalizar las ignora: no las guarda de vuelta)", "regalones" in sinClaves.colecciones && "energia" in sinClaves.colecciones);
  // Lo que marcó la versión publicada no le dio energía (límite de la transición, ver README).
  const ts0 = ((await C.leerColeccion(FAM, "tareas"))!.datos as Tarea[]).find((x) => x.id === "ts0")!;
  const eneTs0 = ((await C.leerColeccion(FAM, "energia"))!.datos as MovimientoEnergia[]).filter((m) => m.ref === "ts0");
  ok("límite de la transición: lo que cambia la versión publicada no toca la energía", eneTs0.length === JSON.parse(antesEne).filter((m: MovimientoEnergia) => m.ref === "ts0").length, { hecha: ts0.hecha, eneTs0 });
});

(globalThis as { __blobsHook?: unknown }).__blobsHook = undefined;
fin();
