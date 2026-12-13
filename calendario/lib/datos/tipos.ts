// Modelo de datos del calendario familiar.
// Las fechas se guardan como texto "AAAA-MM-DD" y las horas como "HH:mm",
// siempre entendidas en la zona horaria America/Santiago.

export type Id = string;

export interface Miembro {
  id: Id;
  nombre: string;
  color: string; // hex, p. ej. "#E76F51"
  emoji: string;
}

export type Repeticion = "nunca" | "diaria" | "semanal" | "mensual" | "anual";

export interface Evento {
  id: Id;
  titulo: string;
  miembros: Id[]; // uno o varios (evento compartido)
  fecha: string; // AAAA-MM-DD (primera ocurrencia; si dura varios días, el día en que empieza)
  fechaFin?: string; // AAAA-MM-DD: último día, si dura varios días (vacaciones, viajes)
  todoElDia: boolean;
  horaInicio?: string; // HH:mm
  horaFin?: string; // HH:mm (si dura varios días, la hora en que termina el último día)
  repeticion: Repeticion;
  intervalo?: number; // cada N días/semanas/meses/años (sin valor: cada 1)
  diasSemana?: number[]; // semanal: 0 = lunes … 6 = domingo (sin valor: el día de `fecha`)
  repetirHasta?: string; // AAAA-MM-DD, opcional
  nota?: string;
  lugar?: string;
  excepciones?: string[]; // fechas en que NO empieza (borrado "sólo este día")
  /**
   * Repeticiones que vienen de un calendario conectado y no se pueden escribir con las opciones de
   * arriba (p. ej. "el segundo martes de cada mes"): las fechas en que empieza, ya calculadas.
   */
  fechas?: string[];
  cuentaRegresiva?: boolean; // se muestra arriba "⏳ … en N días" (cumpleaños, viajes)
  /** Vínculo con un calendario conectado (iCloud). `recurrencia`: el día de la serie que se cambió sólo ese día. */
  externo?: { conexion: string; uid: string; recurrencia?: string };
  soloPanel?: boolean; // no se sube a los calendarios conectados
  actualizado?: string; // ISO: último cambio hecho en el panel (para decidir choques con iCloud)
}

/** Una ocurrencia concreta de un evento (los repetidos se expanden). */
export interface Ocurrencia {
  evento: Evento;
  fecha: string;
  inicio: string; // día en que empezó esta ocurrencia (distinto de `fecha` si dura varios días)
}

export type Unidad =
  | "g"
  | "kg"
  | "ml"
  | "l"
  | "unidad"
  | "taza"
  | "cda"
  | "cdta"
  | "diente"
  | "atado"
  | "lata"
  | "paquete"
  | "pizca"
  | "al gusto";

export type CategoriaCompra =
  | "Verduras y frutas"
  | "Carnes y pescados"
  | "Lácteos y huevos"
  | "Panadería"
  | "Despensa"
  | "Condimentos y especias"
  | "Congelados"
  | "Bebidas"
  | "Aseo y hogar"
  | "Otros";

/**
 * Categoría de un ingrediente: una de las de Compras o «No se compra» (agua de la llave, hielo de la casa): lo
 * que «Generar lista» se salta. Desde el esquema de datos 3 (ver servidor/conservar.ts).
 */
export type CategoriaIngrediente = CategoriaCompra | "No se compra";

export interface Ingrediente {
  id: Id;
  nombre: string;
  cantidad: number | null; // null = "al gusto"
  unidad: Unidad;
  categoria: CategoriaIngrediente;
  // Recetas dictadas (Gemini). Opcionales: las recetas de antes no los tienen.
  comoLoDijo?: string; // cómo se dijo la cantidad ("un puñadito"), ≤ 200
  estimado?: true; // sólo con cantidad != null: se calculó a partir de una medida vaga ("≈")
  nota?: string; // preparación o envase ("picada en cubitos", "tarro de 397 g"), ≤ 200
}

export interface Receta {
  id: Id;
  nombre: string;
  emoji: string;
  foto?: string; // URL o data URL (reducida)
  porciones: number;
  tiempoMin?: number;
  ingredientes: Ingrediente[];
  pasos: string[];
  nota?: string;
  dudas?: string[]; // preguntas pendientes de Gemini (≤ 20, de ≤ 300)
  /**
   * Receta dictada: el audio y lo que se dijo quedan en Blobs (almacén "audios"), no en la receta.
   * Receta importada (`fuente`): lo que queda en Blobs es la foto o el texto original; `enlace`, la página de
   * donde salió.
   */
  dictado?: { id: string; fecha: string; segundos?: number; fuente?: "foto" | "texto"; enlace?: string };
}

export type TipoComida = "desayuno" | "colacion" | "almuerzo" | "once" | "cena";

