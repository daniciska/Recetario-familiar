// «🚰 No se compra» y el esquema de datos 3: qué ingredientes caen ahí solos, que Generar lista no los
// manda (y deja sin marcar el agua de la llave que las recetas de antes tienen en Bebidas), que normalizar
// conserva la categoría, `alimentoId` y las colecciones nuevas (alimentos, glosario), y que un equipo con
// el esquema 2 (la versión publicada hasta ahora) no las borra al guardar: servidor/conservar.ts, la tabla
// de reposición y api-datos.mts de verdad, con Blobs en memoria.
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/cantidades/no-se-compra.test.ts
import { isDeepStrictEqual } from "node:util";
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "../../servidor/comun.ts";
import { conservarNoSeCompra, reponerSegunEsquema, tablaReponer } from "../../servidor/conservar.ts";
import { conservarAlimentosPlan, conservarItemsPlan, itemsDe, itemsLlenos, armarComida, esComidaEntera } from "../../lib/comidas.ts";
import {
  CATEGORIAS,
  CATEGORIAS_INGREDIENTE,
  NO_SE_COMPRA,
  adivinarCategoria,
  adivinarCategoriaIngrediente,
  esAguaDeLaCasa,
  generarLista,
  lineaAItem,
  noSeCompranDeSemana,
} from "../../lib/compras.ts";
import { normalizarGuardado, normalizarReceta, normalizarRespaldo } from "../../lib/datos/normalizar.ts";
import { RepositorioNube } from "../../lib/datos/repositorioNube.ts";
import { DemasiadoGrande } from "../../lib/datos/repositorio.ts";
import { DESHACER_RESPALDO_MS, cambiadasDesde, deshacerSalvo, listaNombres, vencerDeshacer } from "../../lib/respaldo.ts";
import { RepositorioLocal, PREFIJO } from "../../lib/datos/repositorioLocal.ts";
import { CLAVES } from "../../lib/datos/claves.ts";
import { COLECCIONES_OPCIONALES } from "../../lib/datos/tipos.ts";
import { estadoEjemplo } from "../../lib/ejemplo.ts";
import type { Ajustes, EstadoApp, Ingrediente, PlanComidas, Receta } from "../../lib/datos/tipos.ts";
import { ALIMENTOS_BASE } from "../../lib/alimentos.ts";
import { caso, info, ok, seccion, terminar } from "../recetas/arnes.ts";

type O = Record<string, any>;
const json = <T>(x: T): T => JSON.parse(JSON.stringify(x));
/** Mismo contenido (como JSON, sin importar el orden de las claves). */
const mismo = (a: unknown, b: unknown) => isDeepStrictEqual(json(a ?? null), json(b ?? null));
const igual = (n: string, a: unknown, b: unknown) => ok(n, mismo(a, b), { obtenido: a, esperado: b });
const ajustes: Ajustes = estadoEjemplo().ajustes;
const LUNES = "2026-12-07";

// ---------------------------------------------------------------------------------------------
seccion("1. Qué es agua de la casa (va sola a «No se compra»)");
const DE_LA_CASA = [
  "Agua", "agua", "AGUA", "Agua.", "Agua tibia", "Agua caliente", "Agua muy caliente", "Agua fría", "Agua fria", "Agua helada",
  "Agua hervida", "Agua hervida fría", "Agua hervida tibia", "Agua hirviendo", "Agua recién hervida", "Agua de la llave",
  "Agua de llave", "Agua del grifo", "Agua potable", "Agua natural", "Agua templada", "Agua de cocción", "Agua de la cocción",
  "Agua para la cocción", "Agua de la cocción de los porotos", "Agua del remojo", "Agua con sal", "Agua salada",
  "Agua necesaria", "Agua la necesaria", "Agua suficiente", "Agua para cubrir", "Agua para hervir los fideos",
  "Agua del hervidor", "Un chorrito de agua", "Un poco de agua", "Taza de agua", "Agua tibia hervida",
  "Hielo", "hielo", "Hielo picado", "Hielo molido", "Hielo en cubos", "Cubos de hielo", "Cubitos de hielo", "Hielo frappé",
];
const SE_COMPRAN = [
  "Agua mineral", "Agua mineral con gas", "Agua con gas", "Agua sin gas", "Agua de bidón", "Agua en bidón", "Bidón de agua",
  "Agua de coco", "Agua tónica", "Agua de azahar", "Agua de rosas", "Agua purificada embotellada", "Aguardiente",
  "Aguacate", "Aguas de mesa Cachantun", "Hielo seco", "Helado", "Bolsa de hielo comprada", "Leche", "Caldo de pollo",
];
for (const n of DE_LA_CASA) ok(`«${n}» → No se compra`, esAguaDeLaCasa(n) && adivinarCategoriaIngrediente(n) === NO_SE_COMPRA, adivinarCategoriaIngrediente(n));
for (const n of SE_COMPRAN) ok(`«${n}» se compra (${adivinarCategoriaIngrediente(n)})`, !esAguaDeLaCasa(n) && adivinarCategoriaIngrediente(n) !== NO_SE_COMPRA);
ok("«Agua mineral» y «Agua con gas» quedan en Bebidas", ["Agua mineral", "Agua con gas", "Agua de bidón", "Agua de coco"].every((n) => adivinarCategoriaIngrediente(n) === "Bebidas"), ["Agua mineral", "Agua con gas", "Agua de bidón", "Agua de coco"].map(adivinarCategoriaIngrediente));
ok("En Compras, «agua» escrita a mano sí se compra (no hay «No se compra» en la lista)", adivinarCategoria("agua") !== (NO_SE_COMPRA as string));
ok("«No se compra» es la última del selector de ingredientes", CATEGORIAS_INGREDIENTE.at(-1)?.nombre === NO_SE_COMPRA && CATEGORIAS_INGREDIENTE.at(-1)?.emoji === "🚰");
ok("…y no está entre las categorías de Compras", !CATEGORIAS.some((c) => (c.nombre as string) === NO_SE_COMPRA) && CATEGORIAS_INGREDIENTE.length === CATEGORIAS.length + 1);

