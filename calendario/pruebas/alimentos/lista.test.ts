// 🍌 Alimentos de la casa en «Generar lista» (lib/compras.ts, sección D del diseño): por persona × porciones, sumado
// con las recetas, envases, «🚰 No se compra», lo ya comprado, lo escrito a mano y cuándo se habilita «Lista». Y
// lo más importante: sin alimentos, generarLista da EXACTAMENTE lo mismo que antes (casos al azar contra la copia de
// la función publicada, pruebas/alimentos/viejo.ts).
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/alimentos/lista.test.ts
import {
  ESCRITO_A_MANO,
  NO_SE_COMPRA,
  claveIngrediente,
  compraDirecta,
  etiquetaComidas,
  generarLista,
  hayParaLista,
  lineaAItem,
  noSeCompranDeSemana,
  parteMarcada,
  textoCantidad,
  textosSinCantidad,
  type LineaGenerada,
} from "@/lib/compras";
import * as viejo from "./viejo";
import { ALIMENTOS_BASE, alimentosBase, itemDeAlimento } from "@/lib/alimentos";
import { estadoEjemplo } from "@/lib/ejemplo";
import { diasDeSemana, lunesDe, hoy } from "@/lib/fechas";
import type { Alimento, CategoriaIngrediente, ItemComida, ItemCompra, PlanComidas, Receta, TipoComida, Unidad } from "@/lib/datos/tipos";
import { caso, fin, igual, igualJSON, json, ok, seccion } from "../comidas/comun";

const base = alimentosBase();
const A = (id: string) => base.find((a) => a.id === id)!;
const it = (id: string, lista: readonly Alimento[] = base) => itemDeAlimento(lista.find((a) => a.id === id)!);
const LUNES = "2026-12-07";
const DIAS = diasDeSemana(LUNES);
const ing = (nombre: string, cantidad: number | null, unidad: Unidad, categoria: CategoriaIngrediente = "Otros") => ({ id: `i_${nombre}_${unidad}`, nombre, cantidad, unidad, categoria });
const PASTEL: Receta = {
  id: "rec_pastel",
  nombre: "Pastel de choclo",
  emoji: "🌽",
  porciones: 4,
  pasos: [],
  ingredientes: [ing("Leche", 250, "ml", "Lácteos y huevos"), ing("Choclo", 1, "kg", "Verduras y frutas"), ing("Agua", 1, "taza", "Bebidas"), ing("Agua tibia", 0.5, "taza", "Bebidas")],
};
const texto = (l: LineaGenerada) => textoCantidad(l.cantidad, l.unidad);
const linea = (ls: LineaGenerada[], nombre: string) => ls.find((l) => claveIngrediente(l.nombre) === claveIngrediente(nombre));

seccion("1. Los ejemplos del diseño");
await caso("diseño", () => {
  const plan: PlanComidas = {};
  for (const d of DIAS.slice(0, 5)) plan[`${d}|desayuno`] = { ...it("ali_leche"), porciones: 4 };
  for (const d of DIAS.slice(0, 5)) plan[`${d}|colacion`] = { ...it("ali_galletas"), porciones: 2 };
  plan[`${DIAS[5]}|almuerzo`] = { recetaId: "rec_pastel", porciones: 4 };
  const l = generarLista(plan, [PASTEL], LUNES, [], base);
  const leche = linea(l, "Leche")!;
  igual("Leche ½ taza × 4 × 5 desayunos + 250 ml del pastel = «2,8 litros»", texto(leche), "2,8 litros");
  igual("…en una sola línea, con de qué comidas viene y la receta", leche.recetas, ["Desayuno ×5 (2 tazas c/u)", "Pastel de choclo"]);
  igualJSON("…con el emoji, el id y la categoría del alimento", [leche.emoji, leche.alimentoId, leche.categoria], ["🥛", "ali_leche", "Lácteos y huevos"]);
  const gall = linea(l, "Galletas")!;
  igual("10 galletas con paquetes de 6 = «2 paquetes»", texto(gall), "2 paquetes");
  igual("…lo necesario antes de pasar a envases", gall.necesario, "10");
  igual("…«Colación ×5 (2 c/u)»", gall.recetas, ["Colación ×5 (2 c/u)"]);
  igual("el detalle en Compras dice lo mismo", lineaAItem(leche, LUNES, "c1").detalle, "Desayuno ×5 (2 tazas c/u), Pastel de choclo");
  igualJSON("…y el ítem va en el envase", [lineaAItem(gall, LUNES, "c2").cantidad, lineaAItem(gall, LUNES, "c2").unidad], [2, "paquete"]);
  ok("el agua del pastel («Agua», en Bebidas) no va: el alimento «Agua» no se compra", !linea(l, "Agua"));
  ok("«Agua tibia» (otro nombre) sigue como antes: de la llave, desmarcada", linea(l, "Agua tibia")?.deLaLlave === true && !parteMarcada(linea(l, "Agua tibia")!));
  igual("al pie: «No van a la lista: Agua»", noSeCompranDeSemana(plan, [PASTEL], LUNES, base), ["Agua"]);
  ok("todo lo de alimentos parte marcado", parteMarcada(leche) && parteMarcada(gall));
});

