// 🍌 Alimentos de la casa: la lógica pura de lib/alimentos.ts (catálogo, nombres, buscar, el menú, más usados,
// porciones, lo escrito a mano, «No es un alimento» y los textos para mostrar) y cómo los muestran las funciones del
// menú (lib/comidas.ts).
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/alimentos/logica.test.ts
import {
  ALIMENTOS_BASE,
  MAX_IGNORADOS,
  SUGERIDOS_POR_TIPO,
  adivinarEmoji,
  alimentoPorNombre,
  alimentosBase,
  alimentosDe,
  borrarAlimento,
  buscarAlimentos,
  calzaPista,
  catalogoAlimentos,
  convertirTexto,
  dejarDeIgnorar,
  editarCatalogo,
  guardarAlimento,
  idAlimento,
  ignorarTexto,
  itemDeAlimento,
  itemDesdeTexto,
  limpiarNombre,
  mapaAlimentos,
  masUsados,
  mismoNombre,
  nuevoAlimento,
  pistaEspacio,
  porcionesIniciales,
  problemaAlimento,
  renombrarEnPlan,
  resumenAlimento,
  textoPorPersona,
  textoTotal,
  textosLibres,
  ultimasPorciones,
  usosAlimento,
} from "@/lib/alimentos";
import { CATEGORIAS } from "@/lib/compras";
import { emojiComida, esComidaEntera, esTextoSinCompra, itemsVisibles, nombreComida, nombreItem, nombresComida } from "@/lib/comidas";
import type { Alimento, ComidaPlanificada, PlanComidas } from "@/lib/datos/tipos";
import { caso, fin, igual, igualJSON, json, ok, seccion } from "../comidas/comun";

const base = alimentosBase();
const A = (id: string) => base.find((a) => a.id === id)!;
const it = (id: string) => itemDeAlimento(A(id));

seccion("1. La lista sugerida y el catálogo");
await caso("base", () => {
  igual("17 alimentos con ids fijos", ALIMENTOS_BASE.length, 17);
  ok("ids únicos y «ali_…»", new Set(ALIMENTOS_BASE.map((a) => a.id)).size === 17 && ALIMENTOS_BASE.every((a) => a.id.startsWith("ali_")));
  ok("todas las categorías son de Compras (ninguna «No se compra»)", ALIMENTOS_BASE.every((a) => CATEGORIAS.some((c) => c.nombre === a.categoria)));
  igual("sólo el agua no se compra", ALIMENTOS_BASE.filter((a) => a.noComprar).map((a) => a.nombre), ["Agua"]);
  igualJSON("leche: ½ taza por persona, se compra en litros", [A("ali_leche").porPersona, A("ali_leche").unidad, A("ali_leche").compra], [0.5, "taza", { unidad: "l" }]);
  igualJSON("galletas: en paquetes de 6", A("ali_galletas").compra, { unidad: "paquete", trae: 6 });
  igualJSON("jamón y queso en gramos; pan por unidad", [A("ali_jamon").unidad, A("ali_queso").unidad, A("ali_pan").unidad], ["g", "g", "unidad"]);
  ok("ALIMENTOS_BASE no se puede cambiar", Object.isFrozen(ALIMENTOS_BASE) && Object.isFrozen(ALIMENTOS_BASE[5]) && Object.isFrozen(ALIMENTOS_BASE[5].compra));
  const copia = alimentosBase();
  copia[5].compra!.unidad = "ml";
  copia[0].nombre = "Otro";
  ok("alimentosBase es una copia nueva cada vez", A("ali_leche").compra!.unidad === "l" && alimentosBase()[0].nombre === "Plátano" && ALIMENTOS_BASE[5].compra!.unidad === "l");
  ok("catálogo sin guardar = la sugerida; guardado vacío = vacío", catalogoAlimentos(undefined) === ALIMENTOS_BASE && catalogoAlimentos([]).length === 0);
  ok("alimentosDe(estado)", alimentosDe({ alimentos: undefined }) === ALIMENTOS_BASE && alimentosDe({ alimentos: [A("ali_te")] }).length === 1);
  ok("mapaAlimentos por id", mapaAlimentos(base).get("ali_te")?.nombre === "Té");
  // editarCatalogo: el primer cambio parte de la sugerida y guarda la lista entera.
  const kiwi = nuevoAlimento("Kiwi", "ali_kiwi")!;
  const f = editarCatalogo((l) => guardarAlimento(l, kiwi));
  igual("primer cambio (nunca guardado): la sugerida + el nuevo", f(undefined).map((a) => a.id), [...ALIMENTOS_BASE.map((a) => a.id), "ali_kiwi"]);
  igual("sobre lo guardado (409: se vuelve a aplicar sobre lo último)", f([A("ali_te")]).map((a) => a.id), ["ali_te", "ali_kiwi"]);
  const previo = [A("ali_te")];
  f(previo);
  ok("no cambia la lista que recibe", previo.length === 1);
});

