// 🐾 Regalones: la lógica pura (lib/regalones.ts) y lo que guarda Tareas al marcar y al editar (lib/tareas.ts).
// Sin navegador. Todo con un «ahora» fijo (fechas de Santiago).
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/regalones/logica.test.ts
import {
  ANIMALES,
  DETALLES,
  ENERGIA,
  ETAPAS,
  GUARDAR_DIAS,
  MAX_ENERGIA,
  MAX_NOMBRE_REGALON,
  NOMBRE_ANIMO,
  UMBRALES,
  compactarEnergia,
  conAdoptado,
  conCambio,
  conEnergia,
  crecimiento,
  diaDe,
  energiaDe,
  energiaPorDia,
  energiaVigente,
  esAnimal,
  esHoraDeDormir,
  estadoRegalon,
  hayRegalones,
  idResumen,
  infoAnimal,
  moverEnergia,
  nivelDe,
  nombreRegalon,
  preguntarQuienHizo,
  regalonDe,
  regalonesActivos,
  sinEnergia,
  sinEnergiaDe,
  sinRegalon,
  sugerirNombre,
  tareasHechas,
  textoAnimo,
  textoCarino,
  textoCarinoDurmiendo,
  textoFestejo,
  textoSiguiente,
  type Animo,
} from "@/lib/regalones";
import { planEditar, planMarcar, refDe, hechaEn, tocaEn } from "@/lib/tareas";
import { ahoraEnSantiago, sumarDias } from "@/lib/fechas";
import type { EstadoApp, Miembro, MovimientoEnergia, MovimientoEstrellas, Regalon, Tarea } from "@/lib/datos/tipos";
import { caso, fin, igual, json, ok, seccion } from "../comidas/comun";
import { viejoEditar, viejoMarcar } from "./viejo";

const T = (iso: string) => Date.parse(iso);
const MIEMBROS: Miembro[] = [
  { id: "sofi", nombre: "Sofía", color: "#F4B6C2", emoji: "👧" },
  { id: "tomi", nombre: "Tomás", color: "#B5D8F0", emoji: "👦" },
  { id: "mama", nombre: "Carolina", color: "#D7C4F0", emoji: "👩" },
];
const PUDU: Regalon = { id: "reg_1", miembroId: "sofi", animal: "pudu", nombre: "Pudú", desde: "2026-12-01T10:00:00-03:00" };
const ZORRO: Regalon = { id: "reg_2", miembroId: "tomi", animal: "zorro", nombre: "Darwin", desde: "2026-12-01T10:00:00-03:00" };
const AJ = { nocheDesde: "20:30", nocheHasta: "07:00" };

/** Un movimiento de energía de `quien` en ese instante (ref única). */
let nRef = 0;
const mov = (quien: string, iso: string, ref = `t${++nRef}`): MovimientoEnergia => ({ id: `e${nRef}_${quien}`, miembroId: quien, fecha: iso, ref });
/** `k` tareas cada día desde `desde` (AAAA-MM-DD) por `dias` días, desde las 16:00 de Santiago (diciembre: UTC−3). */
function rutina(quien: string, desde: string, dias: number, k: number): MovimientoEnergia[] {
  const l: MovimientoEnergia[] = [];
  const dd = (n: number) => String(n).padStart(2, "0");
  for (let d = 0; d < dias; d++) for (let i = 0; i < k; i++) l.push(mov(quien, `${sumarDias(desde, d)}T${dd(16 + Math.floor(i / 60) % 4)}:${dd(i % 60)}:00-03:00`));
  return l;
}

seccion("1. Animales y nombres");
await caso("animales", () => {
  igual("pudú, chinchilla, pingüino de Humboldt, zorro chilote y monito del monte", ANIMALES.map((a) => a.nombre), [
    "Pudú",
    "Chinchilla",
    "Pingüino de Humboldt",
    "Zorro chilote",
    "Monito del monte",
  ]);
  ok("cada uno con nombre corto, dato y al menos 4 sugerencias", ANIMALES.every((a) => a.corto && a.dato && a.nombres.length >= 4));
  ok("esAnimal", esAnimal("pinguino") && !esAnimal("gato") && !esAnimal(undefined) && !esAnimal("Pudu"));
  igual("infoAnimal de uno desconocido: el primero (pudú)", infoAnimal("gato" as never).id, "pudu");
  igual("nombre limpio", nombreRegalon("  Don   Pudú  ", "pudu"), "Don Pudú");
  igual("nombre vacío: el del animal", nombreRegalon("   ", "pinguino"), "Pingüino");
  igual("nombre que no es texto: el del animal", nombreRegalon(42, "zorro"), "Zorro");
  igual("tope de 24 letras", nombreRegalon("a".repeat(40), "pudu").length, MAX_NOMBRE_REGALON);
  igual("el tope no corta un emoji por la mitad", [...nombreRegalon("🦌".repeat(30), "pudu")].length, MAX_NOMBRE_REGALON);
  igual("sugerencia: la primera del animal", sugerirNombre("zorro"), "Darwin");
  igual("sugerencia sin repetir otro regalón de la familia (sin importar tildes ni mayúsculas)", sugerirNombre("pudu", ["pudu"]), "Bellotita");
  igual("sugerencia n = 2", sugerirNombre("chinchilla", [], 2), "Algodón");
  igual("todas usadas: con número", sugerirNombre("pudu", infoAnimal("pudu").nombres), "Pudú 2");
});