seccion("2. Etiquetas, categoría, nombre y «al gusto»");
await caso("etiquetas", () => {
  igual("etiquetaComidas", [
    etiquetaComidas("desayuno", [2], "taza"),
    etiquetaComidas("colacion", [2, 2, 2], "unidad"),
    etiquetaComidas("once", [1, 2], "unidad"),
    etiquetaComidas("once", [0.5, 1.5], "taza"),
    etiquetaComidas("cena", [null, null], "al gusto"),
    etiquetaComidas("almuerzo", [null], "unidad"),
  ], ["Desayuno (2 tazas)", "Colación ×3 (2 c/u)", "Once ×2 (1 a 2 c/u)", "Once ×2 (½ a 1 ½ tazas c/u)", "Cena ×2", "Almuerzo"]);
  const alimentos: Alimento[] = [...base, { id: "ali_mant", nombre: "Mantequilla", emoji: "🧈", categoria: "Lácteos y huevos", porPersona: null, unidad: "al gusto" }];
  const plan: PlanComidas = {
    [`${DIAS[0]}|once`]: { ...it("ali_platano"), porciones: 1, mas: [it("ali_mant", alimentos)] },
    [`${DIAS[1]}|once`]: { ...it("ali_platano"), porciones: 2, mas: [it("ali_mant", alimentos)] },
    [`${DIAS[2]}|desayuno`]: { ...it("ali_platano"), porciones: 4 },
    [`${DIAS[3]}|almuerzo`]: { recetaId: "rec_ens", porciones: 4 },
  };
  const ens: Receta = { id: "rec_ens", nombre: "Ensalada de frutas", emoji: "🍓", porciones: 4, pasos: [], ingredientes: [ing("plátanos", 2, "unidad", "Otros")] };
  const l = generarLista(plan, [ens], LUNES, [], alimentos);
  const pl = linea(l, "Plátano")!;
  igualJSON("se suman con la receta del mismo producto (plural) y manda el nombre y la categoría del alimento", [pl.nombre, pl.categoria, texto(pl)], ["Plátano", "Verduras y frutas", "9"]);
  igual("las etiquetas van por tipo de comida, en orden, antes de las recetas", pl.recetas, ["Desayuno (4)", "Once ×2 (1 a 2 c/u)", "Ensalada de frutas"]);
  const mant = linea(l, "Mantequilla")!;
  igualJSON("«al gusto»: sin cantidad, desmarcada, «Once ×2»", [mant.cantidad, mant.unidad, parteMarcada(mant), mant.recetas], [null, "al gusto", false, ["Once ×2"]]);
  const borrado = generarLista(plan, [ens], LUNES, [], base.filter((a) => a.id !== "ali_platano"));
  igualJSON(
    "un alimento borrado no suma (queda la receta); lo que quedó escrito se anota en la línea, sin cantidad",
    [texto(linea(borrado, "Plátano")!), linea(borrado, "Plátano")!.recetas],
    ["2", ["Ensalada de frutas", "Desayuno (escrito a mano, sin cantidad)", "Once ×2 (escrito a mano, sin cantidad)"]],
  );
  // Un alimento al gusto que se junta con la línea de una receta que dice cuánto.
  const pan: Receta = { id: "rec_pan", nombre: "Sándwich", emoji: "🥪", porciones: 2, pasos: [], ingredientes: [ing("Mantequilla", 50, "g", "Lácteos y huevos")] };
  const l2 = generarLista({ [`${DIAS[0]}|once`]: { recetaId: "rec_pan", porciones: 2, mas: [it("ali_mant", alimentos)] } }, [pan], LUNES, [], alimentos);
  igualJSON("un alimento «al gusto» se junta con la receta que dice cuánto: «Once (al gusto)»", [l2.length, texto(l2[0]), l2[0].recetas, l2[0].emoji], [1, "50 g", ["Sándwich", "Once (al gusto)"], "🧈"]);
  ok("receta y alimento en el mismo espacio: manda la receta", generarLista({ [`${DIAS[0]}|once`]: { recetaId: "rec_pan", alimentoId: "ali_platano", texto: "Plátano", porciones: 2 } }, [pan], LUNES, [], base).length === 1);
  ok("otra semana no cuenta", generarLista({ "2026-12-14|once": { ...it("ali_platano"), porciones: 2 } }, [], LUNES, [], base).length === 0);
});