seccion("2. Nombres, crear, cambiar y borrar");
await caso("nombres", () => {
  igual("espacios de sobra", limpiarNombre("  Pan   de   molde  "), "Pan de molde");
  igual("caracteres invisibles fuera (de ancho cero, marca de dirección, control)", limpiarNombre("Ki​wi‎\u0007 ⁠verde"), "Kiwi verde");
  igual("la unión de un emoji compuesto se respeta", limpiarNombre("Pan 👨‍👩‍👧"), "Pan 👨‍👩‍👧");
  igual("sin letras ni números: vacío", [limpiarNombre("   "), limpiarNombre("​‌"), limpiarNombre("🍌🍌"), limpiarNombre(42)], ["", "", "", ""]);
  const largo = limpiarNombre("🍌".repeat(30) + "a".repeat(80));
  ok("como mucho 60 letras, sin cortar un emoji", [...largo].length === 60 && !/[\uD800-\uDBFF]$/.test(largo), largo);
  igual("NFC: la «é» escrita de dos formas es la misma", limpiarNombre("Café"), "Café");

  const id1 = idAlimento();
  const id2 = idAlimento();
  ok("idAlimento: «ali_…» y distintos", id1.startsWith("ali_") && id1 !== id2);
  igualJSON("nuevoAlimento adivina emoji y categoría, 1 unidad por persona", nuevoAlimento("  Kiwis ", "ali_k"), { id: "ali_k", nombre: "Kiwis", emoji: "🥝", categoria: "Verduras y frutas", porPersona: 1, unidad: "unidad" });
  igualJSON("agua de la llave o hielo: «🚰 No se compra»", [nuevoAlimento("Agua tibia", "x")?.noComprar, nuevoAlimento("Cubos de hielo", "y")?.noComprar, nuevoAlimento("Agua mineral", "z")?.noComprar], [true, true, null]);
  igual("un nombre que no sirve: null", nuevoAlimento("   "), null);

  ok("mismoNombre: sin tildes, mayúsculas ni plural", mismoNombre(base, "PLATANOS")?.id === "ali_platano" && mismoNombre(base, "té")?.id === "ali_te");
  ok("…sin contarse a sí mismo", !mismoNombre(base, "Plátano", "ali_platano"));
  igual("problemaAlimento: sin nombre", problemaAlimento({ ...A("ali_te"), nombre: " " }, base), "Escribe el nombre del alimento.");
  igual("…repetido", problemaAlimento({ ...nuevoAlimento("plátanos", "ali_nuevo")! }, base), "Ya tienes «Plátano» en tus alimentos.");
  ok("…cantidad imposible", !!problemaAlimento({ ...A("ali_te"), porPersona: 0 }, base) && !!problemaAlimento({ ...A("ali_te"), porPersona: 5000 }, base));
  ok("…«al gusto» sin cantidad está bien", problemaAlimento({ ...A("ali_te"), unidad: "al gusto", porPersona: null }, base) === null);
  ok("…envase con «trae» imposible", !!problemaAlimento({ ...A("ali_galletas"), compra: { unidad: "paquete", trae: -2 } }, base));
  ok("…uno bueno: null", problemaAlimento(A("ali_galletas"), base) === null);

  const kiwi = nuevoAlimento("Kiwi", "ali_kiwi")!;
  const l1 = guardarAlimento(base, kiwi);
  const l2 = guardarAlimento(l1, kiwi);
  ok("guardar agrega; guardar dos veces el mismo es lo mismo (doble toque)", l1.length === 18 && l2.length === 18 && base.length === 17);
  const l3 = guardarAlimento(l2, { ...kiwi, nombre: "Kiwi verde" });
  ok("guardar con el mismo id lo cambia en su lugar", l3.length === 18 && l3[17].nombre === "Kiwi verde");
  ok("borrar por id; borrar dos veces es lo mismo", borrarAlimento(l3, "ali_kiwi").length === 17 && borrarAlimento(borrarAlimento(l3, "ali_kiwi"), "ali_kiwi").length === 17);
});