seccion("2. Energía: cuánto da cada tarea y cuánto baja por día");
await caso("energia", () => {
  const adopcion = "2026-12-01T10:00:00-03:00";
  igual("al adoptarlo parte con 60 («Con energía»)", energiaDe(PUDU, [], T(adopcion)), ENERGIA.inicial);
  igual("una tarea suma 15", energiaDe(PUDU, [mov("sofi", "2026-12-01T12:00:00-03:00")], T("2026-12-01T13:00:00-03:00")), 75);
  igual("nunca pasa de 100 (10 tareas el mismo día)", energiaDe(PUDU, rutina("sofi", "2026-12-01", 1, 10), T("2026-12-01T20:00:00-03:00")), 100);
  igual("la tarea de otra persona no cuenta", energiaDe(PUDU, [mov("tomi", "2026-12-01T12:00:00-03:00")], T("2026-12-01T13:00:00-03:00")), 60);

  // 1 tarea al día durante 7 semanas (desde el 1 nov): mañana 55, tarde 70 («Con energía»).
  const PUDU_NOV: Regalon = { ...PUDU, desde: "2026-11-01T10:00:00-03:00" };
  const una = rutina("sofi", "2026-11-01", 51, 1); // hasta el 21 de diciembre
  const mananaUna = energiaDe(PUDU_NOV, una, T("2026-12-21T09:00:00-03:00") - 0) - 15; // la de hoy (16:00) ya cuenta: se resta
  const tardeUna = energiaDe(PUDU_NOV, una, T("2026-12-21T18:00:00-03:00"));
  igual("1 tarea al día: 55 en la mañana y 70 en la tarde", [mananaUna, tardeUna], [55, 70]);
  ok("1 tarea al día se mantiene «bien»", nivelDe(mananaUna) === "bien" && nivelDe(tardeUna) === "bien");
  // Desde el primer día, también: siempre «bien» (nunca «poca» ni «lleno»).
  const dias1 = energiaPorDia(PUDU_NOV, una, T("2026-12-21T18:00:00-03:00"));
  ok("1 tarea al día, cada día desde que se adoptó: «bien» en la tarde y en la mañana", dias1.every((d) => nivelDe(d.energia) === "bien" && nivelDe(d.energia - 15) === "bien"), dias1.slice(0, 5));
  // 2 tareas al día: amanece en 82 (bien) y llega a 100 (lleno).
  const dos = rutina("sofi", "2026-11-01", 51, 2);
  igual("2 tareas al día: 82 en la mañana, 100 en la tarde", [energiaDe(PUDU_NOV, dos, T("2026-12-22T09:00:00-03:00")), energiaDe(PUDU_NOV, dos, T("2026-12-21T18:00:00-03:00"))], [82, 100]);
  ok("2 tareas al día: «bien» en la mañana (nunca menos)", nivelDe(82) === "bien" && nivelDe(100) === "lleno");
  const tres = rutina("sofi", "2026-11-01", 51, 3);
  ok("3 tareas al día: «lleno» en la tarde", nivelDe(energiaDe(PUDU_NOV, tres, T("2026-12-21T18:00:00-03:00"))) === "lleno");

  // Deja de hacer tareas después del 21: 55, 42, 29, 18, 9, 0, 0…
  const sinTareas = [1, 2, 3, 4, 5, 6, 10].map((n) => energiaDe(PUDU_NOV, una, T(`${sumarDias("2026-12-21", n)}T12:00:00-03:00`)));
  igual("sin tareas: 55, 42, 29, 18, 9, 0 y sigue en 0", sinTareas, [55, 42, 29, 18, 9, 0, 0]);
  igual(
    "niveles: bien, bien, poca (3 días), poca, sin (5 días), sin",
    sinTareas.slice(0, 6).map(nivelDe),
    ["bien", "bien", "poca", "poca", "sin", "sin"],
  );
  ok("nunca es negativa (40 días sin tareas)", energiaDe(PUDU_NOV, una, T("2027-01-30T12:00:00-03:00")) === 0);
  igual("una tarea lo despierta (15, «poca») y con 3 vuelve a «bien»", [1, 3].map((k) => nivelDe(energiaDe(PUDU_NOV, [...una, ...rutina("sofi", "2027-01-30", 1, k)], T("2027-01-30T20:00:00-03:00")))), ["poca", "bien"]);
  igual("umbrales", [nivelDe(85), nivelDe(84), nivelDe(40), nivelDe(39), nivelDe(15), nivelDe(14), nivelDe(0)], ["lleno", "bien", "bien", "poca", "poca", "sin", "sin"]);
  ok("UMBRALES y ENERGIA a la vista para el README", UMBRALES.lleno === 85 && UMBRALES.bien === 40 && UMBRALES.poca === 15 && ENERGIA.porTarea === 15);
  // Recién adoptado sin tareas.
  igual("recién adoptado sin tareas: 60, 46, 33…", [0, 1, 2].map((n) => energiaDe(PUDU, [], T(`${sumarDias("2026-12-01", n)}T12:00:00-03:00`))), [60, 46, 33]);
  // energiaPorDia: el historial para mostrar la semana.
  const sem = energiaPorDia(PUDU_NOV, una, T("2026-12-21T18:00:00-03:00"), 7);
  ok("energiaPorDia: los últimos 7 días, el último es hoy", sem.length === 7 && sem[6].fecha === "2026-12-21" && sem.every((d) => d.tareas === 1 && d.energia === 70));
});

seccion("3. Medianoche de Santiago y cambio de horario");
await caso("santiago", () => {
  const r: Regalon = { ...PUDU, desde: "2026-12-10T10:00:00-03:00" };
  // 23:59 de Santiago del 10 = 02:59 UTC del 11: cuenta para el 10 (y baja a medianoche de Santiago, no de UTC).
  const tarde = [mov("sofi", "2026-12-11T02:59:00Z")];
  igual("23:59 de Santiago es del mismo día (aunque en UTC ya sea mañana)", diaDe("2026-12-11T02:59:00Z"), "2026-12-10");
  igual("a las 00:30 del 11 ya bajó: 75 → 60", energiaDe(r, tarde, T("2026-12-11T00:30:00-03:00")), 60);
  igual("a las 23:59 del 10 todavía no: 75", energiaDe(r, tarde, T("2026-12-10T23:59:30-03:00")), 75);
  const temprano = [mov("sofi", "2026-12-11T03:01:00Z")]; // 00:01 del 11 en Santiago
  igual("00:01 de Santiago ya es del día siguiente", diaDe("2026-12-11T03:01:00Z"), "2026-12-11");
  igual("…y suma ese día (60 → 54−8 = 46, + 15 = 61)", energiaDe(r, temprano, T("2026-12-11T12:00:00-03:00")), 61);

  // Fin del horario de verano: el sábado 4 de abril de 2026 a las 24:00 vuelve a las 23:00 (la hora 23 se repite).
  const abril: Regalon = { ...PUDU, desde: "2026-04-01T10:00:00-03:00" };
  igual("23:30 de la primera vuelta (UTC−3) es del 4", diaDe("2026-04-05T02:30:00Z"), "2026-04-04");
  igual("23:30 de la segunda vuelta (UTC−4) también es del 4", diaDe("2026-04-05T03:30:00Z"), "2026-04-04");
  igual("00:30 (UTC−4) ya es del 5", diaDe("2026-04-05T04:30:00Z"), "2026-04-05");
  const repetida = [mov("sofi", "2026-04-05T02:30:00Z"), mov("sofi", "2026-04-05T03:30:00Z")];
  const porDia = energiaPorDia(abril, repetida, T("2026-04-05T12:00:00-04:00"));
  igual("las dos tareas de la hora repetida cuentan para el 4 (una baja por noche, no dos)", porDia.slice(-2).map((d) => [d.fecha, d.tareas]), [
    ["2026-04-04", 2],
    ["2026-04-05", 0],
  ]);
  // Inicio del horario de verano: el sábado 5 de septiembre a las 24:00 salta a las 01:00 del domingo 6.
  const sep: Regalon = { ...PUDU, desde: "2026-09-01T10:00:00-04:00" };
  igual("23:30 del 5 (UTC−4) es del 5", diaDe("2026-09-06T03:30:00Z"), "2026-09-05");
  igual("la hora siguiente ya es la 01:00 del 6 (UTC−3)", diaDe("2026-09-06T04:00:00Z"), "2026-09-06");
  const dias = energiaPorDia(sep, [], T("2026-09-08T12:00:00-03:00")).map((d) => d.fecha);
  igual("los días siguen uno tras otro a través del cambio (ni se salta ni se repite)", dias, ["2026-09-01", "2026-09-02", "2026-09-03", "2026-09-04", "2026-09-05", "2026-09-06", "2026-09-07", "2026-09-08"]);
  // Un equipo con el reloj adelantado: su tarea «de mañana» cuenta para hoy.
  igual("reloj de otro equipo adelantado: cuenta para hoy", energiaDe(r, [mov("sofi", "2026-12-12T00:05:00-03:00")], T("2026-12-11T23:58:00-03:00")), 46 + 15);
  // Lo de antes de adoptarlo no cuenta.
  igual("las tareas de antes del día en que se adoptó no cuentan", energiaDe(r, [mov("sofi", "2026-12-09T12:00:00-03:00")], T("2026-12-10T12:00:00-03:00")), 60);
  // Adoptado hace más de 60 días: se mira sólo la ventana (determinista).
  const viejo: Regalon = { ...PUDU, desde: "2026-01-01T10:00:00-03:00" };
  ok("adoptado hace mucho: mira sólo los últimos 60 días", energiaPorDia(viejo, [], T("2026-12-12T12:00:00-03:00")).length === ENERGIA.ventanaDias + 1);
});

