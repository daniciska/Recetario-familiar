// Cantidades: lo que encontraron las verificadoras al revisar las partes 1 a 4 (y que se arregló).
// - «1 kilo y medio», «una taza y media», «3/4 de taza»: el «y medio» después de la unidad y el «de» antes.
// - Lo mínimo por unidad (antes «0,001 kg» se mostraba «0 kg» y al volver a leerlo decía «tiene que ser más que 0»).
// - El aviso de «demasiado» sin un espacio de sobra en «unidad».
// - Compras: tope por unidad, el punto de miles en kilos («1.500 kg» = 1,5 kg) y los envases («2 tarros de leche»).
// - Lo que dijo la persona («como_lo_dijo») como respaldo de la cantidad: no con medidas vagas («un puñado» no es
//   «1 taza»), sólo con la misma unidad, y con «≈».
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/cantidades/arreglos.test.ts
import { MINIMO, cantidadConUnidad, interpretarCompra, leerCantidad, textoCantidad, unidadYResto } from "@/lib/cantidades";
import { adivinarCategoriaIngrediente } from "@/lib/compras";
import type { Unidad } from "@/lib/datos/tipos";
import { ingredienteIA } from "@/servidor/receta-ia/normalizar-receta";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

seccion("1. «y medio» después de la unidad y «de» antes de la unidad");
await caso("cantidadConUnidad", () => {
  const casos: [string, number, Unidad | null, string][] = [
    ["1 kilo y medio de papas", 1.5, "kg", "papas"],
    ["2 kilos y medio de harina", 2.5, "kg", "harina"],
    ["una taza y media de leche", 1.5, "taza", "leche"],
    ["1 litro y cuarto de leche", 1.25, "l", "leche"],
    ["2 tazas y tres cuartos de harina", 2.75, "taza", "harina"],
    ["3/4 de taza de leche", 0.75, "taza", "leche"],
    ["1/2 de kilo de carne", 0.5, "kg", "carne"],
    ["media taza", 0.5, "taza", ""],
    ["2 huevos", 2, null, "huevos"],
    ["1 ½", 1.5, null, ""],
    ["2 de las papas", 2, null, "de las papas"],
  ];
  for (const [t, valor, unidad, resto] of casos) {
    const c = cantidadConUnidad(t);
    igual(`«${t}»`, c && { valor: Math.round(c.valor * 1000) / 1000, unidad: c.unidad, resto: c.resto }, { valor, unidad, resto });
  }
  igual("sin número", cantidadConUnidad("sal a gusto"), null);
  igual("unidadYResto «kilo y medio de papas»", unidadYResto("kilo y medio de papas"), { unidad: "kg", factor: 1, suma: 0.5, resto: "papas", conUnidad: true });
});

seccion("2. Compras a mano");
await caso("interpretarCompra", () => {
  const casos: [string, { nombre: string; cantidad: number | null; unidad: Unidad }][] = [
    ["1 kilo y medio de papas", { nombre: "papas", cantidad: 1.5, unidad: "kg" }],
    ["2 kilos y medio de harina", { nombre: "harina", cantidad: 2.5, unidad: "kg" }],
    ["1 litro y medio de leche", { nombre: "leche", cantidad: 1.5, unidad: "l" }],
    ["kilo y medio de papas", { nombre: "papas", cantidad: 1.5, unidad: "kg" }],
    ["1.500 kg de papas", { nombre: "papas", cantidad: 1.5, unidad: "kg" }],
    ["1.500 g de harina", { nombre: "harina", cantidad: 1500, unidad: "g" }],
    ["500 kg de papas", { nombre: "500 kg de papas", cantidad: null, unidad: "unidad" }],
    ["600 huevos", { nombre: "600 huevos", cantidad: null, unidad: "unidad" }],
    ["2 tarros de leche", { nombre: "leche", cantidad: 2, unidad: "lata" }],
    ["2 tarros de leche condensada", { nombre: "leche condensada", cantidad: 2, unidad: "lata" }],
    ["3 sobres de té", { nombre: "té", cantidad: 3, unidad: "paquete" }],
    ["1 bolsa de pan", { nombre: "pan", cantidad: 1, unidad: "paquete" }],
    ["2 bolsas de basura", { nombre: "bolsas de basura", cantidad: 2, unidad: "unidad" }],
    ["1 kilo y medio", { nombre: "1 kilo y medio", cantidad: null, unidad: "unidad" }],
  ];
  for (const [t, esperado] of casos) igual(`«${t}»`, interpretarCompra(t), esperado);
  // Los envases se juntan con el producto (la categoría es la del producto).
  ok("«2 tarros de leche» es de Lácteos", adivinarCategoriaIngrediente(interpretarCompra("2 tarros de leche").nombre) === "Lácteos y huevos");
});