seccion("3. Adivinar el emoji y buscar");
await caso("buscar", () => {
  igual("emojis por el nombre", ["Plátanos", "Pan de molde", "Yogur de frutilla", "Leche descremada", "Té verde", "Queque", "Algo raro"].map(adivinarEmoji), ["🍌", "🍞", "🥣", "🥛", "🍵", "🍰", "🍽️"]);
  igual("sin palabra conocida: el de su categoría", adivinarEmoji("Detergente"), "🧽");
  igual("«pla» encuentra Plátano", buscarAlimentos(base, "pla").map((a) => a.nombre), ["Plátano"]);
  igual("«platanos» (plural) y «PLÁTANO» también", [buscarAlimentos(base, "platanos")[0]?.nombre, buscarAlimentos(base, "PLÁTANO")[0]?.nombre], ["Plátano", "Plátano"]);
  igual("«uva» encuentra Uvas", buscarAlimentos(base, "uva").map((a) => a.nombre), ["Uvas"]);
  igual("«caja» encuentra Jugo en caja (no es la primera palabra)", buscarAlimentos(base, "caja").map((a) => a.nombre), ["Jugo en caja"]);
  const conPan = [...base, nuevoAlimento("Pan amasado", "ali_pa")!, nuevoAlimento("Empanada", "ali_em")!];
  igual("primero el nombre igual, después los que empiezan así (Empanada no: no empieza con «pan»)", buscarAlimentos(conPan, "pan").map((a) => a.nombre), ["Pan", "Pan amasado"]);
  igual("sin nada escrito: todos por nombre", buscarAlimentos(base, "  ").length, 17);
  igual("nada que calce", buscarAlimentos(base, "zzz"), []);
  ok("alimentoPorNombre: igual sin tildes ni plural", alimentoPorNombre(base, " platanos ")?.id === "ali_platano" && alimentoPorNombre(base, "TE")?.id === "ali_te");
  ok("…dos con el mismo nombre: no se adivina", !alimentoPorNombre([...base, { ...A("ali_te"), id: "ali_te2", nombre: "te" }], "Té"));
  ok("…«Fruta» no es un alimento de la sugerida", !alimentoPorNombre(base, "Fruta"));
});