seccion("3. Envases");
await caso("envases", () => {
  const alimentos: Alimento[] = [
    { id: "a1", nombre: "Jamón", emoji: "🍖", categoria: "Carnes y pescados", porPersona: 30, unidad: "g", compra: { unidad: "kg" } },
    { id: "a2", nombre: "Leche", emoji: "🥛", categoria: "Lácteos y huevos", porPersona: 1, unidad: "taza", compra: { unidad: "paquete", trae: 4 } },
    { id: "a3", nombre: "Huevo", emoji: "🥚", categoria: "Lácteos y huevos", porPersona: 1, unidad: "unidad", compra: { unidad: "paquete", trae: 12 } },
    { id: "a4", nombre: "Plátano", emoji: "🍌", categoria: "Verduras y frutas", porPersona: 1, unidad: "unidad", compra: { unidad: "kg" } },
    { id: "a5", nombre: "Pan", emoji: "🥖", categoria: "Panadería", porPersona: 1, unidad: "unidad", compra: { unidad: "kg", trae: 10 } },
  ];
  const plan: PlanComidas = { [`${DIAS[0]}|once`]: { ...it("a1", alimentos), porciones: 5, mas: [it("a2", alimentos), it("a3", alimentos), it("a4", alimentos), it("a5", alimentos)] } };
  const l = generarLista(plan, [], LUNES, [], alimentos);
  igual("jamón 30 g × 5 = 150 g, se compra en kilos: «0,15 kilos»", texto(linea(l, "Jamón")!), "0,15 kg");
  igualJSON("leche 5 tazas en cajas de 4 tazas: 2 (lo necesario, redondeado como en la lista: 1,3 litros)", [texto(linea(l, "Leche")!), linea(l, "Leche")!.necesario], ["2 paquetes", "1,3 litros"]);
  igual("huevos: 5 en paquetes de 12 = 1 paquete", texto(linea(l, "Huevo")!), "1 paquete");
  igualJSON("plátano por unidad que se compra en kilos sin decir cuántos trae: queda por unidad (no se puede pasar)", [texto(linea(l, "Plátano")!), compraDirecta(alimentos[3]), compraDirecta(alimentos[0]), compraDirecta(alimentos[1])], ["5", false, true, false]);
  igual("pan: 5 con 10 por kilo = ½ kilo (en cuartos)", texto(linea(l, "Pan")!), "0,5 kg");
});

seccion("4. Lo ya comprado y lo pendiente");
await caso("compras", () => {
  const plan: PlanComidas = {};
  for (const d of DIAS.slice(0, 5)) plan[`${d}|desayuno`] = { ...it("ali_leche"), porciones: 4 };
  for (const d of DIAS.slice(0, 5)) plan[`${d}|colacion`] = { ...it("ali_galletas"), porciones: 2 };
  const c = (nombre: string, cantidad: number | null, unidad: Unidad, comprado: boolean, semana = LUNES): ItemCompra => ({ id: `c_${nombre}_${cantidad}_${comprado}`, nombre, cantidad, unidad, categoria: "Otros", comprado, origen: "menu", semana });
  const l1 = generarLista(plan, [], LUNES, [c("Galletas", 1, "paquete", true), c("Leche", 1, "l", true)], base);
  igualJSON("1 paquete ya en el carro: quedan 4 galletas = 1 paquete; «ya compraste 1 paquete»", [texto(linea(l1, "Galletas")!), linea(l1, "Galletas")!.descontado, linea(l1, "Galletas")!.necesario], ["1 paquete", "1 paquete", "4"]);
  igualJSON("1 litro de leche ya comprado: quedan 1,5 litros", [texto(linea(l1, "Leche")!), linea(l1, "Leche")!.descontado], ["1,5 litros", "1 litro"]);
  const l2 = generarLista(plan, [], LUNES, [c("Galletas", 2, "paquete", true)], base);
  ok("2 paquetes (12) ya cubren las 10: «ya en el carro», desmarcada", linea(l2, "Galletas")!.yaComprado === true && linea(l2, "Galletas")!.cantidad === 0 && !parteMarcada(linea(l2, "Galletas")!));
  const l3 = generarLista(plan, [], LUNES, [c("Galletas", 2, "paquete", false)], base);
  ok("mandadas antes y pendientes: enLista (se reemplazan al mandar)", linea(l3, "Galletas")!.enLista === true);
  const l4 = generarLista(plan, [], LUNES, [c("Galletas", 2, "paquete", true, "2026-11-30")], base);
  ok("lo comprado otra semana no descuenta", linea(l4, "Galletas")!.yaComprado === false && texto(linea(l4, "Galletas")!) === "2 paquetes");
  // Mandar y volver a abrir: lo mandado se reconoce.
  const mandado = generarLista(plan, [], LUNES, [], base).map((l, i) => ({ ...lineaAItem(l, LUNES, `m${i}`), comprado: true }));
  ok("lo mandado por la app y comprado vuelve a reconocerse (todo «ya en el carro»)", generarLista(plan, [], LUNES, mandado, base).every((l) => l.yaComprado && l.cantidad === 0));
});