/** Lo que va en un espacio de una comida (ver ESPACIOS_COMIDA en lib/comidas.ts). */
export interface ItemComida {
  recetaId?: Id; // receta de la biblioteca
  texto?: string; // o algo libre: "Sobras", "Fruta", "Comemos donde la abuela"
  /**
   * Un alimento de la casa (colección `alimentos`, lib/alimentos.ts): se guarda SIEMPRE junto con su nombre en
   * `texto` (`itemDeAlimento`), así los equipos que no lo conocen ven el nombre y, si el alimento se borra, queda
   * escrito. Desde el esquema de datos 3: el normalizar lo conserva y el servidor se lo repone a los equipos
   * anteriores (servidor/conservar.ts).
   */
  alimentoId?: Id;
}

/**
 * Una comida de un día, con sus espacios (desayuno 4, colación 3, almuerzo: proteína, carbohidrato,
 * verduras y postre…). El primer espacio va en `recetaId` / `texto`, como cuando cada comida era un
 * solo ítem (así la siguen viendo los equipos con la versión anterior), y los demás en `mas`.
 */
export interface ComidaPlanificada extends ItemComida {
  porciones: number; // para toda la comida
  /** Espacios del segundo en adelante, en orden; null = vacío. Sin valor: sólo el primero. */
  mas?: (ItemComida | null)[];
}

/** Clave: `${fecha}|${tipo}` */
export type PlanComidas = Record<string, ComidaPlanificada>;

export interface ItemCompra {
  id: Id;
  nombre: string;
  cantidad: number | null;
  unidad: Unidad;
  categoria: CategoriaCompra;
  comprado: boolean;
  origen: "manual" | "menu";
  semana?: string; // lunes de la semana del menú que lo generó
  detalle?: string; // "Pastel de choclo, Cazuela"
  oculto?: boolean; // comprado y sacado de la vista; se guarda para descontarlo si se regenera la lista
}

/** Franja del día de un quehacer (rutina de mañana, tarde o noche). */
export type Momento = "manana" | "tarde" | "noche";

export interface Tarea {
  id: Id;
  titulo: string;
  miembroId?: Id; // sin persona = "Quien pueda": al marcarla se elige quién la hizo
  hecha: boolean; // tareas que no se repiten
  creada: string; // ISO
  /** "nunca": una sola vez · "diaria": todos los días · "dias": los días de `dias`. */
  repetir?: "nunca" | "diaria" | "dias";
  dias?: number[]; // 0 = lunes … 6 = domingo
  hechas?: string[]; // fechas AAAA-MM-DD en que se completó (tareas que se repiten; sólo las recientes)
  estrellas?: number; // 0–5 que gana quien la hace
  momento?: Momento;
}

export interface Premio {
  id: Id;
  titulo: string;
  emoji: string;
  costo: number; // estrellas
  miembroId?: Id; // para quién; sin persona = para cualquiera
}

/** Movimiento de estrellas: el saldo de cada persona es la suma de los suyos. */
export interface MovimientoEstrellas {
  id: Id;
  miembroId: Id;
  cantidad: number; // + gana, − canjea o se descuenta
  motivo: string;
  fecha: string; // ISO
  ref?: string; // quehacer que lo generó (`tareaId` o `tareaId|AAAA-MM-DD`), para deshacerlo al desmarcar
}

/**
 * Un alimento de la casa (plátano, yogur, leche): algo sin preparación que se pone en el menú y suma a la lista
 * de compras («por persona» × las porciones de la comida). Colección `alimentos`; la lógica está en
 * lib/alimentos.ts (catálogo, sugeridos, más usados, convertir lo escrito a mano) y en generarLista (lib/compras.ts).
 */
export interface Alimento {
  id: Id;
  nombre: string; // 1–60 letras, sin caracteres invisibles
  emoji: string;
  /** Dónde va en la lista. Nunca «No se compra»: eso es `noComprar` (el mismo «🚰 No se compra» de las recetas). */
  categoria: CategoriaCompra;
  porPersona: number | null; // por persona en una comida; null = "al gusto"
  unidad: Unidad;
  /**
   * Cómo se compra, si es distinto: `unidad` sola si es la misma medida en grande («l» para lo que va en tazas o ml,
   * «kg» para g), o un envase con `trae` = cuántas `unidad` del alimento trae («paquete» que trae 6 galletas).
   */
  compra?: { unidad: Unidad; trae?: number };
  /**
   * «🚰 No se compra» (el agua): no va a la lista, y tampoco los ingredientes de las recetas que se llaman igual. Es
   * lo mismo que la categoría «No se compra» de un ingrediente, dicho para toda la casa.
   */
  noComprar?: true;
}

/**
 * 📖 Una palabra o medida de la familia («un chorrito» = 2 cdas., «color» = ají de color frito en aceite). Colección
 * `glosario` (prevista desde el esquema de datos 3; sin guardar no existe y es una lista vacía). La lógica está en
 * lib/glosario.ts: subrayarla al leer una receta, la medida de la casa en la lista de compras y el contexto para Gemini.
 */