seccion("4. En el menú");
await caso("menu", () => {
  igualJSON("itemDeAlimento: siempre con su nombre en texto", it("ali_yogur"), { alimentoId: "ali_yogur", texto: "Yogur" });
  igualJSON("itemDesdeTexto: escrito igual que un alimento → el alimento", itemDesdeTexto("  yogur ", base), { alimentoId: "ali_yogur", texto: "Yogur" });
  igualJSON("…si no, el texto tal cual", itemDesdeTexto(" Fruta picada ", base), { texto: "Fruta picada" });
  const plan: PlanComidas = {
    "2026-12-07|colacion": { ...it("ali_platano"), porciones: 2, mas: [it("ali_yogur"), null, { texto: "Galletas de avena" }] },
    "2026-12-08|colacion": { ...it("ali_platano"), porciones: 2 },
    "2026-12-01|desayuno": { recetaId: "rec_x", porciones: 4, mas: [it("ali_platano")] },
    "2026-12-08|almuerzo": { recetaId: "rec_y", porciones: 4 },
  };
  igualJSON("usosAlimento: las comidas que lo tienen y cuántas desde hoy", usosAlimento(plan, "ali_platano", "2026-12-07"), { comidas: ["2026-12-01|desayuno", "2026-12-07|colacion", "2026-12-08|colacion"], desdeHoy: 2 });
  const ren = renombrarEnPlan(plan, { id: "ali_platano", nombre: "Banana" });
  igualJSON("renombrarEnPlan: el texto pasa al nombre nuevo (en el primer espacio y en «mas»)", [ren["2026-12-07|colacion"].texto, ren["2026-12-01|desayuno"].mas?.[0]], ["Banana", { alimentoId: "ali_platano", texto: "Banana" }]);
  ok("…lo demás queda igual (la misma comida)", ren["2026-12-08|almuerzo"] === plan["2026-12-08|almuerzo"] && ren["2026-12-07|colacion"].mas?.[1] === null);
  ok("…sin nada que cambiar: la misma `plan`", renombrarEnPlan(plan, { id: "ali_yogur", nombre: "Yogur" }) === plan);

  // Cómo lo muestran las funciones del menú (lib/comidas.ts).
  const mapa = mapaAlimentos(base);
  const recetas = new Map([["rec_x", { id: "rec_x", nombre: "Tostadas", emoji: "🥑" } as never]]);
  const renombrado = mapaAlimentos(guardarAlimento(base, { ...A("ali_platano"), nombre: "Banana", emoji: "🍌" }));
  igual("nombreItem: con el catálogo, el nombre de ahora", nombreItem(it("ali_platano"), recetas, renombrado), "Banana");
  igual("…sin catálogo o con el alimento borrado, su texto", [nombreItem(it("ali_platano"), recetas), nombreItem(it("ali_platano"), recetas, new Map())], ["Plátano", "Plátano"]);
  igual("nombresComida y nombreComida", [nombresComida(plan["2026-12-07|colacion"], recetas, mapa), nombreComida(plan["2026-12-07|colacion"], recetas, mapa)], [["Plátano", "Yogur", "Galletas de avena"], "Plátano · Yogur · Galletas de avena"]);
  igual("emojiComida: la receta primero; si no hay, el primer alimento (sólo con el catálogo)", [emojiComida(plan["2026-12-01|desayuno"], recetas, mapa), emojiComida(plan["2026-12-07|colacion"], recetas, mapa), emojiComida(plan["2026-12-07|colacion"], recetas)], ["🥑", "🍌", undefined]);
  ok("un alimento no es comida entera; «Sobras» sí", !esComidaEntera({ ...it("ali_te"), porciones: 2 } as ComidaPlanificada, "once", recetas, mapa) && esComidaEntera({ texto: "Sobras", porciones: 2 }, "almuerzo", recetas, mapa));
  igual("itemsVisibles con un alimento borrado: queda su texto", itemsVisibles(plan["2026-12-08|colacion"], "colacion", recetas, new Map()).filter(Boolean).length, 1);
  ok("esTextoSinCompra: comida entera y comer en otra parte", ["Sobras de porotos", "Comemos fuera", "Donde la abuela 👵", "Sin colación", "pedimos sushi", "  "].every(esTextoSinCompra));
  ok("…lo que se come en casa no", !["Fruta picada", "Yogur", "Sándwich de quesillo", "Pan con palta", "Sopaipillas"].some(esTextoSinCompra));
});

seccion("5. Más usados y sugeridos");
await caso("masUsados", () => {
  igual("pistaEspacio: el espacio «Fruta» de la colación", [pistaEspacio("colacion", 0), pistaEspacio("almuerzo", 0), pistaEspacio("almuerzo", 1), pistaEspacio("almuerzo", 9)], ["fruta", "proteina", "pan", undefined]);
  ok("calzaPista", calzaPista(A("ali_platano"), "fruta") && !calzaPista(A("ali_palta"), "fruta") && calzaPista(A("ali_galletas"), "pan") && calzaPista(A("ali_huevo"), "proteina") && !calzaPista(A("ali_huevo"), "lacteo"));
  const hoy = "2026-12-13";
  igual("sin usos: los sugeridos de la colación, en su orden", masUsados({}, base, "colacion", { hoy }).map((a) => a.id), SUGERIDOS_POR_TIPO.colacion.slice(0, 8));
  const plan: PlanComidas = {};
  for (let i = 0; i < 6; i++) plan[`2026-12-0${i + 1}|colacion`] = { ...it("ali_galletas"), porciones: 2, mas: [it("ali_uvas")] };
  plan["2026-12-07|colacion"] = { ...it("ali_jugo_caja"), porciones: 2 };
  plan["2026-08-01|colacion"] = { ...it("ali_cafe"), porciones: 2 }; // hace más de 8 semanas: no cuenta
  plan["2026-12-08|desayuno"] = { ...it("ali_te"), porciones: 4 }; // otro tipo: no cuenta
  const r = masUsados(plan, base, "colacion", { hoy }).map((a) => a.id);
  igual("los más usados primero (6 uvas y 6 galletas: empate, por el orden de los sugeridos; 1 jugo), después los sugeridos", r.slice(0, 4), ["ali_uvas", "ali_galletas", "ali_jugo_caja", "ali_platano"]);
  ok("…sin lo de hace más de 8 semanas ni de otro tipo de comida", !r.includes("ali_cafe") && !r.includes("ali_te"));
  igual("en el espacio «Fruta», las frutas primero", masUsados(plan, base, "colacion", { hoy, espacio: 0, n: 3 }).map((a) => a.id), ["ali_uvas", "ali_platano", "ali_manzana"]);
  ok("un alimento borrado no aparece (aunque esté en el menú)", !masUsados(plan, borrarAlimento(base, "ali_galletas"), "colacion", { hoy }).some((a) => a.id === "ali_galletas"));
  igual("un sugerido borrado tampoco", masUsados({}, borrarAlimento(base, "ali_platano"), "colacion", { hoy, n: 2 }).map((a) => a.id), ["ali_manzana", "ali_mandarina"]);
});