seccion("5. «🚰 No se compra» coherente");
await caso("agua", () => {
  const sopa: Receta = { id: "rec_sopa", nombre: "Sopa", emoji: "🍲", porciones: 4, pasos: [], ingredientes: [ing("Agua", 1, "l", NO_SE_COMPRA), ing("Agua", 2, "taza", "Bebidas"), ing("Hielo", 1, "unidad", NO_SE_COMPRA)] };
  const plan: PlanComidas = { [`${DIAS[0]}|almuerzo`]: { recetaId: "rec_sopa", porciones: 4, mas: [it("ali_agua")] } };
  igual("con el agua «No se compra»: nada a la lista", generarLista(plan, [sopa], LUNES, [], base), []);
  igual("al pie, una vez cada una", noSeCompranDeSemana(plan, [sopa], LUNES, base), ["Agua", "Hielo"]);
  const compran = base.map((a) => (a.id === "ali_agua" ? { ...a, noComprar: undefined } : a));
  const l = generarLista(plan, [sopa], LUNES, [], compran);
  igualJSON("si la familia compra el agua (embotellada): el alimento (4 tazas) y la receta en Bebidas (2 tazas) suman, marcada", [l.length, texto(l[0]), l[0].deLaLlave ?? null, parteMarcada(l[0])], [1, "1,5 litros", null, true]);
  igual("…y al pie se aclara que la de «No se compra» es de las recetas", noSeCompranDeSemana(plan, [sopa], LUNES, compran), ["Agua (de las recetas)", "Hielo"]);
  const sinCatalogo = noSeCompranDeSemana(plan, [sopa], LUNES);
  igual("sin catálogo, como antes", sinCatalogo, viejo.noSeCompranDeSemana(plan, [sopa], LUNES));
  ok("lo marcado «No se compra» en cualquier alimento se salta en las recetas con ese nombre", generarLista({ [`${DIAS[0]}|almuerzo`]: { recetaId: "rec_pastel", porciones: 4 } }, [PASTEL], LUNES, [], base.map((a) => (a.id === "ali_leche" ? { ...a, noComprar: true as const } : a))).every((l) => claveIngrediente(l.nombre) !== "leche"));
});

seccion("6. Lo escrito a mano en el menú (sin cantidad)");
await caso("escritos", () => {
  const plan: PlanComidas = {
    [`${DIAS[0]}|cena`]: { texto: "Fruta picada", porciones: 4, mas: [{ texto: "Pan" }, { texto: "Sobras de porotos" }] },
    [`${DIAS[1]}|cena`]: { texto: "fruta  PICADA", porciones: 4, mas: [{ alimentoId: "ali_borrado", texto: "Kiwi" }, { texto: "Agua" }] },
    [`${DIAS[2]}|colacion`]: { texto: "Fruta pica​da", porciones: 2, mas: [it("ali_pan")] },
    [`${DIAS[3]}|almuerzo`]: { texto: "Donde la abuela 👵", porciones: 4 },
    [`${DIAS[4]}|almuerzo`]: { recetaId: "rec_x", texto: "Jalea", porciones: 4 },
    "2026-12-14|cena": { texto: "Jalea", porciones: 4 },
  };
  const lineas = generarLista(plan, [], LUNES, [], base);
  const e = textosSinCantidad(plan, LUNES, base, [], lineas);
  igualJSON(
    "uno por texto (sin tildes, mayúsculas ni invisibles), con dónde está; sin «Sobras», «Donde la abuela», el agua que no se compra, lo de otra semana ni lo que ya está en la lista («Pan»)",
    e.map((l) => [l.nombre, l.recetas]),
    [["Fruta picada", ["Colación", "Cena ×2"]], ["Kiwi", ["Cena"]]],
  );
  igualJSON("sin cantidad, con su categoría adivinada, y desmarcados", [e[1].cantidad, e[1].unidad, e[1].categoria, e.every((l) => l.escritoEnMenu && !parteMarcada(l))], [null, "unidad", "Verduras y frutas", true]);
  ok("claves propias (no chocan con las de la lista)", e.every((l) => l.clave.startsWith("escrito|")) && !lineas.some((l) => l.clave.startsWith("escrito|")));
  const pendiente: ItemCompra = { id: "p", nombre: "Kiwi", cantidad: null, unidad: "unidad", categoria: "Otros", comprado: false, origen: "menu", semana: LUNES, detalle: "Cena" };
  const e2 = textosSinCantidad(plan, LUNES, base, [pendiente], lineas);
  ok("lo ya mandado y pendiente parte marcado (si no, se quitaría al mandar)", e2.find((l) => l.nombre === "Kiwi")?.enLista === true && parteMarcada(e2.find((l) => l.nombre === "Kiwi")!));
  const e3 = textosSinCantidad(plan, LUNES, base, [{ ...pendiente, comprado: true }], lineas);
  ok("lo ya comprado: «ya en el carro», desmarcado", e3.find((l) => l.nombre === "Kiwi")?.yaComprado === true && !parteMarcada(e3.find((l) => l.nombre === "Kiwi")!));
  igualJSON("lineaAItem: sin cantidad y con dónde estaba", [lineaAItem(e[0], LUNES, "x").cantidad, lineaAItem(e[0], LUNES, "x").detalle], [null, "Colación, Cena ×2"]);
});