// ---------------------------------------------------------------------------------------------
seccion("2. Generar lista");
let n = 0;
const ing = (nombre: string, cantidad: number | null, unidad: Ingrediente["unidad"], categoria: Ingrediente["categoria"]): Ingrediente => ({
  id: `ing_${++n}`,
  nombre,
  cantidad,
  unidad,
  categoria,
});
const POROTOS: Receta = {
  id: "rec_porotos",
  nombre: "Porotos granados",
  emoji: "🫘",
  porciones: 4,
  ingredientes: [
    ing("Porotos granados", 1, "kg", "Verduras y frutas"),
    ing("Agua", 2, "l", NO_SE_COMPRA),
    ing("Hielo", 1, "taza", NO_SE_COMPRA),
    ing("Zapallo", 300, "g", "Verduras y frutas"),
  ],
  pasos: [],
};
// Una receta de antes: el agua en Bebidas (y una en Otros), como las guardó la versión anterior.
const VIEJA: Receta = {
  id: "rec_vieja",
  nombre: "Sopaipillas",
  emoji: "🟠",
  porciones: 4,
  ingredientes: [
    ing("Harina", 500, "g", "Despensa"),
    ing("Agua tibia", 1, "taza", "Bebidas"),
    ing("Agua", 250, "ml", "Otros"),
    ing("Agua mineral", 1, "l", "Bebidas"),
    ing("Hielo", 1, "taza", "Bebidas"),
  ],
  pasos: [],
};
const plan: PlanComidas = {
  "2026-12-08|almuerzo": { recetaId: POROTOS.id, porciones: 4 },
  "2026-12-09|almuerzo": { recetaId: VIEJA.id, porciones: 8 },
  "2026-12-10|cena": { recetaId: "rec_otra", porciones: 4, mas: [{ recetaId: POROTOS.id }] },
};
const OTRA: Receta = { id: "rec_otra", nombre: "Limonada", emoji: "🍋", porciones: 4, ingredientes: [ing("Agua", 1, "l", "Bebidas"), ing("Limón", 4, "unidad", "Verduras y frutas")], pasos: [] };
const lineas = generarLista(plan, [POROTOS, VIEJA, OTRA], LUNES);
const por = Object.fromEntries(lineas.map((l) => [l.nombre, l]));
info(lineas.map((l) => `${l.nombre}${l.deLaLlave ? " (de la llave)" : ""}`).join(" · "));
ok("2.1 el agua «No se compra» de los porotos no va a la lista", !lineas.some((l) => l.recetas.includes(POROTOS.nombre) && /^agua$|hielo/i.test(l.nombre) && l.recetas.length === 1));
ok("2.2 el hielo «No se compra» tampoco", !lineas.some((l) => l.recetas.length === 1 && l.recetas[0] === POROTOS.nombre && /hielo/i.test(l.nombre)));
ok("2.3 los porotos (dos veces en la semana) sí: 2 kg", por["Porotos granados"]?.cantidad === 2 && por["Porotos granados"]?.unidad === "kg", por["Porotos granados"]);
ok("2.4 «Agua tibia» de una receta de antes (Bebidas) va marcada «de la llave»", por["Agua tibia"]?.deLaLlave === true && por["Agua tibia"]?.categoria === "Bebidas", por["Agua tibia"]);
ok("2.5 «Agua» en Otros/Bebidas de recetas de antes: «de la llave» (se suman)", por["Agua"]?.deLaLlave === true, por["Agua"]);
ok("2.6 «Agua mineral» no es de la llave", por["Agua mineral"] && !por["Agua mineral"].deLaLlave, por["Agua mineral"]);
ok("2.7 el hielo de una receta de antes (Bebidas) va a la lista sin marca (puede que se compre)", por["Hielo"] && !por["Hielo"].deLaLlave && por["Hielo"].recetas.length === 1, por["Hielo"]);
const recetasGuardadas = json([POROTOS, VIEJA, OTRA]);
generarLista(plan, recetasGuardadas, LUNES);
igual("2.8 generar la lista no toca las recetas guardadas", recetasGuardadas, json([POROTOS, VIEJA, OTRA]));
igual("2.9 lo que no se compra en la semana (para el aviso)", noSeCompranDeSemana(plan, [POROTOS, VIEJA, OTRA], LUNES), ["Agua", "Hielo"]);
igual("2.10 …otra semana, nada", noSeCompranDeSemana(plan, [POROTOS], "2026-12-14"), []);
// Si una receta pide el mismo nombre como de la llave y otra como no (p. ej. «Agua» en Bebidas y «Agua» en Despensa
// a propósito), deja de ser de la llave: lo decidió alguien.
const MIXTA: Receta = { id: "rec_mixta", nombre: "Jugo", emoji: "🧃", porciones: 4, ingredientes: [{ ...ing("Agua", 1, "l", "Despensa") }], pasos: [] };
const l2 = generarLista({ "2026-12-08|once": { recetaId: OTRA.id, porciones: 4, mas: [{ recetaId: MIXTA.id }] } }, [OTRA, MIXTA], LUNES);
ok("2.11 «Agua» en Bebidas + «Agua» en Despensa: se suma y ya no va marcada de la llave", l2.find((l) => l.nombre === "Agua")?.deLaLlave === undefined && l2.find((l) => l.nombre === "Agua")?.cantidad === 2, l2);
const item = lineaAItem(por["Agua tibia"], LUNES, "x1");
ok("2.12 una línea marcada «de la llave» que igual se agrega a mano es un ítem normal (sin marca guardada)", !("deLaLlave" in item) && item.categoria === "Bebidas", item);

