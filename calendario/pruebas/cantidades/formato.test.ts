// Cómo se muestran las cantidades (lib/cantidades.ts y lib/compras.ts): fracciones de cocina en taza, cda.,
// cdta., pizca y lo que se cuenta; coma decimal en g, kg, ml y l; singular con 1 o con una fracción sola; lo que
// muestra el editor (que se vuelve a leer igual); el redondeo a medidas de cocina al cambiar las porciones; y la
// lista de compras («¾ taza» en vez de «12 cdas.», fracciones también ahí).
import {
  MAXIMO,
  enFraccion,
  esSingular,
  formatoNumero,
  leerCantidad,
  redondeoCocina,
  textoCantidad,
  textoParaEditar,
} from "@/lib/cantidades";
import { generarLista, legible, textoCantidad as textoCompras } from "@/lib/compras";
import { UNIDADES } from "@/lib/compras";
import type { Ingrediente, PlanComidas, Receta, Unidad } from "@/lib/datos/tipos";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

// ---------------------------------------------------------------------------------------------
seccion("1. Texto de una cantidad");
const TEXTOS: [number | null, Unidad, string][] = [
  // tazas, cucharadas, cucharaditas, pizcas: fracciones
  [0.5, "taza", "½ taza"], [0.25, "taza", "¼ taza"], [0.75, "taza", "¾ taza"], [1 / 3, "taza", "⅓ taza"], [2 / 3, "taza", "⅔ taza"],
  [0.33, "taza", "⅓ taza"], [0.67, "taza", "⅔ taza"], [0.66, "taza", "⅔ taza"], [0.125, "taza", "⅛ taza"],
  [1, "taza", "1 taza"], [1.5, "taza", "1 ½ tazas"], [2, "taza", "2 tazas"], [2.25, "taza", "2 ¼ tazas"], [1 + 1 / 3, "taza", "1 ⅓ tazas"],
  [3.75, "taza", "3 ¾ tazas"], [10.5, "taza", "10 ½ tazas"], [0.4, "taza", "0,4 tazas"], [0.2, "taza", "0,2 tazas"], [1.1, "taza", "1,1 tazas"],
  [0.5, "cda", "½ cda."], [1, "cda", "1 cda."], [1.5, "cda", "1 ½ cdas."], [3, "cda", "3 cdas."], [0.75, "cda", "¾ cda."],
  [0.5, "cdta", "½ cdta."], [0.125, "cdta", "⅛ cdta."], [1, "cdta", "1 cdta."], [2, "cdta", "2 cdtas."], [0.25, "cdta", "¼ cdta."],
  [1, "pizca", "1 pizca"], [2, "pizca", "2 pizcas"], [0.5, "pizca", "½ pizca"],
  // lo que se cuenta
  [1, "unidad", "1"], [2, "unidad", "2"], [0.5, "unidad", "½"], [1.5, "unidad", "1 ½"], [2.5, "unidad", "2 ½"], [12, "unidad", "12"],
  [1000, "unidad", "1.000"], [1, "diente", "1 diente"], [2, "diente", "2 dientes"], [0.5, "diente", "½ diente"],
  [1, "atado", "1 atado"], [0.25, "atado", "¼ atado"], [1.5, "atado", "1 ½ atados"], [1, "lata", "1 lata"], [0.5, "lata", "½ lata"],
  [2, "lata", "2 latas"], [1, "paquete", "1 paquete"], [1.5, "paquete", "1 ½ paquetes"],
  // métricas: coma decimal, nunca fracción
  [500, "g", "500 g"], [1500, "g", "1.500 g"], [2.5, "g", "2,5 g"], [0.5, "kg", "0,5 kg"], [1, "kg", "1 kg"], [1.5, "kg", "1,5 kg"],
  [1.25, "kg", "1,25 kg"], [0.75, "kg", "0,75 kg"], [250, "ml", "250 ml"], [1000, "ml", "1.000 ml"], [0.5, "l", "0,5 litros"],
  [1, "l", "1 litro"], [1.5, "l", "1,5 litros"], [1.7, "l", "1,7 litros"], [2, "l", "2 litros"], [0.333, "kg", "0,33 kg"],
  // sin cantidad
  [null, "g", "al gusto"], [null, "taza", "al gusto"], [3, "al gusto", "al gusto"], [null, "al gusto", "al gusto"],
];
await caso("textos", () => {
  for (const [n, u, t] of TEXTOS) igual(`${n} ${u} → «${t}»`, textoCantidad(n, u), t);
  ok("lib/compras usa el mismo textoCantidad", textoCompras === textoCantidad);
  ok("nunca «1.5» ni «0.33» (punto decimal)", TEXTOS.every(([n, u]) => !/\d\.\d{1,2}(?!\d)/.test(textoCantidad(n, u))));
});

