// Esquema de salida que se le pide a Gemini para "🎙️ Dictar receta".
//
// Una sola definición genera las dos variantes que acepta la API de Gemini:
//   · ESQUEMA_JSON     → JSON Schema (subconjunto). Va en:
//                         - Interactions API:      response_format: { type: "text", mime_type: "application/json", schema }
//                         - generateContent nuevo:  generationConfig.responseFormat.text: { mimeType: "APPLICATION_JSON", schema }
//                         - generateContent:        generationConfig.responseMimeType = "application/json" + responseJsonSchema
//   · ESQUEMA_OPENAPI  → objeto `Schema` (subconjunto de OpenAPI 3.0): tipos en mayúscula, `nullable`,
//                         `propertyOrdering`. Va en generationConfig.responseSchema (generateContent, forma antigua).
//
// Las listas UNIDADES y CATEGORIAS tienen que ser EXACTAMENTE las de calendario/lib/datos/tipos.ts
// (CATEGORIAS: las de un ingrediente, CategoriaIngrediente; la prueba lo comprueba leyendo ese archivo).
//
// El orden de las propiedades importa: Gemini escribe el JSON en el orden de las claves del esquema
// ("the model will produce outputs in the same order as the keys in the schema"). Por eso va primero
// la transcripción (el modelo "escucha" antes de ordenar), después si es receta, y en cada ingrediente
// primero `como_lo_dijo` y después la conversión a número + unidad.

export const UNIDADES = [
  "g",
  "kg",
  "ml",
  "l",
  "unidad",
  "taza",
  "cda",
  "cdta",
  "diente",
  "atado",
  "lata",
  "paquete",
  "pizca",
  "al gusto",
] as const;

export const CATEGORIAS = [
  "Verduras y frutas",
  "Carnes y pescados",
  "Lácteos y huevos",
  "Panadería",
  "Despensa",
  "Condimentos y especias",
  "Congelados",
  "Bebidas",
  "Aseo y hogar",
  "Otros",
  // Esquema de datos 3: el agua de la llave y el hielo de la casa (no van a la lista de compras).
  "No se compra",
] as const;

export type UnidadIA = (typeof UNIDADES)[number];
export type CategoriaIA = (typeof CATEGORIAS)[number];

/** Lo que devuelve Gemini (antes de validar). */
export interface IngredienteIA {
  nombre: string;
  como_lo_dijo: string | null;
  cantidad: number | null;
  unidad: UnidadIA;
  estimado: boolean;
  categoria: CategoriaIA;
  nota: string | null;
}

export interface RespuestaIA {
  transcripcion: string;
  es_receta: boolean;
  motivo: string | null;
  nombre: string | null;
  emoji: string | null;
  porciones: number | null;
  porciones_estimadas: boolean;
  tiempo_min: number | null;
  tiempo_estimado: boolean;
  ingredientes: IngredienteIA[];
  pasos: string[];
  secretos: string[];
  nota: string | null;
  dudas: string[];
  /** 📖 Desde receta-audio/4 y receta-importada/3 (las respuestas de antes no lo traen). */
  palabras_para_explicar?: PalabraParaExplicarIA[];
}

/** 📖 Una palabra que Gemini sugiere explicar (la familia decide si la guarda; ver lib/glosario.ts `palabrasSugeridas`). */
export interface PalabraParaExplicarIA {
  palabra: string;
  significado: string | null;
  cantidad: number | null;
  unidad: string | null;
}

// ---------- Definición única ----------

type Campo =
  | { t: "string" | "number" | "integer" | "boolean"; nulo?: boolean; enum?: readonly string[]; d: string }
  | { t: "array"; d: string; items: Campo }
  | { t: "object"; d?: string; props: [string, Campo][] };

const texto = (d: string, nulo = false): Campo => ({ t: "string", nulo, d });