// Ronda 3: «2 pack cerveza» quedaba como «2 pack cerveza» (unidad) y no se juntaba con la cerveza de una receta.
await caso("packs, six-packs y cajas son paquetes", () => {
  const casos: [string, { nombre: string; cantidad: number | null; unidad: Unidad }][] = [
    ["2 pack cerveza", { nombre: "cerveza", cantidad: 2, unidad: "paquete" }],
    ["2 packs de cerveza", { nombre: "cerveza", cantidad: 2, unidad: "paquete" }],
    ["1 six-pack de cerveza", { nombre: "cerveza", cantidad: 1, unidad: "paquete" }],
    ["1 six pack cerveza", { nombre: "cerveza", cantidad: 1, unidad: "paquete" }],
    ["2 sixpack de cerveza", { nombre: "cerveza", cantidad: 2, unidad: "paquete" }],
    ["3 cajas de leche", { nombre: "leche", cantidad: 3, unidad: "paquete" }],
    ["1 caja de té", { nombre: "té", cantidad: 1, unidad: "paquete" }],
    ["1 cajita de jugo", { nombre: "jugo", cantidad: 1, unidad: "paquete" }],
    // Sin producto después, o un envase que es el producto: queda tal cual.
    ["2 pack", { nombre: "2 pack", cantidad: null, unidad: "unidad" }],
    ["1 caja de regalo", { nombre: "caja de regalo", cantidad: 1, unidad: "unidad" }],
    // Lo de antes sigue igual.
    ["2 coca-cola", { nombre: "coca-cola", cantidad: 2, unidad: "unidad" }],
    ["3 huevos", { nombre: "huevos", cantidad: 3, unidad: "unidad" }],
  ];
  for (const [t, esperado] of casos) igual(`«${t}»`, interpretarCompra(t), esperado);
  igual("«2 pack cerveza» es de Bebidas", adivinarCategoriaIngrediente(interpretarCompra("2 pack cerveza").nombre), "Bebidas");
  // Escrito sin cantidad, el envase tampoco cambia la categoría.
  for (const t of ["pack de cerveza", "six-pack de cervezas", "caja de leche"]) ok(`«${t}» no es «Otros»`, adivinarCategoriaIngrediente(t) !== "Otros", adivinarCategoriaIngrediente(t));
  // En una receta, «1 caja de crema» es un paquete.
  igual("unidadYResto «cajas de crema»", unidadYResto("cajas de crema"), { unidad: "paquete", factor: 1, suma: 0, resto: "crema", conUnidad: true });
});

seccion("3. Lo mínimo por unidad");
await caso("muy poco", () => {
  for (const [t, u] of [["0,001", "kg"], ["0,004", "l"], ["0,05", "g"], ["0,1", "taza"], ["0,1", "cda"], ["0,1", "unidad"]] as [string, Unidad][]) {
    const l = leerCantidad(t, { unidad: u });
    ok(`«${t}» ${u} no se acepta`, !l.ok && /muy poco/.test(l.error), l);
  }
  for (const [t, u] of [["0,01", "kg"], ["10", "g"], ["0,1", "g"], ["⅛", "taza"], ["⅛", "cdta"], ["¼", "unidad"]] as [string, Unidad][]) {
    const l = leerCantidad(t, { unidad: u });
    ok(`«${t}» ${u} sí`, l.ok && l.valor != null, l);
    // Lo mínimo se ve como algo (no «0»).
    if (l.ok && l.valor != null) ok(`«${t}» ${u} se ve «${textoCantidad(l.valor, u)}»`, !/^0( |$)/.test(textoCantidad(l.valor, u)));
  }
  ok("sin unidad no hay mínimo", leerCantidad("0,001").ok);
  ok("el cero sigue diciendo «más que 0»", (() => { const l = leerCantidad("0", { unidad: "kg" }); return !l.ok && /más que 0/.test(l.error); })());
  igual("mensaje", leerCantidad("0,001", { unidad: "kg" }), { ok: false, error: "Es muy poco para medirlo: como mínimo 0,01 kg." });
  for (const u of Object.keys(MINIMO) as Unidad[]) if (u !== "al gusto") ok(`mínimo de ${u} se ve con número`, !/^0( |$)/.test(textoCantidad(MINIMO[u], u)), textoCantidad(MINIMO[u], u));
  // Ronda 3: «como mínimo ⅛ cda..» tenía punto doble.
  igual("cda.: un solo punto", leerCantidad("0,01", { unidad: "cda" }), { ok: false, error: "Es muy poco para medirlo: como mínimo ⅛ cda." });
  for (const u of Object.keys(MINIMO) as Unidad[]) {
    if (u === "al gusto") continue;
    const l = leerCantidad("0,0001", { unidad: u });
    ok(`mínimo de ${u}: sin punto doble`, !l.ok && !/\.\.$/.test(l.error) && /\.$/.test(l.error), l);
  }
});