seccion("7. «Lista» se habilita");
await caso("hayParaLista", () => {
  const una = (c: ItemComida, tipo: TipoComida = "almuerzo"): PlanComidas => ({ [`${DIAS[0]}|${tipo}`]: { ...c, porciones: 4 } });
  igualJSON(
    "receta · alimento · texto · sobras · donde la abuela · agua · alimento borrado · nada · otra semana",
    [
      hayParaLista(una({ recetaId: "rec_x" }), LUNES, base),
      hayParaLista(una(it("ali_yogur")), LUNES, base),
      hayParaLista(una({ texto: "Fruta picada" }), LUNES, base),
      hayParaLista(una({ texto: "Sobras" }), LUNES, base),
      hayParaLista(una({ texto: "Donde la abuela 👵" }), LUNES, base),
      hayParaLista(una(it("ali_agua")), LUNES, base),
      hayParaLista(una({ alimentoId: "ali_borrado", texto: "Kiwi" }), LUNES, base),
      hayParaLista({}, LUNES, base),
      hayParaLista({ "2026-12-14|almuerzo": { recetaId: "rec_x", porciones: 4 } }, LUNES, base),
    ],
    [true, true, true, false, false, false, true, false, false],
  );
  ok("«Agua» escrita a mano tampoco (el alimento Agua no se compra)", !hayParaLista(una({ texto: "agua" }), LUNES, base));
});

seccion("8. Los datos de ejemplo");
await caso("ejemplo", () => {
  const ej = estadoEjemplo();
  const lunes = lunesDe(hoy());
  const l = generarLista(ej.plan, ej.recetas, lunes, ej.compras, ej.alimentos);
  igual("desayunos y colaciones con alimentos (10 espacios)", Object.values(ej.plan).flatMap((c) => [c, ...(c.mas ?? [])]).filter((x) => x?.alimentoId).length, 10);
  ok("…sólo en desayunos y colaciones", Object.entries(ej.plan).every(([k, c]) => /desayuno|colacion/.test(k) || ![c, ...(c.mas ?? [])].some((x) => x?.alimentoId)));
  igualJSON("galletas para 2: 1 paquete; plátanos 4 + 2", [texto(linea(l, "Galletas")!), texto(linea(l, "Plátano")!)], ["1 paquete", "6"]);
  ok("la leche del desayuno y la del pastel juntas", linea(l, "Leche")!.recetas.includes("Pastel de choclo") && linea(l, "Leche")!.recetas[0] === "Desayuno (2 tazas)");
  const e = textosSinCantidad(ej.plan, lunes, ej.alimentos, ej.compras, l);
  ok("lo escrito a mano aparte (Pan con palta, Fruta picada, Jalea…), sin «Sobras» ni «Donde la abuela»", e.some((x) => x.nombre === "Pan con palta") && e.some((x) => x.nombre === "Jalea") && !e.some((x) => /sobras|abuela/i.test(x.nombre)));
  ok("«Lista» habilitada", hayParaLista(ej.plan, lunes, ej.alimentos));
});

