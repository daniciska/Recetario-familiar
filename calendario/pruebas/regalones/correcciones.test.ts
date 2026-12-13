// 🐾 Regalones: los casos que encontraron las verificadoras (lógica y datos) y sus arreglos, sin navegador.
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/regalones/correcciones.test.ts
//
// 1. Dos toques casi juntos en el mismo equipo (marcar y desmarcar antes de que vuelva el guardado): no queda energía
//    guardada que no vale, y si queda (un equipo con la versión publicada que desmarcó), borrar la tarea o pasarla a
//    repetida no la hace contar.
// 2. Volver a adoptar el mismo día parte de cero (se compara el instante, no el día) y un equipo con el reloj
//    adelantado no deja sin energía las tareas de hoy.
// 3. Una tarea que va de una vez a repetida y de vuelta (o al revés) no pierde la energía ganada.
// 4. Un respaldo enorme no se cae; un nombre hecho sólo de caracteres invisibles es el del animal.
// 5. El festejo: con regalón, todo junto cuando la tarea y la energía se guardaron (sin red, nada); sin regalón, las
//    estrellas al tiro como antes.
import {
  MARGEN_RELOJ_MS,
  compactarEnergia,
  energiaAlEditar,
  energiaDe,
  energiaVigente,
  estadoRegalon,
  hayEnergiaQueNoVale,
  inicioRegalon,
  moverEnergia,
  nombreRegalon,
  sinEnergiaDe,
  sinEnergiaQueNoVale,
  tareasHechas,
} from "@/lib/regalones";
import { hechaEn, planEditar, planMarcar, refDe } from "@/lib/tareas";
import { normalizarGuardado, normalizarRespaldo } from "@/lib/datos/normalizar";
import { estadoEjemplo } from "@/lib/ejemplo";
import type { EstadoApp, Miembro, MovimientoEnergia, Regalon, Tarea } from "@/lib/datos/tipos";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

const T = (iso: string) => Date.parse(iso);
const MIEMBROS: Miembro[] = [
  { id: "sofi", nombre: "Sofía", color: "#F4B6C2", emoji: "👧" },
  { id: "tomi", nombre: "Tomás", color: "#B5D8F0", emoji: "👦" },
];
const BELLOTITA: Regalon = { id: "reg_1", miembroId: "sofi", animal: "pudu", nombre: "Bellotita", desde: "2026-12-10T10:00:00-03:00" };
const AJ = estadoEjemplo().ajustes;
const HOY = "2026-12-12";
const AHORA = T("2026-12-12T18:00:00-03:00");
const base = (extra: Partial<EstadoApp> = {}): EstadoApp =>
  ({ version: 1, ajustes: { ...AJ, nocheDesde: "21:00", nocheHasta: "07:00" }, miembros: MIEMBROS, eventos: [], recetas: [], plan: {}, compras: [], tareas: [], premios: [], estrellas: [], ...extra }) as EstadoApp;
let nIds = 0;
const nuevoId = (x: string) => `${x}_${++nIds}`;
const ropa: Tarea = { id: "t-ropa", titulo: "Recoger la ropa", miembroId: "sofi", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: "nunca" };
const cama: Tarea = { id: "t-cama", titulo: "Hacer la cama", miembroId: "sofi", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: "diaria", hechas: [], estrellas: 1 };
const bellotita = (e: Pick<EstadoApp, "energia" | "tareas" | "ajustes">, ahora = AHORA) => {
  const r = estadoRegalon(BELLOTITA, e, ahora);
  return { energia: r.energia, tareas: r.tareas };
};

/**
 * Un equipo, como VistaTareas.marcar: al tocar, la tarea (y las estrellas) cambian al tiro en lo que ve el equipo;
 * la energía va cuando vuelve el guardado de la tarea, con lo que el equipo ve en ese momento (energiaAlGuardar).
 * `antes`: como era antes de este arreglo (la energía de la marca se guardaba siempre, y desmarcar quitaba lo que se
 * veía al tocar). `atrasado`: la pantalla todavía no muestra lo último (el plan se calcula con lo de antes).
 */