// ---------------------------------------------------------------------------------------------
seccion("3. Normalizar (lo que se lee del equipo, de la nube y de un respaldo)");
const r1 = normalizarReceta(json(POROTOS))!;
igual("3.1 la receta conserva «No se compra» en sus ingredientes", r1.ingredientes.map((i) => i.categoria), ["Verduras y frutas", NO_SE_COMPRA, NO_SE_COMPRA, "Verduras y frutas"]);
const raro = normalizarReceta({ ...json(POROTOS), ingredientes: [{ id: "i", nombre: "Agua", cantidad: 1, unidad: "l", categoria: "No se Compra" }] })!;
ok("3.2 una categoría desconocida (mal escrita) sigue siendo «Otros»", raro.ingredientes[0].categoria === "Otros");
const e1 = normalizarGuardado({ compras: [{ id: "c1", nombre: "Agua", cantidad: 1, unidad: "l", categoria: NO_SE_COMPRA, comprado: false, origen: "manual" }] }, ajustes);
ok("3.3 en Compras «No se compra» no existe: queda en «Otros»", e1.compras[0]?.categoria === "Otros", e1.compras[0]);
const planCon = normalizarGuardado(
  {
    plan: {
      "2026-12-08|almuerzo": { alimentoId: "ali_arroz", texto: "Arroz", porciones: 4, mas: [{ recetaId: "rec_x" }, { alimentoId: "ali_pan", texto: "Pan" }] },
      "2026-12-08|once": { alimentoId: "ali_te", porciones: 2 },
      "2026-12-08|cena": { alimentoId: 5, porciones: 2 },
    },
  },
  ajustes,
).plan;
igual("3.4 el plan conserva alimentoId en el primer espacio y en los demás", planCon["2026-12-08|almuerzo"], { alimentoId: "ali_arroz", texto: "Arroz", porciones: 4, mas: [{ recetaId: "rec_x" }, { alimentoId: "ali_pan", texto: "Pan" }] });
ok("3.5 una comida con sólo un alimento (sin texto) no se pierde", planCon["2026-12-08|once"]?.alimentoId === "ali_te", planCon);
ok("3.6 un alimentoId que no es texto no cuenta (comida vacía)", !planCon["2026-12-08|cena"], planCon["2026-12-08|cena"]);
igual("3.7 itemsDe / itemsLlenos / armarComida mantienen el alimento", [itemsDe(planCon["2026-12-08|almuerzo"], "almuerzo")[2], itemsLlenos(planCon["2026-12-08|once"])], [{ alimentoId: "ali_pan", texto: "Pan" }, [{ alimentoId: "ali_te" }]]);
igual("3.8 armarComida con un alimento", armarComida([{ alimentoId: "ali_te", texto: "Té" }, null], 2), { alimentoId: "ali_te", texto: "Té", porciones: 2 });
ok("3.9 un alimento no es «comida entera»", !esComidaEntera({ alimentoId: "ali_te", texto: "Té", porciones: 2 }, "once"));

const sinColecciones = normalizarGuardado({ recetas: [] }, ajustes);
// Alimentos de la casa (13 dic 2026): sin guardar, el catálogo es la lista sugerida (los mismos ids en todos los equipos).
ok(
  "3.10 sin alimentos ni glosario guardados: los alimentos son la lista sugerida y el glosario no se crea",
  mismo(sinColecciones.alimentos, ALIMENTOS_BASE) && !("glosario" in sinColecciones),
  Object.keys(sinColecciones),
);
const conColecciones = normalizarGuardado(
  {
    alimentos: [
      { id: "ali_arroz", nombre: "Arroz", emoji: "🍚", categoria: "Despensa", porPersona: 80, unidad: "g", compra: { unidad: "kg", trae: 1 }, futuro: { x: 1 } },
      { id: "ali_arroz", nombre: "Arroz repetido", emoji: "🍚", categoria: "Despensa", porPersona: 80, unidad: "g" },
      { id: "ali_agua", nombre: "Agua de la llave", emoji: "🚰", categoria: NO_SE_COMPRA, porPersona: 250, unidad: "ml", noComprar: true },
      { id: "ali_mal", nombre: "", emoji: "🍚" },
      { id: "ali_neg", nombre: "Pan", categoria: "Panadería", porPersona: -3, unidad: "inventada", compra: { unidad: "kg", trae: -1 }, enorme: "x".repeat(3000) },
      null,
      "texto",
    ],
    glosario: [
      { id: "pal_1", palabra: "Un puñadito", significado: "Lo que cabe en la mano", cantidad: 30, unidad: "g" },
      { id: "pal_2", palabra: "Al ojo", subrayar: false, cantidad: 0 },
      { id: "pal_3", palabra: "   " },
    ],
  },
  ajustes,
);
igual("3.11 alimentos: válidos, sin ids repetidos, sin vacíos, y lo que no conoce (chico) se guarda", conColecciones.alimentos?.map((a) => a.id), ["ali_arroz", "ali_agua", "ali_neg"]);
ok("3.12 …un campo futuro chico se conserva", (conColecciones.alimentos?.[0] as O)?.futuro?.x === 1, conColecciones.alimentos?.[0]);
ok(
  "3.13 …«No se compra» no es categoría de compra del alimento (la adivina por el nombre, con noComprar)",
  conColecciones.alimentos?.[1]?.categoria === "Bebidas" && conColecciones.alimentos?.[1]?.noComprar === true,
  conColecciones.alimentos?.[1],
);
const pan = conColecciones.alimentos?.[2] as O;
ok("3.14 …cantidad negativa → sin cantidad; unidad inventada → «unidad»; «trae» negativo fuera; campo enorme fuera", pan.porPersona === null && pan.unidad === "unidad" && pan.compra?.trae === undefined && !("enorme" in pan), pan);
igual("3.15 glosario: válidos; cantidad 0 fuera; subrayar:false se guarda", conColecciones.glosario, [
  { id: "pal_1", palabra: "Un puñadito", significado: "Lo que cabe en la mano", cantidad: 30, unidad: "g" },
  { id: "pal_2", palabra: "Al ojo", subrayar: false },
]);
const muchos = normalizarGuardado({ alimentos: Array.from({ length: 700 }, (_, i) => ({ id: `a${i}`, nombre: `A${i}` })) }, ajustes);
ok("3.16 como mucho 500 alimentos", muchos.alimentos?.length === 500);
ok("3.17 alimentos que no es una lista → lista vacía (pero la clave existe)", JSON.stringify(normalizarGuardado({ alimentos: "dañado" }, ajustes).alimentos) === "[]");