const INGREDIENTE: Campo = {
  t: "object",
  props: [
    [
      "nombre",
      texto(
        'Nombre chileno corto, primera letra mayúscula, singular si se cuenta ("Cebolla", "Huevo"), sin cantidad ni preparación ("Carne molida", "Choclo desgranado", "Ají de color").',
      ),
    ],
    [
      "como_lo_dijo",
      texto('Palabras exactas con que dijo la cantidad ("un puñadito", "un tarro", "lo que pida", "medio kilo"). null si no dijo cantidad.', true),
    ],
    [
      "cantidad",
      { t: "number", nulo: true, d: 'Número con punto decimal (0.5, 1.5, 0.25, 0.333 para un tercio). null solo si la unidad es "al gusto".' },
    ],
    ["unidad", { t: "string", enum: UNIDADES, d: "Unidad de la app; ver la tabla de cantidades de la instrucción." }],
    [
      "estimado",
      {
        t: "boolean",
        d: 'true si la cantidad salió de una medida vaga (puñado, chorrito, vaso, pocillo…), de "más o menos/como/unos", de un rango, o si no la dijo y la dedujiste. false si dijo número y medida.',
      },
    ],
    ["categoria", { t: "string", enum: CATEGORIAS, d: 'Sección del supermercado para la lista de compras; "No se compra" para el agua de la llave y el hielo de la casa.' }],
    ["nota", texto('Preparación ("picada en cubitos"), tamaño del envase ("tarro de 397 g"), "opcional", "para freír". null si nada.', true)],
  ],
};

const RAIZ: Campo = {
  t: "object",
  props: [
    [
      "transcripcion",
      texto(
        'Transcripción fiel de todo lo que se dice sobre la receta, en orden, con puntuación. Sin muletillas excesivas pero sin cambiar palabras ni sentido. "[Parte N]" al comienzo de cada audio si hay varios; "[inaudible]" donde no se entiende.',
      ),
    ],
    ["es_receta", { t: "boolean", d: "true si se explica cómo preparar algo de comer o beber, aunque esté incompleto." }],
    ["motivo", texto("Si es_receta es false: por qué, en una frase. Si es true: null.", true)],
    ["nombre", texto('Nombre del plato como lo dice la familia ("Pastel de choclo"). null si no es receta.', true)],
    ["emoji", texto("Un solo emoji de comida que represente el plato. null si no es receta.", true)],
    [
      "porciones",
      {
        t: "integer",
        nulo: true,
        d: 'Personas para las que alcanza, nunca unidades ("salen como 40" va en nota y aquí las personas estimadas). Si no se dice, estímalo. null si no es receta.',
      },
    ],
    ["porciones_estimadas", { t: "boolean", d: "true si no dijo para cuántas personas es (o sólo cuántas unidades salen) y lo estimaste." }],
    [
      "tiempo_min",
      { t: "integer", nulo: true, d: "Minutos totales de preparación y cocción (sin remojos ni reposos de horas). null si no es receta." },
    ],
    ["tiempo_estimado", { t: "boolean", d: "true si el tiempo total no se dijo y lo calculaste o estimaste." }],
    ["ingredientes", { t: "array", d: "Todos los ingredientes que se usan, en el orden en que se usan.", items: INGREDIENTE }],
    [
      "pasos",
      {
        t: "array",
        d: "Pasos en orden, en imperativo (tú), cortos, con tiempos, temperaturas y señales que se dijeron. Sin numerar.",
        items: { t: "string", d: "Un paso." },
      },
    ],
    ["secretos", { t: "array", d: "Trucos y advertencias que da quien cocina, breves.", items: { t: "string", d: "Un secreto." } }],
    ["nota", texto('Contexto que contó: de quién es la receta, cuándo se hace, con qué se sirve, cuántas unidades salen ("Salen como 30."). null si nada.', true)],
    [
      "dudas",
      {
        t: "array",
        d: "Preguntas concretas para la familia sobre lo que faltó o no quedó claro, de la más importante a la menos.",
        items: { t: "string", d: "Una pregunta." },
      },
    ],
    [
      "palabras_para_explicar",
      {
        t: "array",
        d: "Hasta 8 palabras o expresiones de la receta que otra casa podría no entender (medidas caseras, nombres de la familia, palabras poco comunes) y que no vienen en <palabras_de_la_familia>. Lista vacía si no hay.",
        items: {
          t: "object",
          props: [
            ["palabra", texto("La palabra o expresión tal como aparece en la transcripción, corta.")],
            ["significado", texto("Qué quiere decir, en una frase corta. null si no se sabe.", true)],
            ["cantidad", { t: "number", nulo: true, d: 'Si es una medida: cuánto es, en "unidad" (un pocillo → 0.5). Si no, null.' }],
            // Sin enum: un enum sin null junto a "null" en el tipo es contradictorio en JSON Schema; lo valida palabrasSugeridas.
            ["unidad", texto(`Si es una medida: su unidad, una de ${UNIDADES.filter((u) => u !== "al gusto").map((u) => `"${u}"`).join(", ")}. Si no, null.`, true)],
          ],
        },
      },
    ],
  ],
};