seccion("9. Sin alimentos, lo mismo que antes (casos al azar contra la función publicada)");
await caso("azar", () => {
  let semilla = 20261213;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const de = <T>(l: readonly T[]): T => l[Math.floor(azar() * l.length)];
  const NOMBRES = ["Leche", "leche", "Leches", "Agua", "agua", "Agua tibia", "Agua mineral", "Hielo", "Papas", "papa", "Harina", "Azúcar", "Sal", "Huevos", "Pollo", "Choclo", "Arroz", "Aceite", "Plátano", "Galletas", "Pan", "Té", "Yogur", "Leche en polvo", "  Papas  "];
  const UNIDADES: Unidad[] = ["unidad", "g", "kg", "ml", "l", "taza", "cda", "cdta", "al gusto", "paquete", "lata", "diente", "pizca", "atado"];
  const CATS: CategoriaIngrediente[] = ["Otros", "Bebidas", "Despensa", "Lácteos y huevos", "Verduras y frutas", NO_SE_COMPRA];
  const TIPOS: TipoComida[] = ["desayuno", "colacion", "almuerzo", "once", "cena"];
  const dias = [...diasDeSemana("2026-11-30"), ...DIAS, ...diasDeSemana("2026-12-14")];
  let iguales = 0;
  let igualesCatalogo = 0;
  let igualesConAgua = 0;
  let pie = 0;
  let conAguaDistinta = 0;
  let notas = 0;
  /** Sin las notas de lo escrito a mano (van al final de `recetas`). */
  const sinNotas = (ls: LineaGenerada[]) => ls.map((l) => ({ ...l, recetas: l.recetas.filter((r) => !r.endsWith(ESCRITO_A_MANO)) }));
  const N = 400;
  const malos: unknown[] = [];
  for (let n = 0; n < N; n++) {
    const recetas: Receta[] = Array.from({ length: 1 + Math.floor(azar() * 6) }, (_, i) => ({
      id: `r${i}`,
      nombre: de(["Cazuela", "Charquicán", "Pastel", "Sopa", "Queque", "Cazuela"]) + (azar() < 0.5 ? "" : ` ${i}`),
      emoji: "🍲",
      porciones: 1 + Math.floor(azar() * 8),
      pasos: [],
      ingredientes: Array.from({ length: Math.floor(azar() * 7) }, (_, j) => {
        const unidad = de(UNIDADES);
        const cantidad = unidad === "al gusto" || azar() < 0.2 ? null : Math.round(azar() * 1000) / (azar() < 0.5 ? 1 : 4);
        return { id: `i${j}`, nombre: de(NOMBRES), cantidad, unidad, categoria: de(CATS), ...(cantidad != null && azar() < 0.1 ? { estimado: true as const } : {}) };
      }),
    }));
    const plan: PlanComidas = {};
    for (let k = 0; k < 12; k++) {
      const item = (): ItemComida | null => {
        const r = azar();
        if (r < 0.45) return { recetaId: azar() < 0.9 ? de(recetas).id : "rec_borrada" };
        if (r < 0.65) return { texto: de(["Fruta", "Sobras", "Yogur", "Pan", "Comemos fuera", "Leche"]) };
        if (r < 0.8) return itemDeAlimento(de(ALIMENTOS_BASE)); // con alimento, pero sin catálogo: no cuenta
        return null;
      };
      const primero = item() ?? { texto: "Té" };
      plan[`${de(dias)}|${de(TIPOS)}`] = { ...primero, porciones: 1 + Math.floor(azar() * 9), ...(azar() < 0.6 ? { mas: [item(), item(), item()] } : {}) };
    }
    const compras: ItemCompra[] = Array.from({ length: Math.floor(azar() * 6) }, (_, i) => ({
      id: `c${i}`,
      nombre: de(NOMBRES),
      cantidad: azar() < 0.2 ? null : Math.round(azar() * 500),
      unidad: de(UNIDADES),
      categoria: "Otros",
      comprado: azar() < 0.6,
      origen: azar() < 0.8 ? "menu" : "manual",
      semana: azar() < 0.8 ? LUNES : "2026-11-30",
    }));
    const antes = viejo.generarLista(json(plan), json(recetas), LUNES, json(compras));
    // (a) Sin catálogo: idéntico (aunque el menú tenga espacios con alimentoId), salvo las notas de lo escrito a mano
    // con el nombre de una línea («Té» escrito y una receta con té): la versión publicada no miraba lo escrito.
    const conNotas = generarLista(json(plan), json(recetas), LUNES, json(compras));
    if (conNotas.some((l) => l.recetas.some((r) => r.endsWith(ESCRITO_A_MANO)))) notas++;
    const a = sinNotas(conNotas);
    if (JSON.stringify(a) === JSON.stringify(antes)) iguales++;
    else if (malos.length < 2) malos.push({ n, a, antes });
    // (b) Con un catálogo sin «No se compra» y un menú sin alimentos: idéntico.
    const sinAli = json(plan);
    for (const c of Object.values(sinAli)) {
      if (c.alimentoId) delete c.alimentoId;
      c.mas = c.mas?.map((x) => (x?.alimentoId ? { texto: x.texto } : x));
    }
    const catalogo = base.filter((x) => !x.noComprar);
    const b = sinNotas(generarLista(sinAli, json(recetas), LUNES, json(compras), catalogo));
    if (JSON.stringify(b) === JSON.stringify(viejo.generarLista(sinAli, json(recetas), LUNES, json(compras)))) igualesCatalogo++;
    // (c) Con la lista sugerida (el Agua no se compra): lo mismo, menos las líneas de «Agua».
    const c = sinNotas(generarLista(sinAli, json(recetas), LUNES, json(compras), base));
    const esperado = viejo.generarLista(sinAli, json(recetas), LUNES, json(compras)).filter((l) => !l.clave.startsWith("agua|"));
    if (JSON.stringify(c) === JSON.stringify(esperado)) igualesConAgua++;
    if (esperado.length !== viejo.generarLista(sinAli, json(recetas), LUNES, json(compras)).length) conAguaDistinta++;
    if (JSON.stringify(noSeCompranDeSemana(plan, recetas, LUNES)) === JSON.stringify(viejo.noSeCompranDeSemana(plan, recetas, LUNES))) pie++;
  }
  igual(`(a) ${N} menús al azar sin catálogo: idéntico a la función publicada (sin las notas de lo escrito a mano)`, iguales, N);
  ok(`(en ${notas} menús había algo escrito a mano con el nombre de una línea)`, notas > 50, notas);
  if (malos.length) console.log(JSON.stringify(malos).slice(0, 2000));
  igual(`(b) con un catálogo sin «No se compra» y sin alimentos en el menú: idéntico`, igualesCatalogo, N);
  igual(`(c) con la lista sugerida: idéntico salvo las líneas de «Agua» (en ${conAguaDistinta} menús), que pasan al pie`, igualesConAgua, N);
  igual("noSeCompranDeSemana sin catálogo: idéntico", pie, N);
  ok("(los casos al azar sí tenían agua que cambiar)", conAguaDistinta > 20, conAguaDistinta);
});