seccion("6. Porciones de cada tipo de comida");
await caso("porciones", () => {
  const plan: PlanComidas = {
    "2026-12-07|colacion": { ...it("ali_platano"), porciones: 2 },
    "2026-12-09|colacion": { ...it("ali_yogur"), porciones: 3 },
    "2026-12-12|colacion": { texto: "Fruta", porciones: 7 }, // de puro texto: no cuenta (las porciones nunca se vieron)
    "2026-12-20|colacion": { ...it("ali_yogur"), porciones: 5 },
    "2026-12-10|almuerzo": { recetaId: "rec_x", porciones: 6 },
  };
  igual("la última de ese tipo hasta la fecha (sin las de puro texto)", ultimasPorciones(plan, "colacion", "2026-12-13"), 3);
  igual("si no hay antes, la primera después", ultimasPorciones(plan, "colacion", "2026-12-01"), 2);
  igual("con receta también cuenta", ultimasPorciones(plan, "almuerzo", "2026-12-13"), 6);
  igual("ninguna: undefined", ultimasPorciones(plan, "cena", "2026-12-13"), undefined);
  igual("porcionesIniciales: las últimas o la familia", [porcionesIniciales(plan, "colacion", "2026-12-13", 4), porcionesIniciales(plan, "cena", "2026-12-13", 4), porcionesIniciales(plan, "cena", "2026-12-13", 0)], [3, 4, 1]);
});