// ---------- JSON Schema ----------

type Obj = Record<string, unknown>;

function aJson(c: Campo): Obj {
  if (c.t === "object") {
    return {
      type: "object",
      ...(c.d ? { description: c.d } : {}),
      properties: Object.fromEntries(c.props.map(([k, v]) => [k, aJson(v)])),
      required: c.props.map(([k]) => k), // todas obligatorias (con null cuando no hay valor): menos ramas
      additionalProperties: false,
    };
  }
  if (c.t === "array") return { type: "array", description: c.d, items: aJson(c.items) };
  const s: Obj = { type: c.nulo ? [c.t, "null"] : c.t, description: c.d };
  if (c.enum) s.enum = [...c.enum];
  return s;
}

// ---------- OpenAPI (responseSchema) ----------

function aOpenApi(c: Campo): Obj {
  if (c.t === "object") {
    return {
      type: "OBJECT",
      ...(c.d ? { description: c.d } : {}),
      properties: Object.fromEntries(c.props.map(([k, v]) => [k, aOpenApi(v)])),
      required: c.props.map(([k]) => k),
      propertyOrdering: c.props.map(([k]) => k),
    };
  }
  if (c.t === "array") return { type: "ARRAY", description: c.d, items: aOpenApi(c.items) };
  const s: Obj = { type: c.t.toUpperCase(), description: c.d };
  if (c.nulo) s.nullable = true;
  if (c.enum) {
    s.format = "enum";
    s.enum = [...c.enum];
  }
  return s;
}

export const ESQUEMA_JSON = aJson(RAIZ);
export const ESQUEMA_OPENAPI = aOpenApi(RAIZ);
/** Orden de las claves de primer nivel (para comprobar respuestas y para la doc). */
export const CLAVES = (RAIZ as Extract<Campo, { t: "object" }>).props.map(([k]) => k);
export const CLAVES_INGREDIENTE = (INGREDIENTE as Extract<Campo, { t: "object" }>).props.map(([k]) => k);

// ---------- «📋 Varias recetas» ----------
//
// Varias recetas en un pedido (servidor/varias.ts): por cada una, la clave que vino en el pedido, si se conoce
// el plato y sus ingredientes, con los mismos campos y reglas de un ingrediente de un dictado más `sugerido`
// (lo propuso Gemini: no estaba escrito). Lo que no se pidió (pasos, tiempo, dudas) no va: menos tokens.

export interface IngredienteVariasIA extends IngredienteIA {
  sugerido: boolean;
}
export interface RecetaVariasIA {
  clave: string;
  conocido: boolean;
  emoji: string | null;
  ingredientes: IngredienteVariasIA[];
}
export interface RespuestaVariasIA {
  recetas: RecetaVariasIA[];
}

const INGREDIENTE_VARIAS: Campo = {
  t: "object",
  props: [
    ...(INGREDIENTE as Extract<Campo, { t: "object" }>).props,
    [
      "sugerido",
      {
        t: "boolean",
        d: "true si el ingrediente no estaba escrito y lo propones tú (receta con solo el nombre). false si sale de las líneas escritas o es uno de los que venían sin cantidad.",
      },
    ],
  ],
};

const RAIZ_VARIAS: Campo = {
  t: "object",
  props: [
    [
      "recetas",
      {
        t: "array",
        d: "Una por cada receta del pedido, en el mismo orden, con su misma clave.",
        items: {
          t: "object",
          props: [
            ["clave", texto("La clave de la receta, exactamente como viene en el pedido.")],
            [
              "conocido",
              {
                t: "boolean",
                d: 'Solo para "proponer": true si el nombre es un plato o preparación que conoces; false si no se sabe qué plato es (entonces "ingredientes" vacío). En "leer" y "cantidades": true.',
              },
            ],
            ["emoji", texto("Un solo emoji de comida que represente el plato. null si no se sabe.", true)],
            ["ingredientes", { t: "array", d: "Los ingredientes según lo que pide la receta (ver la instrucción).", items: INGREDIENTE_VARIAS }],
          ],
        },
      },
    ],
  ],
};

export const ESQUEMA_VARIAS_JSON = aJson(RAIZ_VARIAS);
export const CLAVES_INGREDIENTE_VARIAS = (INGREDIENTE_VARIAS as Extract<Campo, { t: "object" }>).props.map(([k]) => k);