seccion("2. Singular y plural");
await caso("singular", () => {
  const s: [number, Unidad, boolean][] = [
    [1, "taza", true], [0.5, "taza", true], [0.75, "cda", true], [1 / 3, "taza", true], [1.5, "taza", false], [2, "taza", false],
    [0.4, "taza", false], [0.5, "l", false], [1, "l", true], [1.0000001, "taza", true], [0.999999, "taza", true], [0.1, "pizca", false],
  ];
  for (const [n, u, v] of s) ok(`${n} ${u}: ${v ? "singular" : "plural"}`, esSingular(n, u) === v);
});

seccion("3. Fracciones de cocina");
await caso("enFraccion", () => {
  igual("1,5 = 1 ½", enFraccion(1.5), { entero: 1, glifo: "½" });
  igual("0,75 = ¾", enFraccion(0.75), { entero: 0, glifo: "¾" });
  igual("2 = 2", enFraccion(2), { entero: 2, glifo: null });
  igual("1,999 = 2", enFraccion(1.999), { entero: 2, glifo: null });
  igual("3,001 = 3", enFraccion(3.001), { entero: 3, glifo: null });
  igual("0,4 no es fracción de cocina", enFraccion(0.4), null);
  igual("0 no", enFraccion(0), null);
  igual("negativo no", enFraccion(-1), null);
  igual("infinito no", enFraccion(Infinity), null);
  ok("formatoNumero en g no usa fracción", formatoNumero(0.5, "g") === "0,5");
  ok("formatoNumero en taza sí", formatoNumero(0.5, "taza") === "½");
});

seccion("4. El editor muestra lo guardado con coma o fracción, y se vuelve a leer igual");
await caso("ida y vuelta", () => {
  const valores = [0.125, 0.25, 1 / 3, 0.5, 2 / 3, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4.5, 10, 12.25, 0.4, 0.6, 1.1, 2.35, 7, 100];
  const metricos = [0.5, 1, 1.5, 2.25, 250, 333, 1000, 1500, 12500, 2.5, 0.125, 7.75];
  let n = 0;
  for (const u of UNIDADES.map((x) => x.valor).filter((u) => u !== "al gusto")) {
    for (const v of (["g", "kg", "ml", "l"].includes(u) ? metricos : valores).filter((v) => v <= MAXIMO[u])) {
      const t = textoParaEditar(v, u);
      const l = leerCantidad(t, { unidad: u, cero: true });
      const okLectura = l.ok && l.valor != null && Math.abs(l.valor - v) < 0.006;
      if (!okLectura || /\d\.\d/.test(t)) ok(`${v} ${u} → «${t}» → ${l.ok ? l.valor : l.error}`, false);
      else n++;
    }
  }
  ok(`${n} valores en todas las unidades: se muestran sin punto decimal y se leen igual`, n > 180, n);
  igual("vacío si no hay cantidad", textoParaEditar(null, "taza"), "");
  igual("1.500 g se edita sin punto de miles", textoParaEditar(1500, "g"), "1500");
  igual("1,5 kg con coma", textoParaEditar(1.5, "kg"), "1,5");
  igual("1,5 tazas con fracción", textoParaEditar(1.5, "taza"), "1 ½");
  igual("0,33 tazas como ⅓", textoParaEditar(0.33, "taza"), "⅓");
  igual("0,4 tazas con coma", textoParaEditar(0.4, "taza"), "0,4");
});