seccion("4. Estado, sueño y textos (nunca tristes)");
await caso("estado", () => {
  ok("de noche duerme (21:30 con el horario 20:30–07:00)", esHoraDeDormir(AJ, T("2026-12-12T21:30:00-03:00")));
  ok("a las 06:59 todavía duerme; a las 07:00 ya no", esHoraDeDormir(AJ, T("2026-12-12T06:59:00-03:00")) && !esHoraDeDormir(AJ, T("2026-12-12T07:00:00-03:00")));
  ok("de día no (11:00)", !esHoraDeDormir(AJ, T("2026-12-12T11:00:00-03:00")));
  ok("horario dentro del mismo día (13:00–15:00, siesta)", esHoraDeDormir({ nocheDesde: "13:00", nocheHasta: "15:00" }, T("2026-12-12T14:00:00-03:00")) && !esHoraDeDormir({ nocheDesde: "13:00", nocheHasta: "15:00" }, T("2026-12-12T16:00:00-03:00")));
  const noche = estadoRegalon(PUDU, { energia: [], ajustes: AJ }, T("2026-12-20T21:30:00-03:00"));
  ok("de noche: ánimo «durmiendo», aparte del nivel (que sigue siendo «sin»)", noche.durmiendo && noche.animo === "durmiendo" && noche.nivel === "sin" && noche.energia === 0, noche);
  ok("dormir de noche se dice distinto que la falta de energía", noche.texto !== textoAnimo("sin", "Pudú") && /durmiendo/.test(noche.texto));
  const dia = estadoRegalon(PUDU, { energia: [mov("sofi", "2026-12-01T12:00:00-03:00")], ajustes: AJ }, T("2026-12-01T12:30:00-03:00"));
  ok("de día: el nivel", !dia.durmiendo && dia.animo === "bien" && dia.energia === 75 && dia.hoy === 1 && dia.tareas === 1 && dia.etapa.id === "cria", dia);
  const animos: Animo[] = ["lleno", "bien", "poca", "sin", "durmiendo"];
  const textos = [
    ...animos.map((a) => textoAnimo(a, "Pudú")),
    ...animos.map((a) => NOMBRE_ANIMO[a]),
    textoFestejo("Pudú"),
    ...ANIMALES.flatMap((a) => [0, 1, 2, 3].map((v) => textoCarino(a.id, "Pudú", v))),
    textoCarinoDurmiendo("Pudú"),
    textoSiguiente({ tipo: "detalle", id: "bufanda", nombre: "Bufanda", faltan: 3 }, "Pudú")!,
    ...ANIMALES.map((a) => a.dato),
  ];
  const prohibidas = /trist|llor|enferm|muer|muri|se va\b|se fue|abandon|hambre|solo y|sola y|tamagotchi|huevo/i;
  ok("ningún texto es triste, de enfermedad, de muerte ni de irse (ni nombra otro juego)", textos.every((t) => !prohibidas.test(t)), textos.filter((t) => prohibidas.test(t)));
  igual("poca energía: con el llamado a hacer una tarea", textoAnimo("poca", "Pudú"), "A Pudú le queda poca energía: ¡haz una tarea para darle!");
  ok("sin energía: «le falta energía» y descansa", /le falta energía/.test(textoAnimo("sin", "Pudú")) && /descansando/.test(textoAnimo("sin", "Pudú")));
  igual("festejo", textoFestejo("Pudú"), "⚡ +energía para Pudú");
  ok("cariño: cambia con cada toque", textoCarino("pudu", "Pudú", 0) !== textoCarino("pudu", "Pudú", 1) && textoCarino("pudu", "Pudú", 0) === textoCarino("pudu", "Pudú", 4));
});