seccion("4. Aviso de «demasiado»");
await caso("sin espacio de sobra", () => {
  igual("unidad", leerCantidad("600", { unidad: "unidad" }), { ok: false, error: "Es demasiado: revisa la cantidad (como mucho 500)." });
  igual("tazas", leerCantidad("600", { unidad: "taza" }), { ok: false, error: "Es demasiado: revisa la cantidad (como mucho 100 tazas)." });
});

seccion("5. Lo que dijo (respaldo de la cantidad que devuelve Gemini)");
await caso("como_lo_dijo", () => {
  const op = { adivinarCategoria: adivinarCategoriaIngrediente };
  const casos: [Record<string, unknown>, number | null, string, boolean][] = [
    // Vagas: no son «1 taza»; quedan «al gusto» (antes «1 taza», «1 cdta.»).
    [{ nombre: "cilantro", cantidad: null, unidad: "taza", como_lo_dijo: "un puñado", categoria: "Verduras y frutas" }, null, "al gusto", false],
    [{ nombre: "sal", cantidad: null, unidad: "cdta", como_lo_dijo: "una pizca", categoria: "Condimentos y especias" }, null, "al gusto", false],
    [{ nombre: "aceite", cantidad: null, unidad: "taza", como_lo_dijo: "un chorro", categoria: "Despensa" }, null, "al gusto", false],
    [{ nombre: "agua", cantidad: null, unidad: "taza", como_lo_dijo: "un vaso", categoria: "Bebidas" }, null, "al gusto", false],
    // Con número y la misma unidad: se lee, con «≈».
    [{ nombre: "leche", cantidad: null, unidad: "taza", como_lo_dijo: "una taza y media", categoria: "Lácteos y huevos" }, 1.5, "taza", true],
    [{ nombre: "carne", cantidad: null, unidad: "kg", como_lo_dijo: "1 kilo y medio", categoria: "Carnes y pescados" }, 1.5, "kg", true],
    [{ nombre: "leche", cantidad: null, unidad: "taza", como_lo_dijo: "media taza", categoria: "Lácteos y huevos" }, 0.5, "taza", true],
    [{ nombre: "azúcar", cantidad: null, unidad: "taza", como_lo_dijo: "1 ½", categoria: "Despensa" }, 1.5, "taza", true],
    // Otra unidad que la que dijo Gemini: no se inventa una conversión.
    [{ nombre: "carne", cantidad: null, unidad: "g", como_lo_dijo: "1 kilo", categoria: "Carnes y pescados" }, null, "al gusto", false],
    // Con cantidad de Gemini: manda la cantidad.
    [{ nombre: "leche", cantidad: 2, unidad: "taza", como_lo_dijo: "un vaso", categoria: "Lácteos y huevos" }, 2, "taza", true],
  ];
  for (const [x, cantidad, unidad, estimado] of casos) {
    const r = ingredienteIA(x, op);
    igual(`«${x.como_lo_dijo}» (${x.unidad})`, r && { cantidad: r.cantidad, unidad: r.unidad, estimado: !!r.estimado }, { cantidad, unidad, estimado });
  }
});

fin();