function equipo(e0: EstadoApp, antes = false) {
  let local = e0;
  let pantalla = e0;
  const esperando = new Map<number, () => void>();
  let n = 0;
  return {
    get local() {
      return local;
    },
    tocar(id: string, { atrasado = false } = {}) {
      const ve = atrasado ? pantalla : local;
      const t = ve.tareas.find((x) => x.id === id)!;
      const p = planMarcar(ve, t, HOY, { ahoraIso: new Date(AHORA).toISOString(), nuevoId });
      if (p.preguntar) throw new Error("pregunta");
      pantalla = local;
      local = { ...local, tareas: p.tareas(local.tareas), ...(p.estrellas ? { estrellas: p.estrellas(local.estrellas) } : {}) };
      const k = n++;
      esperando.set(k, () => {
        pantalla = local;
        const f = antes ? (p.energia ?? null) : (p.energiaAlGuardar?.(local) ?? null);
        if (f) local = { ...local, energia: f(local.energia) };
      });
      return k;
    },
    vuelve(k: number) {
      esperando.get(k)!();
      esperando.delete(k);
    },
    pendientes: () => [...esperando.keys()],
  };
}

seccion("1. Dos toques casi juntos (marcar y desmarcar) y después borrar o pasar a repetida");
await caso("doble toque", () => {
  const e0 = base({ tareas: [ropa, cama], regalones: [BELLOTITA], energia: [] });
  const antes = bellotita(e0);
  for (const orden of [
    [0, 1],
    [1, 0],
  ]) {
    const eq = equipo(e0);
    eq.tocar("t-ropa");
    eq.tocar("t-ropa");
    for (const k of orden) eq.vuelve(k);
    const l = eq.local;
    ok(`marcar y desmarcar (vuelven ${orden.join(", ")}): la tarea queda sin marcar y sin energía guardada`, !l.tareas[0].hecha && !(l.energia ?? []).length, l.energia);
    // Borrar la tarea pendiente: Bellotita sigue igual (antes ganaba 15 y crecía 1 tarea).
    const sinTarea = { ...l, tareas: l.tareas.filter((t) => t.id !== "t-ropa") };
    igual(`…y al borrarla Bellotita sigue igual (vuelven ${orden.join(", ")})`, bellotita(sinTarea), antes);
  }
  // Como era antes: la energía quedaba colgando y al borrar la tarea volvía a contar.
  const viejo = equipo(e0, true);
  viejo.tocar("t-ropa");
  viejo.tocar("t-ropa");
  viejo.vuelve(0);
  viejo.vuelve(1);
  const colgando = viejo.local.energia ?? [];
  ok("(como era antes: quedaba energía guardada de una tarea sin marcar)", colgando.length === 1 && !viejo.local.tareas[0].hecha);
  const sinTarea = { ...viejo.local, tareas: viejo.local.tareas.filter((t) => t.id !== "t-ropa") };
  ok("(…y al borrar la tarea Bellotita ganaba 15 y 1 tarea)", bellotita(sinTarea).energia === antes.energia + 15 && bellotita(sinTarea).tareas === 1);
  // EditorTarea → Borrar: con la tarea de antes de borrarla, esa energía se quita (la ganada se queda).
  ok("borrar: hay energía que no vale", hayEnergiaQueNoVale(colgando, ropa));
  const limpia = sinEnergiaQueNoVale(colgando, ropa);
  igual("borrar: se quita y Bellotita sigue igual", bellotita({ ...sinTarea, energia: limpia }), antes);
  const hecha = { ...ropa, hecha: true };
  ok("borrar una tarea hecha: su energía ganada se queda", sinEnergiaQueNoVale(colgando, hecha) === colgando && !hayEnergiaQueNoVale(colgando, hecha));
  ok("borrar sin energía (sin regalones): no se guarda nada", !hayEnergiaQueNoVale(undefined, ropa) && !hayEnergiaQueNoVale([], ropa));
  // La de otra tarea o persona no se toca.
  const otra: MovimientoEnergia = { id: "ene_otra", miembroId: "tomi", fecha: "2026-12-12T12:00:00-03:00", ref: "t-ropa2" };
  igual("borrar: la energía de otras tareas no se toca (aunque su id empiece igual)", sinEnergiaQueNoVale([...colgando, otra], ropa), [otra]);
});

