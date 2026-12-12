// El lector común de cantidades (lib/cantidades.ts): lo que se escribe en el editor de recetas, en Compras a
// mano y lo que devuelve Gemini en palabras. Cientos de casos en tablas: lo que se entiende, lo que no (con su
// aviso) y lo que se lee al comienzo de un texto libre.
import { MAXIMO, cantidadAlComienzo, interpretarCompra, leerCantidad } from "@/lib/cantidades";
import type { Unidad } from "@/lib/datos/tipos";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

const cerca = (a: number | null | undefined, b: number) => a != null && Math.abs(a - b) < 1e-9;

// ---------------------------------------------------------------------------------------------
seccion("1. Se entiende (editor de recetas, cualquier unidad)");
const BUENOS: [string, number][] = [
  // enteros y decimales
  ["1", 1], ["2", 2], ["10", 10], ["250", 250], ["0,5", 0.5], ["0.5", 0.5], [",5", 0.5], [".5", 0.5], ["1,5", 1.5], ["1.5", 1.5],
  ["2,25", 2.25], ["2.25", 2.25], ["0,25", 0.25], ["0.75", 0.75], ["0,125", 0.125], ["3,0", 3], ["1,05", 1.05], ["12,5", 12.5],
  ["0.500", 0.5], ["0,500", 0.5], ["007", 7],
  // miles a la chilena (sólo en g y ml caben: se prueban aparte con unidad)
  // fracciones con barra
  ["1/2", 0.5], ["1/4", 0.25], ["3/4", 0.75], ["1/3", 1 / 3], ["2/3", 2 / 3], ["1/8", 0.125], ["3/8", 0.375], ["5/8", 0.625],
  ["3/2", 1.5], ["5/4", 1.25], ["12/3", 4], ["10/4", 2.5], ["1 / 2", 0.5], ["1 /2", 0.5], ["1/ 2", 0.5], ["1⁄2", 0.5], ["1∕2", 0.5],
  // glifos
  ["½", 0.5], ["¼", 0.25], ["¾", 0.75], ["⅓", 1 / 3], ["⅔", 2 / 3], ["⅛", 0.125], ["⅜", 0.375], ["⅝", 0.625], ["⅞", 0.875],
  ["⅕", 0.2], ["⅙", 1 / 6],
  // mixtos
  ["1 1/2", 1.5], ["2 1/4", 2.25], ["1 3/4", 1.75], ["1 1/3", 4 / 3], ["2 2/3", 8 / 3], ["3 1/8", 3.125], ["1-1/2", 1.5], ["1 - 1/2", 1.5],
  ["1½", 1.5], ["1 ½", 1.5], ["2¼", 2.25], ["2 ¼", 2.25], ["1¾", 1.75], ["1 ⅓", 4 / 3], ["2⅔", 8 / 3], ["10 ½", 10.5],
  ["1 y 1/2", 1.5], ["1 y ½", 1.5], ["2 y 1/4", 2.25], ["1 y 3/4", 1.75],
  // palabras
  ["media", 0.5], ["medio", 0.5], ["un medio", 0.5], ["Media", 0.5], ["MEDIO", 0.5], ["un cuarto", 0.25], ["cuarto", 0.25], ["una cuarta", NaN],
  ["tres cuartos", 0.75], ["un tercio", 1 / 3], ["dos tercios", 2 / 3], ["un octavo", 0.125], ["tres octavos", 0.375],
  ["una y media", 1.5], ["uno y medio", 1.5], ["dos y media", 2.5], ["dos y medio", 2.5], ["tres y media", 3.5], ["una y cuarto", 1.25],
  ["dos y cuarto", 2.25], ["una y un cuarto", 1.25], ["dos y tres cuartos", 2.75], ["una y un tercio", 4 / 3], ["1 y media", 1.5],
  ["2 y cuarto", 2.25], ["1 y tres cuartos", 1.75], ["3 y medio", 3.5],
  ["un", 1], ["una", 1], ["uno", 1], ["dos", 2], ["tres", 3], ["cuatro", 4], ["cinco", 5], ["seis", 6], ["siete", 7], ["ocho", 8],
  ["nueve", 9], ["diez", 10], ["once", 11], ["doce", 12], ["quince", 15], ["veinte", 20], ["treinta", 30], ["cien", 100],
  ["media docena", 6], ["una docena", 12], ["1 docena", 12], ["dos docenas", 24], ["un par", 2], ["dos pares", 4], ["1 par", 2],
  // con tildes, espacios y signos de «más o menos»
  ["  2  ", 2], ["2 ", 2], [" ½", 0.5], ["≈ 2", 2], ["≈2", 2], ["~ 1/2", 0.5], ["aprox. 3", 3], ["como 2", 2], ["unos 3", 3],
  ["médio", 0.5], ["MEDIA", 0.5], ["Dos y Media", 2.5], ["1 ½", 1.5], ["1 ½", 1.5],
];
await caso("buenos", () => {
  for (const [t, v] of BUENOS) {
    const r = leerCantidad(t, { unidad: "g" });
    if (Number.isNaN(v)) ok(`«${t}» no se entiende`, !r.ok, r);
    else ok(`«${t}» = ${v}`, r.ok && cerca(r.valor, v), r);
  }
});