seccion("7. Lo escrito a mano y «Convertir en alimento»");
await caso("textos", () => {
  const plan: PlanComidas = {
    "2026-11-01|colacion": { texto: "Yogur", porciones: 2 }, // antes de `desde`
    "2026-12-07|colacion": { texto: "Yogur", porciones: 2, mas: [{ texto: "Fruta picada" }, { texto: "  yogur  " }] },
    "2026-12-08|colacion": { texto: "YOGUR", porciones: 2, mas: [{ texto: "Jalea" }] },
    "2026-12-09|almuerzo": { texto: "Sobras de porotos", porciones: 4 },
    "2026-12-10|cena": { recetaId: "rec_x", texto: "Yogur", porciones: 4, mas: [{ ...it("ali_pan") }, { alimentoId: "ali_borrado", texto: "Kiwi" }] },
    "2026-12-11|once": { texto: "Ye​gur", porciones: 4 },
  };
  const antes = json(plan);
  const l = textosLibres(plan, base, { desde: "2026-12-01" });
  igualJSON(
    "los textos distintos (sin tildes, mayúsculas ni espacios), de más a menos, con el alimento si ya existe",
    l.map((t) => [t.texto, t.n, t.alimentoId ?? null]),
    [["Yogur", 3, "ali_yogur"], ["Fruta picada", 1, null], ["Jalea", 1, null], ["Kiwi", 1, null], ["Yegur", 1, null]],
  );
  igualJSON("…con sus comidas", l[0].comidas, ["2026-12-07|colacion", "2026-12-08|colacion"]);
  ok("…sin «Sobras», sin recetas ni alimentos del catálogo, y con el de un alimento borrado («Kiwi»)", !l.some((t) => /sobras|pan/i.test(t.texto)) && l.some((t) => t.texto === "Kiwi"));
  igual("«No es un alimento» los oculta", textosLibres(plan, base, { desde: "2026-12-01", ignorados: [" jalea", "FRUTA PICADA"] }).map((t) => t.texto), ["Yogur", "Kiwi", "Yegur"]);

  const r1 = convertirTexto(plan, "yogur", A("ali_yogur"), { desde: "2026-12-01", alimentos: base });
  igual("convertir: los 3 espacios con ese texto desde `desde`", r1.n, 3);
  igualJSON("…pasan a { alimentoId, texto: nombre } (en el primero y en «mas»)", [r1.plan["2026-12-07|colacion"].alimentoId, r1.plan["2026-12-07|colacion"].mas?.[1], r1.plan["2026-12-08|colacion"].texto], ["ali_yogur", { alimentoId: "ali_yogur", texto: "Yogur" }, "Yogur"]);
  ok("…lo de antes de `desde`, con receta o de otro texto queda igual", r1.plan["2026-11-01|colacion"] === plan["2026-11-01|colacion"] && r1.plan["2026-12-10|cena"] === plan["2026-12-10|cena"] && r1.plan["2026-12-11|once"] === plan["2026-12-11|once"]);
  ok("…las porciones y lo demás de la comida se conservan", r1.plan["2026-12-07|colacion"].porciones === 2 && r1.plan["2026-12-07|colacion"].mas?.[0]?.texto === "Fruta picada");
  const r2 = convertirTexto(r1.plan, "yogur", A("ali_yogur"), { desde: "2026-12-01", alimentos: base });
  ok("tocarlo dos veces: la segunda no cambia nada (la misma `plan`)", r2.n === 0 && r2.plan === r1.plan);
  const kiwi = nuevoAlimento("Kiwi", "ali_kiwi")!;
  const r3 = convertirTexto(plan, "Kiwi", kiwi, { desde: "2026-12-01", alimentos: base });
  igualJSON("un alimento nuevo (todavía no está en el catálogo de la pantalla) toma el texto de uno borrado", [r3.n, r3.plan["2026-12-10|cena"].mas?.[1]], [1, { alimentoId: "ali_kiwi", texto: "Kiwi" }]);
  igual("no cambia el plan que recibe", json(plan), antes);
  igual("un texto vacío no convierte nada", convertirTexto(plan, "  ", kiwi, { desde: "2026-01-01", alimentos: base }).n, 0);
});

seccion("8. «No es un alimento» (en los ajustes de la familia)");
await caso("ignorar", () => {
  const a0 = { nombreFamilia: "X", ciudad: "", latitud: 0, longitud: 0, tema: "auto" as const, nocheDesde: "20:00", nocheHasta: "07:00" };
  const a1 = ignorarTexto(a0, "  Fruta   picada ");
  igualJSON("se guarda limpio", a1.textosIgnorados, ["Fruta picada"]);
  ok("otra vez (sin tildes ni mayúsculas): los mismos ajustes", ignorarTexto(a1, "FRUTA PICADA") === a1);
  ok("un texto vacío no se guarda", ignorarTexto(a0, "   ") === a0);
  let muchos = a0 as typeof a1;
  for (let i = 0; i < MAX_IGNORADOS + 20; i++) muchos = ignorarTexto(muchos, `Cosa ${i}`);
  ok("como mucho 200 (los últimos)", muchos.textosIgnorados!.length === MAX_IGNORADOS && muchos.textosIgnorados![0] === "Cosa 20");
  igual("hasta 60 letras", [...ignorarTexto(a0, "🍌".repeat(80)).textosIgnorados![0]].length, 60);
  const a2 = dejarDeIgnorar(a1, "fruta picada");
  ok("deshacer: sin la clave si no queda ninguno", !("textosIgnorados" in a2));
  ok("deshacer algo que no estaba: los mismos ajustes", dejarDeIgnorar(a1, "Jalea") === a1);
});

