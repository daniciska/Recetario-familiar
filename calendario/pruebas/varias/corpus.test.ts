// «📋 Varias recetas»: CORPUS de regresión del lector (lib/varias.ts). Cada arreglo de una heurística del lector
// suele romper otro formato; aquí están, juntos, los formatos reales que pega una familia (chats de WhatsApp con
// saludos, listas de Word y Google Docs con líneas en blanco, «Ingredientes:», viñetas, numeradas, planillas,
// sólo nombres, platos que se llaman como un ingrediente, «Tomate: 3», «al gusto», nombres vacíos o con emoji) con
// lo que tiene que salir: los nombres de las recetas y sus ingredientes (con la cantidad si estaba escrita).
// Todo el corpus tiene que pasar siempre: si un cambio rompe una entrada, el cambio está mal (o la entrada
// estaba mal pensada, y entonces se explica aquí por qué cambia).
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/varias/corpus.test.ts
import { leerVarias, type Lectura } from "@/lib/varias";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

const num = (n: number) => String(Math.round(n * 1000) / 1000);

/** «Cazuela: 1 Pollo, 4 Papas, Zapallo ¿«línea que no se entendió»». La unidad sólo si no es «unidad». */
function resumir(l: Lectura): string[] {
  return l.recetas.map((r) => {
    const ings = r.ingredientes.map((i) => `${i.cantidad != null ? `${num(i.cantidad)}${i.unidad === "unidad" ? "" : ` ${i.unidad}`} ` : ""}${i.nombre}`);
    return `${r.nombre}${ings.length ? `: ${ings.join(", ")}` : ""}${r.dudosas.map((d) => ` ¿«${d}»`).join("")}`;
  });
}

/** WhatsApp copiado: «[12/12/26, 10:15] Quien: texto». */
const w = (quien: string, ...lineas: string[]) => lineas.map((t, i) => `[12/12/26, 10:${String(15 + i).padStart(2, "0")}] ${quien}: ${t}`).join("\n");
/** WhatsApp exportado: «12/12/26 10:15 - Quien: texto». */
const we = (quien: string, ...lineas: string[]) => lineas.map((t, i) => `12/12/26 10:${String(15 + i).padStart(2, "0")} - ${quien}: ${t}`).join("\n");

interface Entrada {
  nombre: string;
  texto: string;
  recetas: string[];
  /** Si viene: lo que tiene que quedar en «no se usaron» (en orden). */
  sinUsar?: string[];
}