seccion("2. Vacío = sin cantidad");
await caso("vacio", () => {
  for (const t of ["", " ", "   ", "\t", "\n"]) igual(`«${JSON.stringify(t)}» → null`, leerCantidad(t), { ok: true, valor: null });
});

seccion("3. No se entiende (con el aviso que dice qué escribir)");
const MALOS: string[] = [
  "abc", "x", "1//2", "1/", "/2", "½½", "1..5", "1,,5", "1.5.3", "1,5,3", "2 tazas", "taza", "media taza", "1 1", "1 2 3", "1/2/3",
  "1 y", "y media", "1 1/2 1", "dos tres", "e", "1e3", "0x10", "Infinity", "NaN", "1/0", "0/0", "5/0", "😀", "½ kg", "1kg", "1 kg",
  "1½½", "uno dos", "media media", "cuarto cuarto", "1 3/2", "1 2/2", "1,5 1/2", "+", "*2", "2*", "#3", "(2)", "2)", "[2]",
];
await caso("malos", () => {
  for (const t of MALOS) {
    const r = leerCantidad(t, { unidad: "taza" });
    ok(`«${t}» no se entiende`, !r.ok && /No se entiende|Escribe un solo número/.test(r.error), r);
  }
  const r = leerCantidad("abc");
  ok("el aviso muestra lo escrito y ejemplos", !r.ok && r.error.includes("«abc»") && r.error.includes("½") && r.error.includes("0,5"), r);
  const largo = leerCantidad("esto es un texto larguísimo que no es un número");
  ok("el aviso corta lo escrito si es largo", !largo.ok && largo.error.length < 120, largo);
});

seccion("4. Rangos: un solo número");
await caso("rangos", () => {
  for (const t of ["2-3", "2 - 3", "2–3", "2 a 3", "2 o 3", "1,5-2", "1.5 - 2"]) {
    const r = leerCantidad(t, { unidad: "taza" });
    ok(`«${t}» pide un solo número`, !r.ok && /un solo número/.test(r.error), r);
  }
});

seccion("5. Negativos, cero y cantidades imposibles");
await caso("limites", () => {
  for (const t of ["-1", "-0,5", "- 2", "−3", "–1/2", "-½", "-media"]) {
    const r = leerCantidad(t, { unidad: "g" });
    ok(`«${t}» no puede ser negativa`, !r.ok && /negativa/.test(r.error), r);
  }
  for (const t of ["0", "0,0", "0.00", "0/4", "00"]) {
    const r = leerCantidad(t, { unidad: "g" });
    ok(`«${t}»: tiene que ser más que 0`, !r.ok && /más que 0/.test(r.error), r);
    const c = leerCantidad(t, { unidad: "g", cero: true });
    ok(`«${t}» con cero permitido = 0`, c.ok && c.valor === 0, c);
  }
  const unidades = Object.keys(MAXIMO).filter((u) => u !== "al gusto") as Unidad[];
  for (const u of unidades) {
    const max = MAXIMO[u];
    const justo = leerCantidad(String(max).replace(".", ","), { unidad: u });
    ok(`${u}: ${max} se acepta`, justo.ok && justo.valor === max, justo);
    const mas = leerCantidad(String(max * 10), { unidad: u });
    ok(`${u}: ${max * 10} es demasiado`, !mas.ok && /demasiado/.test(mas.error), mas);
  }
  const t = leerCantidad("5000", { unidad: "taza" });
  ok("el aviso dice el máximo con su unidad", !t.ok && t.error.includes("100 tazas"), t);
  const g = leerCantidad("60000", { unidad: "g" });
  ok("en gramos el máximo va con punto de miles", !g.ok && g.error.includes("50.000 g"), g);
});

seccion("6. Miles a la chilena");
await caso("miles", () => {
  const casos: [string, Unidad, number | null][] = [
    ["1.000", "g", 1000], ["1.500", "g", 1500], ["2.000", "ml", 2000], ["1.000,5", "g", 1000.5], ["12.500", "g", 12500],
    ["0.500", "kg", 0.5], ["1.5", "kg", 1.5], ["1.25", "kg", 1.25], ["1.000", "taza", null], ["1.250", "ml", 1250],
  ];
  for (const [t, u, v] of casos) {
    const r = leerCantidad(t, { unidad: u });
    if (v == null) ok(`«${t}» ${u}: demasiado (son mil)`, !r.ok, r);
    else ok(`«${t}» ${u} = ${v}`, r.ok && cerca(r.valor, v), r);
  }
});