seccion("5. Crecimiento (cría → joven → adulto) y detalles ganados");
await caso("crecimiento", () => {
  igual("etapas", ETAPAS.map((e) => [e.id, e.desde]), [["cria", 0], ["joven", 20], ["adulto", 60]]);
  igual("detalles: bufanda, gorro de lana chilote y flor de copihue", DETALLES.map((d) => [d.id, d.desde]), [["bufanda", 10], ["gorro", 30], ["copihue", 100]]);
  const c0 = crecimiento(0);
  ok("0 tareas: cría, sin detalles; lo próximo es la bufanda (faltan 10)", c0.etapa.id === "cria" && c0.detalles.length === 0 && c0.siguiente?.id === "bufanda" && c0.siguiente.faltan === 10, c0);
  const c20 = crecimiento(20);
  ok("20: joven con bufanda; lo próximo, el gorro (faltan 10)", c20.etapa.id === "joven" && c20.detalles.map((d) => d.id).join() === "bufanda" && c20.siguiente?.id === "gorro" && c20.siguiente.faltan === 10, c20);
  const c60 = crecimiento(60);
  ok("60: adulto con bufanda y gorro; lo próximo, el copihue", c60.etapa.id === "adulto" && c60.detalles.length === 2 && c60.siguiente?.id === "copihue", c60);
  ok("100: todo ganado, nada más", crecimiento(150).detalles.length === 3 && crecimiento(150).siguiente === null);
  igual("texto de lo próximo (detalle)", textoSiguiente(crecimiento(7).siguiente, "Pudú"), "Faltan 3 tareas para que Pudú gane una bufanda");
  igual("texto de lo próximo (etapa)", textoSiguiente(crecimiento(19).siguiente, "Pudú"), "Falta 1 tarea para que Pudú crezca");
  // Total: cuenta las sueltas y las del resumen, desde que se adoptó.
  const l = [
    { id: idResumen("sofi"), miembroId: "sofi", fecha: "2026-12-05T10:00:00-03:00", n: 40 },
    mov("sofi", "2026-12-10T10:00:00-03:00"),
    mov("sofi", "2026-11-20T10:00:00-03:00"), // antes de adoptarlo
    mov("tomi", "2026-12-10T10:00:00-03:00"),
  ];
  igual("tareasHechas: resumen (40) + 1 suelta, sin las de antes de adoptarlo ni las de otro", tareasHechas(PUDU, l), 41);
});

seccion("6. Quién tiene regalón");
await caso("activos", () => {
  const estado = { miembros: MIEMBROS, regalones: [PUDU, { ...ZORRO }, { ...PUDU, id: "reg_dup" }, { ...ZORRO, id: "reg_x", miembroId: "nadie" }] };
  igual("activos: uno por persona y sólo de quien existe", regalonesActivos(estado).map((r) => r.id), ["reg_1", "reg_2"]);
  ok("regalonDe", regalonDe(estado, "tomi")?.id === "reg_2" && !regalonDe(estado, "mama") && !regalonDe(estado, undefined));
  ok("hayRegalones: sin colección / vacía / sólo de alguien que ya no está → no", !hayRegalones({ miembros: MIEMBROS }) && !hayRegalones({ miembros: MIEMBROS, regalones: [] }) && !hayRegalones({ miembros: MIEMBROS, regalones: [{ ...PUDU, miembroId: "nadie" }] }));
  const quienPuedaSin: Pick<Tarea, "miembroId" | "estrellas"> = {};
  ok("«Quien pueda» sin estrellas y sin regalones: no pregunta (como antes)", !preguntarQuienHizo(quienPuedaSin, { miembros: MIEMBROS }));
  ok("«Quien pueda» con estrellas: pregunta (como antes)", preguntarQuienHizo({ estrellas: 2 }, { miembros: MIEMBROS }));
  ok("«Quien pueda» sin estrellas con regalones: pregunta", preguntarQuienHizo(quienPuedaSin, estado));
  ok("una tarea de alguien no pregunta", !preguntarQuienHizo({ miembroId: "sofi", estrellas: 2 }, estado));
  ok("sin integrantes no pregunta", !preguntarQuienHizo({ estrellas: 2 }, { miembros: [], regalones: [PUDU] }));
});

seccion("6b. La energía que vale (de tareas que siguen hechas)");
await caso("vigente", () => {
  const unaHecha: Tarea = { id: "u1", titulo: "a", hecha: true, creada: "x" };
  const unaNo: Tarea = { id: "u2", titulo: "b", hecha: false, creada: "x" };
  const rep: Tarea = { id: "r1", titulo: "c", hecha: false, creada: "x", repetir: "diaria", hechas: ["2026-12-11", "2026-12-12"] };
  const llena: Tarea = { id: "r2", titulo: "d", hecha: false, creada: "x", repetir: "diaria", hechas: Array.from({ length: 60 }, (_, i) => sumarDias("2026-10-01", i)) };
  const l: MovimientoEnergia[] = [
    { id: "a", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "u1" }, // de una vez, hecha: vale
    { id: "b", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "u2" }, // de una vez, desmarcada: no
    { id: "c", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "r1|2026-12-12" }, // repetida, hecha ese día: vale
    { id: "d", miembroId: "sofi", fecha: "2026-12-10T10:00:00-03:00", ref: "r1|2026-12-10" }, // repetida, no hecha ese día: no
    { id: "e", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "borrada" }, // la tarea ya no existe: vale
    { id: "f", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "u1|2026-12-01" }, // era repetida y ahora es de una vez: vale
    { id: "g", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "r1" }, // era de una vez y ahora se repite: vale
    { id: "h", miembroId: "sofi", fecha: "2026-09-20T10:00:00-03:00", ref: "r2|2026-09-20" }, // salió del historial (60 fechas): vale
    { id: "i", miembroId: "sofi", fecha: "2026-10-05T10:00:00-03:00", ref: "r2|2026-10-05" }, // dentro del historial y hecha: vale
    { id: "j", miembroId: "sofi", fecha: "2026-09-20T10:00:00-03:00", n: 5 }, // resumen: vale
  ];
  igual("vale lo de tareas hechas, borradas o que no se pueden revisar; no lo de tareas desmarcadas", energiaVigente(l, [unaHecha, unaNo, rep, llena]).map((m) => m.id), ["a", "c", "e", "f", "g", "h", "i", "j"]);
  ok("sin tareas (no se sabe): todo vale", energiaVigente(l, undefined).length === l.length);
  const est = estadoRegalon(PUDU, { energia: [{ id: "x", miembroId: "sofi", fecha: "2026-12-12T10:00:00-03:00", ref: "u2" }], tareas: [unaNo], ajustes: AJ }, T("2026-12-12T11:00:00-03:00"));
  ok("estadoRegalon usa sólo la que vale (una tarea desmarcada en un equipo con la versión anterior no da energía)", est.hoy === 0 && est.tareas === 0, est);
});

