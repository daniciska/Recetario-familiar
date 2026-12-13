// Revisa y repara datos que vienen de afuera (localStorage o un respaldo), para que un archivo
// mal formado o de otra versión nunca deje la app caída.

import { CATEGORIAS, CATEGORIAS_INGREDIENTE, NO_SE_COMPRA, UNIDADES, adivinarCategoria, esAguaDeLaCasa } from "../compras";
import { claveTexto } from "../comidas";
import { MAX_IGNORADOS, alimentosBase, limpiarNombre } from "../alimentos";
import { MAXIMO } from "../cantidades";
import { colorPastel } from "../colores";
import { canonico } from "../eventos";
import { ID_DICTADO } from "../dictados/tipos";
import { ANIMAL_POR_OMISION, compactarEnergia, esAnimal, nombreRegalon } from "../regalones";
import type {
  Ajustes,
  Alimento,
  CategoriaCompra,
  CategoriaIngrediente,
  ComidaPlanificada,
  EstadoApp,
  Evento,
  Ingrediente,
  ItemComida,
  ItemCompra,
  Miembro,
  Momento,
  MovimientoEnergia,
  MovimientoEstrellas,
  PalabraFamilia,
  PlanComidas,
  Premio,
  Receta,
  Regalon,
  Repeticion,
  Tarea,
  Unidad,
} from "./tipos";

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const CLAVE_PLAN = /^\d{4}-\d{2}-\d{2}\|(desayuno|colacion|almuerzo|once|cena)$/;
const REPETICIONES: Repeticion[] = ["nunca", "diaria", "semanal", "mensual", "anual"];
const MOMENTOS: Momento[] = ["manana", "tarde", "noche"];
const UNIDADES_OK = new Set<string>(UNIDADES.map((u) => u.valor));
const CATEGORIAS_OK = new Set<string>(CATEGORIAS.map((c) => c.nombre));
/** Las de un ingrediente: las de Compras y «No se compra» (esquema de datos 3). */
const CATEGORIAS_INGREDIENTE_OK = new Set<string>(CATEGORIAS_INGREDIENTE.map((c) => c.nombre));

type Obj = Record<string, unknown>;
const esObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);
const txt = (x: unknown, def = ""): string => (typeof x === "string" ? x : def);
const txtOpc = (x: unknown): string | undefined => (typeof x === "string" && x.trim() ? x : undefined);
/** Texto recortado (sin espacios a los lados y de `max` caracteres como mucho); vacío = sin valor. */
const corto = (x: unknown, max: number): string | undefined => (typeof x === "string" && x.trim() ? x.trim().slice(0, max) : undefined);
const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
const fecha = (x: unknown): string | undefined => (typeof x === "string" && FECHA.test(x) ? x : undefined);
const hora = (x: unknown): string | undefined => (typeof x === "string" && HORA.test(x) ? x : undefined);

let contador = 0;
const idNuevo = (p: string) => `${p}_r${Date.now().toString(36)}${(contador++).toString(36)}`;
const id = (x: unknown, p: string) => (typeof x === "string" && x ? x : idNuevo(p));

function lista<T>(x: unknown, f: (y: unknown) => T | null): T[] {
  return Array.isArray(x) ? x.map(f).filter((y): y is T => y !== null) : [];
}

/**
 * Ids repetidos (un respaldo editado a mano, un error de antes): el segundo y los siguientes reciben uno nuevo.
 * Con el mismo id, cambiar uno cambiaba también el otro (y la pantalla los confundía). El nuevo sale del mismo id
 * («ev_colegio-2»), no del reloj: lo mismo guardado da los mismos ids cada vez que se lee (con la nube se vuelve a
 * leer a cada rato, y un id distinto en cada lectura perdía lo que se estaba editando).
 */