seccion("7. Sin unidad: hasta 100.000");
await caso("sin unidad", () => {
  ok("99999 sin unidad", leerCantidad("99999").ok);
  ok("100001 sin unidad es demasiado", !leerCantidad("100001").ok);
});

// ---------------------------------------------------------------------------------------------
seccion("8. La cantidad al comienzo de un texto libre");
await caso("al comienzo", () => {
  const casos: [string, number | null, string][] = [
    ["1 1/2 kg de papas", 1.5, "kg de papas"],
    ["½ kg de papas", 0.5, "kg de papas"],
    ["1½ kg", 1.5, "kg"],
    ["2 cdas. de azúcar", 2, "cdas. de azúcar"],
    ["media taza de leche", 0.5, "taza de leche"],
    ["un tercio de taza", 1 / 3, "de taza"],
    ["una y media tazas", 1.5, "tazas"],
    ["dos o tres papas", null, ""],
    ["2-3 papas", null, ""],
    ["-2 kg", null, ""],
    ["papas", null, ""],
    ["0 kg", null, ""],
    ["media docena de huevos", 6, "de huevos"],
    ["1,5 litros de leche", 1.5, "litros de leche"],
    ["1.000 g de harina", 1000, "g de harina"],
    ["3x arroz", 3, "x arroz"],
    ["Un kilo de pan", 1, "kilo de pan"],
    ["Medio kilo de carne", 0.5, "kilo de carne"],
  ];
  for (const [t, v, resto] of casos) {
    const c = cantidadAlComienzo(t);
    if (v == null) ok(`«${t}»: no empieza con una cantidad`, c === null, c);
    else ok(`«${t}» → ${v} + «${resto}»`, !!c && cerca(c.valor, v) && c.resto === resto, c);
  }
  ok("conserva las mayúsculas y tildes del resto", cantidadAlComienzo("2 Cebollas Moradas")?.resto === "Cebollas Moradas");
  ok("dice si el número va pegado", cantidadAlComienzo("2kg papas")?.pegado === true && cantidadAlComienzo("2 kg papas")?.pegado === false);
  ok("dice si era en palabras", cantidadAlComienzo("media taza")?.palabras === true && cantidadAlComienzo("½ taza")?.palabras === false);
});

