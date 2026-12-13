// 📖 Palabras de la familia: la lista para partir («¿Las dicen en su casa?»). Expresiones chilenas de cocina con el
// significado más usual y, si son una medida casera, cuánto es lo usual (lo mismo que la tabla general de
// servidor/receta-ia/equivalencias.ts). Sale de VOCABULARIO_COCINA y de <glosario_chileno> de
// servidor/receta-ia/instruccion.ts. No se marca ninguna: la familia agrega con un toque las que dice en su casa y
// puede cambiar el significado o la medida (en su casa «un chorrito» puede ser 2 cucharadas).
//
// No son datos de la familia hasta que se agregan: una palabra agregada desde aquí es una copia con un id nuevo.

import type { Unidad } from "./datos/tipos";

export interface PalabraSemilla {
  palabra: string;
  significado: string;
  /** Si es una medida casera: cuánto es lo usual (la familia la ajusta a su casa). */
  cantidad?: number;
  unidad?: Unidad;
  /** Ambigua («color» también es «que tome color»): parte sin subrayar al leer. */
  subrayar?: false;
  /** De qué se trata, para agruparlas en la pantalla. */
  grupo: GrupoSemilla;
}

export type GrupoSemilla = "medidas" | "ingredientes" | "cortes" | "cocina";

export const GRUPOS_SEMILLA: { id: GrupoSemilla; nombre: string; emoji: string }[] = [
  { id: "medidas", nombre: "Medidas de la casa", emoji: "🥄" },
  { id: "ingredientes", nombre: "Ingredientes", emoji: "🌽" },
  { id: "cortes", nombre: "Carnes y pescados", emoji: "🥩" },
  { id: "cocina", nombre: "En la cocina", emoji: "🍳" },
];

const m = (palabra: string, significado: string, cantidad: number, unidad: Unidad): PalabraSemilla => ({ palabra, significado, cantidad, unidad, grupo: "medidas" });
const p = (grupo: GrupoSemilla, palabra: string, significado: string, extra: Partial<PalabraSemilla> = {}): PalabraSemilla => ({ palabra, significado, grupo, ...extra });