seccion("10. Una receta que pide el alimento en su envase (verificación final, A1–A3)");
await caso("envase de receta", () => {
  const TORTA: Receta = {
    id: "rec_torta",
    nombre: "Torta de galletas",
    emoji: "🍰",
    porciones: 8,
    pasos: [],
    ingredientes: [ing("Galletas", 1, "paquete", "Despensa"), ing("Leche", 1, "taza", "Lácteos y huevos")],
  };
  const plan: PlanComidas = {};
  for (const d of DIAS.slice(0, 5)) plan[`${d}|colacion`] = { ...it("ali_galletas"), porciones: 2 };
  plan[`${DIAS[5]}|once`] = { recetaId: "rec_torta", porciones: 8 };
  const l = generarLista(plan, [TORTA], LUNES, [], base);
  const g = l.filter((x) => claveIngrediente(x.nombre) === "galleta");
  igualJSON(
    "A1 una sola línea: 10 galletas + 1 paquete de 6 de la torta = 16 → «3 paquetes», con las dos procedencias",
    g.map((x) => [x.nombre, texto(x), x.necesario, x.recetas, x.emoji, x.categoria]),
    [["Galletas", "3 paquetes", "16", ["Colación ×5 (2 c/u)", "Torta de galletas"], "🍪", "Despensa"]],
  );
  const compradas = l.map((x, i) => ({ ...lineaAItem(x, LUNES, `c${i}`), comprado: true }));
  const l2 = generarLista(plan, [TORTA], LUNES, compradas, base);
  const g2 = l2.filter((x) => claveIngrediente(x.nombre) === "galleta");
  igualJSON("A2 después de comprar los 3 paquetes: «✓ ya en el carro» (ya compraste 3 paquetes)", g2.map((x) => [x.yaComprado, x.cantidad, x.descontado]), [[true, 0, "3 paquetes"]]);
  ok("A3 con todo comprado nada parte marcado", l2.filter(parteMarcada).length === 0, l2.filter(parteMarcada).map((x) => `${x.nombre} ${texto(x)}`));
  // Lo comprado en el envase de antes de este arreglo (dos ítems: «2 paquetes» del alimento y «1 paquete» de la receta).
  const dos = [
    { id: "x1", nombre: "Galletas", cantidad: 2, unidad: "paquete" as const, categoria: "Despensa" as const, comprado: true, origen: "menu" as const, semana: LUNES },
    { id: "x2", nombre: "Galletas", cantidad: 1, unidad: "paquete" as const, categoria: "Despensa" as const, comprado: true, origen: "menu" as const, semana: LUNES },
  ];
  ok("…y si se compraron en dos ítems, también se descuentan los dos", generarLista(plan, [TORTA], LUNES, dos, base).find((x) => claveIngrediente(x.nombre) === "galleta")?.yaComprado === true);
  // Pendiente (mandado y sin comprar) en el envase: se reconoce en la línea del alimento.
  ok("lo mandado en paquetes y pendiente se reconoce (enLista)", generarLista(plan, [TORTA], LUNES, [{ ...dos[0], comprado: false }], base).find((x) => claveIngrediente(x.nombre) === "galleta")?.enLista === true);
  // Sin el alimento en el menú: la receta sola, como antes («Galletas 1 paquete»).
  const sola = generarLista({ [`${DIAS[5]}|once`]: { recetaId: "rec_torta", porciones: 8 } }, [TORTA], LUNES, [], base);
  igualJSON("sin el alimento en el menú, la receta sola como antes", sola.filter((x) => claveIngrediente(x.nombre) === "galleta").map((x) => [texto(x), x.necesario ?? null, x.emoji ?? null]), [["1 paquete", null, null]]);
  // Un envase en kilos con «trae» (pan de a 10 por kilo) y una receta que pide gramos.
  const pan: Alimento = { id: "x_pan", nombre: "Pan", emoji: "🥖", categoria: "Panadería", porPersona: 1, unidad: "unidad", compra: { unidad: "kg", trae: 10 } };
  const SANDW: Receta = { id: "rec_s", nombre: "Sándwich", emoji: "🥪", porciones: 4, pasos: [], ingredientes: [ing("Pan", 500, "g", "Panadería")] };
  const lp = generarLista({ [`${DIAS[0]}|once`]: { ...itemDeAlimento(pan), porciones: 5 }, [`${DIAS[1]}|cena`]: { recetaId: "rec_s", porciones: 4 } }, [SANDW], LUNES, [{ id: "k", nombre: "Pan", cantidad: 500, unidad: "g", categoria: "Panadería", comprado: true, origen: "menu", semana: LUNES }], [pan]);
  igualJSON("pan de a 10 por kilo: 5 + 500 g de la receta (5) = 10 → 1 kg; ya compraste 500 g (5) → «0,5 kg»", lp.map((x) => [x.nombre, texto(x), x.descontado, x.recetas]), [["Pan", "0,5 kg", "0,5 kg", ["Once (5)", "Sándwich"]]]);
  // Un envase con la misma unidad (huevos de a 12 «por unidad»): no se mezcla (12 huevos no son 1).
  const huevo: Alimento = { id: "x_h", nombre: "Huevo", emoji: "🥚", categoria: "Lácteos y huevos", porPersona: 1, unidad: "unidad", compra: { unidad: "unidad", trae: 12 } };
  const TORT: Receta = { id: "rec_t", nombre: "Tortilla", emoji: "🍳", porciones: 4, pasos: [], ingredientes: [ing("Huevos", 3, "unidad", "Lácteos y huevos")] };
  const lh = generarLista({ [`${DIAS[0]}|desayuno`]: { ...itemDeAlimento(huevo), porciones: 4 }, [`${DIAS[1]}|cena`]: { recetaId: "rec_t", porciones: 4 } }, [TORT], LUNES, [], [huevo]);
  igualJSON("huevos «por unidad» de a 12 (la misma unidad): 4 + 3 = 7 (no 4 + 36)", lh.map((x) => [x.nombre, texto(x), x.necesario ?? null]), [["Huevo", "7", null]]);
});