function idsUnicos<T extends { id: string }>(l: T[]): T[] {
  const todos = new Set(l.map((x) => x.id));
  const vistos = new Set<string>();
  return l.map((x) => {
    if (!vistos.has(x.id)) {
      vistos.add(x.id);
      return x;
    }
    let n = 2;
    while (todos.has(`${x.id}-${n}`) || vistos.has(`${x.id}-${n}`)) n++;
    const otro = { ...x, id: `${x.id}-${n}` };
    vistos.add(otro.id);
    return otro;
  });
}

/**
 * Topes de lo que se guarda (como en el editor): un número absurdo o un texto enorme no rompen la pantalla.
 * MAX_PORCIONES_RECETA es también el tope de las porciones de una comida del menú.
 */
const MAX_PORCIONES_RECETA = 100;
const MAX_NOMBRE_GUARDADO = 200;
const MAX_PASO = 5_000;
const MAX_PASOS = 100;
/** Una cantidad posible para esa unidad (si no, queda sin cantidad, para escribirla). */
const cantidadPosible = (c: number | null, unidad: Unidad): number | null => (c == null || c < 0 || c > (MAXIMO[unidad] ?? Infinity) ? null : c);

function ajustes(x: unknown, base: Ajustes): Ajustes {
  if (!esObj(x)) return base;
  const lat = num(x.latitud);
  const lon = num(x.longitud);
  const coordOk = lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  return {
    nombreFamilia: txt(x.nombreFamilia, base.nombreFamilia),
    ciudad: coordOk ? txt(x.ciudad, base.ciudad) : base.ciudad,
    latitud: coordOk ? lat : base.latitud,
    longitud: coordOk ? lon : base.longitud,
    tema: x.tema === "auto" || x.tema === "claro" || x.tema === "noche" ? x.tema : base.tema,
    nocheDesde: hora(x.nocheDesde) ?? base.nocheDesde,
    nocheHasta: hora(x.nocheHasta) ?? base.nocheHasta,
    pin: typeof x.pin === "string" && /^fnv1a:[0-9a-f]{8}$/.test(x.pin) ? x.pin : undefined,
    ...textosIgnorados(x.textosIgnorados),
  };
}

/**
 * «No es un alimento» (lib/alimentos.ts): textos limpios (≤ 60 letras), sin repetir (sin tildes ni mayúsculas), los
 * últimos 200. Sin la clave si no hay ninguno.
 */
function textosIgnorados(x: unknown): Pick<Ajustes, "textosIgnorados"> {
  if (!Array.isArray(x)) return {};
  const vistos = new Set<string>();
  const r: string[] = [];
  for (const y of x.slice(-5 * MAX_IGNORADOS)) {
    if (typeof y !== "string") continue;
    const t = [...y.replace(/\s+/g, " ").trim()].slice(0, 60).join("").trim();
    const k = claveTexto(t);
    if (!k || vistos.has(k)) continue;
    vistos.add(k);
    r.push(t);
  }
  return r.length ? { textosIgnorados: r.slice(-MAX_IGNORADOS) } : {};
}

function miembro(x: unknown): Miembro | null {
  if (!esObj(x) || typeof x.id !== "string") return null;
  return {
    id: x.id,
    nombre: txt(x.nombre, "Sin nombre"),
    // Los colores de la paleta anterior pasan a su versión pastel.
    color: /^#[0-9a-f]{6}$/i.test(txt(x.color)) ? colorPastel(x.color as string) : "#C9C3D9",
    emoji: txt(x.emoji, "🙂") || "🙂",
  };
}

/** Un evento suelto, reparado (también lo usa el servidor al traer eventos de iCloud). */
export function normalizarEvento(x: unknown): Evento | null {
  return evento(x);
}