export const SEMILLA_PALABRAS: readonly PalabraSemilla[] = Object.freeze(
  [
    // Medidas caseras: lo usual (la tabla general). Cada casa tiene las suyas.
    m("un chorrito", "Un poco de líquido que se echa de una vez, sin medir.", 1, "cda"),
    m("un chorro", "Más que un chorrito: un buen poco de líquido.", 0.25, "taza"),
    m("un puñado", "Lo que cabe en una mano.", 0.5, "taza"),
    m("un puñadito", "Lo que cabe en la mano medio cerrada: menos que un puñado.", 0.25, "taza"),
    m("un vaso", "Un vaso de bebida (de 200 a 250 ml).", 1, "taza"),
    m("un pocillo", "Una taza chica, de té o de café.", 0.5, "taza"),
    m("una tacita", "Una taza chica, como un pocillo.", 0.5, "taza"),
    m("un cucharón", "Lo que cabe en el cucharón de servir la sopa.", 0.5, "taza"),
    m("una nuez de mantequilla", "Un trocito de mantequilla, del porte de una nuez.", 1, "cda"),
    m("una cuchara sopera", "La cuchara grande, la de la sopa (una cucharada).", 1, "cda"),
    m("una cucharita", "La cuchara chica, la del té (una cucharadita).", 1, "cdta"),
    m("una cuchara de postre", "La cuchara mediana, entre la de té y la sopera.", 2, "cdta"),
    m("la medida del tarro", "El tarro de la leche condensada, lleno (de leche o de agua).", 300, "ml"),
    m("una caja de leche", "Una caja de leche de un litro.", 1, "l"),
    // Cantidades sin medir (sin medida: se dicen así).
    p("medidas", "un poquito", "Un poco, sin medir."),
    p("medidas", "una pizca", "Lo que se toma con la punta de dos dedos."),
    p("medidas", "al ojo", "Sin medir, calculando a la vista."),
    p("medidas", "lo que pida", "Lo que haga falta hasta que quede bien (la masa, el caldo)."),
    p("medidas", "harto", "Bastante, mucho."),
    p("medidas", "colmada", "Bien llena, con copete (una cucharada colmada)."),
    p("medidas", "un tarro", "Una lata (de leche condensada, de jurel, de duraznos…)."),
    // Ingredientes con nombre chileno.
    p("ingredientes", "zapallo", "Calabaza."),
    p("ingredientes", "zapallo italiano", "Calabacín."),
    p("ingredientes", "choclo", "Maíz tierno."),
    p("ingredientes", "choclo humero", "El choclo de grano grande y harinoso, el de las humitas."),
    p("ingredientes", "porotos", "Frijoles, alubias."),
    p("ingredientes", "porotos verdes", "Vainitas, judías verdes."),
    p("ingredientes", "porotos granados", "Porotos frescos que se sacan de la vaina."),
    p("ingredientes", "palta", "Aguacate."),
    p("ingredientes", "ají de color", "Pimentón dulce en polvo."),
    p("ingredientes", "color", "Ají de color frito en aceite, para dar color.", { subrayar: false }),
    p("ingredientes", "merkén", "Ají ahumado y molido, de origen mapuche."),
    p("ingredientes", "chuchoca", "Maíz seco, cocido y molido."),
    p("ingredientes", "manjar", "Dulce de leche."),
    p("ingredientes", "maicena", "Fécula de maíz."),
    p("ingredientes", "chuño", "Fécula de papa."),
    p("ingredientes", "polvos de hornear", "Polvo para que la masa suba (levadura química)."),
    p("ingredientes", "harina con polvos", "Harina que ya trae polvos de hornear."),
    p("ingredientes", "chancaca", "Azúcar de caña sin refinar, en bloque (panela)."),
    p("ingredientes", "betarraga", "Remolacha."),
    p("ingredientes", "frutilla", "Fresa."),
    p("ingredientes", "durazno", "Melocotón."),
    p("ingredientes", "damasco", "Albaricoque."),
    p("ingredientes", "huesillo", "Durazno deshidratado, el del mote con huesillo."),
    p("ingredientes", "mote", "Trigo cocido y pelado."),
    p("ingredientes", "cochayuyo", "Alga del mar de Chile, seca."),
    p("ingredientes", "quesillo", "Queso fresco, blanco y blando."),
    p("ingredientes", "crema", "Nata (crema de leche)."),
    p("ingredientes", "azúcar flor", "Azúcar en polvo (azúcar glas)."),
    p("ingredientes", "pebre", "Salsa de tomate, cebolla, cilantro y ají picados."),
    p("ingredientes", "cebollín", "Cebolla de verdeo (cebolleta)."),
    p("ingredientes", "marraqueta", "Pan batido, el «pan francés»."),
    p("ingredientes", "hallulla", "Pan redondo y plano, de masa con manteca."),
    p("ingredientes", "quaker", "Avena (se le dice por la marca)."),
    // Carnes y pescados.
    p("cortes", "chancho", "Cerdo."),
    p("cortes", "pino", "Relleno de carne picada o molida con cebolla (el de las empanadas)."),
    p("cortes", "posta", "Corte de vacuno magro, sin grasa."),
    p("cortes", "plateada", "Corte de vacuno con grasa, para el horno."),
    p("cortes", "tapapecho", "Corte de vacuno para cocer lento."),
    p("cortes", "huachalomo", "Corte de vacuno para la cazuela."),
    p("cortes", "osobuco", "Corte de vacuno con hueso, para la cazuela."),
    p("cortes", "trutro", "Muslo o pierna de pollo."),
    p("cortes", "longaniza", "Embutido de cerdo."),
    p("cortes", "prieta", "Morcilla."),
    p("cortes", "jurel", "Pescado; se compra mucho en tarro."),
    p("cortes", "chorito", "Mejillón."),
    p("cortes", "congrio", "Pescado de carne blanca, el del caldillo."),
    // En la cocina: utensilios y cómo se hace.
    p("cocina", "uslero", "Rodillo para estirar la masa."),
    p("cocina", "uslerear", "Estirar la masa con el uslero."),
    p("cocina", "budinera", "Molde para hornear, alargado."),
    p("cocina", "juguera", "Licuadora."),
    p("cocina", "baño María", "Cocinar dentro de una olla con agua caliente."),
    p("cocina", "olla a presión", "Olla que cocina rápido con el vapor."),
    p("cocina", "sofreír", "Freír un poco, en poco aceite y a fuego medio."),
    p("cocina", "dorar", "Cocinar hasta que tome color dorado."),
    p("cocina", "a fuego lento", "Con el fuego bajito."),
    p("cocina", "que dé un hervor", "Dejar que hierva un momento y sacar del fuego."),
    p("cocina", "echarle", "Agregar."),
    p("cocina", "a punto de nieve", "Claras batidas hasta que quedan firmes y blancas."),
  ].map((x) => Object.freeze(x)),
);