seccion("11. Lo escrito a mano con el nombre de una línea (verificación final, G1 y T4)");
await caso("escrito con nombre de línea", () => {
  const plan: PlanComidas = {};
  for (const d of DIAS.slice(0, 2)) plan[`${d}|colacion`] = { ...it("ali_yogur"), porciones: 2 };
  for (const d of DIAS.slice(2, 5)) plan[`${d}|colacion`] = { texto: "Yogur", porciones: 2 };
  plan[`${DIAS[5]}|desayuno`] = { texto: "yogures", porciones: 4 };
  const l = generarLista(plan, [], LUNES, [], base);
  const e = textosSinCantidad(plan, LUNES, base, [], l);
  igualJSON(
    "G1 «Yogur» escrito en 3 colaciones y «yogures» en un desayuno: anotados en la línea del alimento, sin cantidad",
    l.map((x) => [x.nombre, texto(x), x.recetas]),
    [["Yogur", "4", ["Colación ×2 (2 c/u)", "Desayuno (escrito a mano, sin cantidad)", "Colación ×3 (escrito a mano, sin cantidad)"]]],
  );
  igual("…y no salen otra vez aparte", e.map((x) => x.nombre), []);
  igual("…el detalle en Compras lo dice", lineaAItem(l[0], LUNES, "y").detalle, "Colación ×2 (2 c/u), Desayuno (escrito a mano, sin cantidad), Colación ×3 (escrito a mano, sin cantidad)");
  const p2: PlanComidas = {
    [`${DIAS[0]}|colacion`]: { ...it("ali_platano"), porciones: 2 },
    [`${DIAS[1]}|colacion`]: { texto: "Plátanos", porciones: 2 },
    [`${DIAS[2]}|colacion`]: { texto: "platano\u200b", porciones: 2 },
    [`${DIAS[3]}|colacion`]: { texto: "Fruta picada", porciones: 2 },
  };
  const l2 = generarLista(p2, [], LUNES, [], base);
  igualJSON("T4 «Plátanos» y «platano» (con un invisible) escritos junto al alimento Plátano: en su línea", l2.map((x) => x.recetas), [["Colación (2)", "Colación ×2 (escrito a mano, sin cantidad)"]]);
  igual("…lo demás escrito a mano sigue aparte", textosSinCantidad(p2, LUNES, base, [], l2).map((x) => x.nombre), ["Fruta picada"]);
  // Con una receta (sin alimento): «Pan» escrito en el desayuno y un sándwich con pan.
  const SANDW: Receta = { id: "rec_s", nombre: "Sándwich", emoji: "🥪", porciones: 4, pasos: [], ingredientes: [ing("Pan", 4, "unidad", "Panadería")] };
  const l3 = generarLista({ [`${DIAS[0]}|cena`]: { recetaId: "rec_s", porciones: 4 }, [`${DIAS[1]}|desayuno`]: { texto: "Pan", porciones: 4 }, [`${DIAS[2]}|desayuno`]: { texto: "Pan", porciones: 4 } }, [SANDW], LUNES, [], base.filter((a) => a.id !== "ali_pan"));
  igualJSON("«Pan» escrito y una receta con pan: en la línea de la receta", l3.map((x) => [x.nombre, texto(x), x.recetas]), [["Pan", "4", ["Sándwich", "Desayuno ×2 (escrito a mano, sin cantidad)"]]]);
  // Lo que no se compra o es comida entera no se anota.
  const l4 = generarLista({ [`${DIAS[0]}|almuerzo`]: { recetaId: "rec_s", porciones: 4, mas: [{ texto: "Agua" }] }, [`${DIAS[1]}|almuerzo`]: { texto: "Sobras", porciones: 4 } }, [{ ...SANDW, ingredientes: [...SANDW.ingredientes, ing("Sobras", 1, "unidad")] }], LUNES, [], base);
  ok("ni el agua (no se compra) ni «Sobras» (comida entera) se anotan", l4.every((x) => !x.recetas.some((r) => r.endsWith(ESCRITO_A_MANO))), l4.map((x) => x.recetas));
});

fin();