const CORPUS: Entrada[] = [
  // ---------- A. WhatsApp ----------
  {
    nombre: "A1 chat de la abuela con «Gracias abuelita ❤️» y «De nada mijita, un beso» (prueba f7 de familia)",
    texto: [
      "[11/12/26, 20:01] Abuela: Ok, aquí van las que me pediste",
      "[11/12/26, 20:01] Abuela: Carbonada",
      "[11/12/26, 20:02] Abuela: Pastel de papas",
      "[11/12/26, 20:03] Abuela: Calzones rotos",
      "[11/12/26, 20:04] Sofía: Gracias abuelita ❤️",
      "[11/12/26, 20:04] Tomás: Bacán",
      "[11/12/26, 20:05] Abuela: De nada mijita, un beso",
    ].join("\n"),
    recetas: ["Carbonada", "Pastel de papas", "Calzones rotos"],
    sinUsar: ["Ok, aquí van las que me pediste", "Gracias abuelita ❤️", "Bacán", "De nada mijita, un beso"],
  },
  {
    nombre: "A2 exportado con «Ya po» y «Te quiero mucho»",
    texto: [we("Mamá", "Charquicán: papas, zapallo, carne molida", "Lentejas"), we("Hija", "Ya po", "Te quiero mucho"), we("Mamá", "Pastel de choclo")].join("\n"),
    recetas: ["Charquicán: Papas, Zapallo, Carne molida", "Lentejas", "Pastel de choclo"],
    sinUsar: ["Ya po", "Te quiero mucho"],
  },
  {
    nombre: "A3 negrita con ingredientes y «Gracias ma» al final",
    texto: [w("Mamá", "*Cazuela*", "- 1 pollo", "- 4 papas", "- 1 trozo de zapallo"), w("Hija", "Gracias ma", "Gracias ma ❤️")].join("\n"),
    recetas: ["Cazuela: 1 Pollo, 4 Papas, 1 Zapallo"],
  },
  {
    nombre: "A4 «Que rico mami, gracias», «Ya, mañana lo hago», «Gracias, la voy a hacer el domingo» no se parten en recetas",
    texto: [
      w("Mamá", "Porotos granados", "Humitas"),
      w("Hija", "Que rico mami, gracias", "Ya, mañana lo hago", "Gracias, la voy a hacer el domingo"),
      w("Mamá", "Sopaipillas"),
    ].join("\n"),
    recetas: ["Porotos granados", "Humitas", "Sopaipillas"],
  },
  {
    nombre: "A5 «Un abrazo grande» no es un ingrediente",
    texto: [w("Mamá", "Pastel de choclo", "- 6 choclos", "- 1 pollo"), w("Mamá", "Un abrazo grande")].join("\n"),
    recetas: ["Pastel de choclo: 6 Choclos, 1 Pollo"],
    sinUsar: ["Un abrazo grande"],
  },
  {
    nombre: "A6 un mensaje con varias líneas (sólo la primera trae la fecha)",
    texto:
      "[12/12/26, 10:15] Mamá: Charquicán\n- 1 kg de papas\n- 500 g de zapallo\n- 1 cebolla\n[12/12/26, 10:16] Mamá: Porotos granados\n- porotos granados\n- choclo\n- albahaca\n[12/12/26, 10:20] Hija: Graciaaas",
    recetas: ["Charquicán: 1 kg Papas, 500 g Zapallo, 1 Cebolla", "Porotos granados: Porotos granados, Choclo, Albahaca"],
  },
  {
    nombre: "A7 hora con «a. m.»",
    texto: "[12/12/26, 10:15 a. m.] Mamá: Cazuela: pollo, papas\n[12/12/26, 10:16 a. m.] Mamá: Lentejas",
    recetas: ["Cazuela: Pollo, Papas", "Lentejas"],
  },
  {
    nombre: "A8 charla chilena entre los nombres (Wena, Bkn, Oki doki, Sii, Mmm qué rico, Grax, Cuídate mucho, Buena!)",
    texto: [
      w("Mamá", "Charquicán"),
      w("Hijo", "Wena", "Bkn"),
      w("Mamá", "Cazuela de vacuno: 1 kg de osobuco, 5 papas"),
      w("Hija", "Oki doki", "Sii", "Mmm qué rico", "Grax", "Cuídate mucho", "Buena!", "Siii gracias", "Ya mami gracias"),
      w("Mamá", "Pastel de choclo"),
    ].join("\n"),
    recetas: ["Charquicán", "Cazuela de vacuno: 1 kg Osobuco, 5 Papas", "Pastel de choclo"],
  },
  {
    nombre: "A9 año con 4 cifras y formato exportado",
    texto: "12/12/2026 10:15 - Mamá: Lentejas: lentejas, arroz, zanahoria\n12/12/2026 10:16 - Mamá: Tallarines con salsa",
    recetas: ["Lentejas: Lentejas, Arroz, Zanahoria", "Tallarines con salsa"],
  },
  {
    nombre: "A10 sólo emojis, multimedia y mensaje eliminado",
    texto: [w("Mamá", "Charquicán"), w("Papá", "👍👍", "❤️❤️", "<Multimedia omitido>", "Se eliminó este mensaje"), w("Mamá", "Cazuela")].join("\n"),
    recetas: ["Charquicán", "Cazuela"],
  },
  {
    nombre: "A11 «Mañana hago el charquicán» no es una receta",
    texto: [w("Mamá", "Charquicán", "Lentejas"), w("Hija", "Mañana hago el charquicán")].join("\n"),
    recetas: ["Charquicán", "Lentejas"],
  },
  {
    nombre: "A12 saludo y lista numerada en un mismo mensaje",
    texto: "[12/12/26, 10:15] Mamá: Hola hija, te mando las recetas 👇\n1. Cazuela\n2. Charquicán\n3. Pastel de choclo\n[12/12/26, 10:18] Hija: Gracias!!!",
    recetas: ["Cazuela", "Charquicán", "Pastel de choclo"],
  },
  {
    nombre: "A13 nombres con comas y un «gracias» al final",
    texto: [w("Mamá", "Cazuela, charquicán, lentejas"), w("Hija", "Ya, gracias mami")].join("\n"),
    recetas: ["Cazuela", "Charquicán", "Lentejas"],
  },
  {
    nombre: "A14 Pebre con «Tomate: 3» por WhatsApp",
    texto: w("Mamá", "*Pebre:*", "Tomate: 3", "Cebolla: 1", "Cilantro: a gusto"),
    recetas: ["Pebre: 3 Tomate, 1 Cebolla, Cilantro"],
  },
  {
    nombre: "A15 «Charquicán, gracias» deja sólo el plato",
    texto: w("Mamá", "Charquicán, gracias por avisar") + "\n" + w("Mamá", "Cazuela, gracias"),
    recetas: ["Charquicán", "Cazuela"],
  },

  // ---------- B. Word / Google Docs con líneas en blanco ----------
  {
    nombre: "B1 platos después de ingredientes con cantidad (blancos.mts)",
    texto: "Cazuela\n\n1 pollo\n4 papas\n\nLentejas\n\nTallarines",
    recetas: ["Cazuela: 1 Pollo, 4 Papas", "Lentejas", "Tallarines"],
  },
  {
    nombre: "B2 platos después de viñetas separadas por blancos (blancos2.mts)",
    texto: "Cazuela\n\n- pollo\n\n- papas\n\nTallarines\n\nLentejas",
    recetas: ["Cazuela: Pollo, Papas", "Tallarines", "Lentejas"],
  },
  {
    nombre: "B3 platos después de «Ingredientes:» con párrafos (blancos2.mts)",
    texto: "Cazuela\n\nIngredientes:\n\n1 pollo\n\n4 papas\n\nLentejas\n\nTallarines",
    recetas: ["Cazuela: 1 Pollo, 4 Papas", "Lentejas", "Tallarines"],
  },
  {
    nombre: "B4 «Pollo» y «Arroz» después de una ensalada con viñetas (blancos.mts)",
    texto: "Ensalada\n\n- lechuga\n- tomate\n\nPollo\n\nArroz",
    recetas: ["Ensalada: Lechuga, Tomate", "Pollo", "Arroz"],
  },
  {
    nombre: "B5 Arroz, Lentejas y Puré después de una receta",
    texto: "Cazuela\n\n- pollo\n- papas\n\nArroz\n\nLentejas\n\nPuré",
    recetas: ["Cazuela: Pollo, Papas", "Arroz", "Lentejas", "Puré"],
  },
  {
    nombre: "B6 un ingrediente por párrafo, el último sin cantidad y en minúscula",
    texto: "Cazuela\n\n1 kg de pollo\n\n4 papas\n\nzapallo",
    recetas: ["Cazuela: 1 kg Pollo, 4 Papas, Zapallo"],
  },
  {
    nombre: "B7 un ingrediente por párrafo con mayúscula (Word la pone sola) y «Sal a gusto»",
    texto: "Cazuela\n\n1 kg de pollo\n\n4 papas\n\nZapallo\n\nSal a gusto",
    recetas: ["Cazuela: 1 kg Pollo, 4 Papas, Zapallo, Sal"],
  },
  {
    nombre: "B8 Word con Ingredientes y Preparación, dos recetas",
    texto: "Cazuela\n\nIngredientes:\n\n1 pollo\n\n4 papas\n\nPreparación:\n\nCocer todo.\n\nCharquicán\n\nIngredientes:\n\n500 g carne\n\n1 kg papas",
    recetas: ["Cazuela: 1 Pollo, 4 Papas", "Charquicán: 500 g Carne, 1 kg Papas"],
  },
  {
    nombre: "B9 nombres después de párrafos con cantidad",
    texto: "Sopaipillas\n\n500 g de harina\n\n300 g de zapallo\n\nPanqueques\n\nQueque",
    recetas: ["Sopaipillas: 500 g Harina, 300 g Zapallo", "Panqueques", "Queque"],
  },
  {
    nombre: "B10 «Porotos» con sus viñetas debajo es otra receta",
    texto: "Pastel de choclo\n\n- 6 choclos\n- albahaca\n\nPorotos\n\n- porotos\n- zapallo",
    recetas: ["Pastel de choclo: 6 Choclos, Albahaca", "Porotos: Porotos, Zapallo"],
  },
  {
    nombre: "B11 menú con título y platos separados por blancos",
    texto: "Menú de la semana\n\nCazuela\n\nArroz con pollo\n\nLentejas\n\nPescado",
    recetas: ["Cazuela", "Arroz con pollo", "Lentejas", "Pescado"],
  },
  {
    nombre: "B12 «Pescado» y «Tortilla» después de una receta sin blancos dentro",
    texto: "Cazuela\n- pollo\n- papas\n\nPescado\n\nTortilla",
    recetas: ["Cazuela: Pollo, Papas", "Pescado", "Tortilla"],
  },
  {
    nombre: "B13 «Pan amasado» con su harina debajo",
    texto: "Sopaipillas\n\n500 g de harina\n\n300 g de zapallo\n\nPan amasado\n\n1 kg de harina",
    recetas: ["Sopaipillas: 500 g Harina, 300 g Zapallo", "Pan amasado: 1 kg Harina"],
  },
  {
    nombre: "B14 viñetas con un blanco entre cada una y un ingrediente con la misma viñeta al final",
    texto: "Cazuela\n\n- pollo\n\n- papas\n\n- zapallo",
    recetas: ["Cazuela: Pollo, Papas, Zapallo"],
  },
  {
    nombre: "B15 dos recetas de Docs con «Ingredientes:» y viñetas juntas",
    texto: "Cazuela\nIngredientes:\n- 1 pollo\n- 4 papas\n\nCharquicán\nIngredientes:\n- 1 kg de papas\n- 500 g de zapallo",
    recetas: ["Cazuela: 1 Pollo, 4 Papas", "Charquicán: 1 kg Papas, 500 g Zapallo"],
  },
  {
    nombre: "B16 «Arroz» con su viñeta después de una receta sigue siendo ingrediente",
    texto: "Cazuela\n- pollo\n- papas\n\n- arroz",
    recetas: ["Cazuela: Pollo, Papas, Arroz"],
  },
  {
    nombre: "B17 receta sin blancos dentro y después un ingrediente con cantidad",
    texto: "Cazuela\n1 pollo\n4 papas\n\n1 taza de arroz",
    recetas: ["Cazuela: 1 Pollo, 4 Papas, 1 taza Arroz"],
  },

  // ---------- C. «Ingredientes:» ----------
  {
    nombre: "C1 pastel de choclo con porciones, ingredientes y preparación",
    texto: "Pastel de choclo (para 6)\nIngredientes:\n- 6 choclos\n- 500 g carne molida\n- 2 cebollas\nPreparación:\nMuele los choclos.\nHaz el pino.",
    recetas: ["Pastel de choclo: 6 Choclos, 500 g Carne molida, 2 Cebollas"],
  },
  {
    nombre: "C2 «Huevos: 3» debajo de «Ingredientes:»",
    texto: "Queque\nIngredientes:\nHuevos: 3\nHarina: 2 tazas\nAzúcar: 1 taza",
    recetas: ["Queque: 3 Huevos, 2 taza Harina, 1 taza Azúcar"],
  },
  {
    nombre: "C3 partes de una receta (masa y pino)",
    texto: "Empanadas\nPara la masa:\n- 1 kg de harina\nPara el pino:\n- 1 kg de carne\n- 1 kg de cebolla",
    recetas: ["Empanadas: 1 kg Harina, 1 kg Carne, 1 kg Cebolla"],
  },
  {
    nombre: "C4 «Ingredientes» sin dos puntos, viñetas • y pasos numerados",
    texto: "Lasaña\n\nIngredientes\n• 1 paquete de láminas de lasaña\n• 500 g de carne molida\n• 1 salsa de tomate\n\nPreparación\n1. Cocer la carne.\n2. Armar capas.",
    recetas: ["Lasaña: 1 paquete Láminas de lasaña, 500 g Carne molida, 1 Salsa de tomate"],
  },
  {
    nombre: "C5 «Ingredientes:» con la lista en la misma línea",
    texto: "Charquicán:\nIngredientes: papas, zapallo, carne molida, cebolla",
    recetas: ["Charquicán: Papas, Zapallo, Carne molida, Cebolla"],
  },

  // ---------- D. Viñetas y numeradas ----------
  { nombre: "D1 ✅ como viñeta", texto: "✅ Cazuela\n✅ Lentejas\n✅ Charquicán", recetas: ["Cazuela", "Lentejas", "Charquicán"] },
  {
    nombre: "D2 emojis de comida en el nombre y en los ingredientes",
    texto: "🍲 Cazuela\n🍗 1 pollo\n🥔 4 papas\n\n🫘 Porotos\n🫘 500 g de porotos",
    recetas: ["Cazuela: 1 Pollo, 4 Papas", "Porotos: 500 g Porotos"],
  },
  { nombre: "D3 asteriscos", texto: "* Cazuela\n* Charquicán\n* Pastel de choclo", recetas: ["Cazuela", "Charquicán", "Pastel de choclo"] },
  {
    nombre: "D4 numeradas con ingredientes en la línea",
    texto: "1. Cazuela: pollo, papas, zapallo\n2. Charquicán: papas, zapallo, carne\n3. Lentejas",
    recetas: ["Cazuela: Pollo, Papas, Zapallo", "Charquicán: Papas, Zapallo, Carne", "Lentejas"],
  },
  { nombre: "D5 letras con paréntesis", texto: "a) Cazuela\nb) Lentejas", recetas: ["Cazuela", "Lentejas"] },
  {
    nombre: "D6 dos niveles de viñetas con «Lentejas» como plato",
    texto: "- Cazuela\n  • pollo\n  • papas\n- Lentejas\n  • lentejas\n  • arroz",
    recetas: ["Cazuela: Pollo, Papas", "Lentejas: Lentejas, Arroz"],
  },
  { nombre: "D7 números con emoji", texto: "1️⃣ Cazuela\n2️⃣ Charquicán\n3️⃣ Porotos granados", recetas: ["Cazuela", "Charquicán", "Porotos granados"] },
  {
    nombre: "D8 nombre sin viñeta e ingredientes con viñeta, y otro plato con nombre de ingrediente",
    texto: "Cazuela\n- pollo\n- papas\nArroz\n- arroz\n- zanahoria",
    recetas: ["Cazuela: Pollo, Papas", "Arroz: Arroz, Zanahoria"],
  },

  // ---------- E. Una línea: «Nombre: ing, ing», «Nombre - ing, ing» ----------
  { nombre: "E1 dos puntos", texto: "Cazuela: pollo, zapallo, papas, choclo, arroz", recetas: ["Cazuela: Pollo, Zapallo, Papas, Choclo, Arroz"] },
  {
    nombre: "E2 guion con cantidades",
    texto: "Porotos con riendas - 500 g porotos, ¼ zapallo, 200 g tallarines, 1 cebolla",
    recetas: ["Porotos con riendas: 500 g Porotos, 0.25 Zapallo, 200 g Tallarines, 1 Cebolla"],
  },
  { nombre: "E3 nombre con «:» adentro", texto: "Pollo al jugo: estilo mamá: pollo, cebolla", recetas: ["Pollo al jugo: estilo mamá: Pollo, Cebolla"] },
  { nombre: "E4 nombre con « - » adentro", texto: "Pebre - receta de la abuela - tomate, cebolla, cilantro", recetas: ["Pebre - receta de la abuela: Tomate, Cebolla, Cilantro"] },
  { nombre: "E5 una hora en el nombre", texto: "Cazuela a las 13:30: pollo, papas", recetas: ["Cazuela a las 13:30: Pollo, Papas"] },
  {
    nombre: "E6 «=» y «→»",
    texto: "Lentejas = lentejas, arroz, zanahoria\nPuré → papas, leche, mantequilla",
    recetas: ["Lentejas: Lentejas, Arroz, Zanahoria", "Puré: Papas, Leche, Mantequilla"],
  },
  { nombre: "E7 paréntesis", texto: "Cazuela (pollo, papas, zapallo)", recetas: ["Cazuela: Pollo, Papas, Zapallo"] },

  // ---------- F. Planillas ----------
  {
    nombre: "F1 planilla con títulos",
    texto: "Nombre\tIngredientes\tPorciones\nCazuela\tpollo, papas\t6\nLentejas\tlentejas, arroz\t4",
    recetas: ["Cazuela: Pollo, Papas", "Lentejas: Lentejas, Arroz"],
  },
  { nombre: "F2 celda con varias líneas entre comillas", texto: 'Cazuela\t"pollo\npapas"\t6\nCharquicán\tcarne, papas\t4', recetas: ["Cazuela: Pollo, Papas", "Charquicán: Carne, Papas"] },
  { nombre: "F3 platos con nombre de ingrediente y sin ingredientes", texto: "Charquicán\tpapas, zapallo\nArroz\t\nLentejas\t", recetas: ["Charquicán: Papas, Zapallo", "Arroz", "Lentejas"] },

  // ---------- G. Sólo nombres ----------
  { nombre: "G1 uno por línea", texto: "Charquicán\nCazuela\nPastel de choclo\nLentejas", recetas: ["Charquicán", "Cazuela", "Pastel de choclo", "Lentejas"] },
  { nombre: "G2 con comas", texto: "Charquicán, Cazuela, Pastel de choclo", recetas: ["Charquicán", "Cazuela", "Pastel de choclo"] },
  {
    nombre: "G3 platos que se llaman como un ingrediente",
    texto: "Lentejas\nArroz\nPorotos\nTallarines\nPollo\nEnsalada",
    recetas: ["Lentejas", "Arroz", "Porotos", "Tallarines", "Pollo", "Ensalada"],
  },
  { nombre: "G4 con comas y un saludo al final", texto: "Cazuela, Charquicán, gracias mami", recetas: ["Cazuela", "Charquicán"] },
  { nombre: "G5 «Arroz con leche y canela» y «Leche asada»", texto: "Arroz con leche y canela\nLeche asada", recetas: ["Arroz con leche y canela", "Leche asada"] },
  { nombre: "G6 «Tres leches» es un plato", texto: "Tres leches\nCharquicán", recetas: ["Tres leches", "Charquicán"] },
  { nombre: "G7 días de la semana", texto: "Lunes: cazuela\nMartes: charquicán\nMiércoles: lentejas", recetas: ["Cazuela", "Charquicán", "Lentejas"] },
  { nombre: "G8 platos que no deben perderse", texto: "Charquicán\nPan amasado\nRica torta de mil hojas\nSuper ocho\nQueque", recetas: ["Charquicán", "Pan amasado", "Rica torta de mil hojas", "Super ocho", "Queque"] },

  // ---------- H. «Tomate: 3» y «al gusto» ----------
  { nombre: "H1 «Tomate: 3» bajo un título", texto: "Pebre:\nTomate: 3\nCebolla: 1\nCilantro: a gusto", recetas: ["Pebre: 3 Tomate, 1 Cebolla, Cilantro"] },
  {
    nombre: "H2 al gusto y c/n",
    texto: "Ensalada chilena\n3 tomates\n1 cebolla\nsal al gusto\naceite c/n",
    recetas: ["Ensalada chilena: 3 Tomates, 1 Cebolla, Sal, Aceite"],
  },
  { nombre: "H3 «sal y pimienta a gusto» son dos", texto: "Tortilla de papas\n4 papas\n3 huevos\nsal y pimienta a gusto", recetas: ["Tortilla de papas: 4 Papas, 3 Huevos, Sal, Pimienta"] },
  { nombre: "H4 al gusto en una lista con comas", texto: "Charquicán: papas, zapallo, sal a gusto, aceite al gusto", recetas: ["Charquicán: Papas, Zapallo, Sal, Aceite"] },

  // ---------- I. Nombres vacíos o sólo emoji ----------
  { nombre: "I1 una línea con sólo un emoji no es receta", texto: "🍲\nCazuela", recetas: ["Cazuela"] },
  { nombre: "I2 sin nombre delante de los dos puntos", texto: "❤️🍲: pollo, papas\nLentejas", recetas: ["Lentejas"] },
  { nombre: "I3 sólo dos puntos y la lista", texto: ": pollo, papas", recetas: [] },
  { nombre: "I4 sólo signos y emojis", texto: "---\n***\n🍲🍲", recetas: [] },

  // ---------- J. Charla fuera de WhatsApp ----------
  {
    nombre: "J1 saludo y despedida",
    texto: "Hola hija, aquí van las recetas:\nCazuela: pollo, papas\nCharquicán\n\nBesos, la mamá",
    recetas: ["Cazuela: Pollo, Papas", "Charquicán"],
    sinUsar: ["Hola hija, aquí van las recetas:", "Besos, la mamá"],
  },
  { nombre: "J2 «Gracias abuelita ❤️» suelto entre platos", texto: "Charquicán\nGracias abuelita ❤️\nCazuela", recetas: ["Charquicán", "Cazuela"] },
  { nombre: "J3 «Ya po» y «Te quiero mucho» sueltos", texto: "Charquicán\nYa po\nTe quiero mucho\nCazuela", recetas: ["Charquicán", "Cazuela"] },
  { nombre: "J4 «Un abrazo grande» al final de los ingredientes", texto: "Pastel de choclo\n- 6 choclos\n- 1 pollo\nUn abrazo grande", recetas: ["Pastel de choclo: 6 Choclos, 1 Pollo"] },
  { nombre: "J5 «Bueno, aquí va otra»", texto: "Cazuela: pollo, papas\nBueno, aquí va otra\nLentejas: lentejas, arroz", recetas: ["Cazuela: Pollo, Papas", "Lentejas: Lentejas, Arroz"] },

  // ---------- K. Otros ----------
  { nombre: "K1 porciones en el nombre", texto: "Cazuela (para 6)\n- 1 pollo\n- 4 papas", recetas: ["Cazuela: 1 Pollo, 4 Papas"] },
  { nombre: "K2 rangos y medidas vagas", texto: "Charquicán\n- 2-3 zanahorias\n- un puñado de cilantro", recetas: ["Charquicán: 3 Zanahorias, 0.5 taza Cilantro"] },
  {
    nombre: "K3 oración entre ingredientes",
    texto: "Cazuela\n- 1 pollo\n- lo que haya en el refri de verduras, ojalá zapallo y choclo si hay en la feria",
    recetas: ["Cazuela: 1 Pollo ¿«lo que haya en el refri de verduras, ojalá zapallo y choclo si hay en la feria»"],
  },
  { nombre: "K4 repetidos se juntan", texto: "Cazuela\nCharquicán\ncazuela", recetas: ["Cazuela", "Charquicán"] },
  { nombre: "K5 «4 papas» nunca es el nombre de una receta", texto: "Cazuela: pollo, zapallo\n4 papas", recetas: ["Cazuela: Pollo, Zapallo, 4 Papas"] },
  {
    nombre: "K6 dos títulos con dos puntos seguidos",
    texto: "Cazuela:\n- pollo\n- papas\nCharquicán:\n- papas\n- zapallo",
    recetas: ["Cazuela: Pollo, Papas", "Charquicán: Papas, Zapallo"],
  },
];