await caso("desmarcar y marcar casi juntos; tres toques; un toque lento", () => {
  const hecha = { ...ropa, hecha: true };
  const e1: MovimientoEnergia = { id: "ene_1", miembroId: "sofi", fecha: "2026-12-12T12:00:00-03:00", ref: "t-ropa" };
  const e0 = base({ tareas: [hecha], regalones: [BELLOTITA], energia: [e1] });
  for (const orden of [
    [0, 1],
    [1, 0],
  ]) {
    const eq = equipo(e0);
    eq.tocar("t-ropa");
    eq.tocar("t-ropa");
    for (const k of orden) eq.vuelve(k);
    const l = eq.local;
    ok(`desmarcar y marcar (vuelven ${orden.join(", ")}): queda hecha con una sola energía`, l.tareas[0].hecha && (l.energia ?? []).length === 1, l.energia);
  }
  // Un toque lento: la energía de la marca se guardó, pero la pantalla todavía no la mostraba al desmarcar.
  const e2 = base({ tareas: [ropa], regalones: [BELLOTITA], energia: [] });
  const eq = equipo(e2);
  const a = eq.tocar("t-ropa");
  eq.vuelve(a);
  const b = eq.tocar("t-ropa", { atrasado: true });
  eq.vuelve(b);
  ok("toque lento con la pantalla atrasada: desmarcar quita la energía que se guardó recién", !eq.local.tareas[0].hecha && !(eq.local.energia ?? []).length, eq.local.energia);
});

await caso("toques al azar en un equipo (2 a 4 toques, guardados que vuelven en cualquier orden)", () => {
  let semilla = 3;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let malos: unknown[] = [];
  let colgabanAntes = 0;
  const N = 600;
  for (let i = 0; i < N; i++) {
    const t0 = azar() < 0.5 ? ropa : cama;
    const inicioHecha = azar() < 0.5;
    const ref = refDe(t0, HOY);
    const t = t0.repetir === "diaria" ? { ...t0, hechas: inicioHecha ? [HOY] : [] } : { ...t0, hecha: inicioHecha };
    const e0 = base({ tareas: [t], regalones: [BELLOTITA], energia: inicioHecha ? [{ id: "ene_0", miembroId: "sofi", fecha: "2026-12-12T09:00:00-03:00", ref }] : [] });
    const toques = 2 + Math.floor(azar() * 3);
    const guion: ("t" | "v")[] = [];
    // Un guion al azar: cada toque, y su guardado que vuelve en algún momento después.
    let porVolver = 0;
    let quedan = toques;
    while (quedan || porVolver) {
      if (quedan && (!porVolver || azar() < 0.6)) {
        guion.push("t");
        quedan--;
        porVolver++;
      } else {
        guion.push("v");
        porVolver--;
      }
    }
    const atrasos = guion.map(() => azar() < 0.4);
    const elegir = guion.map(() => azar());
    const correr = (antes: boolean) => {
      const eq = equipo(e0, antes);
      guion.forEach((g, j) => {
        if (g === "t") eq.tocar(t.id, { atrasado: atrasos[j] });
        else {
          const p = eq.pendientes();
          eq.vuelve(p[Math.floor(elegir[j] * p.length)]);
        }
      });
      return eq.local;
    };
    const l = correr(false);
    const hecha = hechaEn(l.tareas[0], HOY);
    const suya = (l.energia ?? []).filter((m) => m.ref === ref);
    if (!(hecha ? suya.length === 1 : suya.length === 0) && malos.length < 3) malos.push({ t, inicioHecha, guion, atrasos, hecha, suya });
    const v = correr(true);
    const suyaAntes = (v.energia ?? []).filter((m) => m.ref === ref);
    if (!hechaEn(v.tareas[0], HOY) && suyaAntes.length) colgabanAntes++;
  }
  ok(`${N} series de toques al azar: hecha ⇒ una sola energía; sin marcar ⇒ ninguna guardada`, malos.length === 0, malos);
  ok(`…(como era antes, en ${colgabanAntes} quedaba energía guardada de una tarea sin marcar)`, colgabanAntes > 0);
});