function evento(x: unknown): Evento | null {
  if (!esObj(x)) return null;
  const f = fecha(x.fecha);
  if (!f) return null;
  const repeticion = REPETICIONES.includes(x.repeticion as Repeticion) ? (x.repeticion as Repeticion) : "nunca";
  const todoElDia = x.todoElDia === true;
  const fechas = Array.isArray(x.fechas) ? lista(x.fechas, (e) => fecha(e) ?? null) : undefined;
  const intervalo = num(x.intervalo);
  let externo: Evento["externo"];
  if (esObj(x.externo) && typeof x.externo.conexion === "string" && typeof x.externo.uid === "string" && x.externo.uid) {
    externo = { conexion: x.externo.conexion, uid: x.externo.uid };
    const rec = fecha(x.externo.recurrencia);
    if (rec) externo.recurrencia = rec;
  }
  // `canonico` deja una sola forma: sin "cada 1", sin excepciones en un evento de una vez (una sobre
  // su única fecha lo haría invisible) y un "hasta" anterior al inicio pasa a ser el mismo día.
  return canonico({
    id: id(x.id, "ev"),
    titulo: txt(x.titulo, "Sin título"),
    miembros: lista(x.miembros, (m) => (typeof m === "string" ? m : null)),
    fecha: f,
    fechaFin: fecha(x.fechaFin),
    todoElDia,
    horaInicio: todoElDia ? undefined : (hora(x.horaInicio) ?? "09:00"),
    horaFin: todoElDia ? undefined : hora(x.horaFin),
    repeticion,
    intervalo: intervalo && Number.isInteger(intervalo) && intervalo > 1 ? Math.min(intervalo, 99) : undefined,
    diasSemana: Array.isArray(x.diasSemana) ? lista(x.diasSemana, (d) => num(d)) : undefined,
    repetirHasta: repeticion === "nunca" ? undefined : fecha(x.repetirHasta),
    nota: txtOpc(x.nota),
    lugar: txtOpc(x.lugar),
    excepciones: lista(x.excepciones, (e) => fecha(e) ?? null),
    fechas,
    cuentaRegresiva: x.cuentaRegresiva === true ? true : undefined,
    externo,
    soloPanel: x.soloPanel === true ? true : undefined,
    actualizado: txtOpc(x.actualizado),
  });
}

// Los campos de las recetas dictadas (comoLoDijo, estimado, nota del ingrediente; dudas y dictado de
// la receta) van con spread condicional: una receta de antes queda exactamente igual, sin claves nuevas.

function ingrediente(x: unknown): Ingrediente | null {
  if (!esObj(x)) return null;
  const unidad = UNIDADES_OK.has(x.unidad as string) ? (x.unidad as Unidad) : "unidad";
  const c = num(x.cantidad);
  const cantidad = unidad === "al gusto" ? null : cantidadPosible(c, unidad);
  const comoLoDijo = corto(x.comoLoDijo, 200);
  const nota = corto(x.nota, 200);
  return {
    id: id(x.id, "ing"),
    nombre: txt(x.nombre).slice(0, MAX_NOMBRE_GUARDADO),
    cantidad,
    unidad,
    categoria: CATEGORIAS_INGREDIENTE_OK.has(x.categoria as string) ? (x.categoria as CategoriaIngrediente) : "Otros",
    ...(comoLoDijo ? { comoLoDijo } : {}),
    // "≈" sólo tiene sentido con un número.
    ...(x.estimado === true && cantidad != null ? { estimado: true as const } : {}),
    ...(nota ? { nota } : {}),
  };
}