// ---------------------------------------------------------------------------------------------
seccion("5. Redondeo a medidas de cocina (sólo al cambiar las porciones)");
const RED: [number, Unidad, string, number][] = [
  // g y ml
  // (ronda 3: de a 25 bajo 200 y de a 50 desde 200; lo muy poco, más fino)
  [3.4, "g", "", 3], [7.6, "g", "", 8], [33.3, "g", "", 25], [12, "g", "", 10], [21, "g", "", 20], [333.33, "g", "", 350], [666.7, "g", "", 650],
  [1234, "g", "", 1250], [1260, "ml", "", 1250], [96, "ml", "", 100], [0.4, "g", "", 1], [537, "g", "", 550], [140, "ml", "", 150], [190, "g", "", 200],
  // kg y l
  [1.333, "kg", "", 1.35], [0.667, "kg", "", 0.65], [0.06, "kg", "", 0.06], [2.02, "l", "", 2], [0.004, "kg", "", 0.01],
  // taza y cda: cuartos o tercios
  [0.6667, "taza", "", 2 / 3], [0.3333, "taza", "", 1 / 3], [0.4, "taza", "", 1 / 3], [0.45, "taza", "", 0.5], [0.55, "taza", "", 0.5],
  [0.8, "taza", "", 0.75], [0.9, "taza", "", 1], [1.4, "taza", "", 4 / 3], [1.6, "taza", "", 5 / 3], [2.2, "cda", "", 2.25],
  [0.1, "cda", "", 0.25], [5.3, "taza", "", 5.5], [7.2, "cda", "", 7], [11.4, "cda", "", 11], [3.5, "cda", "", 3.5],
  // cdta y pizca: también ⅛
  [0.1, "cdta", "", 0.125], [0.15, "cdta", "", 0.125], [0.2, "cdta", "", 0.25], [0.6, "pizca", "", 2 / 3], [1.5, "cdta", "", 1.5],
  // lo que se cuenta
  // (ronda 3: papa, cebolla, choclo enteros desde 1; zapallo, pollo, palta, limón de a ½ desde 1 y ¼ bajo 1; atados de a ½)
  [1.33, "diente", "", 1], [1.66, "diente", "", 2], [0.3, "diente", "", 1], [2.5, "unidad", "Huevo", 3], [1.4, "unidad", "Huevos", 1],
  [0.3, "unidad", "Huevo", 1], [1.33, "unidad", "Cebolla", 1], [0.6, "unidad", "Cebolla", 0.5], [0.2, "unidad", "Limón", 0.25],
  [2.6, "unidad", "Papa", 3], [1.5, "unidad", "Papa", 2], [1.4, "unidad", "Choclo", 1], [3.3, "unidad", "Papa", 3], [4.6, "unidad", "Papas", 5],
  [1.5, "unidad", "Cubo de caldo", 2], [1.3, "unidad", "Zapallo", 1.5], [0.3, "unidad", "Zapallo", 0.25], [1.2, "unidad", "Pollo", 1],
  [0.5, "unidad", "Sobre de gelatina", 1], [1.2, "unidad", "Hoja de laurel", 1], [0.6, "atado", "", 0.5], [0.1, "atado", "", 0.5],
  [1.25, "atado", "Albahaca", 1.5], [1.2, "atado", "Cilantro", 1],
  [0.7, "lata", "", 0.5], [0.8, "lata", "", 1], [1.3, "paquete", "", 1.5], [0.2, "paquete", "", 0.5],
];
await caso("redondeo", () => {
  for (const [n, u, nombre, v] of RED) {
    const r = redondeoCocina(n, u, nombre);
    ok(`${n} ${u}${nombre ? ` (${nombre})` : ""} → ${textoCantidad(v, u)}`, Math.abs(r - v) < 1e-6, { obtenido: r, texto: textoCantidad(r, u) });
  }
  ok("0 o negativo → 0", redondeoCocina(0, "g") === 0 && redondeoCocina(-2, "taza") === 0);
  ok("NaN → 0", redondeoCocina(NaN, "taza") === 0);
  // Todo lo que se redondea en taza, cda., cdta. y pizca se muestra con una fracción de cocina (nunca «0,4»).
  let todas = true;
  for (let i = 1; i <= 400; i++)
    for (const u of ["taza", "cda", "cdta", "pizca", "unidad", "diente", "atado", "lata", "paquete"] as Unidad[]) {
      const t = textoCantidad(redondeoCocina(i / 37, u, "Cebolla"), u);
      if (/,/.test(t)) {
        todas = false;
        ok(`${i / 37} ${u} → «${t}»`, false);
      }
    }
  ok("400 cantidades × 9 unidades redondeadas: siempre fracción de cocina, nunca coma", todas);
});