seccion("7. Cambios en las colecciones");
await caso("cambios", () => {
  const m1 = mov("sofi", "2026-12-12T10:00:00-03:00", "tarA");
  const l1 = conEnergia(undefined, m1);
  igual("conEnergia sobre nada", l1, [m1]);
  igual("la misma tarea marcada otra vez (dos equipos a la vez): queda una, la nueva", conEnergia(l1, { ...m1, id: "otro" }).map((m) => m.id), ["otro"]);
  igual("«Quien pueda» marcada en dos equipos para dos personas: queda una (la última que llega)", conEnergia(l1, { ...m1, id: "otro", miembroId: "tomi" }).map((m) => m.miembroId), ["tomi"]);
  igual("rehacer el mismo cambio (409) da lo mismo", conEnergia(conEnergia(l1, { ...m1, id: "otro" }), { ...m1, id: "otro" }).map((m) => m.id), ["otro"]);
  igual("otras tareas no se tocan", conEnergia([mov("sofi", "2026-12-12T09:00:00-03:00", "tarB"), m1], { ...m1, id: "otro" }).map((m) => m.ref), ["tarB", "tarA"]);
  igual("sinEnergia quita las de esa ref", sinEnergia([m1, mov("sofi", "2026-12-12T11:00:00-03:00", "tarB")], "tarA").map((m) => m.ref), ["tarB"]);
  const m2 = { ...m1, id: "nueva" };
  igual("sinEnergia con ids: sólo las que veía ese equipo (una anotada a la vez en otro equipo se queda)", sinEnergia([m2], "tarA", new Set([m1.id])).map((m) => m.id), ["nueva"]);
  igual("…y quita las que veía", sinEnergia([m1, m2], "tarA", new Set([m1.id])).map((m) => m.id), ["nueva"]);
  igual("sinEnergia sobre nada", sinEnergia(undefined, "x"), []);
  igual("moverEnergia", moverEnergia([m1], "tarA", "tarA|2026-12-12")[0].ref, "tarA|2026-12-12");
  igual("sinEnergiaDe una persona", sinEnergiaDe([m1, mov("tomi", "2026-12-12T11:00:00-03:00")], "sofi").map((m) => m.miembroId), ["tomi"]);
  const a = conAdoptado(undefined, { id: "r1", miembroId: "sofi", animal: "gato" as never, nombre: "  ", desde: "2026-12-12T10:00:00-03:00" });
  igual("adoptar: animal desconocido → pudú y nombre vacío → «Pudú»", a, [{ id: "r1", miembroId: "sofi", animal: "pudu", nombre: "Pudú", desde: "2026-12-12T10:00:00-03:00" }]);
  const b = conAdoptado(a, { id: "r2", miembroId: "sofi", animal: "chinchilla", nombre: "Pelusa", desde: "2026-12-13T10:00:00-03:00" });
  igual("adoptar de nuevo a la misma persona (otro equipo a la vez): queda uno, con el id y la fecha del primero", b, [{ id: "r1", miembroId: "sofi", animal: "chinchilla", nombre: "Pelusa", desde: "2026-12-12T10:00:00-03:00" }]);
  igual("cambiar el nombre", conCambio(b, "r1", { nombre: "Copito" })[0].nombre, "Copito");
  ok("cambiar el animal no toca la fecha (sigue su energía y lo que creció)", conCambio(b, "r1", { animal: "monito" })[0].animal === "monito" && conCambio(b, "r1", { animal: "monito" })[0].desde === b[0].desde);
  igual("quitar", sinRegalon(b, "sofi"), []);
});

seccion("8. Compactar la energía (90 días y tope)");
await caso("compactar", () => {
  const ahora = T("2026-12-12T12:00:00-03:00");
  const corte = sumarDias("2026-12-12", -GUARDAR_DIAS);
  const viejas = rutina("sofi", sumarDias(corte, -10), 10, 2); // 20 tareas de antes del corte
  const recientes = rutina("sofi", "2026-12-01", 5, 1);
  const deTomi = rutina("tomi", sumarDias(corte, -3), 3, 1);
  const l = [...viejas, ...recientes, ...deTomi];
  const c = compactarEnergia(l, ahora);
  ok("las de hace más de 90 días se juntan en un resumen por persona", c.filter((m) => !m.ref).length === 2 && c.find((m) => m.id === idResumen("sofi"))?.n === 20 && c.find((m) => m.id === idResumen("tomi"))?.n === 3, c.slice(0, 2));
  ok("las recientes quedan sueltas, en su orden", c.filter((m) => m.ref).map((m) => m.id).join() === recientes.map((m) => m.id).join());
  const reg = { ...PUDU, desde: "2026-01-01T10:00:00-03:00" };
  igual("lo que creció no se pierde", tareasHechas(reg, c), tareasHechas(reg, l));
  igual("la energía de ahora tampoco cambia", energiaDe(reg, c, ahora), energiaDe(reg, l, ahora));
  ok("idempotente: compactar lo compactado devuelve la misma lista", compactarEnergia(c, ahora) === c);
  ok("sin nada que juntar devuelve la misma lista", compactarEnergia(recientes, ahora) === recientes);
  const otra = compactarEnergia([...c, ...rutina("sofi", sumarDias(corte, -2), 1, 1)], ahora);
  ok("una vieja nueva se suma al resumen que ya había", otra.find((m) => m.id === idResumen("sofi"))?.n === 21);
  ok("el resumen guarda la fecha más nueva de las que junta", otra.find((m) => m.id === idResumen("sofi"))?.fecha.startsWith(sumarDias(corte, -1)), otra[0]);
  const muchas = rutina("sofi", "2026-11-20", 20, 160); // 3200 en 20 días
  const tope = compactarEnergia(muchas, ahora);
  ok(`tope de ${MAX_ENERGIA} sueltas: las más antiguas pasan al resumen`, tope.filter((m) => m.ref).length === MAX_ENERGIA && tope.find((m) => !m.ref)?.n === 200 && tareasHechas(reg, tope) === 3200);
});

seccion("9. Marcar y desmarcar (planMarcar)");
/** Aplica un plan sobre un estado (lo que harían los `actualizar` de VistaTareas). */
let nIds = 0; // ids únicos en toda la prueba (como nuevoId de verdad)
function aplicar(e: EstadoApp, t: Tarea, hoy: string, quienId?: string, ahoraIso = "2026-12-12T15:00:00.000Z") {
  const p = planMarcar(e, t, hoy, { quienId, ahoraIso, nuevoId: (x) => `${x}_${++nIds}` });
  if (p.preguntar) return { e, p };
  const sig: EstadoApp = { ...e, tareas: p.tareas(e.tareas) };
  if (p.estrellas) sig.estrellas = p.estrellas(e.estrellas);
  if (p.energia) sig.energia = p.energia(e.energia);
  return { e: sig, p };
}
const base = (extra: Partial<EstadoApp> = {}): EstadoApp =>
  ({ version: 1, ajustes: { nombreFamilia: "", ciudad: "", latitud: 0, longitud: 0, tema: "auto", nocheDesde: "20:30", nocheHasta: "07:00" }, miembros: MIEMBROS, eventos: [], recetas: [], plan: {}, compras: [], tareas: [], premios: [], estrellas: [], ...extra }) as EstadoApp;