/** Enlace de una receta dictada con su audio y lo que se dijo (en Blobs): sólo con un id válido. */
function enlaceDictado(x: unknown): Receta["dictado"] {
  if (!esObj(x) || typeof x.id !== "string" || !ID_DICTADO.test(x.id)) return undefined;
  const segundos = num(x.segundos);
  const fuente = x.fuente === "foto" || x.fuente === "texto" ? x.fuente : undefined;
  const enlace = typeof x.enlace === "string" && /^https?:\/\/[^\s<>"']{4,2000}$/.test(x.enlace) ? x.enlace : undefined;
  return {
    id: x.id,
    fecha: txt(x.fecha).slice(0, 40),
    ...(segundos && segundos > 0 ? { segundos: Math.round(segundos) } : {}),
    ...(fuente ? { fuente } : {}),
    ...(fuente && enlace ? { enlace } : {}),
  };
}

function receta(x: unknown): Receta | null {
  if (!esObj(x)) return null;
  const porciones = num(x.porciones);
  const tiempo = num(x.tiempoMin);
  const foto = txt(x.foto);
  const dudas = lista(x.dudas, (q) => corto(q, 300) ?? null).slice(0, 20);
  const dictado = enlaceDictado(x.dictado);
  return {
    id: id(x.id, "rec"),
    nombre: txt(x.nombre, "Receta sin nombre").slice(0, MAX_NOMBRE_GUARDADO),
    emoji: txt(x.emoji, "🍲") || "🍲",
    foto: /^(data:image\/|https?:\/\/|\/)/.test(foto) ? foto : undefined,
    porciones: porciones && porciones > 0 ? Math.min(MAX_PORCIONES_RECETA, Math.max(1, Math.round(porciones))) : 4,
    tiempoMin: tiempo && tiempo > 0 ? Math.round(tiempo) : undefined,
    ingredientes: idsUnicos(lista(x.ingredientes, ingrediente)),
    pasos: lista(x.pasos, (p) => (typeof p === "string" ? p.slice(0, MAX_PASO) : null)).slice(0, MAX_PASOS),
    nota: txtOpc(x.nota),
    ...(dudas.length ? { dudas } : {}),
    ...(dictado ? { dictado } : {}),
  };
}

/** Una receta suelta, reparada (p. ej. el borrador de una receta dictada antes de guardarlo). */
export const normalizarReceta = (x: unknown): Receta | null => receta(x);

/** Espacios de una comida que se aceptan (ver ESPACIOS_COMIDA en lib/comidas.ts: hoy son 4 como máximo). */
const MAX_ITEMS_COMIDA = 12;

function itemComida(x: unknown): ItemComida | null {
  if (!esObj(x)) return null;
  const recetaId = txtOpc(x.recetaId);
  const texto = txtOpc(x.texto);
  // Esquema 3: un alimento de la casa (etapa siguiente). Se conserva aunque esta versión todavía no lo muestre.
  const alimentoId = txtOpc(x.alimentoId);
  return recetaId || texto || alimentoId
    ? { ...(recetaId ? { recetaId } : {}), ...(texto ? { texto } : {}), ...(alimentoId ? { alimentoId } : {}) }
    : null;
}

/**
 * El primer espacio de cada comida va en `recetaId` / `texto` (lo único que había antes de los
 * espacios: así se lee lo guardado entonces) y los demás en `mas`. Una comida con el primero vacío
 * se conserva si tiene algo en los otros.
 */
function plan(x: unknown): PlanComidas {
  const p: PlanComidas = {};
  if (!esObj(x)) return p;
  for (const [k, v] of Object.entries(x)) {
    if (!CLAVE_PLAN.test(k) || !esObj(v)) continue;
    const mas = Array.isArray(v.mas) ? v.mas.slice(0, MAX_ITEMS_COMIDA - 1).map(itemComida) : [];
    while (mas.length && !mas[mas.length - 1]) mas.pop();
    const alimentoId = txtOpc(v.alimentoId);
    const c: ComidaPlanificada = {
      recetaId: txtOpc(v.recetaId),
      texto: txtOpc(v.texto),
      ...(alimentoId ? { alimentoId } : {}),
      porciones: Math.min(MAX_PORCIONES_RECETA, Math.max(1, Math.round(num(v.porciones) ?? 4))),
      ...(mas.length ? { mas } : {}),
    };
    if (c.recetaId || c.texto || alimentoId || mas.length) p[k] = c;
  }
  return p;
}

function itemCompra(x: unknown): ItemCompra | null {
  if (!esObj(x) || typeof x.nombre !== "string" || !x.nombre.trim()) return null;
  const unidad = UNIDADES_OK.has(x.unidad as string) ? (x.unidad as Unidad) : "unidad";
  return {
    id: id(x.id, "com"),
    nombre: x.nombre.slice(0, MAX_NOMBRE_GUARDADO),
    cantidad: unidad === "al gusto" ? null : cantidadPosible(num(x.cantidad), unidad),
    unidad,
    categoria: CATEGORIAS_OK.has(x.categoria as string) ? (x.categoria as CategoriaCompra) : "Otros",
    comprado: x.comprado === true,
    origen: x.origen === "menu" ? "menu" : "manual",
    semana: fecha(x.semana),
    detalle: txtOpc(x.detalle),
    oculto: x.oculto === true ? true : undefined,
  };
}

function tarea(x: unknown): Tarea | null {
  if (!esObj(x) || typeof x.titulo !== "string") return null;
  const repetir = x.repetir === "diaria" || x.repetir === "dias" ? x.repetir : "nunca";
  const dias = [...new Set(lista(x.dias, (d) => (Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6 ? (d as number) : null)))].sort();
  const estrellas = num(x.estrellas);
  return {
    id: id(x.id, "tar"),
    titulo: x.titulo,
    miembroId: txtOpc(x.miembroId),
    hecha: x.hecha === true,
    creada: txt(x.creada, new Date().toISOString()),
    // "Algunos días" sin días marcados no aparecería nunca: queda como una sola vez.
    repetir: repetir === "dias" && dias.length === 0 ? "nunca" : repetir,
    dias: repetir === "dias" && dias.length ? dias : undefined,
    hechas: repetir === "nunca" ? undefined : [...new Set(lista(x.hechas, (f) => fecha(f) ?? null))].sort().slice(-60),
    estrellas: estrellas && estrellas > 0 ? Math.min(5, Math.round(estrellas)) : undefined,
    momento: MOMENTOS.includes(x.momento as Momento) ? (x.momento as Momento) : undefined,
  };
}

function premio(x: unknown): Premio | null {
  if (!esObj(x) || typeof x.titulo !== "string" || !x.titulo.trim()) return null;
  const costo = num(x.costo);
  return {
    id: id(x.id, "pre"),
    titulo: x.titulo,
    emoji: txt(x.emoji, "🎁") || "🎁",
    costo: costo && costo > 0 ? Math.min(500, Math.round(costo)) : 10,
    miembroId: txtOpc(x.miembroId),
  };
}

function movimiento(x: unknown): MovimientoEstrellas | null {
  if (!esObj(x) || typeof x.miembroId !== "string") return null;
  const cantidad = num(x.cantidad);
  if (!cantidad) return null;
  return {
    id: id(x.id, "est"),
    miembroId: x.miembroId,
    cantidad: Math.round(cantidad),
    motivo: txt(x.motivo),
    fecha: txt(x.fecha, new Date().toISOString()),
    ref: txtOpc(x.ref),
  };
}

// ---------- Colecciones previstas (esquema de datos 3): alimentos y glosario ----------
//
// Los alimentos de la casa ya tienen su lógica (lib/alimentos.ts); las palabras de la familia, todavía no. Aquí se
// revisan los campos que ya se conocen y se CONSERVAN los demás (texto, número, sí/no o algo chico), para que un
// equipo con esta versión no borre lo que agregue la siguiente al cargar un respaldo o subir lo de este equipo. Sin
// valor (nunca se guardaron) quedan sin valor en un respaldo: no se tocan al reemplazar todo. Lo guardado sin
// alimentos los toma de la lista sugerida (ver normalizarGuardado).

const MAX_PREVISTAS = 500;
const CLAVE_EXTRA = /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/;

/** Los campos que esta versión no conoce, si son chicos (≤ 2.000 caracteres en JSON). */
function extras(x: Obj, conocidos: readonly string[]): Obj {
  const r: Obj = {};
  let n = 0;
  for (const [k, v] of Object.entries(x)) {
    if (conocidos.includes(k) || !CLAVE_EXTRA.test(k) || v === undefined || ++n > 30) continue;
    const j = JSON.stringify(v);
    if (j !== undefined && j.length <= 2000) r[k] = JSON.parse(j);
  }
  return r;
}

const unidadOk = (x: unknown): Unidad | undefined => (UNIDADES_OK.has(x as string) ? (x as Unidad) : undefined);

/** Lista sin ids repetidos (gana el primero) y con un máximo. */
function previstas<T extends { id: string }>(x: unknown, f: (y: unknown) => T | null): T[] {
  const vistos = new Set<string>();
  return lista(x, f)
    .filter((y) => !vistos.has(y.id) && !!vistos.add(y.id))
    .slice(0, MAX_PREVISTAS);
}

const CAMPOS_ALIMENTO = ["id", "nombre", "emoji", "categoria", "porPersona", "unidad", "compra", "noComprar"] as const;

/** Hasta `max` unidades de código sin cortar un emoji por la mitad. */
function sinCortar(t: string, max: number): string {
  let r = "";
  for (const c of t) {
    if (r.length + c.length > max) break;
    r += c;
  }
  return r;
}

/**
 * Un alimento de la casa (lib/alimentos.ts), reparado: nombre limpio (sin invisibles, ≤ 60) y obligatorio; categoría
 * de Compras válida o adivinada por el nombre («No se compra» no es categoría de un alimento: pasa a `noComprar`);
 * cantidad por persona más que 0 y hasta 1.000 (si no, «al gusto»); `trae` de 1 a 1.000.
 */
function alimento(x: unknown): Alimento | null {
  if (!esObj(x)) return null;
  const nombre = limpiarNombre(x.nombre);
  if (!nombre) return null;
  const unidad = unidadOk(x.unidad) ?? "unidad";
  const pp = num(x.porPersona);
  const compraUnidad = esObj(x.compra) ? unidadOk(x.compra.unidad) : undefined;
  const trae = esObj(x.compra) ? num(x.compra.trae) : null;
  const noSeCompra = x.categoria === NO_SE_COMPRA;
  return {
    ...(extras(x, CAMPOS_ALIMENTO) as Partial<Alimento>),
    id: id(x.id, "ali"),
    nombre,
    emoji: sinCortar(txt(x.emoji).trim(), 16) || "🍽️",
    categoria: CATEGORIAS_OK.has(x.categoria as string) ? (x.categoria as CategoriaCompra) : adivinarCategoria(nombre),
    porPersona: unidad === "al gusto" || pp == null || pp <= 0 || pp > 1000 ? null : pp,
    unidad,
    ...(compraUnidad && compraUnidad !== "al gusto" ? { compra: { unidad: compraUnidad, ...(trae && trae > 0 && trae <= 1000 ? { trae } : {}) } } : {}),
    ...(x.noComprar === true || noSeCompra ? { noComprar: true as const } : {}),
  };
}

const CAMPOS_PALABRA = ["id", "palabra", "significado", "cantidad", "unidad", "subrayar"] as const;

function palabraFamilia(x: unknown): PalabraFamilia | null {
  if (!esObj(x)) return null;
  const palabra = corto(x.palabra, 80);
  if (!palabra) return null;
  const significado = corto(x.significado, 500);
  const cantidad = num(x.cantidad);
  const unidad = unidadOk(x.unidad);
  return {
    ...(extras(x, CAMPOS_PALABRA) as Partial<PalabraFamilia>),
    id: id(x.id, "pal"),
    palabra,
    ...(significado ? { significado } : {}),
    ...(cantidad != null && cantidad > 0 && cantidad <= 100000 ? { cantidad } : {}),
    ...(unidad ? { unidad } : {}),
    ...(x.subrayar === false ? { subrayar: false as const } : {}),
  };
}

// ---------- 🐾 Regalones (opcionales, apagados por omisión) ----------
//
// `regalones`: animal desconocido → el pudú; nombre limpio, de 24 letras como mucho y nunca vacío; ids únicos; uno
// por persona (gana el primero). `energia`: fecha ISO válida, `ref` corta, sin repetir la misma tarea de la misma
// persona, y compactada (lib/regalones.ts: lo de hace más de 90 días y lo que pase del tope se junta en un resumen
// por persona). Los de alguien que ya no está en la familia se quitan cuando vienen los integrantes (al cargar todo o
// un respaldo); al leer una sola colección (el reintento de un guardado que chocó) no se sabe quiénes están, así
// que se dejan: las pantallas igual los ignoran (regalonesActivos).

const MAX_REGALONES = 50;
const ISO = /^\d{4}-\d{2}-\d{2}T/;
const iso = (x: unknown): string | undefined => (typeof x === "string" && ISO.test(x) && Number.isFinite(Date.parse(x)) ? x.slice(0, 40) : undefined);
/** Para un regalón sin fecha (un respaldo editado a mano): siempre la misma, así leer dos veces da lo mismo. */
const DESDE_SIN_FECHA = "2026-01-01T03:00:00.000Z";

function regalon(x: unknown): Regalon | null {
  if (!esObj(x) || typeof x.miembroId !== "string" || !x.miembroId) return null;
  const animal = esAnimal(x.animal) ? x.animal : ANIMAL_POR_OMISION;
  return {
    id: id(x.id, "reg"),
    miembroId: x.miembroId,
    animal,
    nombre: nombreRegalon(x.nombre, animal),
    desde: iso(x.desde) ?? DESDE_SIN_FECHA,
  };
}

function regalones(x: unknown, miembros: Set<string> | null): Regalon[] {
  const personas = new Set<string>();
  return idsUnicos(
    lista(x, regalon).filter((r) => (!miembros || miembros.has(r.miembroId)) && !personas.has(r.miembroId) && !!personas.add(r.miembroId)),
  ).slice(0, MAX_REGALONES);
}

function movEnergia(x: unknown): MovimientoEnergia | null {
  if (!esObj(x) || typeof x.miembroId !== "string" || !x.miembroId) return null;
  const fecha = iso(x.fecha);
  if (!fecha) return null;
  const ref = corto(x.ref, 200);
  const n = num(x.n);
  return {
    id: id(x.id, "ene"),
    miembroId: x.miembroId,
    fecha,
    ...(ref ? { ref } : {}),
    // Sólo el resumen (sin ref) junta varias tareas.
    ...(!ref && n != null && n > 1 ? { n: Math.min(1_000_000, Math.round(n)) } : {}),
  };
}

function energia(x: unknown, miembros: Set<string> | null, ahora: number): MovimientoEnergia[] {
  const vistas = new Set<string>();
  const l = lista(x, movEnergia).filter((m) => {
    if (miembros && !miembros.has(m.miembroId)) return false;
    if (!m.ref) return true;
    const k = `${m.miembroId}\u0000${m.ref}`;
    return !vistas.has(k) && !!vistas.add(k);
  });
  return idsUnicos(compactarEnergia(l, ahora));
}

/**
 * Las colecciones previstas, sólo si vienen (sin la clave si no). `miembros`: los ids de la familia, si vienen
 * (para quitar los regalones de quien ya no está); null si no se sabe.
 */
function colPrevistas(
  crudo: Obj | Partial<Record<keyof EstadoApp, unknown>>,
  miembros: Set<string> | null = null,
  ahora: number = Date.now(),
): Pick<EstadoApp, "alimentos" | "glosario" | "regalones" | "energia"> {
  return {
    ...(crudo.alimentos !== undefined ? { alimentos: previstas(crudo.alimentos, alimento) } : {}),
    ...(crudo.glosario !== undefined ? { glosario: previstas(crudo.glosario, palabraFamilia) } : {}),
    ...(crudo.regalones !== undefined ? { regalones: regalones(crudo.regalones, miembros) } : {}),
    ...(crudo.energia !== undefined ? { energia: energia(crudo.energia, miembros, ahora) } : {}),
  };
}

/**
 * Lo que está guardado en este equipo, reparado elemento por elemento. Una colección que falte o
 * esté dañada queda vacía (nunca se mezcla con los datos de ejemplo); los ajustes toman los valores
 * por defecto que falten. La excepción son los alimentos de la casa: si nunca se guardaron (falta la clave), son
 * la lista sugerida (ALIMENTOS_BASE, con sus ids fijos), así todos los equipos de la familia ven el mismo catálogo
 * antes del primer cambio; si se guardó una lista vacía, queda vacía.
 */
export function normalizarGuardado(crudo: Partial<Record<keyof EstadoApp, unknown>>, ajustesBase: Ajustes, ahora: number = Date.now()): EstadoApp {
  const miembros = lista(crudo.miembros, miembro);
  return {
    version: 1,
    ajustes: ajustes(crudo.ajustes, ajustesBase),
    miembros,
    eventos: idsUnicos(lista(crudo.eventos, evento)),
    recetas: idsUnicos(lista(crudo.recetas, receta)),
    plan: plan(crudo.plan),
    compras: idsUnicos(lista(crudo.compras, itemCompra)),
    tareas: idsUnicos(lista(crudo.tareas, tarea)),
    premios: idsUnicos(lista(crudo.premios, premio)),
    estrellas: lista(crudo.estrellas, movimiento),
    ...colPrevistas(crudo, Array.isArray(crudo.miembros) ? new Set(miembros.map((m) => m.id)) : null, ahora),
    ...(crudo.alimentos == null ? { alimentos: alimentosBase() } : {}),
  };
}

/** El agua de la llave y el hielo de la casa en Otros o Bebidas → «No se compra» (respaldo de antes del esquema 3). */
function aguaANoSeCompra(r: Receta): Receta {
  if (!r.ingredientes.some((i) => (i.categoria === "Otros" || i.categoria === "Bebidas") && esAguaDeLaCasa(i.nombre))) return r;
  return {
    ...r,
    ingredientes: r.ingredientes.map((i) => ((i.categoria === "Otros" || i.categoria === "Bebidas") && esAguaDeLaCasa(i.nombre) ? { ...i, categoria: "No se compra" } : i)),
  };
}

/** Un respaldo descargado de esta app. Lo que no traiga queda vacío (no se mezcla con los ejemplos). */
export function normalizarRespaldo(crudo: unknown, ajustesBase: Ajustes, ahora: number = Date.now()): { estado: EstadoApp } | { error: string } {
  if (!esObj(crudo)) return { error: "Ese archivo no parece un respaldo de esta app." };
  if (typeof crudo.version === "number" && crudo.version > 1)
    return { error: "Ese respaldo es de una versión más nueva de la app. Actualiza la página e inténtalo de nuevo." };
  if (!Array.isArray(crudo.miembros) || !Array.isArray(crudo.eventos) || !Array.isArray(crudo.recetas))
    return { error: "Ese archivo no parece un respaldo de esta app." };
  const miembros = lista(crudo.miembros, miembro);
  return {
    estado: {
      version: 1,
      ajustes: ajustes(crudo.ajustes, ajustesBase),
      miembros,
      eventos: idsUnicos(lista(crudo.eventos, evento)),
      // Un respaldo de antes de «No se compra» (no trae los alimentos de la casa, esquema 3) tiene el agua de la
      // llave en Otros o Bebidas: pasa a «No se compra», como si la hubiera guardado la versión de ahora.
      recetas: idsUnicos(lista(crudo.recetas, receta)).map((r) => (crudo.alimentos === undefined ? aguaANoSeCompra(r) : r)),
      plan: plan(crudo.plan),
      compras: idsUnicos(lista(crudo.compras, itemCompra)),
      tareas: idsUnicos(lista(crudo.tareas, tarea)),
      premios: idsUnicos(lista(crudo.premios, premio)),
      estrellas: lista(crudo.estrellas, movimiento),
      // Un respaldo de antes no las trae: quedan sin valor y al cargarlo se conservan las de ahora.
      ...colPrevistas(crudo, new Set(miembros.map((m) => m.id)), ahora),
    },
  };
}