// ---------------------------------------------------------------------------------------------
seccion("6. Lista de compras: unidad cómoda y fracciones");
await caso("legible", () => {
  igual("48 cdtas. = 1 taza", legible(48, "cdta"), { cantidad: 1, unidad: "taza" });
  igual("36 cdtas. (12 cdas.) = ¾ taza", legible(36, "cdta"), { cantidad: 0.75, unidad: "taza" });
  igual("24 cdtas. (8 cdas.) = ½ taza", legible(24, "cdta"), { cantidad: 0.5, unidad: "taza" });
  igual("16 cdtas. = ⅓ taza", legible(16, "cdta"), { cantidad: 1 / 3, unidad: "taza" });
  igual("12 cdtas. (4 cdas.) = ¼ taza", legible(12, "cdta"), { cantidad: 0.25, unidad: "taza" });
  igual("15 cdtas. (5 cdas.) sigue en cucharadas", legible(15, "cdta"), { cantidad: 5, unidad: "cda" });
  igual("6 cdtas. = 2 cdas.", legible(6, "cdta"), { cantidad: 2, unidad: "cda" });
  igual("2 cdtas. quedan", legible(2, "cdta"), { cantidad: 2, unidad: "cdta" });
  igual("1500 g = 1,5 kg", legible(1500, "g"), { cantidad: 1.5, unidad: "kg" });
});

let n = 0;
const ing = (cantidad: number | null, unidad: Unidad, nombre: string, categoria: Ingrediente["categoria"] = "Otros"): Ingrediente => ({
  id: `i${n++}`,
  nombre,
  cantidad,
  unidad,
  categoria,
});
const LUNES = "2026-12-07";
await caso("lista", () => {
  const R: Receta[] = [
    { id: "a", nombre: "Queque", emoji: "🍰", porciones: 4, ingredientes: [ing(6, "cda", "Sal de mar"), ing(0.5, "taza", "Merkén"), ing(1, "cdta", "Comino"), ing(1.5, "kg", "Papas"), ing(0.5, "l", "Leche")], pasos: [] },
    { id: "b", nombre: "Pan", emoji: "🍞", porciones: 2, ingredientes: [ing(3, "cda", "Sal de mar"), ing(2, "cdta", "Comino"), ing(1 / 3, "taza", "Merkén")], pasos: [] },
  ];
  const plan: PlanComidas = { "2026-12-07|almuerzo": { recetaId: "a", porciones: 4 }, "2026-12-08|almuerzo": { recetaId: "b", porciones: 2 } };
  const l = generarLista(plan, R, LUNES);
  const t = Object.fromEntries(l.map((x) => [x.nombre, textoCantidad(x.cantidad, x.unidad)]));
  igual("6 + 3 cdas. de sal = 9 cdas. (no es medida de taza)", t["Sal de mar"], "9 cdas.");
  igual("½ + ⅓ taza de merkén = ⅚ → 1 taza (hacia arriba, de a cuarto o tercio)", t["Merkén"], "1 taza");
  igual("1 + 2 cdtas. de comino = 1 cda.", t["Comino"], "1 cda.");
  igual("1,5 kg de papas", t["Papas"], "1,5 kg");
  igual("½ l de leche = 500 ml", t["Leche"], "500 ml");
  const R2: Receta[] = [{ id: "c", nombre: "Salsa", emoji: "🥣", porciones: 1, ingredientes: [ing(12, "cda", "Pimentón")], pasos: [] }];
  const l2 = generarLista({ "2026-12-09|cena": { recetaId: "c", porciones: 1 } }, R2, LUNES);
  igual("12 cdas. → «¾ taza» en la lista", textoCantidad(l2[0].cantidad, l2[0].unidad), "¾ taza");
  const R3: Receta[] = [{ id: "d", nombre: "Salsa", emoji: "🥣", porciones: 3, ingredientes: [ing(1, "taza", "Merkén"), ing(1, "cda", "Orégano")], pasos: [] }];
  const l3 = generarLista({ "2026-12-09|cena": { recetaId: "d", porciones: 1 } }, R3, LUNES);
  const t3 = Object.fromEntries(l3.map((x) => [x.nombre, textoCantidad(x.cantidad, x.unidad)]));
  igual("⅓ de 1 taza → «⅓ taza»", t3["Merkén"], "⅓ taza");
  igual("⅓ de 1 cda. → «1 cdta.»", t3["Orégano"], "1 cdta.");
  const R4: Receta[] = [{ id: "e", nombre: "Aliño", emoji: "🥣", porciones: 1, ingredientes: [ing(4, "cdta", "Ají de color"), ing(5, "cdta", "Pimienta")], pasos: [] }];
  const t4 = Object.fromEntries(generarLista({ "2026-12-10|cena": { recetaId: "e", porciones: 1 } }, R4, LUNES).map((x) => [x.nombre, textoCantidad(x.cantidad, x.unidad)]));
  igual("4 cdtas. → «1 ⅓ cdas.»", t4["Ají de color"], "1 ⅓ cdas.");
  igual("5 cdtas. → «1 ⅔ cdas.»", t4["Pimienta"], "1 ⅔ cdas.");
});

fin();
