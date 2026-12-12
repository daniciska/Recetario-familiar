// «Generar lista» y Compras, arreglos de las verificadoras (lib/compras.ts):
//   - un ingrediente sin cantidad en una receta y con cantidad en otra sale una sola vez (con las dos recetas);
//   - lo que no dice cuánto («Cazuela: pollo, papas») parte marcado igual; lo «al gusto», desmarcado;
//   - al borrar una receta, lo que el menú mandó sólo por ella y no se ha comprado sale de la lista.
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/compras/lista.test.ts
import { generarLista, lineaAItem, parteMarcada, quitarComprasDeReceta, type LineaGenerada } from "@/lib/compras";
import type { Ingrediente, ItemCompra, PlanComidas, Receta, Unidad } from "@/lib/datos/tipos";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

let n = 0;
const ing = (cantidad: number | null, unidad: Unidad, nombre: string, x: Partial<Ingrediente> = {}): Ingrediente => ({
  id: `i${n++}`,
  nombre,
  cantidad,
  unidad,
  categoria: "Verduras y frutas",
  ...x,
});
const R: Receta[] = [
  { id: "caz", nombre: "Cazuela", emoji: "🍲", porciones: 4, ingredientes: [ing(null, "unidad", "papas"), ing(null, "unidad", "Zapallo"), ing(null, "al gusto", "Sal")], pasos: [] },
  { id: "pur", nombre: "Puré", emoji: "🥔", porciones: 4, ingredientes: [ing(1, "kg", "Papas"), ing(1, "cdta", "Sal")], pasos: [] },
  { id: "cha", nombre: "Charquicán", emoji: "🥘", porciones: 4, ingredientes: [ing(null, "unidad", "Choclo"), ing(500, "g", "Zapallo", { estimado: true })], pasos: [] },
];
const LUNES = "2026-12-07";
const plan: PlanComidas = {
  "2026-12-07|almuerzo": { recetaId: "caz", porciones: 4 },
  "2026-12-08|almuerzo": { recetaId: "pur", porciones: 4 },
  "2026-12-09|almuerzo": { recetaId: "cha", porciones: 4 },
};
const l = generarLista(plan, R, LUNES);
const linea = (x: LineaGenerada[], nombre: string) => x.filter((y) => y.nombre.toLowerCase() === nombre.toLowerCase());

seccion("1. Sin cantidad en una receta, con cantidad en otra");
await caso("una sola línea", () => {
  const papas = linea(l, "papas");
  // Ronda 3: la receta que no decía cuánto queda marcada («(sin cantidad)»), para no creer que 1 kg alcanza para las dos.
  igual("papas: una línea, 1 kg, de las dos recetas", papas.map((p) => [p.cantidad, p.unidad, p.recetas]), [[1, "kg", ["Puré", "Cazuela (sin cantidad)"]]]);
  const zapallo = linea(l, "zapallo");
  igual("zapallo: una línea, 500 g ≈, de las dos", zapallo.map((p) => [p.cantidad, p.unidad, p.estimado, p.recetas.sort()]), [[500, "g", true, ["Cazuela (sin cantidad)", "Charquicán"]]]);
  const sal = linea(l, "sal");
  igual("sal: «al gusto» se junta con la cucharadita", sal.map((p) => [p.cantidad, p.unidad, p.recetas.sort()]), [[1, "cdta", ["Cazuela (al gusto)", "Puré"]]]);
  igual("en Compras queda en el detalle", lineaAItem(papas[0], LUNES, "x").detalle, "Puré, Cazuela (sin cantidad)");
  igual("el choclo, que nadie dice cuánto, sigue (sin cantidad)", linea(l, "choclo").map((p) => p.cantidad), [null]);
});
await caso("misma unidad: el choclo de la cazuela de pollo no se suma callado a los 2 de la de vacuno (ronda 3)", () => {
  const r: Receta[] = [
    { id: "v", nombre: "Cazuela de vacuno", emoji: "🍲", porciones: 4, ingredientes: [ing(2, "unidad", "Choclo")], pasos: [] },
    { id: "p", nombre: "Cazuela de pollo", emoji: "🍲", porciones: 4, ingredientes: [ing(null, "unidad", "Choclo")], pasos: [] },
    { id: "h", nombre: "Humitas", emoji: "🌽", porciones: 4, ingredientes: [ing(null, "unidad", "Albahaca"), ing(2, "unidad", "Choclo")], pasos: [] },
    { id: "c", nombre: "Charquicán", emoji: "🥘", porciones: 4, ingredientes: [ing(3, "atado", "Albahaca")], pasos: [] },
  ];
  const p: PlanComidas = {
    "2026-12-07|almuerzo": { recetaId: "v", porciones: 4 },
    "2026-12-08|almuerzo": { recetaId: "p", porciones: 4 },
    "2026-12-09|almuerzo": { recetaId: "h", porciones: 4 },
    "2026-12-10|almuerzo": { recetaId: "c", porciones: 4 },
  };
  const x = generarLista(p, r, LUNES);
  igual("choclo: 4 de las que lo dicen, y la de pollo marcada", linea(x, "choclo").map((y) => [y.cantidad, y.recetas]), [[4, ["Cazuela de vacuno", "Cazuela de pollo (sin cantidad)", "Humitas"]]]);
  igual("albahaca: 3 atados del charquicán, humitas marcada", linea(x, "albahaca").map((y) => [y.cantidad, y.unidad, y.recetas.sort()]), [[3, "atado", ["Charquicán", "Humitas (sin cantidad)"]]]);
  igual("si nadie dice cuánto, sin marca (ya se ve sin cantidad)", generarLista({ "2026-12-08|almuerzo": { recetaId: "p", porciones: 4 } }, r, LUNES).map((y) => y.recetas), [["Cazuela de pollo"]]);
});
await caso("el agua de la llave no se junta con agua que se compra", () => {
  const r: Receta[] = [
    { id: "a", nombre: "Sopa", emoji: "🍲", porciones: 4, ingredientes: [ing(null, "unidad", "Agua", { categoria: "Bebidas" })], pasos: [] },
    { id: "b", nombre: "Jugo", emoji: "🧃", porciones: 4, ingredientes: [ing(1, "l", "Agua", { categoria: "Despensa" })], pasos: [] },
  ];
  const p: PlanComidas = { "2026-12-07|almuerzo": { recetaId: "a", porciones: 4 }, "2026-12-07|cena": { recetaId: "b", porciones: 4 } };
  const x = generarLista(p, r, LUNES);
  ok("quedan las dos (una es de la llave)", x.length === 2 && x.some((y) => y.deLaLlave) && x.some((y) => !y.deLaLlave), x);
});