const HOY = "2026-12-12";
const AHORA = T("2026-12-12T18:00:00-03:00");
await caso("marcar", () => {
  const unaVez: Tarea = { id: "tar_cama", titulo: "Hacer la cama", miembroId: "sofi", hecha: false, creada: "2026-12-01T10:00:00Z" };
  const diaria: Tarea = { id: "tar_mesa", titulo: "Poner la mesa", miembroId: "sofi", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: "diaria", hechas: [], estrellas: 2 };
  const quien: Tarea = { id: "tar_basura", titulo: "Sacar la basura", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: "diaria", hechas: [] };
  const e0 = base({ tareas: [unaVez, diaria, quien], regalones: [PUDU, ZORRO], energia: [] });

  // Sin estrellas, de una vez: da energía.
  const r1 = aplicar(e0, unaVez, HOY);
  ok("tarea de una vez sin estrellas: da energía a su regalón", !r1.p.preguntar && r1.e.energia?.length === 1 && r1.e.energia[0].ref === "tar_cama" && r1.e.energia[0].miembroId === "sofi");
  ok("…sin tocar las estrellas", !r1.p.preguntar && r1.p.estrellas === undefined && r1.e.estrellas.length === 0);
  igual("…con su festejo", !r1.p.preguntar && r1.p.festejo, "⚡ +energía para Pudú");
  igual("…y avisa quién ganó (para animar el dibujo)", !r1.p.preguntar && r1.p.gana, { regalonId: "reg_1", miembroId: "sofi", nombre: "Pudú" });
  igual("energía: 46 de hoy (adoptado el 1) + 15", energiaDe(PUDU, r1.e.energia!, AHORA), energiaDe(PUDU, [], AHORA) + 15);
  // Desmarcar la quita.
  const r2 = aplicar(r1.e, r1.e.tareas[0], HOY);
  ok("desmarcar la quita", r2.e.energia?.length === 0 && energiaDe(PUDU, r2.e.energia!, AHORA) === energiaDe(PUDU, [], AHORA));
  ok("…y las estrellas quedan como hoy (sin movimientos: desmarcar sin estrellas no agrega nada)", r2.e.estrellas.length === 0);

  // Repetida con estrellas: estrellas Y energía.
  const r3 = aplicar(e0, diaria, HOY);
  ok("repetida con estrellas: suma las estrellas igual que siempre", r3.e.estrellas.length === 1 && r3.e.estrellas[0].cantidad === 2 && r3.e.estrellas[0].ref === `tar_mesa|${HOY}`);
  ok("…y la energía, con la ref del día", r3.e.energia?.length === 1 && r3.e.energia[0].ref === `tar_mesa|${HOY}`);
  igual("…festejo con las dos cosas", !r3.p.preguntar && r3.p.festejo, "+2 ⭐ para Sofía · ⚡ +energía para Pudú");
  const r4 = aplicar(r3.e, r3.e.tareas[1], HOY);
  ok("desmarcar: devuelve las estrellas (movimiento en contra) y quita la energía", r4.e.estrellas.length === 2 && r4.e.estrellas[1].cantidad === -2 && r4.e.energia?.length === 0);
  // Mañana la misma tarea repetida da energía otra vez (ref distinta).
  const r5 = aplicar(r3.e, r3.e.tareas[1], "2026-12-13");
  ok("al día siguiente la repetida vuelve a dar energía", r5.e.energia?.length === 2 && r5.e.energia[1].ref === "tar_mesa|2026-12-13");

  // «Quien pueda» con regalones: pregunta aunque no dé estrellas, y la energía es de quien la hizo.
  const r6 = aplicar(e0, quien, HOY);
  ok("«Quien pueda» sin estrellas con regalones: pregunta quién la hizo", r6.p.preguntar === true && r6.e === e0);
  const r7 = aplicar(e0, quien, HOY, "tomi");
  ok("…Tomás: energía para su zorro", r7.e.energia?.length === 1 && r7.e.energia[0].miembroId === "tomi" && !r7.p.preguntar && r7.p.festejo === "⚡ +energía para Darwin");
  const r8 = aplicar(e0, quien, HOY, "mama");
  ok("…Carolina (sin regalón): marca y nada más", !r8.p.preguntar && r8.p.energia === undefined && r8.p.estrellas === undefined && r8.p.festejo === undefined && hechaEn(r8.e.tareas[2], HOY));
  const r9 = aplicar(r7.e, r7.e.tareas[2], HOY);
  ok("desmarcar «Quien pueda» quita la energía de quien la hizo", r9.e.energia?.length === 0);

  // Un regalón de alguien que ya no está no recibe nada.
  const e1 = base({ tareas: [unaVez], regalones: [{ ...PUDU, miembroId: "nadie" }], energia: [] });
  const r10 = aplicar(e1, unaVez, HOY);
  ok("regalón de alguien que ya no está: no hay energía", !r10.p.preguntar && r10.p.energia === undefined);
});

await caso("sin regalones: exactamente como antes", () => {
  // 400 casos al azar: tareas de una vez / repetidas, con y sin estrellas, de alguien o «Quien pueda», hechas o no,
  // con y sin movimientos de estrellas, y sin regalones (sin colección, o vacía). El plan nuevo tiene que hacer lo
  // mismo que el código publicado (pruebas/regalones/viejo.ts): mismas colecciones, mismo resultado, mismo festejo.
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const elegir = <T,>(l: T[]) => l[Math.floor(azar() * l.length)];
  let iguales = 0;
  const distintos: unknown[] = [];
  for (let i = 0; i < 400; i++) {
    const repetir = elegir([undefined, "nunca", "diaria", "dias"] as const);
    const t: Tarea = {
      id: `t${i}`,
      titulo: `Tarea ${i}`,
      miembroId: elegir([undefined, "sofi", "tomi", "fantasma"]),
      hecha: azar() < 0.5,
      creada: "2026-12-01T10:00:00Z",
      repetir,
      dias: repetir === "dias" ? [5] : undefined,
      hechas: repetir && repetir !== "nunca" ? (azar() < 0.5 ? [HOY] : ["2026-12-11"]) : undefined,
      estrellas: elegir([undefined, 0, 1, 3]),
    };
    const estrellas: MovimientoEstrellas[] = azar() < 0.5 ? [{ id: "m1", miembroId: "sofi", cantidad: 3, motivo: "x", fecha: "2026-12-12T10:00:00Z", ref: refDe(t, HOY) }] : [];
    const miembros = azar() < 0.1 ? [] : MIEMBROS;
    const sinCol = azar() < 0.5;
    const e = base({ tareas: [t], estrellas, miembros, ...(sinCol ? {} : { regalones: [], energia: [] }) });
    const quienId = azar() < 0.3 ? elegir(["sofi", "tomi"]) : undefined;
    const ahoraIso = "2026-12-12T15:00:00.000Z";
    let n1 = 0;
    let n2 = 0;
    const nuevo = planMarcar(e, t, HOY, { quienId, ahoraIso, nuevoId: (x) => `${x}_${++n1}` });
    const viejo = viejoMarcar(e, t, HOY, { quienId, ahoraIso, nuevoId: (x) => `${x}_${++n2}` });
    const resumen = (p: typeof nuevo | typeof viejo) =>
      p.preguntar
        ? { preguntar: true }
        : {
            tareas: p.tareas([t]),
            estrellas: p.estrellas ? p.estrellas(json(estrellas)) : null,
            energia: "energia" in p && p.energia ? "¡energía!" : null,
            festejo: p.festejo ?? null,
          };
    const a = JSON.stringify(resumen(nuevo));
    const b = JSON.stringify(resumen(viejo));
    if (a === b) iguales++;
    else distintos.push({ t, quienId, nuevo: a, viejo: b });
  }
  ok(`400 casos sin regalones: lo mismo que la versión publicada (${iguales}/400)`, iguales === 400, distintos.slice(0, 2));
});