seccion(`Corpus del lector de «Varias recetas» (${CORPUS.length} entradas)`);
ok(`el corpus tiene al menos 60 entradas (${CORPUS.length})`, CORPUS.length >= 60);
for (const e of CORPUS) {
  await caso(e.nombre, () => {
    const l = leerVarias(e.texto);
    igual(e.nombre, resumir(l), e.recetas);
    if (e.sinUsar) igual(`${e.nombre} (no se usaron)`, l.sinUsar, e.sinUsar);
  });
}

seccion("Nunca inventa: cada ingrediente sale de lo escrito");
await caso("ingredientes escritos", () => {
  let malos = 0;
  for (const e of CORPUS) {
    const plano = e.texto.toLocaleLowerCase("es");
    for (const r of leerVarias(e.texto).recetas)
      for (const i of r.ingredientes) {
        const palabra = i.nombre.toLocaleLowerCase("es").split(" ")[0];
        if (!plano.includes(palabra)) {
          malos++;
          ok(`«${i.nombre}» estaba escrito (${e.nombre})`, false);
        }
      }
  }
  ok("todos los ingredientes salen de lo escrito", malos === 0);
});

seccion("La charla nunca es receta ni ingrediente");
await caso("ninguna receta se llama como una frase de charla", () => {
  const charla = /^(gracias|ya\b|te quiero|un beso|un abrazo|abrazo|wena|bkn|oki|sii|mmm|cu[ií]date|de nada|que rico|qu[eé] rico)/i;
  for (const e of CORPUS)
    for (const r of leerVarias(e.texto).recetas) {
      if (charla.test(r.nombre)) ok(`«${r.nombre}» no es charla (${e.nombre})`, false);
      for (const i of r.ingredientes) if (charla.test(i.nombre)) ok(`«${i.nombre}» no es charla (${e.nombre})`, false);
    }
  ok("revisado", true);
});

fin();
