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

  // ---------- L. Tercera verificación (ronda 3b) ----------
  // El nombre arriba y 5 o más ingredientes con comas debajo (antes: una receta por ingrediente).
  { nombre: "L01 nombre y 5 ingredientes con comas debajo", texto: "Cazuela\npollo, papas, zapallo, choclo, arroz", recetas: ["Cazuela: Pollo, Papas, Zapallo, Choclo, Arroz"] },
  {
    nombre: "L02 nombre y 6 ingredientes con comas (uno de tres palabras)",
    texto: "Humitas\nchoclo, cebolla, albahaca, manteca, sal, ají de color",
    recetas: ["Humitas: Choclo, Cebolla, Albahaca, Manteca, Sal, Ají de color"],
  },
  { nombre: "L03 Charquicán y su lista con comas", texto: "Charquicán\npapas, zapallo, carne molida, choclo, arvejas", recetas: ["Charquicán: Papas, Zapallo, Carne molida, Choclo, Arvejas"] },
  {
    nombre: "L04 WhatsApp: el nombre en un mensaje y los ingredientes en el siguiente",
    texto: `${w("Mamá", "Humitas")}\n${w("Mamá", "choclo, cebolla, albahaca, manteca, sal, ají de color")}`,
    recetas: ["Humitas: Choclo, Cebolla, Albahaca, Manteca, Sal, Ají de color"],
  },
  { nombre: "L05 exportado: el nombre y los ingredientes en dos mensajes", texto: we("Abuela", "Sopaipillas", "zapallo cocido, harina, manteca, sal"), recetas: ["Sopaipillas: Zapallo cocido, Harina, Manteca, Sal"] },
  {
    nombre: "L06 un nombre y debajo una lista de platos con comas siguen siendo nombres",
    texto: "Cazuela\nCharquicán, Lentejas, Pastel de choclo, Humitas, Porotos granados",
    recetas: ["Cazuela", "Charquicán", "Lentejas", "Pastel de choclo", "Humitas", "Porotos granados"],
  },
  // WhatsApp copiado de Android o WhatsApp Web: «[hora, fecha] Nombre: …».
  {
    nombre: "L07 WhatsApp copiado «[20:15, 12/12/2026] Mamá: …»",
    texto: "[20:15, 12/12/2026] Mamá: Cazuela de vacuno\n[20:16, 12/12/2026] Mamá: Charquicán\n[20:17, 12/12/2026] Sofía: Gracias mami ❤️",
    recetas: ["Cazuela de vacuno", "Charquicán"],
    sinUsar: ["Gracias mami ❤️"],
  },
  {
    nombre: "L08 WhatsApp copiado con «p. m.»",
    texto: "[8:15 p. m., 12/12/2026] Mamá: Pastel de choclo\n[8:16 p. m., 12/12/2026] Mamá: Humitas\n[8:17 p. m., 12/12/2026] Hija: Gracias mamá",
    recetas: ["Pastel de choclo", "Humitas"],
    sinUsar: ["Gracias mamá"],
  },
  {
    nombre: "L09 WhatsApp copiado con nombre e ingredientes en un mensaje",
    texto: "[10:15, 12/12/2026] Mamá: Porotos con riendas: porotos, zapallo, tallarines, cebolla, ají de color",
    recetas: ["Porotos con riendas: Porotos, Zapallo, Tallarines, Cebolla, Ají de color"],
  },
  // El nombre, una línea en blanco y los ingredientes sin cantidad (Word, Docs, Notas).
  { nombre: "L10 nombre, blanco e ingredientes sin cantidad", texto: "Cazuela\n\npollo\npapas\nzapallo\nchoclo", recetas: ["Cazuela: Pollo, Papas, Zapallo, Choclo"] },
  { nombre: "L11 Lentejas, blanco y «lentejas» entre sus ingredientes", texto: "Lentejas\n\nlentejas\narroz\nzanahoria", recetas: ["Lentejas: Lentejas, Arroz, Zanahoria"] },
  { nombre: "L12 nombre, blanco y algunos con cantidad", texto: "Cazuela\n\n1 pollo\n4 papas\nzapallo\nsal", recetas: ["Cazuela: 1 Pollo, 4 Papas, Zapallo, Sal"], sinUsar: [] },
  { nombre: "L13 nombre, blanco, «4 huevos» y «sal»", texto: "Huevos revueltos\n\n4 huevos\nsal", recetas: ["Huevos revueltos: 4 Huevos, Sal"], sinUsar: [] },
  { nombre: "L14 un párrafo por ingrediente en minúscula", texto: "Charquicán\n\npapas\n\nzapallo\n\ncarne molida", recetas: ["Charquicán: Papas, Zapallo, Carne molida"] },
  { nombre: "L15 un párrafo por ingrediente con mayúscula", texto: "Cazuela\n\nPollo\n\nPapas\n\nZapallo", recetas: ["Cazuela: Pollo, Papas, Zapallo"] },
  {
    nombre: "L16 un párrafo por ingrediente en dos recetas (Docs)",
    texto: "Charquicán\n\npapas\n\nzapallo\n\ncarne molida\n\nPastel de papas\n\npapas\n\ncarne molida\n\ncebolla",
    recetas: ["Charquicán: Papas, Zapallo, Carne molida", "Pastel de papas: Papas, Carne molida, Cebolla"],
  },
  { nombre: "L17 platos uno por párrafo siguen siendo recetas", texto: "Charquicán\n\nLentejas\n\nPorotos", recetas: ["Charquicán", "Lentejas", "Porotos"] },
  { nombre: "L18 un nombre solo y debajo, tras un blanco, otro con sus ingredientes", texto: "Charquicán\n\nPollo\n1 pollo\n2 cebollas", recetas: ["Charquicán", "Pollo: 1 Pollo, 2 Cebollas"] },
  {
    nombre: "L19 después de ingredientes en bloque, los párrafos sueltos son recetas",
    texto: "Huevos revueltos\n\n4 huevos\nsal\n\nTostadas\n\nPalta",
    recetas: ["Huevos revueltos: 4 Huevos, Sal", "Tostadas", "Palta"],
  },
  { nombre: "L20 nombre, blanco y una lista de platos", texto: "Cazuela\n\nCharquicán\nLentejas\nPorotos", recetas: ["Cazuela", "Charquicán", "Lentejas", "Porotos"] },
  // «Ingrediente: cantidad» debajo de un nombre sin «:».
  { nombre: "L21 «Tomate: 3» bajo un nombre sin dos puntos", texto: "Pebre\nTomate: 3\nCebolla: 1\nAjo: 2 dientes", recetas: ["Pebre: 3 Tomate, 1 Cebolla, 2 diente Ajo"] },
  { nombre: "L22 «Harina: 2 tazas» bajo «Queque»", texto: "Queque\nHarina: 2 tazas\nAzúcar: 1 taza\nHuevos: 3", recetas: ["Queque: 2 taza Harina, 1 taza Azúcar, 3 Huevos"] },
  { nombre: "L23 «Tomate: 3» sin nombre arriba no son recetas", texto: "Tomate: 3\nCebolla: 1\nPalta: 2", recetas: [], sinUsar: ["Tomate: 3", "Cebolla: 1", "Palta: 2"] },
  { nombre: "L24 «Lentejas: 500 g de lentejas» sí es una receta", texto: "Lentejas: 500 g de lentejas", recetas: ["Lentejas: 500 g Lentejas"] },
  // Platos después de otro plato o entre recetas sin línea en blanco.
  { nombre: "L25 cinco platos uno por línea", texto: "Cazuela\nCharquicán\nLentejas\nPorotos\nArroz", recetas: ["Cazuela", "Charquicán", "Lentejas", "Porotos", "Arroz"] },
  { nombre: "L26 platos con viñeta", texto: "- Cazuela\n- Lentejas\n- Porotos", recetas: ["Cazuela", "Lentejas", "Porotos"] },
  { nombre: "L27 un plato y dos que se llaman como ingrediente", texto: "Pastel de choclo\nPorotos\nTallarines", recetas: ["Pastel de choclo", "Porotos", "Tallarines"] },
  {
    nombre: "L28 dos recetas con sus ingredientes sin blanco entre ellas",
    texto: "Pollo arvejado\npollo\narvejas\nEnsalada chilena\ntomate\ncebolla",
    recetas: ["Pollo arvejado: Pollo, Arvejas", "Ensalada chilena: Tomate, Cebolla"],
  },
  {
    nombre: "L29 un plato después de ingredientes con y sin cantidad",
    texto: "Cazuela\n1 pollo\nzapallo\nchoclo\nPorotos granados\n1 kg porotos",
    recetas: ["Cazuela: 1 Pollo, Zapallo, Choclo", "Porotos granados: 1 kg Porotos"],
  },
  {
    nombre: "L30 dos recetas con sus listas con comas",
    texto: "Cazuela\npollo, papas, zapallo\nCharquicán\npapas, zapallo, carne",
    recetas: ["Cazuela: Pollo, Papas, Zapallo", "Charquicán: Papas, Zapallo, Carne"],
  },
  {
    nombre: "L31 nombres sueltos entre recetas de una línea",
    texto: "Cazuela: pollo, papas\nCharquicán\nLentejas\nPastel de choclo: choclo, carne, cebolla",
    recetas: ["Cazuela: Pollo, Papas", "Charquicán", "Lentejas", "Pastel de choclo: Choclo, Carne, Cebolla"],
  },
  { nombre: "L32 viñetas en dos niveles y un plato al final", texto: "• Cazuela\n  - pollo\n• Lentejas\n  - arroz\n• Porotos", recetas: ["Cazuela: Pollo", "Lentejas: Arroz", "Porotos"] },
  {
    nombre: "L33 el ingrediente sin cantidad del segundo plato no es receta",
    texto: "Cazuela de pollo\n1 pollo\n4 papas\nCharquicán\n6 papas\nzapallo",
    recetas: ["Cazuela de pollo: 1 Pollo, 4 Papas", "Charquicán: 6 Papas, Zapallo"],
  },
  {
    nombre: "L34 WhatsApp exportado: un mensaje de varias líneas abre otra receta",
    texto: "12/12/26 10:15 - Mamá: Cazuela de pollo\n1 pollo trozado\n4 papas\n12/12/26 10:17 - Hija: Gracias ma!\n12/12/26 10:18 - Mamá: Pantrucas\nharina\nagua\nsal",
    recetas: ["Cazuela de pollo: 1 Pollo trozado, 4 Papas", "Pantrucas: Harina, Agua, Sal"],
  },
  {
    nombre: "L35 platos que se llaman como ingrediente después de ingredientes con cantidad",
    texto: "Arroz con leche\n1 taza de arroz\n1 litro de leche\nArroz\nPorotos",
    recetas: ["Arroz con leche: 1 taza Arroz, 1 l Leche", "Arroz", "Porotos"],
  },
  { nombre: "L36 ingredientes con mayúscula siguen siendo ingredientes", texto: "Cazuela\nPollo\nPapas\nZapallo", recetas: ["Cazuela: Pollo, Papas, Zapallo"] },
  { nombre: "L37 «pollo» y «arroz» en minúscula son ingredientes", texto: "Cazuela\npollo\npapas\nzapallo\narroz", recetas: ["Cazuela: Pollo, Papas, Zapallo, Arroz"] },
  { nombre: "L38 «Crema de leche» es un ingrediente", texto: "Cazuela\nPollo\nPapas\nCrema de leche", recetas: ["Cazuela: Pollo, Papas, Crema de leche"] },
  // Viñetas emoji con selector de variante.
  { nombre: "L39 viñetas «▪️»", texto: "Carbonada\n▪️ 500 g de carne\n▪️ 4 papas\n▪️ 1 zanahoria", recetas: ["Carbonada: 500 g Carne, 4 Papas, 1 Zanahoria"] },
  { nombre: "L40 viñetas «✔️»", texto: "Cazuela\n✔️ 2 papas\n✔️ 1 pollo", recetas: ["Cazuela: 2 Papas, 1 Pollo"] },
  // Líneas de sistema de WhatsApp y saludos.
  {
    nombre: "L41 líneas de sistema del exportado del iPhone",
    texto: [
      "[12/12/26, 10:15:03] Mamá: ‎audio omitido",
      "[12/12/26, 10:16:03] Mamá: Humitas",
      "[12/12/26, 10:17:03] Mamá: ‎sticker omitido",
      "[12/12/26, 10:18:03] Mamá: ‎<adjunto: 00000012-AUDIO-2026-12-12-10-15-03.opus>",
      "[12/12/26, 10:19:03] Mamá: Cazuela <Se editó este mensaje.>",
      "[12/12/26, 10:20:03] Mamá: ‎video omitido",
      "[12/12/26, 10:21:03] Mamá: ‎GIF omitido",
      "[12/12/26, 10:22:03] Mamá: ‎documento omitido",
      "[12/12/26, 10:23:03] Mamá: ‎Llamada de voz perdida",
      "[12/12/26, 10:24:03] Mamá: <Se editó este mensaje.>",
      "[12/12/26, 10:25:03] Mamá: Llamada perdida",
    ].join("\n"),
    recetas: ["Humitas", "Cazuela"],
    sinUsar: [],
  },
  {
    nombre: "L42 saludos y despedidas después de una receta",
    texto: [
      "Cazuela",
      "- 1 pollo",
      "- 4 papas",
      "Saludos a la Rosita",
      "Cariños a los niños",
      "Bendiciones",
      "Feliz domingo",
      "Que estén bien",
      "Cualquier cosa me llamas",
      "Esa la hacía tu abuela",
      "La mejor del mundo",
      "Ahí me cuentas",
      "Dios te bendiga",
      "Avísame si te sale",
      "Te la mando después",
    ].join("\n"),
    recetas: ["Cazuela: 1 Pollo, 4 Papas"],
    sinUsar: [
      "Saludos a la Rosita",
      "Cariños a los niños",
      "Bendiciones",
      "Feliz domingo",
      "Que estén bien",
      "Cualquier cosa me llamas",
      "Esa la hacía tu abuela",
      "La mejor del mundo",
      "Ahí me cuentas",
      "Dios te bendiga",
      "Avísame si te sale",
      "Te la mando después",
    ],
  },
  // «kilo y medio», «taza y media» sin número delante.
  { nombre: "L43 «kilo y medio de papas»", texto: "Puré\nkilo y medio de papas\nsal", recetas: ["Puré: 1.5 kg Papas, Sal"] },
  {
    nombre: "L44 «kilo y medio» con otras medidas en palabras",
    texto: "Puré\nkilo y medio de papas\nmedia taza de leche\nun trozo de mantequilla\nsal",
    recetas: ["Puré: 1.5 kg Papas, 0.5 taza Leche, 1 Mantequilla, Sal"],
  },
  { nombre: "L45 «taza y media» y «litro de leche»", texto: "Arroz con leche\ntaza y media de arroz\nlitro de leche", recetas: ["Arroz con leche: 1.5 taza Arroz, 1 l Leche"] },
  // Encabezados de sección con «:».
  {
    nombre: "L46 «Almuerzos:» y «Postres:» son encabezados",
    texto: "Almuerzos:\n* Charquicán\n* Lentejas\n* Arroz con pollo\nPostres:\n* Leche asada\n* Arroz con leche",
    recetas: ["Charquicán", "Lentejas", "Arroz con pollo", "Leche asada", "Arroz con leche"],
    sinUsar: ["Almuerzos:", "Postres:"],
  },
  { nombre: "L47 «Para la once:»", texto: "Para la once:\n- Sopaipillas\n- Calzones rotos", recetas: ["Sopaipillas", "Calzones rotos"], sinUsar: ["Para la once:"] },
  { nombre: "L48 «Comidas de la semana:»", texto: "Comidas de la semana:\nCazuela\nLentejas", recetas: ["Cazuela", "Lentejas"] },
  { nombre: "L49 «Para el almuerzo del domingo:»", texto: "Para el almuerzo del domingo:\nCazuela\nEnsalada\nY de postre leche asada", recetas: ["Cazuela", "Ensalada", "Leche asada"] },
  // Planillas.
  {
    nombre: "L50 planilla con una columna por ingrediente",
    texto: "Receta\tIngrediente 1\tIngrediente 2\tIngrediente 3\nCazuela\tpollo\tpapas\tzapallo\nCharquicán\tpapas\tzapallo\tcarne molida",
    recetas: ["Cazuela: Pollo, Papas, Zapallo", "Charquicán: Papas, Zapallo, Carne molida"],
  },
  { nombre: "L51 planilla del menú con el día delante", texto: "Lunes\tCazuela\nMartes\tLentejas\nMiércoles\tPorotos", recetas: ["Cazuela", "Lentejas", "Porotos"] },
  { nombre: "L52 CSV con punto y coma (Excel en español)", texto: "Cazuela;pollo, papas, zapallo;6\nLentejas;lentejas, arroz;4", recetas: ["Cazuela: Pollo, Papas, Zapallo", "Lentejas: Lentejas, Arroz"] },
  // Negrita con emoji, título largo, besitos.
  { nombre: "L53 «*Pastel de choclo* 🌽»", texto: "*Pastel de choclo* 🌽\n- 6 choclos\n- 500 g carne", recetas: ["Pastel de choclo: 6 Choclos, 500 g Carne"] },
  {
    nombre: "L54 un título de más de 9 palabras con ingredientes debajo",
    texto: "La cazuela de la abuela Rosa con zapallo y choclo de la feria de los domingos en Quillota\npollo\npapas",
    recetas: [`${"La cazuela de la abuela Rosa con zapallo y choclo de la feria de los domingos en Quillota".slice(0, 79).trimEnd()}…: Pollo, Papas`],
  },
  {
    nombre: "L55 «Besitos de coco» no es charla",
    texto: "Besitos de coco\n- 200 g coco rallado\n- 1 tarro de leche condensada",
    recetas: ["Besitos de coco: 200 g Coco rallado, 1 lata Leche condensada"],
  },
  {
    nombre: "L56 «Besitos de coco» después de un queque",
    texto: "Queque\n3 huevos\n1 taza de harina\n\nBesitos de coco\n200 g de coco rallado\n1 tarro de leche condensada",
    recetas: ["Queque: 3 Huevos, 1 taza Harina", "Besitos de coco: 200 g Coco rallado, 1 lata Leche condensada"],
  },
  { nombre: "L57 «Besitos de coco» en una lista de nombres", texto: "Calzones rotos\nBesitos de coco\nAlfajores", recetas: ["Calzones rotos", "Besitos de coco", "Alfajores"] },
  {
    nombre: "L58 «Besitos de coco» por WhatsApp",
    texto: "[11/12/26, 20:01] Abuela: Besitos de coco\n[11/12/26, 20:02] Abuela: 200 g de coco rallado",
    recetas: ["Besitos de coco: 200 g Coco rallado"],
  },
  { nombre: "L59 «Besos de negra: …»", texto: "Besos de negra: 3 claras, 1 taza de azúcar", recetas: ["Besos de negra: 3 Claras, 1 taza Azúcar"] },
  { nombre: "L60 «Ya, aquí va la cazuela:» con ingredientes debajo", texto: "Ya, aquí va la cazuela:\n1 pollo\n4 papas", recetas: ["Cazuela: 1 Pollo, 4 Papas"] },
  { nombre: "L61 «Besos» solo sigue siendo charla", texto: "Cazuela\nBesos\nCharquicán", recetas: ["Cazuela", "Charquicán"] },
  // Otros de la tercera verificación.
  {
    nombre: "L62 chat copiado a mano con quien lo dice («Mamá: Cazuela»)",
    texto: "Mamá: Cazuela\nMamá: Charquicán\nYo: Gracias!\nMamá: Pastel de papas",
    recetas: ["Cazuela", "Charquicán", "Pastel de papas"],
    sinUsar: ["Gracias!"],
  },
  {
    nombre: "L63 «Receta 1» y «Receta 2» son dos recetas",
    texto: "Receta 1\npollo, papas, zapallo\nReceta 2\nlentejas, arroz",
    recetas: ["Receta 1: Pollo, Papas, Zapallo", "Receta 2: Lentejas, Arroz"],
  },
  { nombre: "L64 «Siete colores» es un plato, no 7 colores", texto: "Wantán frito\nWaffles\nOkonomiyaki\nSiete colores", recetas: ["Wantán frito", "Waffles", "Okonomiyaki", "Siete colores"] },
  {
    nombre: "L65 «Esa es la cazuela» es charla",
    texto: we("Mamá", "<Multimedia omitido>", "Esa es la cazuela", "Lentejas", "Arroz con leche"),
    recetas: ["Lentejas", "Arroz con leche"],
    sinUsar: ["Esa es la cazuela"],
  },
  { nombre: "L66 «dos papas por persona»", texto: "Cazuela de vacuno\n1 kg de osobuco\ndos papas por persona", recetas: ["Cazuela de vacuno: 1 kg Osobuco, 2 Papas"] },
  {
    nombre: "L67 «Ya, y el queque» con ingredientes debajo",
    texto: [w("Abuela", "Cazuela", "1 pollo", "4 papas"), w("Sofía", "Gracias abuelita"), w("Abuela", "Ya, y el queque", "3 huevos", "2 tazas de harina")].join("\n"),
    recetas: ["Cazuela: 1 Pollo, 4 Papas", "Queque: 3 Huevos, 2 taza Harina"],
  },
  { nombre: "L68 una palabra de ingrediente como nombre no recibe ingredientes", texto: "Cazuela\n1 pollo\n\nPapas\n\nZapallo", recetas: ["Cazuela: 1 Pollo", "Papas", "Zapallo"] },
  { nombre: "L69 «Esta es la cazuela de la abuela:» con ingredientes", texto: "Esta es la cazuela de la abuela:\n- 1 pollo\n- 4 papas", recetas: ["Cazuela de la abuela: 1 Pollo, 4 Papas"] },
  {
    nombre: "L70 «Ya, y el queque: 3 huevos, …» en la misma línea",
    texto: [w("Abuela", "Cazuela", "1 pollo"), w("Abuela", "Ya, y el queque: 3 huevos, 2 tazas de harina")].join("\n"),
    recetas: ["Cazuela: 1 Pollo", "Queque: 3 Huevos, 2 taza Harina"],
  },
  { nombre: "L71 «Ya mijita, la cazuela:» no deja la muletilla ni el artículo", texto: "Ya mijita, la cazuela:\n1 pollo\n4 papas", recetas: ["Cazuela: 1 Pollo, 4 Papas"] },
  { nombre: "L72 «Mijita, la cazuela:» no es una receta «Mijita»", texto: "Mijita, la cazuela:\n1 pollo", recetas: ["Cazuela: 1 Pollo"] },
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