// Un respaldo de antes: el ejemplo sin los alimentos de la casa (el de ahora los trae).
const { alimentos: _sinAlimentos, ...ej } = estadoEjemplo();
const respViejo = normalizarRespaldo(json({ ...ej, recetas: [json(VIEJA)] }), ajustes);
// El agua de la llave y el hielo de un respaldo de antes pasan a «No se compra» (como los guardaría la versión de
// ahora); el agua mineral sigue en Bebidas y la harina en Despensa.
ok(
  "3.18 un respaldo de antes (sin alimentos ni glosario) se carga, con el agua de la llave y el hielo en «No se compra»",
  "estado" in respViejo &&
    !("alimentos" in respViejo.estado) &&
    mismo(respViejo.estado.recetas[0].ingredientes.map((i) => i.categoria), ["Despensa", NO_SE_COMPRA, NO_SE_COMPRA, "Bebidas", NO_SE_COMPRA]),
  "estado" in respViejo ? respViejo.estado.recetas[0].ingredientes.map((i) => i.categoria) : respViejo,
);
const respNuevo = normalizarRespaldo(json({ ...ej, recetas: [json(POROTOS)], alimentos: [{ id: "ali_1", nombre: "Arroz" }], glosario: [] }), ajustes);
ok(
  "3.19 un respaldo nuevo trae sus alimentos, glosario y «No se compra»",
  "estado" in respNuevo && respNuevo.estado.alimentos?.[0]?.nombre === "Arroz" && Array.isArray(respNuevo.estado.glosario) && respNuevo.estado.recetas[0].ingredientes[1].categoria === NO_SE_COMPRA,
  respNuevo,
);
ok(
  "3.20 alimentos y glosario son claves de datos (nube y equipo) y opcionales (con los 🐾 regalones y su energía, ver pruebas/regalones)",
  ["alimentos", "glosario"].every((c) => (CLAVES as readonly string[]).includes(c)) && COLECCIONES_OPCIONALES.join() === "alimentos,glosario,regalones,energia",
);

// ---------------------------------------------------------------------------------------------
seccion("4. Reponer lo que borra un equipo con el esquema 2");
/** Lo que hace la versión publicada (esquema 2) al leer recetas: una categoría que no conoce pasa a «Otros». */
const comoEsquema2 = (rs: Receta[]): Receta[] =>
  json(rs).map((r) => ({ ...r, ingredientes: r.ingredientes.map((i) => (i.categoria === NO_SE_COMPRA ? { ...i, categoria: "Otros" as const } : i)) }));
/** …y al leer el plan: no conoce alimentoId (lo descarta, y la comida sin receta ni texto queda vacía). */
function planEsquema2(p: PlanComidas): PlanComidas {
  const sin = (x: O) => {
    const { alimentoId: _, ...resto } = x;
    return resto;
  };
  const r: PlanComidas = {};
  for (const [k, c] of Object.entries(json(p))) {
    const mas = (c.mas ?? []).map((x: O) => sin(x)).filter((x: O) => x.recetaId || x.texto);
    const primero = sin(c);
    if (!primero.recetaId && !primero.texto && !mas.length) continue;
    r[k] = { ...primero, ...(mas.length ? { mas } : { mas: undefined }) } as never;
    if (!mas.length) delete (r[k] as O).mas;
  }
  return r;
}

const guardadas = [json(POROTOS)];
const llegan = comoEsquema2(guardadas);
igual("4.1 el agua y el hielo vuelven a «No se compra»", (conservarNoSeCompra(guardadas, llegan, esAguaDeLaCasa) as Receta[])[0].ingredientes.map((i) => i.categoria), r1.ingredientes.map((i) => i.categoria));
const cambiada = comoEsquema2(guardadas);
cambiada[0].ingredientes[1] = { ...cambiada[0].ingredientes[1], categoria: "Bebidas" };
ok("4.2 si el equipo viejo la puso en Bebidas a propósito, queda en Bebidas", (conservarNoSeCompra(guardadas, cambiada, esAguaDeLaCasa) as Receta[])[0].ingredientes[1].categoria === "Bebidas");
const renombrada = comoEsquema2(guardadas);
renombrada[0].ingredientes[1] = { ...renombrada[0].ingredientes[1], nombre: "Agua hervida" };
renombrada[0].ingredientes[2] = { ...renombrada[0].ingredientes[2], nombre: "Bolsa de hielo" };
const rr = (conservarNoSeCompra(guardadas, renombrada, esAguaDeLaCasa) as Receta[])[0].ingredientes;
ok("4.3 renombrada a otra agua de la casa («Agua hervida») sigue «No se compra»", rr[1].categoria === NO_SE_COMPRA, rr[1]);
ok("4.4 renombrada a algo que se compra («Bolsa de hielo») queda «Otros»", rr[2].categoria === "Otros", rr[2]);
const nueva = comoEsquema2([{ ...POROTOS, ingredientes: [...POROTOS.ingredientes, { id: "ing_nuevo", nombre: "Agua", cantidad: 1, unidad: "l", categoria: "Otros" }] }]);
ok("4.5 un ingrediente nuevo del equipo viejo (no estaba guardado) queda como lo mandó", (conservarNoSeCompra(guardadas, nueva, esAguaDeLaCasa) as Receta[])[0].ingredientes[4].categoria === "Otros");
ok("4.6 una receta que no estaba guardada queda como llegó", JSON.stringify(conservarNoSeCompra([], llegan, esAguaDeLaCasa)) === JSON.stringify(llegan));
ok("4.7 con datos dañados no se rompe", conservarNoSeCompra(null, llegan) === llegan && conservarNoSeCompra(guardadas, "x") === "x" && Array.isArray(conservarNoSeCompra([null, { id: 1 }], [null, { id: POROTOS.id, ingredientes: [null] }])));
const sinCambio = comoEsquema2([json(VIEJA)]);
ok("4.8 si no hay nada que reponer devuelve la misma receta (no la copia)", (conservarNoSeCompra([json(VIEJA)], sinCambio) as Receta[])[0] === sinCambio[0]);