await caso("varios equipos a la vez, con la energía decidida al volver el guardado", () => {
  // Como 9b de logica.test.ts, pero con energiaAlGuardar: cada equipo decide su energía con lo que ve al volver su
  // guardado (la nube de ese momento con su cambio encima, sin la energía que no ha recibido).
  const permutaciones = <X,>(l: X[]): X[][] => (l.length <= 1 ? [l] : l.flatMap((x, i) => permutaciones([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r])));
  let semilla = 9;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let casos = 0;
  const malos: unknown[] = [];
  const ZORRO: Regalon = { id: "reg_2", miembroId: "tomi", animal: "zorro", nombre: "Darwin", desde: "2026-12-10T10:00:00-03:00" };
  for (let k = 0; k < 300; k++) {
    const repetida = azar() < 0.5;
    const t0: Tarea = repetida ? { ...cama, estrellas: undefined } : ropa;
    const ref = refDe(t0, HOY);
    const conEstado = (h: boolean): Tarea => (repetida ? { ...t0, hechas: h ? [HOY] : [] } : { ...t0, hecha: h });
    const inicioHecha = azar() < 0.5;
    const e1: MovimientoEnergia = { id: "ene_ini", miembroId: "sofi", fecha: "2026-12-12T09:00:00-03:00", ref };
    const nube0 = base({ tareas: [conEstado(inicioHecha)], regalones: [BELLOTITA, ZORRO], energia: inicioHecha ? [e1] : [] });
    const n = 2 + Math.floor(azar() * 2);
    const equipos = Array.from({ length: n }, () => {
      const ve = azar() < 0.5 ? base({ tareas: [conEstado(!inicioHecha)], regalones: [BELLOTITA, ZORRO], energia: !inicioHecha ? [e1] : [] }) : nube0;
      const p = planMarcar(ve, ve.tareas[0], HOY, { ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId });
      return p.preguntar ? null : { ve, p };
    }).filter((x): x is NonNullable<typeof x> => !!x);
    for (const ordenT of permutaciones(equipos.map((_, i) => i)))
      for (const ordenE of permutaciones(equipos.map((_, i) => i))) {
        casos++;
        let tareas = nube0.tareas;
        const despues: Tarea[][] = [];
        for (const i of ordenT) despues[i] = tareas = equipos[i].p.tareas(tareas);
        let energia = nube0.energia ?? [];
        for (const i of ordenE) {
          const { ve, p } = equipos[i];
          if (p.preguntar) continue;
          const f = p.energiaAlGuardar?.({ tareas: despues[i], energia: ve.energia });
          if (f) energia = f(energia);
        }
        const hecha = hechaEn(tareas[0], HOY);
        const vale = energiaVigente(energia, tareas).filter((m) => m.ref === ref);
        if (!(hecha ? vale.length === 1 : vale.length === 0) && malos.length < 3) malos.push({ k, repetida, inicioHecha, ordenT, ordenE, hecha, vale });
      }
  }
  ok(`${casos} órdenes de 300 casos (2 y 3 equipos): hecha ⇒ una sola energía que vale; sin marcar ⇒ ninguna`, malos.length === 0, malos);
});

await caso("de una vez a repetida sin hacerla, con energía que no vale (de un equipo con la versión publicada)", () => {
  const colgando: MovimientoEnergia[] = [{ id: "ene_c", miembroId: "sofi", fecha: "2026-12-12T11:00:00-03:00", ref: "t-ropa" }];
  const e0 = base({ tareas: [ropa], regalones: [BELLOTITA], energia: colgando });
  const antes = bellotita(e0);
  const p = planEditar(e0, ropa, { ...ropa, repetir: "diaria" }, HOY);
  ok("planEditar trae qué hacer con la energía", !!p.energia && !hechaEn(p.limpio, HOY));
  const energia = p.energia!(e0.energia);
  igual("…la que no valía se quita y Bellotita sigue igual", bellotita({ ...e0, tareas: [p.limpio], energia }), antes);
  ok("(sin quitarla, con la tarea repetida volvía a contar)", bellotita({ ...e0, tareas: [p.limpio] }).energia === antes.energia + 15);
  // Sin regalones (sin energía): exactamente como antes, no se toca.
  ok("sin energía de esa tarea: planEditar no toca la energía", planEditar(base({ tareas: [ropa] }), ropa, { ...ropa, repetir: "diaria" }, HOY).energia === null);
});