seccion("9b. La misma tarea tocada en varios equipos a la vez (la nube recibe tareas y energía en cualquier orden)");
/**
 * Modelo de la nube: cada equipo calcula su plan con lo que ve (puede estar atrasado) y sus cambios llegan a la nube
 * colección por colección, en cualquier orden (en `tareas` uno y en `energia` otro): es lo que pasa con dos equipos y
 * el 409 de lib/store.tsx, que rehace cada cambio encima de lo último. Se prueban todos los órdenes.
 */
function permutaciones<T>(l: T[]): T[][] {
  if (l.length <= 1) return [l];
  return l.flatMap((x, i) => permutaciones([...l.slice(0, i), ...l.slice(i + 1)]).map((r) => [x, ...r]));
}
await caso("toques cruzados", () => {
  let semilla = 7;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const elegir = <T,>(l: readonly T[]): T => l[Math.floor(azar() * l.length)];
  let casos = 0;
  let malos: unknown[] = [];
  let sinElArreglo = 0; // con «quitar todo lo de esa ref» al desmarcar (como antes de este arreglo), cuántos fallarían
  for (let k = 0; k < 400; k++) {
    const repetida = azar() < 0.5;
    const quienPueda = azar() < 0.4;
    const t0: Tarea = { id: "tx", titulo: "Ordenar", miembroId: quienPueda ? undefined : "sofi", hecha: false, creada: "2026-12-01T10:00:00Z", ...(repetida ? { repetir: "diaria", hechas: [] } : {}) };
    const ref = refDe(t0, HOY);
    const conEstado = (hecha: boolean): Tarea => (repetida ? { ...t0, hechas: hecha ? [HOY] : [] } : { ...t0, hecha });
    // Lo que hay en la nube al comenzar, y lo que ve cada equipo (lo mismo, o algo de antes).
    const inicioHecha = azar() < 0.5;
    const e1: MovimientoEnergia = { id: "ene_ini", miembroId: quienPueda ? elegir(["sofi", "tomi"]) : "sofi", fecha: "2026-12-12T09:00:00-03:00", ref };
    const nube0 = base({ tareas: [conEstado(inicioHecha)], regalones: [PUDU, ZORRO], energia: inicioHecha ? [e1] : [] });
    const n = 2 + Math.floor(azar() * 2);
    const planes = Array.from({ length: n }, () => {
      const atrasado = azar() < 0.5;
      const ve = atrasado ? base({ tareas: [conEstado(!inicioHecha)], regalones: [PUDU, ZORRO], energia: !inicioHecha ? [e1] : [] }) : nube0;
      const t = ve.tareas[0];
      const p = planMarcar(ve, t, HOY, { quienId: quienPueda && !hechaEn(t, HOY) ? elegir(["sofi", "tomi", "mama"]) : undefined, ahoraIso: "2026-12-12T15:00:00.000Z", nuevoId: (x) => `${x}_${++nIds}` });
      return p.preguntar ? null : p;
    }).filter((p): p is NonNullable<typeof p> => !!p);
    for (const ordenT of permutaciones(planes.map((_, i) => i)))
      for (const ordenE of permutaciones(planes.map((_, i) => i))) {
        casos++;
        let tareas = nube0.tareas;
        let energia = nube0.energia ?? [];
        let energiaAntes = nube0.energia ?? [];
        for (const i of ordenT) tareas = planes[i].tareas(tareas);
        for (const i of ordenE) {
          const p = planes[i];
          if (p.energia) energia = p.energia(energia);
          // Como antes: desmarcar quitaba todo lo de esa ref y marcar no agregaba si ya había de esa persona.
          const marca = p.energia?.([]).find((m) => m.ref === ref);
          if (marca) energiaAntes = energiaAntes.some((m) => m.ref === ref && m.miembroId === marca.miembroId) ? energiaAntes : [...energiaAntes, marca];
          else if (p.energia) energiaAntes = energiaAntes.filter((m) => m.ref !== ref);
        }
        const hecha = hechaEn(tareas[0], HOY);
        const vale = energiaVigente(energia, tareas).filter((m) => m.ref === ref);
        // Si quedó hecha por alguien con regalón, tiene exactamente una energía; si no, ninguna que valga.
        const quien = vale[0]?.miembroId;
        const bien = hecha ? vale.length <= 1 && (vale.length === 1 ? quien === "sofi" || quien === "tomi" : !planes.some((p) => p.energia?.([]).length)) : vale.length === 0;
        if (!bien && malos.length < 3) malos.push({ k, repetida, quienPueda, inicioHecha, ordenT, ordenE, hecha, vale, energia });
        const valeAntes = energiaVigente(energiaAntes, tareas).filter((m) => m.ref === ref);
        if (hecha && valeAntes.length === 0 && planes.some((p) => p.energia?.([]).length)) sinElArreglo++;
      }
  }
  ok(`en ${casos} órdenes de ${400} casos al azar (2 y 3 equipos): tarea hecha ⇒ una sola energía; desmarcada ⇒ ninguna que valga`, malos.length === 0, malos);
  ok(`…(con lo de antes, ${sinElArreglo} de esos órdenes dejaban una tarea hecha sin su energía)`, sinElArreglo > 0);
});