const planGuardado: PlanComidas = {
  "2026-12-08|almuerzo": { recetaId: POROTOS.id, porciones: 4, mas: [{ alimentoId: "ali_arroz", texto: "Arroz" }, { alimentoId: "ali_pan", texto: "Pan" }] },
  "2026-12-08|once": { alimentoId: "ali_te", texto: "Té", porciones: 3 },
  "2026-12-09|once": { alimentoId: "ali_te", texto: "Té", porciones: 3 },
};
const planViejo = planEsquema2(planGuardado);
igual("4.9 el plan como lo deja un equipo con esquema 2 (sin alimentoId)", planViejo["2026-12-08|almuerzo"].mas, [{ texto: "Arroz" }, { texto: "Pan" }]);
igual("4.10 conservarAlimentosPlan repone cada alimento en su día, comida y espacio", conservarAlimentosPlan(planGuardado, planViejo), planGuardado);
const planEditado = json(planViejo);
planEditado["2026-12-08|almuerzo"].mas![0] = { texto: "Arroz graneado" };
planEditado["2026-12-09|once"] = { recetaId: "rec_queque", porciones: 3 };
planEditado["2026-12-08|almuerzo"].porciones = 6;
const pe = conservarAlimentosPlan(planGuardado, planEditado) as PlanComidas;
ok("4.11 si el equipo viejo cambió el texto («Arroz graneado») ya es otra cosa: sin alimento", !("alimentoId" in pe["2026-12-08|almuerzo"].mas![0]), pe["2026-12-08|almuerzo"]);
ok("4.12 …el pan sigue con su alimento y las porciones nuevas quedan", pe["2026-12-08|almuerzo"].mas![1].alimentoId === "ali_pan" && pe["2026-12-08|almuerzo"].porciones === 6);
ok("4.13 si puso una receta en vez del té, queda la receta", pe["2026-12-09|once"].recetaId === "rec_queque" && !("alimentoId" in pe["2026-12-09|once"]), pe["2026-12-09|once"]);
const planBorrado = json(planViejo);
delete planBorrado["2026-12-08|once"];
ok("4.14 si quitó la comida, no revive", !("2026-12-08|once" in (conservarAlimentosPlan(planGuardado, planBorrado) as O)));
ok("4.15 no cambia lo que recibe", JSON.stringify(planViejo) === JSON.stringify(planEsquema2(planGuardado)));

const TABLA = tablaReponer({ conservarItemsPlan, conservarAlimentosPlan, esNoSeCompra: esAguaDeLaCasa });
igual("4.16 la tabla: qué se repone y desde qué esquema", TABLA.map((f) => `${f.coleccion}<${f.esquema}`), ["recetas<2", "plan<2", "recetas<3", "plan<3", "ajustes<4"]);
ok("4.17 esquema 3 (al día): no se repone nada", reponerSegunEsquema(TABLA, "recetas", 3, guardadas, llegan) === llegan && reponerSegunEsquema(TABLA, "plan", 3, planGuardado, planViejo) === planViejo);
ok("4.18 esquema 2: se repone «No se compra»", (reponerSegunEsquema(TABLA, "recetas", 2, guardadas, llegan) as Receta[])[0].ingredientes[1].categoria === NO_SE_COMPRA);
igual("4.19 esquema 2: se repone el alimento del plan", reponerSegunEsquema(TABLA, "plan", 2, planGuardado, planViejo), planGuardado);
// Sin esquema (anterior a las recetas dictadas): sólo conoce el primer espacio. Se reponen los demás y, en ellos, los alimentos.
const planSinEsquema = Object.fromEntries(Object.entries(planViejo).map(([k, c]) => [k, (({ mas: _, ...r }) => r)(c)])) as PlanComidas;
igual("4.20 sin esquema: vuelven los espacios 2.º en adelante con sus alimentos", reponerSegunEsquema(TABLA, "plan", 0, planGuardado, planSinEsquema), planGuardado);
ok("4.21 otras colecciones no se tocan", reponerSegunEsquema(TABLA, "eventos", 0, [], ["x"]) instanceof Array);

// ---------------------------------------------------------------------------------------------
seccion("5. El servidor de verdad (api-datos.mts): un equipo al día (esquema 3) y uno publicado (esquema 2)");
const handler = (await import("../../netlify/functions/api-datos.mts")).default as unknown as (req: Request, ctx: unknown) => Promise<Response>;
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
const enviados: { metodo: string; ruta: string; cuerpo: O | null; status: number }[] = [];
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(String(entrada), "http://sitio.test");
  const req = new Request(url, init);
  const texto = init?.body === undefined ? null : await req.clone().text();
  const clave = /^\/api\/datos\/([^/]+)$/.exec(url.pathname)?.[1];
  const r = await handler(req, { params: clave ? { clave } : {} });
  enviados.push({ metodo: req.method, ruta: url.pathname + url.search, cuerpo: texto ? JSON.parse(texto) : null, status: r.status });
  return r;
}) as typeof fetch;

reiniciarBlobs();
const FAM = "fagua";
await C.almacen().setJSON(`acceso/${FAM}`, { familia: { id: FAM, nombre: "Familia de prueba" }, equipos: {}, versiones: {} });
const { token, equipoId } = await C.nuevoEquipo(FAM, "Celular al día");
const { token: tokenViejo } = await C.nuevoEquipo(FAM, "Pared (publicada)");
const sesion = { token, equipoId, familia: { id: FAM, nombre: "Familia de prueba" } };
const leer = async (c: string) => (await C.leerColeccion(FAM, c as never)) as { datos: any; version: number };

/** El equipo publicado: lee con su normalizar (esquema 2), cambia algo y manda la colección entera con esquema 2. */
async function equipo2<T>(clave: "recetas" | "plan", lectura: (x: any) => T, cambio: (x: T) => T, base?: number) {
  const g = await fetch(`/api/datos?claves=${clave}`, { headers: { authorization: `Bearer ${tokenViejo}` } });
  const col = ((await g.json()) as O).colecciones[clave] as { datos: unknown; version: number };
  const r = await fetch(`/api/datos/${clave}`, {
    method: "PUT",
    headers: { authorization: `Bearer ${tokenViejo}`, "content-type": "application/json" },
    body: JSON.stringify({ datos: cambio(lectura(col.datos)), versionBase: base ?? col.version, esquema: 2 }),
  });
  return { status: r.status, datos: (await r.json()) as O };
}
const recetas2 = (x: unknown) => comoEsquema2(normalizarGuardado({ recetas: x }, ajustes).recetas);
const plan2 = (x: unknown) => planEsquema2(normalizarGuardado({ plan: x }, ajustes).plan);