seccion("2. Desde cuándo cuenta la energía de un regalón (el instante en que se adoptó)");
await caso("adoptar", () => {
  // I1: un equipo quita el regalón (y su energía) mientras otro marca; la energía de ese otro llega después.
  const huerfana: MovimientoEnergia = { id: "ene_h", miembroId: "sofi", fecha: "2026-12-12T17:00:00.000Z", ref: "t-cama|2026-12-12" };
  const tareas = [{ ...cama, hechas: [HOY] }];
  const nuevo: Regalon = { id: "reg_2", miembroId: "sofi", animal: "zorro", nombre: "Darwin", desde: "2026-12-12T18:00:00.000Z" };
  const r = estadoRegalon(nuevo, { energia: sinEnergiaDe([], "sofi").concat(huerfana), tareas, ajustes: AJ }, T("2026-12-12T16:00:00-03:00"));
  igual("adoptado de nuevo el mismo día: parte de cero (60 y 0 tareas), sin la energía de antes", { energia: r.energia, tareas: r.tareas }, { energia: 60, tareas: 0 });
  // Lo marcado después de adoptarlo sí cuenta, aunque el reloj de ese equipo esté un poco atrasado.
  const despues: MovimientoEnergia = { id: "ene_d", miembroId: "sofi", fecha: new Date(T(nuevo.desde) - 2 * 60_000).toISOString(), ref: "t-x" };
  ok("…lo marcado con un reloj 2 minutos atrasado cuenta", energiaDe(nuevo, [despues], T("2026-12-12T16:00:00-03:00")) === 75);
  const muyAntes: MovimientoEnergia = { ...despues, fecha: new Date(T(nuevo.desde) - MARGEN_RELOJ_MS - 60_000).toISOString() };
  ok("…lo de antes del margen de los relojes, no", energiaDe(nuevo, [muyAntes], T("2026-12-12T16:00:00-03:00")) === 60);
  // J1: el equipo que lo adoptó tenía el reloj 2 días adelantado.
  const adelantado: Regalon = { ...BELLOTITA, desde: "2026-12-14T18:00:00-03:00" };
  const hoy: MovimientoEnergia = { id: "ene_j", miembroId: "sofi", fecha: "2026-12-12T17:00:00-03:00", ref: "t|2026-12-12" };
  igual("reloj adelantado al adoptar: las tareas de hoy dan energía (75) y cuentan para crecer", { e: energiaDe(adelantado, [hoy], AHORA), n: tareasHechas(adelantado, [hoy], AHORA) }, { e: 75, n: 1 });
  igual("…cuenta desde el comienzo de hoy", inicioRegalon(adelantado.desde, AHORA), { dia: HOY, ms: -Infinity });
  // Lo de días antes de adoptarlo sigue sin contar, y lo de días después sí (como antes).
  const ayer: MovimientoEnergia = { id: "ene_y", miembroId: "sofi", fecha: "2026-12-09T12:00:00-03:00", ref: "t-a" };
  const manana: MovimientoEnergia = { id: "ene_m", miembroId: "sofi", fecha: "2026-12-11T12:00:00-03:00", ref: "t-b" };
  ok("lo del día antes de adoptarlo no cuenta; lo del día después sí", tareasHechas(BELLOTITA, [ayer, manana], AHORA) === 1);
});

seccion("3. De una vez a repetida y de vuelta: la energía ganada no se pierde");
await caso("una vez → repetida → una vez (D5)", () => {
  const tv: Tarea = { ...ropa, id: "tv", hecha: true };
  const e11: MovimientoEnergia = { id: "e11", miembroId: "sofi", fecha: "2026-12-11T15:00:00-03:00", ref: "tv" };
  let e = base({ tareas: [tv], regalones: [BELLOTITA], energia: [e11] });
  const total = () => tareasHechas(BELLOTITA, energiaVigente(e.energia ?? [], e.tareas), T("2026-12-14T12:00:00-03:00"));
  const editar = (repetir: Tarea["repetir"], hoy: string) => {
    const t = e.tareas[0];
    const p = planEditar(e, t, { ...t, repetir }, hoy);
    e = { ...e, tareas: [p.limpio], energia: p.energia ? p.energia(e.energia) : e.energia };
  };
  igual("hecha el 11 (de una vez): 1 tarea", total(), 1);
  editar("diaria", "2026-12-12");
  ok("el 12 a «Todos los días»: hoy pendiente y la energía del 11 sigue valiendo", !hechaEn(e.tareas[0], "2026-12-12") && total() === 1);
  editar("nunca", "2026-12-13");
  ok("el 13 de vuelta a «Una vez» (pendiente): la energía del 11 sigue valiendo", !e.tareas[0].hecha && total() === 1, e.energia);
  editar("diaria", "2026-12-14");
  ok("el 14 otra vez a «Todos los días»: sigue valiendo", !hechaEn(e.tareas[0], "2026-12-14") && total() === 1, { tarea: e.tareas[0], energia: e.energia });
  const leida = normalizarGuardado({ miembros: MIEMBROS, tareas: e.tareas, energia: e.energia } as never, AJ, T("2026-12-14T12:00:00-03:00"));
  ok("…y al volver a leer (normalizar) también", tareasHechas(BELLOTITA, energiaVigente(leida.energia ?? [], leida.tareas), T("2026-12-14T12:00:00-03:00")) === 1);
});