// ---------------------------------------------------------------------------------------------
seccion("9. Compras a mano");
type C = { nombre: string; cantidad: number | null; unidad: Unidad };
const COMPRAS: [string, C][] = [
  ["2 kg papas", { nombre: "papas", cantidad: 2, unidad: "kg" }],
  ["2 kg de papas", { nombre: "papas", cantidad: 2, unidad: "kg" }],
  ["2kg papas", { nombre: "papas", cantidad: 2, unidad: "kg" }],
  ["1 1/2 kg de papas", { nombre: "papas", cantidad: 1.5, unidad: "kg" }],
  ["1½ kg de papas", { nombre: "papas", cantidad: 1.5, unidad: "kg" }],
  ["1 ½ kg de papas", { nombre: "papas", cantidad: 1.5, unidad: "kg" }],
  ["½ kg de papas", { nombre: "papas", cantidad: 0.5, unidad: "kg" }],
  ["½ kg papas", { nombre: "papas", cantidad: 0.5, unidad: "kg" }],
  ["1/2 kg de carne molida", { nombre: "carne molida", cantidad: 0.5, unidad: "kg" }],
  ["¼ kg de jamón", { nombre: "jamón", cantidad: 0.25, unidad: "kg" }],
  ["1,5 kg de manzanas", { nombre: "manzanas", cantidad: 1.5, unidad: "kg" }],
  ["1.5 kg de manzanas", { nombre: "manzanas", cantidad: 1.5, unidad: "kg" }],
  ["2,5 kilos de manzanas", { nombre: "manzanas", cantidad: 2.5, unidad: "kg" }],
  ["1 kilo de pan", { nombre: "pan", cantidad: 1, unidad: "kg" }],
  ["un kilo de pan", { nombre: "pan", cantidad: 1, unidad: "kg" }],
  ["medio kilo de carne", { nombre: "carne", cantidad: 0.5, unidad: "kg" }],
  ["Medio kilo de carne", { nombre: "carne", cantidad: 0.5, unidad: "kg" }],
  ["un cuarto de kilo de jamón", { nombre: "jamón", cantidad: 0.25, unidad: "kg" }],
  ["kilo y medio de papas", { nombre: "papas", cantidad: 1.5, unidad: "kg" }],
  ["litro y medio de leche", { nombre: "leche", cantidad: 1.5, unidad: "l" }],
  ["kilo y cuarto de carne", { nombre: "carne", cantidad: 1.25, unidad: "kg" }],
  ["2 cdas. de azúcar", { nombre: "azúcar", cantidad: 2, unidad: "cda" }],
  ["2 cdas de azúcar", { nombre: "azúcar", cantidad: 2, unidad: "cda" }],
  ["2 cucharadas de azúcar", { nombre: "azúcar", cantidad: 2, unidad: "cda" }],
  ["1 cucharada de miel", { nombre: "miel", cantidad: 1, unidad: "cda" }],
  ["3 cdtas. de canela", { nombre: "canela", cantidad: 3, unidad: "cdta" }],
  ["1 cucharadita de sal", { nombre: "sal", cantidad: 1, unidad: "cdta" }],
  ["½ taza de crema", { nombre: "crema", cantidad: 0.5, unidad: "taza" }],
  ["media taza de crema", { nombre: "crema", cantidad: 0.5, unidad: "taza" }],
  ["1 pizca de sal", { nombre: "sal", cantidad: 1, unidad: "pizca" }],
  ["2 dientes de ajo", { nombre: "ajo", cantidad: 2, unidad: "diente" }],
  ["1 docena de huevos", { nombre: "huevos", cantidad: 12, unidad: "unidad" }],
  ["media docena de huevos", { nombre: "huevos", cantidad: 6, unidad: "unidad" }],
  ["2 docenas de huevos", { nombre: "huevos", cantidad: 24, unidad: "unidad" }],
  ["un par de limones", { nombre: "limones", cantidad: 2, unidad: "unidad" }],
  ["3 latas de atún", { nombre: "atún", cantidad: 3, unidad: "lata" }],
  ["2 paquetes de fideos", { nombre: "fideos", cantidad: 2, unidad: "paquete" }],
  ["1 atado de cilantro", { nombre: "cilantro", cantidad: 1, unidad: "atado" }],
  ["500 g de queso", { nombre: "queso", cantidad: 500, unidad: "g" }],
  ["500g queso", { nombre: "queso", cantidad: 500, unidad: "g" }],
  ["500 gr de queso", { nombre: "queso", cantidad: 500, unidad: "g" }],
  ["1.000 g de harina", { nombre: "harina", cantidad: 1000, unidad: "g" }],
  ["2 l de leche", { nombre: "leche", cantidad: 2, unidad: "l" }],
  ["2 litros de leche", { nombre: "leche", cantidad: 2, unidad: "l" }],
  ["750 ml de crema", { nombre: "crema", cantidad: 750, unidad: "ml" }],
  ["200 cc de crema", { nombre: "crema", cantidad: 200, unidad: "ml" }],
  ["3 un de palta", { nombre: "palta", cantidad: 3, unidad: "unidad" }],
  ["3 unidades de palta", { nombre: "palta", cantidad: 3, unidad: "unidad" }],
  ["3 paltas", { nombre: "paltas", cantidad: 3, unidad: "unidad" }],
  ["3x arroz", { nombre: "arroz", cantidad: 3, unidad: "unidad" }],
  ["3 x arroz", { nombre: "arroz", cantidad: 3, unidad: "unidad" }],
  ["2 lechugas", { nombre: "lechugas", cantidad: 2, unidad: "unidad" }],
  // sin número claro: todo es el nombre
  ["leche", { nombre: "leche", cantidad: null, unidad: "unidad" }],
  ["detergente", { nombre: "detergente", cantidad: null, unidad: "unidad" }],
  ["7up", { nombre: "7up", cantidad: null, unidad: "unidad" }],
  ["4x4", { nombre: "4x4", cantidad: null, unidad: "unidad" }],
  ["2 kg", { nombre: "2 kg", cantidad: null, unidad: "unidad" }],
  ["½ kg", { nombre: "½ kg", cantidad: null, unidad: "unidad" }],
  ["una lechuga", { nombre: "una lechuga", cantidad: null, unidad: "unidad" }],
  ["media luna", { nombre: "media luna", cantidad: null, unidad: "unidad" }],
  ["dos o tres papas", { nombre: "dos o tres papas", cantidad: null, unidad: "unidad" }],
  ["2-3 papas", { nombre: "2-3 papas", cantidad: null, unidad: "unidad" }],
  ["0 papas", { nombre: "0 papas", cantidad: null, unidad: "unidad" }],
  ["-2 papas", { nombre: "-2 papas", cantidad: null, unidad: "unidad" }],
  ["  2   kg   papas  ", { nombre: "papas", cantidad: 2, unidad: "kg" }],
];
await caso("compras", () => {
  for (const [t, esperado] of COMPRAS) igual(`«${t}»`, interpretarCompra(t), esperado);
});

fin();