await caso("5", async () => {
  const repo = new RepositorioNube(sesion);
  await repo.cargar();
  await repo.guardar("recetas", [json(POROTOS), json(VIEJA)]);
  ok("5.1 el equipo al día manda su esquema (4 desde «No es un alimento»)", enviados.at(-1)?.cuerpo?.esquema === 4 && enviados.at(-1)?.status === 200, enviados.at(-1));
  const v1 = await equipo2("recetas", recetas2, (rs) => rs.map((r) => (r.id === VIEJA.id ? { ...r, nombre: "Sopaipillas pasadas" } : r)));
  const g1 = await leer("recetas");
  ok("5.2 el equipo publicado guarda otra receta (200)", v1.status === 200 && g1.datos[1].nombre === "Sopaipillas pasadas", v1.status);
  igual("5.3 …y los porotos siguen con agua y hielo en «No se compra»", g1.datos[0].ingredientes.map((i: Ingrediente) => i.categoria), r1.ingredientes.map((i) => i.categoria));
  const v2 = await equipo2("recetas", recetas2, (rs) =>
    rs.map((r) => (r.id === POROTOS.id ? { ...r, porciones: 6, ingredientes: r.ingredientes.map((i) => (i.nombre === "Agua" ? { ...i, cantidad: 3 } : i)) } : r)),
  );
  const g2 = (await leer("recetas")).datos[0];
  ok("5.4 edita los porotos (3 l de agua): la cantidad queda y el agua sigue «No se compra»", v2.status === 200 && g2.ingredientes[1].cantidad === 3 && g2.ingredientes[1].categoria === NO_SE_COMPRA && g2.porciones === 6, g2);
  ok("5.5 la lista de compras de los porotos guardados sigue sin agua", !generarLista({ "2026-12-08|almuerzo": { recetaId: POROTOS.id, porciones: 6 } }, (await leer("recetas")).datos, LUNES).some((l) => /agua|hielo/i.test(l.nombre)));

  // Si parte de una versión vieja: 409, como siempre, sin mezclar.
  const antes = await leer("recetas");
  const v3 = await equipo2("recetas", recetas2, (rs) => rs, antes.version - 1);
  ok("5.6 con una versión vieja: 409 con lo último, y no cambia nada", v3.status === 409 && JSON.stringify(await leer("recetas")) === JSON.stringify(antes), v3.status);

  // El equipo al día lo cambia a propósito a Bebidas: con esquema 3 se respeta.
  const actuales = normalizarGuardado({ recetas: (await leer("recetas")).datos }, ajustes).recetas;
  await repo.cargar();
  await repo.guardar("recetas", actuales.map((r) => (r.id === POROTOS.id ? { ...r, ingredientes: r.ingredientes.map((i) => (i.nombre === "Hielo" ? { ...i, categoria: "Bebidas" as const } : i)) } : r)));
  ok("5.7 con esquema 3 el hielo pasa a Bebidas (a propósito)", (await leer("recetas")).datos[0].ingredientes[2].categoria === "Bebidas");
  await equipo2("recetas", recetas2, (rs) => rs);
  ok("5.8 …y un guardado del equipo publicado después no lo devuelve a «No se compra»", (await leer("recetas")).datos[0].ingredientes[2].categoria === "Bebidas");

  // El plan con alimentos (lo guardará la etapa siguiente; aquí se escribe directo, como lo haría).
  await repo.guardar("plan", json(planGuardado));
  ok("5.9 el plan con alimentos se guarda con el esquema al día", enviados.at(-1)?.cuerpo?.esquema === 4 && mismo((await leer("plan")).datos, planGuardado));
  const p1 = await equipo2("plan", plan2, (p) => ({ ...p, "2026-12-10|cena": { recetaId: VIEJA.id, porciones: 4 } }));
  const gp = (await leer("plan")).datos;
  ok("5.10 el equipo publicado agrega una cena (200) y los alimentos siguen", p1.status === 200 && gp["2026-12-10|cena"]?.recetaId === VIEJA.id && mismo(gp["2026-12-08|almuerzo"], planGuardado["2026-12-08|almuerzo"]), gp);
  ok("5.11 …la once de puro té (sin receta) también sigue", gp["2026-12-08|once"]?.alimentoId === "ali_te", gp["2026-12-08|once"]);

  // Colecciones nuevas: el equipo publicado no las conoce; su «reemplazar todo» no las toca.
  const ali = [{ id: "ali_arroz", nombre: "Arroz", emoji: "🍚", categoria: "Despensa", porPersona: 80, unidad: "g" }];
  await repo.guardar("alimentos", ali as never);
  await repo.guardar("glosario", [{ id: "pal_1", palabra: "Un puñadito", cantidad: 30, unidad: "g" }] as never);
  ok("5.12 alimentos y glosario se guardan en la nube", (await leer("alimentos"))?.datos?.[0]?.nombre === "Arroz" && (await leer("glosario"))?.datos?.length === 1);
  const r = await fetch("/api/datos", {
    method: "PUT",
    headers: { authorization: `Bearer ${tokenViejo}`, "content-type": "application/json" },
    body: JSON.stringify({ estado: { recetas: [], plan: {}, eventos: [] } }),
  });
  ok("5.13 «reemplazar todo» de un equipo publicado (sin esas colecciones) no borra alimentos ni glosario", r.status === 200 && (await leer("alimentos"))?.datos?.length === 1 && (await leer("glosario"))?.datos?.length === 1);
  const todo = await repo.cargar();
  ok("5.14 el equipo al día carga todo, con las colecciones nuevas", todo?.alimentos?.[0]?.nombre === "Arroz" && todo?.glosario?.[0]?.palabra === "Un puñadito", todo && Object.keys(todo));

  // 300 guardados al azar del equipo publicado y del al día: el agua de los porotos y el té nunca se pierden.
  await repo.cargar();
  await repo.guardar("recetas", [json(POROTOS), json(VIEJA)]);
  await repo.guardar("plan", json(planGuardado));
  let semilla = 11;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  let perdidas = 0;
  let choques = 0;
  for (let k = 0; k < 300; k++) {
    const clave = azar() < 0.5 ? "recetas" : "plan";
    const actual = await leer(clave);
    const base = azar() < 0.2 ? actual.version - 1 : actual.version;
    let st: number;
    if (azar() < 0.6) {
      st =
        clave === "recetas"
          ? (await equipo2("recetas", recetas2, (rs) => rs.map((x) => (x.id === VIEJA.id ? { ...x, porciones: 1 + Math.floor(azar() * 8) } : x)), base)).status
          : (await equipo2("plan", plan2, (p) => ({ ...p, "2026-12-11|cena": { recetaId: VIEJA.id, porciones: 1 + Math.floor(azar() * 8) } }), base)).status;
    } else {
      const datos = clave === "recetas" ? normalizarGuardado({ recetas: actual.datos }, ajustes).recetas.map((x) => (x.id === VIEJA.id ? { ...x, nombre: `Sopaipillas ${k}` } : x)) : { ...normalizarGuardado({ plan: actual.datos }, ajustes).plan, "2026-12-12|once": { texto: `Once ${k}`, porciones: 2 } };
      const r = await fetch(`/api/datos/${clave}`, { method: "PUT", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ datos, versionBase: base, esquema: 3 }) });
      st = r.status;
    }
    if (st === 409) choques++;
    const rec = (await leer("recetas")).datos.find((x: Receta) => x.id === POROTOS.id);
    const pl = (await leer("plan")).datos;
    if (
      JSON.stringify(rec.ingredientes.map((i: Ingrediente) => i.categoria)) !== JSON.stringify(r1.ingredientes.map((i) => i.categoria)) ||
      !mismo(pl["2026-12-08|almuerzo"], planGuardado["2026-12-08|almuerzo"]) ||
      pl["2026-12-08|once"]?.alimentoId !== "ali_te"
    )
      perdidas++;
  }
  ok(`5.15 300 guardados mezclados (${choques} choques): «No se compra» y los alimentos del menú nunca se pierden`, perdidas === 0 && choques > 0, { perdidas, choques });
});