await caso("hecha el 11 de una vez, repetida y hecha el 12, de vuelta a una vez el 12 (K1)", () => {
  const tk: Tarea = { ...ropa, id: "tk", hecha: true };
  let e = base({ tareas: [tk], regalones: [BELLOTITA], energia: [{ id: "e11", miembroId: "sofi", fecha: "2026-12-11T15:00:00-03:00", ref: "tk" }] });
  const p1 = planEditar(e, tk, { ...tk, repetir: "diaria" }, HOY);
  e = { ...e, tareas: [p1.limpio], energia: p1.energia ? p1.energia(e.energia) : e.energia };
  const pm = planMarcar(e, e.tareas[0], HOY, { ahoraIso: "2026-12-12T18:00:00.000Z", nuevoId });
  if (pm.preguntar) throw new Error("pregunta");
  e = { ...e, tareas: pm.tareas(e.tareas) };
  e = { ...e, energia: pm.energiaAlGuardar!(e)!(e.energia) };
  const p2 = planEditar(e, e.tareas[0], { ...e.tareas[0], repetir: "nunca" }, HOY);
  e = { ...e, tareas: [p2.limpio], energia: p2.energia!(e.energia) };
  const ahora = T("2026-12-12T19:00:00-03:00");
  const antes = tareasHechas(BELLOTITA, energiaVigente(e.energia ?? [], e.tareas), ahora);
  igual("dos tareas hechas (el 11 y el 12), cada una con su ref", { n: antes, refs: (e.energia ?? []).map((m) => m.ref).sort() }, { n: 2, refs: ["tk", "tk|2026-12-11"] });
  const leida = normalizarGuardado({ miembros: MIEMBROS, energia: e.energia } as never, AJ, ahora).energia!;
  igual("al volver a leer (normalizar) no se pierde ninguna", tareasHechas(BELLOTITA, energiaVigente(leida, e.tareas), ahora), 2);
  // moverEnergia sola tampoco deja dos con la misma ref.
  const l: MovimientoEnergia[] = [
    { id: "a", miembroId: "sofi", fecha: "2026-12-11T15:00:00-03:00", ref: "tk" },
    { id: "b", miembroId: "sofi", fecha: "2026-12-12T15:00:00-03:00", ref: "tk|2026-12-12" },
  ];
  igual("moverEnergia: la que ya tenía la ref de la tarea pasa a la de su día", moverEnergia(l, "tk|2026-12-12", "tk").map((m) => m.ref), ["tk|2026-12-11", "tk"]);
  igual("moverEnergia: sin choque, igual que antes", moverEnergia([l[1]], "tk|2026-12-12", "tk").map((m) => m.ref), ["tk"]);
});

await caso("repetida (hecha el 10 y el 11) → una vez → repetida otra vez", () => {
  const tr: Tarea = { ...cama, id: "tr", estrellas: undefined, hechas: ["2026-12-10", "2026-12-11"] };
  let e = base({
    tareas: [tr],
    regalones: [BELLOTITA],
    energia: [
      { id: "e10", miembroId: "sofi", fecha: "2026-12-10T15:00:00-03:00", ref: "tr|2026-12-10" },
      { id: "e11", miembroId: "sofi", fecha: "2026-12-11T15:00:00-03:00", ref: "tr|2026-12-11" },
    ],
  });
  const total = () => tareasHechas(BELLOTITA, energiaVigente(e.energia ?? [], e.tareas), AHORA);
  const editar = (repetir: Tarea["repetir"]) => {
    const t = e.tareas[0];
    const p = planEditar(e, t, { ...t, repetir }, HOY);
    e = { ...e, tareas: [p.limpio], energia: p.energia ? p.energia(e.energia) : e.energia };
  };
  igual("dos días hechos", total(), 2);
  editar("nunca");
  igual("a «Una vez» (pendiente): siguen valiendo", total(), 2);
  editar("diaria");
  igual("de vuelta a «Todos los días»: siguen valiendo (esos días quedan en su historial)", total(), 2);
  ok("…y hoy sigue pendiente", !hechaEn(e.tareas[0], HOY) && e.tareas[0].hechas?.join() === "2026-12-10,2026-12-11", e.tareas[0]);
});