export interface PalabraFamilia {
  id: Id;
  palabra: string; // 1–60 letras, sin caracteres invisibles; no se repite (sin tildes ni mayúsculas)
  significado?: string; // ≤ 300, una línea
  /** Medida de la casa: cuánto es («2» «cda»). Van las dos o ninguna; la unidad nunca es «al gusto». */
  cantidad?: number;
  unidad?: Unidad;
  /** false: no se subraya al leer una receta (palabras ambiguas). Sin valor: sí. */
  subrayar?: false;
}

/**
 * Animal de un regalón (🐾 Regalones): animales chilenos. Los dibujos son SVG originales hechos en el código
 * (etapa de pantallas); la lista con sus nombres para mostrar está en lib/regalones.ts (ANIMALES).
 */
export type AnimalRegalon = "pudu" | "chinchilla" | "pinguino" | "zorro" | "monito";

/**
 * 🐾 Regalón: la mascota virtual de una persona (pensada para los niños), que gana energía cuando su dueño hace
 * tareas. Opcional y apagado por omisión: sin regalones no se ve nada. Uno por persona. Colección `regalones`
 * (prevista desde el esquema de datos 3: los equipos anteriores no la conocen y no la tocan).
 */
export interface Regalon {
  id: Id;
  miembroId: Id; // de quién es
  animal: AnimalRegalon;
  nombre: string; // 1–24 letras
  desde: string; // ISO: cuándo se adoptó (la energía y lo que crece se cuentan desde ahí)
}

/**
 * Energía que le dio una tarea al regalón de una persona (colección `energia`). Como las estrellas, `ref` es el
 * quehacer (`tareaId` si es de una vez, `tareaId|AAAA-MM-DD` si se repite), para quitarla al desmarcar. Las de
 * hace más de 90 días se juntan en una sola por persona, sin `ref` y con `n` = cuántas tareas eran (lo que
 * creció el regalón no se pierde). Ver lib/regalones.ts.
 */
export interface MovimientoEnergia {
  id: Id;
  miembroId: Id;
  fecha: string; // ISO: cuándo se hizo la tarea (en el resumen, la más nueva de las que junta)
  ref?: string;
  n?: number; // sólo el resumen: cuántas tareas junta (sin valor: 1)
}

export type Tema = "auto" | "claro" | "noche";

export interface Ajustes {
  nombreFamilia: string;
  ciudad: string;
  latitud: number;
  longitud: number;
  tema: Tema;
  nocheDesde: string; // HH:mm
  nocheHasta: string; // HH:mm
  pin?: string; // huella del PIN de 4 dígitos para hacer cambios en la pantalla de la pared
  /**
   * Textos escritos a mano en el menú que la familia marcó «No es un alimento» (lib/alimentos.ts, `textosLibres`):
   * ya no se ofrecen para convertirlos. Como se escribieron (≤ 60 letras, ≤ 200); se comparan con `claveTexto`.
   * Sin valor = ninguno. La versión publicada antes (13 dic 2026) no lo conoce: si cambia los ajustes lo borra,
   * y lo único que pasa es que esos textos vuelven a aparecer en el aviso.
   */
  textosIgnorados?: string[];
}

export interface EstadoApp {
  version: 1;
  ajustes: Ajustes;
  miembros: Miembro[];
  eventos: Evento[];
  recetas: Receta[];
  plan: PlanComidas;
  compras: ItemCompra[];
  tareas: Tarea[];
  premios: Premio[];
  estrellas: MovimientoEstrellas[];
  /**
   * Colecciones opcionales, desde el esquema de datos 3. Sin valor = nunca se guardaron (o el respaldo no las
   * traía): no se tocan al reemplazar todo. Los alimentos que nunca se guardaron son la lista sugerida
   * (ALIMENTOS_BASE, con ids fijos): `normalizarGuardado` la pone al leer, para que todos los equipos vean el mismo
   * catálogo; al primer cambio se guarda la lista entera (`editarCatalogo`, lib/alimentos.ts).
   */
  alimentos?: Alimento[];
  glosario?: PalabraFamilia[];
  /** 🐾 Regalones (opcionales, apagados por omisión): las mascotas y la energía que les dan las tareas. */
  regalones?: Regalon[];
  energia?: MovimientoEnergia[];
}

/** Colecciones que pueden faltar (ver EstadoApp): al reemplazar todo, si no vienen se conservan. */
export const COLECCIONES_OPCIONALES = ["alimentos", "glosario", "regalones", "energia"] as const;

/**
 * Las colecciones opcionales vacías (al reemplazar todo, una colección que no viene se conserva). «Empezar mi
 * familia» y «Volver a los datos de ejemplo» usan `opcionalesNuevas` (lib/familiaNueva.ts): éstas, pero con una
 * copia nueva de los alimentos sugeridos.
 */
export const opcionalesVacias = (): Required<Pick<EstadoApp, (typeof COLECCIONES_OPCIONALES)[number]>> => ({
  alimentos: [],
  glosario: [],
  regalones: [],
  energia: [],
});

export type ClaveColeccion = Exclude<keyof EstadoApp, "version">;