seccion("9. Para mostrar");
await caso("textos para mostrar", () => {
  igual("por persona", [textoPorPersona(A("ali_leche")), textoPorPersona(A("ali_palta")), textoPorPersona(A("ali_queso")), textoPorPersona({ porPersona: null, unidad: "al gusto" })], ["½ taza", "½", "20 g", "al gusto"]);
  igual("en total", [textoTotal(A("ali_platano"), 2), textoTotal(A("ali_leche"), 4), textoTotal(A("ali_palta"), 3)], ["2 en total", "2 tazas en total", "1 ½ en total"]);
  igual("resumen", [resumenAlimento(A("ali_leche")), resumenAlimento(A("ali_galletas")), resumenAlimento(A("ali_agua")), resumenAlimento(A("ali_te"))], [
    "½ taza por persona · se compra en litros",
    "1 por persona · se compra en paquetes de 6",
    "1 taza por persona · 🚰 no se compra",
    "1 por persona",
  ]);
});

seccion("10. Arreglos de la verificación final (H, T1, T2, F)");
await caso("verificación final", () => {
  // H: las comidas de puro texto tenían porciones que nunca se vieron (las de toda la familia).
  const plan: PlanComidas = {
    "2026-12-07|colacion": { ...it("ali_platano"), porciones: 2 },
    "2026-12-08|colacion": { texto: "Yogur", porciones: 4 },
    "2026-12-09|colacion": { texto: "Yogur", porciones: 4 },
    "2026-12-10|colacion": { ...it("ali_manzana"), porciones: 3, mas: [{ texto: "Yogur" }] },
    "2026-12-11|desayuno": { texto: "Yogur", porciones: 4 },
  };
  const r = convertirTexto(plan, "Yogur", A("ali_yogur"), { desde: "2026-12-01", alimentos: base });
  igualJSON(
    "H «Usar «Yogur» en 4 comidas»: las de puro texto pasan a las últimas porciones de su tipo (2 antes del martes, 3 antes del jueves); la que ya mostraba porciones (3) queda; sin otra de su tipo, las que tenía",
    [r.n, r.plan["2026-12-08|colacion"].porciones, r.plan["2026-12-09|colacion"].porciones, r.plan["2026-12-10|colacion"].porciones, r.plan["2026-12-11|desayuno"].porciones],
    [4, 2, 2, 3, 4],
  );
  const r2 = convertirTexto({ ...plan, "2026-12-08|colacion": { ...it("ali_agua"), porciones: 4, mas: [{ texto: "Yogur" }] } }, "Yogur", A("ali_yogur"), { desde: "2026-12-01", alimentos: base });
  igual("…una comida con Agua (no se compra) y «Yogur» escrito no mostraba porciones: también pasa a las últimas usadas", r2.plan["2026-12-08|colacion"].porciones, 2);
  // T1: una tabulación pegada de una planilla.
  const tab: PlanComidas = { "2026-12-08|desayuno": { texto: "Pan\tamasado", porciones: 4 }, "2026-12-09|desayuno": { texto: "Pan amasado", porciones: 4 } };
  const t = textosLibres(tab, base, { desde: "2026-12-01" });
  igualJSON("T1 «Pan⇥amasado» y «Pan amasado» son el mismo texto (la tabulación separa palabras)", t.map((x) => [x.texto, x.clave, x.n]), [["Pan amasado", "pan amasado", 2]]);
  igual("…y «Usar en 2 comidas» convierte las 2", convertirTexto(tab, t[0].texto, nuevoAlimento(t[0].texto, "ali_pa")!, { desde: "2026-12-01", alimentos: base }).n, 2);
  // T2: sólo un emoji (o signos): no se ofrece (no puede ser el nombre de un alimento).
  igual("T2 «🍎», «—» y «...» no se ofrecen en el aviso", textosLibres({ "2026-12-08|colacion": { texto: "🍎", porciones: 2, mas: [{ texto: "—" }, { texto: "..." }, { texto: "🍎 Manzana verde" }] } }, base, { desde: "2026-12-01" }).map((x) => x.texto), ["🍎 Manzana verde"]);
  // F: el café de la lista sugerida.
  igualJSON("F el café es «al gusto» (dura semanas; en la lista parte desmarcado)", [A("ali_cafe").porPersona, A("ali_cafe").unidad, resumenAlimento(A("ali_cafe"))], [null, "al gusto", "al gusto por persona"]);
});

fin();

// (para el lector de tipos: Alimento se usa arriba)
export type _A = Alimento;