await caso("energiaAlEditar no duplica ni pierde (casos al azar)", () => {
  let semilla = 5;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const elegir = <X,>(l: readonly X[]) => l[Math.floor(azar() * l.length)];
  const dias = ["2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", HOY];
  let malos: unknown[] = [];
  for (let i = 0; i < 500; i++) {
    let e = base({ tareas: [{ ...ropa, id: "tz" }], regalones: [BELLOTITA], energia: [] });
    // Un día al azar a la vez: marcar o editar entre una vez, diaria y algunos días.
    for (const hoy of dias) {
      for (let k = 0; k < 3; k++) {
        const t = e.tareas[0];
        if (azar() < 0.5) {
          const p = planMarcar(e, t, hoy, { ahoraIso: `${hoy}T15:0${k}:00-03:00`, nuevoId });
          if (p.preguntar) continue;
          e = { ...e, tareas: p.tareas(e.tareas), ...(p.estrellas ? { estrellas: p.estrellas(e.estrellas) } : {}) };
          const f = p.energiaAlGuardar?.(e);
          if (f) e = { ...e, energia: f(e.energia) };
        } else {
          const r = elegir(["nunca", "diaria", "dias"] as const);
          const p = planEditar(e, t, { ...t, repetir: r, dias: r === "dias" ? [elegir([0, 3, 5])] : undefined }, hoy);
          e = { ...e, tareas: [p.limpio], energia: p.energia ? p.energia(e.energia) : e.energia };
        }
      }
      // Lo que vale nunca baja al editar ni crece sin marcar: la cuenta de las que valen es la de los días hechos.
    }
    const refs = (e.energia ?? []).map((m) => m.ref);
    const repetidas = refs.length !== new Set(refs).size;
    const leida = normalizarGuardado({ miembros: MIEMBROS, energia: e.energia } as never, AJ, AHORA).energia ?? [];
    if ((repetidas || leida.length !== (e.energia ?? []).length) && malos.length < 3) malos.push({ refs });
  }
  ok("500 historias al azar (marcar y editar en 5 días): nunca dos energías con la misma ref (normalizar no pierde ninguna)", malos.length === 0, malos);
  // Cambiar de una vez a repetida o al revés nunca cambia cuántas valen.
  let distintos = 0;
  for (let i = 0; i < 500; i++) {
    const r1 = elegir(["nunca", "diaria"] as const);
    const hecha = azar() < 0.5;
    const t: Tarea = { ...ropa, id: "tw", repetir: r1, hecha: r1 === "nunca" && hecha, hechas: r1 === "diaria" ? (hecha ? ["2026-12-10", HOY] : ["2026-12-10"]) : undefined };
    const energia: MovimientoEnergia[] = [
      ...(r1 === "nunca" ? [{ id: "x0", miembroId: "sofi", fecha: `${elegir(dias)}T10:00:00-03:00`, ref: "tw" }] : []),
      { id: "x1", miembroId: "sofi", fecha: "2026-12-10T10:00:00-03:00", ref: "tw|2026-12-10" },
      ...(r1 === "diaria" && hecha ? [{ id: "x2", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: `tw|${HOY}` }] : []),
    ];
    const e = base({ tareas: [t], regalones: [BELLOTITA], energia });
    const p = planEditar(e, t, { ...t, repetir: r1 === "nunca" ? "diaria" : "nunca" }, HOY);
    const despues = p.energia ? p.energia(energia) : energia;
    if (energiaVigente(energia, [t]).length !== energiaVigente(despues, [p.limpio]).length) distintos++;
  }
  igual("500 cambios de una vez ↔ repetida: la energía que vale es la misma antes y después", distintos, 0);
  igual("energiaAlEditar sin energía de esa tarea: la misma lista", energiaAlEditar([], ropa, null), []);
});