// ---------------------------------------------------------------------------------------------
seccion("6. El equipo (localStorage) y reemplazar todo");
await caso("6", async () => {
  memoria.clear();
  const local = new RepositorioLocal();
  const base = { ...estadoEjemplo(), alimentos: [{ id: "ali_1", nombre: "Arroz", emoji: "🍚", categoria: "Despensa" as const, porPersona: 80, unidad: "g" as const }], glosario: [] };
  await local.reemplazarTodo(base);
  ok("6.1 se guardan alimentos y glosario en el equipo", memoria.has(PREFIJO + "alimentos") && memoria.has(PREFIJO + "glosario"));
  const { alimentos: _a, ...respaldoViejo } = estadoEjemplo(); // sin alimentos ni glosario
  await local.reemplazarTodo(respaldoViejo as EstadoApp);
  const cargado = await local.cargar();
  ok("6.2 reemplazar todo con un respaldo de antes no borra los alimentos del equipo", cargado?.alimentos?.[0]?.nombre === "Arroz" && Array.isArray(cargado?.glosario), cargado && Object.keys(cargado));
  memoria.clear();
  const { alimentos: _b, ...sinAlimentos } = estadoEjemplo();
  await local.reemplazarTodo(sinAlimentos as EstadoApp);
  const sin = await local.cargar();
  ok("6.3 un equipo que nunca tuvo alimentos no inventa la colección", !memoria.has(PREFIJO + "alimentos") && sin !== null && !("alimentos" in sin), sin && Object.keys(sin));
  ok("6.3b …y al leerlo ve la lista sugerida (sin guardarla)", mismo(normalizarGuardado(sin!, ajustes).alimentos, ALIMENTOS_BASE) && !memoria.has(PREFIJO + "alimentos"));
  memoria.clear();
  await local.reemplazarTodo(estadoEjemplo());
  ok("6.3c el ejemplo de ahora trae su copia de la lista sugerida", mismo((await local.cargar())?.alimentos, ALIMENTOS_BASE));
});