seccion("2. Qué parte marcado");
await caso("parteMarcada", () => {
  const base: LineaGenerada = { clave: "k", nombre: "Papas", cantidad: null, unidad: "unidad", categoria: "Verduras y frutas", recetas: ["Cazuela"] };
  ok("sin cantidad (no dice cuánto): marcado", parteMarcada(base));
  ok("con cantidad: marcado", parteMarcada({ ...base, cantidad: 2 }));
  ok("al gusto: desmarcado", !parteMarcada({ ...base, unidad: "al gusto" }));
  ok("al gusto ya pendiente en la lista: marcado", parteMarcada({ ...base, unidad: "al gusto", enLista: true }));
  ok("ya en el carro: desmarcado", !parteMarcada({ ...base, cantidad: 0, yaComprado: true }));
  ok("agua de la llave: desmarcado", !parteMarcada({ ...base, deLaLlave: true }));
  const marcadas = l.filter(parteMarcada).map((x) => x.nombre).sort();
  igual("en la lista del ejemplo: todo marcado (choclo sin cantidad incluido)", marcadas, ["Choclo", "Papas", "Sal", "Zapallo"]);
});

seccion("3. Borrar una receta que ya se mandó a Compras");
await caso("quitarComprasDeReceta", () => {
  const items: ItemCompra[] = l.map((x, i) => lineaAItem(x, LUNES, `c${i}`));
  const manual: ItemCompra = { id: "m", nombre: "Choclo", cantidad: 2, unidad: "unidad", categoria: "Verduras y frutas", comprado: false, origen: "manual" };
  const comprado: ItemCompra = { ...lineaAItem({ ...l[0], nombre: "Choclo extra", recetas: ["Charquicán"] }, LUNES, "cc"), comprado: true };
  const pasada: ItemCompra = { ...lineaAItem({ ...l[0], nombre: "Choclo viejo", recetas: ["Charquicán"] }, "2026-11-30", "cp") };
  const todo = [...items, manual, comprado, pasada];
  const quedan = R.filter((r) => r.id !== "cha");
  const d = quitarComprasDeReceta(todo, "Charquicán", LUNES, quedan);
  const nombres = d.map((x) => x.nombre).sort();
  ok("sale el choclo (sólo del charquicán, sin comprar, de esta semana)", !d.some((x) => x.id === items.find((y) => y.nombre === "Choclo")!.id), nombres);
  ok("el zapallo (también de la cazuela) queda", nombres.includes("Zapallo"), nombres);
  ok("lo anotado a mano, lo ya comprado y lo de una semana pasada quedan", d.includes(manual) && d.includes(comprado) && d.includes(pasada), nombres);
  igual("sin nada que quitar devuelve la misma lista", quitarComprasDeReceta(todo, "Lasaña", LUNES, quedan) === todo, true);
  igual("si queda otra receta con el mismo nombre no quita nada", quitarComprasDeReceta(todo, "Charquicán", LUNES, [...quedan, { nombre: "Charquicán" }]) === todo, true);
});

fin();