seccion("4. Datos enormes y nombres invisibles");
await caso("respaldo enorme", () => {
  const M = [{ id: "sofi", nombre: "Sofía", color: "#F4B6C2", emoji: "👧" }];
  const enorme = Array.from({ length: 150_000 }, (_, i) => ({ id: `e${i}`, miembroId: "sofi", fecha: "2026-12-12T12:00:00Z", ref: `t${i}` }));
  let error = "";
  let r: ReturnType<typeof normalizarRespaldo> | null = null;
  try {
    r = normalizarRespaldo({ version: 1, miembros: M, eventos: [], recetas: [], energia: enorme }, AJ);
  } catch (e) {
    error = String(e);
  }
  ok("un respaldo con 150 000 movimientos de energía se lee (antes: «Maximum call stack size exceeded»)", !error && !!r && "estado" in r, error);
  const c = compactarEnergia(enorme as MovimientoEnergia[], AHORA);
  igual("…y lo que creció no se pierde", tareasHechas({ miembroId: "sofi", desde: "2026-01-01T00:00:00Z" }, c, AHORA), 150_000);
});

await caso("nombres invisibles", () => {
  igual("sólo espacios de ancho cero: el del animal", nombreRegalon("​​", "pudu"), "Pudú");
  igual("sólo marcas invisibles y espacios: el del animal", nombreRegalon(" ‍⁠ ﻿ ", "zorro"), "Zorro");
  igual("con letras: se quitan los invisibles de los bordes", nombreRegalon("​Ana​", "pudu"), "Ana");
  igual("un emoji solo sirve de nombre", nombreRegalon("❤️", "pudu"), "❤️");
  const n = normalizarGuardado({ miembros: MIEMBROS, regalones: [{ id: "r", miembroId: "sofi", animal: "pinguino", nombre: "​​", desde: "2026-12-01T10:00:00Z" }] } as never, AJ);
  igual("al leer de la nube o de un respaldo, también", n.regalones?.[0]?.nombre, "Pingüino");
});

seccion("5. El festejo: con regalón, cuando se guardó; sin regalón, como antes");
await caso("festejo", () => {
  const e0 = base({ tareas: [ropa, cama], regalones: [BELLOTITA], energia: [] });
  const p = planMarcar(e0, cama, HOY, { ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId });
  ok("con estrellas y regalón: nada al tiro; todo junto cuando se guarda", !p.preguntar && p.festejoEstrellas === undefined && p.festejo === "+1 ⭐ para Sofía · ⚡ +energía para Bellotita");
  const q = planMarcar(e0, ropa, HOY, { ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId });
  ok("sin estrellas: nada al tiro; la energía cuando se guarda", !q.preguntar && q.festejoEstrellas === undefined && q.festejo === "⚡ +energía para Bellotita");
  // Sin red, la tarea vuelve a quedar sin marcar: la energía no va (VistaTareas tampoco muestra su festejo).
  ok("si la tarea no quedó hecha al volver el guardado, no hay energía que guardar", !q.preguntar && q.energiaAlGuardar!(e0) === null);
  ok("si quedó hecha, sí", !q.preguntar && !!q.energiaAlGuardar!({ ...e0, tareas: q.tareas(e0.tareas) }));
  const sinReg = planMarcar(base({ tareas: [ropa] }), ropa, HOY, { ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId });
  ok("sin regalones: ni energía ni festejo (como antes)", !sinReg.preguntar && !sinReg.energiaAlGuardar && !sinReg.festejo && !sinReg.festejoEstrellas);
  const conEst = planMarcar(base({ tareas: [cama] }), cama, HOY, { ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId });
  ok("sin regalones, con estrellas: se festejan al tiro, como antes", !conEst.preguntar && conEst.festejoEstrellas === "+1 ⭐ para Sofía" && conEst.festejo === "+1 ⭐ para Sofía" && !conEst.energiaAlGuardar);
  const tomas = planMarcar(e0, { ...cama, id: "t-tomas", miembroId: "tomi" }, HOY, { ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId });
  ok("con regalones en la familia pero no el de quien la hizo: las estrellas al tiro", !tomas.preguntar && tomas.festejoEstrellas === tomas.festejo && /⭐/.test(tomas.festejo ?? "") && !tomas.energiaAlGuardar, tomas);
  const des = planMarcar(base({ tareas: [{ ...ropa, hecha: true }] }), { ...ropa, hecha: true }, HOY, { ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId });
  ok("sin regalones, desmarcar no guarda energía", !des.preguntar && des.energiaAlGuardar!({ tareas: [ropa] }) === null);
});

fin();