seccion("10. Editar: de una vez ↔ repetida (planEditar)");
await caso("editar", () => {
  const unaVez: Tarea = { id: "tar_x", titulo: "Ordenar la pieza", miembroId: "sofi", hecha: false, creada: "2026-12-01T10:00:00Z", repetir: "nunca" };
  const e0 = base({ tareas: [unaVez], regalones: [PUDU], energia: [] });
  const marcada = aplicar(e0, unaVez, HOY, undefined, "2026-12-12T15:00:00.000Z").e;
  const t1 = marcada.tareas[0];
  // De una vez → todos los días: sigue hecha hoy y la energía cambia de ref (no se duplica ni se pierde).
  const p1 = planEditar(marcada, t1, { ...t1, repetir: "diaria" }, HOY);
  ok("de una vez a todos los días: sigue hecha hoy", hechaEn(p1.limpio, HOY) && !p1.limpio.hecha && p1.limpio.hechas?.join() === HOY);
  igual("…la energía pasa a la ref del día", p1.moverEnergia, ["tar_x", `tar_x|${HOY}`]);
  ok("…sin estrellas que mover", p1.moverEstrellas === null);
  const editada = { ...marcada, tareas: [p1.limpio], energia: moverEnergia(marcada.energia, ...p1.moverEnergia!) };
  igual("…la energía de hoy queda igual (ni doble ni perdida)", energiaDe(PUDU, editada.energia, AHORA), energiaDe(PUDU, marcada.energia!, AHORA));
  // Y volver a marcar no la duplica: desmarcar quita la de hoy.
  const desmarcada = aplicar(editada, p1.limpio, HOY).e;
  ok("…y desmarcarla después quita esa energía", desmarcada.energia?.length === 0);
  // De vuelta a una vez.
  const p2 = planEditar(editada, p1.limpio, { ...p1.limpio, repetir: "nunca" }, HOY);
  ok("de todos los días a una vez: sigue hecha", p2.limpio.hecha === true);
  igual("…y la energía vuelve a la ref de la tarea", p2.moverEnergia, [`tar_x|${HOY}`, "tar_x"]);
  // Una de una vez hecha AYER (sin estrellas: la energía dice cuándo): al pasar a repetida, hoy queda pendiente.
  const ayer = { ...e0, tareas: [{ ...unaVez, hecha: true }], energia: [{ id: "e_ayer", miembroId: "sofi", fecha: "2026-12-11T18:00:00-03:00", ref: "tar_x" }] };
  const p3 = planEditar(ayer, ayer.tareas[0], { ...ayer.tareas[0], repetir: "diaria" }, HOY);
  ok("hecha ayer (la energía lo sabe): al repetirse, hoy queda pendiente y la energía de ayer no se mueve", !hechaEn(p3.limpio, HOY) && p3.moverEnergia === null);
  // Con estrellas y energía: se mueven las dos.
  const conEstrellas: Tarea = { ...unaVez, estrellas: 2 };
  const m2 = aplicar(base({ tareas: [conEstrellas], regalones: [PUDU], energia: [] }), conEstrellas, HOY).e;
  const p4 = planEditar(m2, m2.tareas[0], { ...m2.tareas[0], repetir: "dias", dias: [5] }, HOY); // 12 dic 2026 es sábado (5)
  ok("con estrellas y energía (a «algunos días» que incluye hoy): se mueven las dos", p4.moverEstrellas?.[1] === `tar_x|${HOY}` && p4.moverEnergia?.[1] === `tar_x|${HOY}` && tocaEn(p4.limpio, HOY));
  const p5 = planEditar(m2, m2.tareas[0], { ...m2.tareas[0], repetir: "dias", dias: [0] }, HOY);
  ok("a «algunos días» que NO incluye hoy: no se mueve nada (la energía ganada queda)", p5.moverEstrellas === null && p5.moverEnergia === null);
  // Borrar la tarea no toca la energía (EditorTarea → Borrar sólo cambia `tareas`).
  ok("borrar la tarea: la energía ganada sigue", energiaDe(PUDU, m2.energia!, AHORA) === energiaDe(PUDU, [], AHORA) + 15);
});

await caso("editar sin regalones: exactamente como antes", () => {
  let semilla = 11;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const elegir = <T,>(l: T[]) => l[Math.floor(azar() * l.length)];
  let iguales = 0;
  const distintos: unknown[] = [];
  for (let i = 0; i < 300; i++) {
    const rep = () => elegir([undefined, "nunca", "diaria", "dias"] as const);
    const r1 = rep();
    const tarea: Tarea = {
      id: `t${i}`,
      titulo: ` Tarea ${i} `,
      miembroId: "sofi",
      hecha: azar() < 0.5,
      creada: "2026-12-01T10:00:00Z",
      repetir: r1,
      dias: r1 === "dias" ? [elegir([0, 5])] : undefined,
      hechas: r1 && r1 !== "nunca" ? (azar() < 0.5 ? [HOY] : []) : undefined,
      estrellas: elegir([undefined, 2]),
    };
    const r2 = rep();
    const f: Tarea = { ...tarea, repetir: r2, dias: r2 === "dias" ? [elegir([0, 5]), 3] : tarea.dias, estrellas: elegir([0, 2, undefined]) };
    const estrellas: MovimientoEstrellas[] = azar() < 0.6 ? [{ id: "m1", miembroId: "sofi", cantidad: 2, motivo: "x", fecha: elegir(["2026-12-12T15:00:00Z", "2026-12-10T15:00:00Z"]), ref: refDe(tarea, HOY) }] : [];
    const e = base({ tareas: [tarea], estrellas });
    const original = azar() < 0.1 ? undefined : tarea; // sin original: una tarea nueva
    const nuevo = planEditar(e, original, f, HOY);
    const viejo = viejoEditar(e, original, f, HOY);
    const a = JSON.stringify({ l: nuevo.limpio, m: nuevo.moverEstrellas, e: nuevo.moverEnergia });
    const b = JSON.stringify({ l: viejo.limpio, m: viejo.mover, e: null });
    if (a === b) iguales++;
    else distintos.push({ tarea, f, a, b });
  }
  ok(`300 ediciones sin regalones: lo mismo que la versión publicada (${iguales}/300)`, iguales === 300, distintos.slice(0, 2));
});

seccion("11. Hoy en Santiago para la ref (medianoche)");
await caso("ref", () => {
  // La ref de una repetida usa el «hoy» de la pantalla (fecha de Santiago): a las 23:59 y a las 00:01 son distintas.
  const t: Tarea = { id: "tar_d", titulo: "Lavarse los dientes", miembroId: "sofi", hecha: false, creada: "x", repetir: "diaria", hechas: [] };
  const h1 = ahoraEnSantiago(new Date("2026-12-12T23:59:00-03:00")).fecha;
  const h2 = ahoraEnSantiago(new Date("2026-12-13T00:01:00-03:00")).fecha;
  ok("dos días seguidos, dos refs", refDe(t, h1) !== refDe(t, h2) && h1 === "2026-12-12" && h2 === "2026-12-13");
});

fin();