// ---------------------------------------------------------------------------------------------
seccion("7. Arreglos de las verificadoras (datos)");
await caso("7", async () => {
  memoria.clear();
  const repo = new RepositorioNube(sesion);
  await repo.cargar();
  await repo.guardar("recetas", [json(POROTOS)]);
  const iAgua = POROTOS.ingredientes.findIndex((i) => i.nombre === "Agua");
  // D5: el equipo publicado cambia el nombre del agua y su editor adivina «Bebidas» por el nombre nuevo.
  const d5 = await equipo2("recetas", recetas2, (rs) =>
    rs.map((r) => ({ ...r, ingredientes: r.ingredientes.map((i, k) => (k === iAgua ? { ...i, nombre: "Agua tibia", categoria: "Bebidas" as const } : i)) })),
  );
  const g5 = (await leer("recetas")).datos[0].ingredientes[iAgua];
  ok("7.1 equipo viejo renombra el agua (y su editor la pone en Bebidas): vuelve a «No se compra»", d5.status === 200 && g5.nombre === "Agua tibia" && g5.categoria === NO_SE_COMPRA, g5);
  await equipo2("recetas", recetas2, (rs) => rs.map((r) => ({ ...r, ingredientes: r.ingredientes.map((i, k) => (k === iAgua ? { ...i, categoria: "Bebidas" as const } : i)) })));
  ok("7.2 …pero si la pone en Bebidas sin cambiar el nombre (a mano), se respeta", (await leer("recetas")).datos[0].ingredientes[iAgua].categoria === "Bebidas");

  // D6: «reemplazar todo» de un equipo de antes (sin esquema) no borra «No se compra» ni los alimentos del menú.
  await repo.cargar();
  await repo.guardar("recetas", [json(POROTOS)]);
  await repo.guardar("plan", json(planGuardado));
  const viejoTodo = await fetch("/api/datos", {
    method: "PUT",
    headers: { authorization: `Bearer ${tokenViejo}`, "content-type": "application/json" },
    body: JSON.stringify({ estado: { recetas: recetas2([json(POROTOS)]), plan: plan2(json(planGuardado)) } }),
  });
  const gr = (await leer("recetas")).datos[0];
  const gp = (await leer("plan")).datos;
  ok("7.3 reemplazar todo de un equipo viejo: el agua y el hielo siguen en «No se compra»", viejoTodo.status === 200 && mismo(gr.ingredientes.map((i: Ingrediente) => i.categoria), r1.ingredientes.map((i) => i.categoria)), gr.ingredientes);
  ok("7.4 …y la once de puro té conserva su alimento", gp["2026-12-08|once"]?.alimentoId === "ali_te", gp["2026-12-08|once"]);
  await repo.reemplazarTodo({ ...estadoEjemplo(), recetas: [json(POROTOS)] });
  ok("7.5 el equipo al día manda el esquema al reemplazar todo", enviados.at(-1)?.ruta === "/api/datos" && enviados.at(-1)?.cuerpo?.esquema === 4, enviados.at(-1)?.cuerpo && Object.keys(enviados.at(-1)!.cuerpo!));

  // D7: el tope es en bytes y la app dice «demasiado grande», no «sin conexión».
  const pesada = [{ ...json(POROTOS), id: "rec_pesada", pasos: ["ñ".repeat(C.MAX_COLECCION / 2 + 1000)] }];
  ok("7.6 (la receta pesada tiene menos letras que el tope, pero más bytes)", JSON.stringify(pesada).length < C.MAX_COLECCION && new TextEncoder().encode(JSON.stringify(pesada)).length > C.MAX_COLECCION);
  let e1: unknown = null;
  await repo.guardar("recetas", pesada as never).catch((e) => (e1 = e));
  ok("7.7 guardar algo demasiado grande → 413 y DemasiadoGrande", enviados.at(-1)?.status === 413 && e1 instanceof DemasiadoGrande, e1);
  let e2: unknown = null;
  await repo.reemplazarTodo({ ...estadoEjemplo(), recetas: pesada as never }).catch((e) => (e2 = e));
  ok("7.8 reemplazar todo demasiado grande → DemasiadoGrande", e2 instanceof DemasiadoGrande, e2);
  ok("7.9 y no se guardó", !(await leer("recetas")).datos.some((r: Receta) => r.id === "rec_pesada"));

  // D8: ids repetidos y números o textos absurdos.
  const n = normalizarGuardado(
    {
      recetas: [
        { ...json(POROTOS), porciones: 5000, nombre: "x".repeat(500), ingredientes: [{ id: "i1", nombre: "Papa", cantidad: 1e9, unidad: "kg", categoria: "Verduras y frutas" }, { id: "i1", nombre: "Sal", cantidad: 1, unidad: "cdta", categoria: "Despensa" }], pasos: ["y".repeat(9000)] },
        { ...json(VIEJA), id: POROTOS.id },
      ],
      compras: [
        { id: "c1", nombre: "Pan", cantidad: -3, unidad: "unidad", categoria: "Panadería", comprado: false },
        { id: "c1", nombre: "Leche", cantidad: 2, unidad: "l", categoria: "Lácteos", comprado: false },
      ],
    },
    ajustes,
  );
  ok("7.10 dos recetas con el mismo id: la segunda recibe otro", n.recetas.length === 2 && n.recetas[0].id === POROTOS.id && n.recetas[1].id !== POROTOS.id, n.recetas.map((r) => r.id));
  ok("7.11 dos ingredientes con el mismo id: el segundo recibe otro", n.recetas[0].ingredientes[0].id === "i1" && n.recetas[0].ingredientes[1].id !== "i1");
  ok("7.12 dos compras con el mismo id: la segunda recibe otro", n.compras[0].id === "c1" && n.compras[1].id !== "c1");
  igual("7.13 topes: 100 porciones, nombre de 200, paso de 5.000, 1.000.000.000 kg → sin cantidad, −3 → sin cantidad", [n.recetas[0].porciones, n.recetas[0].nombre.length, n.recetas[0].pasos[0].length, n.recetas[0].ingredientes[0].cantidad, n.compras[0].cantidad], [100, 200, 5000, null, null]);

  // D2: «Deshacer» un respaldo ve lo que cambió después.
  const cargado = { ...estadoEjemplo() };
  const ahora = { ...cargado, compras: [...cargado.compras, { id: "c_nuevo", nombre: "Pan", cantidad: 1, unidad: "unidad" as const, categoria: "Panadería" as const, comprado: false, origen: "manual" as const }] };
  const cambiadas = cambiadasDesde(cargado, ahora);
  igual("7.14 lo que cambió desde que se cargó", cambiadas, ["compras"]);
  igual("7.15 en palabras", listaNombres(["recetas", "plan", "compras"]), "las recetas, el menú y la lista de compras");
  const anterior = { ...estadoEjemplo(), recetas: [] };
  const mezcla = deshacerSalvo(anterior, ahora, cambiadas);
  ok("7.16 «Deshacer lo demás» vuelve las recetas a antes y deja las compras de ahora", mezcla.recetas.length === 0 && mezcla.compras.some((c) => c.id === "c_nuevo"));
});

// Ronda 3: «↩ Deshacer» del respaldo no vencía nunca (se podía deshacer horas después, pisando lo de todos).
seccion("8. «Deshacer» del respaldo vence a los 2 minutos");
await caso("vencerDeshacer", () => {
  ok("8.1 son 2 minutos", DESHACER_RESPALDO_MS === 120_000, DESHACER_RESPALDO_MS);
  const programados: { ms: number; fn: () => void; vivo: boolean }[] = [];
  const reloj = {
    setTimeout: (fn: () => void, ms: number) => (programados.push({ ms, fn, vivo: true }), programados.length - 1),
    clearTimeout: (i: number) => void (programados[i] && (programados[i].vivo = false)),
  };
  let vencio = 0;
  const t0 = 1_000_000;
  const limpiar = vencerDeshacer(t0 + DESHACER_RESPALDO_MS, t0, () => vencio++, reloj);
  ok("8.2 se programa para 2 minutos después", programados[0]?.ms === 120_000, programados);
  programados[0].fn();
  ok("8.3 al cumplirse, se esconde", vencio === 1);
  // Al salir de Familia (el componente se desmonta) se cancela: no queda un temporizador colgando.
  const limpiar2 = vencerDeshacer(t0 + DESHACER_RESPALDO_MS, t0 + 30_000, () => vencio++, reloj);
  ok("8.4 lo que falta (pasaron 30 s → 90 s)", programados[1]?.ms === 90_000, programados[1]);
  limpiar2();
  ok("8.5 al desmontar se cancela", programados[1].vivo === false);
  // Ya vencido (p. ej. se volvió de la pregunta «¿Deshacer el respaldo?» después del plazo): vence al tiro.
  vencerDeshacer(t0, t0 + 5_000, () => vencio++, reloj);
  ok("8.6 si ya pasó el plazo, vence al tiro", programados[2]?.ms === 0, programados[2]);
  limpiar();
});

await terminar();
