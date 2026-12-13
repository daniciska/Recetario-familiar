// Protección para los equipos que siguen con la versión anterior a las recetas dictadas (un iPhone con
// la app abierta en memoria, la tablet de la pared antes de su recarga de madrugada).
//
// Esos equipos no mandan `esquema` al guardar (los nuevos mandan `esquema: 2`, ver repositorioNube.ts) y
// su normalizar.ts descarta los campos que no conoce. Como guardan la colección ENTERA, al cambiar
// cualquier receta borrarían las dudas, el enlace al audio y los «≈» de todas las demás. PUT
// /api/datos/recetas (netlify/functions/api-datos.mts) se los repone desde lo guardado, que es la versión
// de la que partió ese equipo:
// - por id de receta: `dudas` y `dictado`, si faltan;
// - por id de ingrediente: `nota`, si falta; `comoLoDijo` y `estimado`, si faltan y el equipo viejo no
//   cambió el nombre, la cantidad ni la unidad (si corrigió la cantidad, el «≈» y «cómo lo dijo» ya no
//   valen; la preparación o el envase de la nota, sí).
// Un equipo viejo no puede poner estos campos, así que si vienen es porque ya estaban: no se tocan.
// PUT /api/datos (reemplazar todo: respaldo o datos de ejemplo) no pasa por aquí, a propósito.
// Quitar en enero de 2027, cuando todos los equipos hayan recargado (igual que conservarItemsPlan).
// Desde el esquema 3 hay más cosas que reponer: ver la tabla al final (tablaReponer).

type Obj = Record<string, unknown>;
const esObj = (x: unknown): x is Obj => typeof x === "object" && x !== null && !Array.isArray(x);

export const CAMPOS_RECETA_NUEVOS = ["dudas", "dictado"] as const;
export const CAMPOS_INGREDIENTE_NUEVOS = ["comoLoDijo", "estimado", "nota"] as const;

/** `entrantes` con los campos nuevos repuestos desde `previas`. No cambia ninguno de los dos. */
export function conservarCamposNuevos(previas: unknown, entrantes: unknown): unknown {
  if (!Array.isArray(previas) || !Array.isArray(entrantes)) return entrantes;
  const porId = new Map<unknown, Obj>();
  for (const r of previas) if (esObj(r) && typeof r.id === "string") porId.set(r.id, r);
  return entrantes.map((r) => {
    if (!esObj(r)) return r;
    const p = porId.get(r.id);
    if (!p) return r;
    const out: Obj = { ...r };
    for (const k of CAMPOS_RECETA_NUEVOS) if (!(k in out) && p[k] !== undefined) out[k] = p[k];
    if (Array.isArray(r.ingredientes) && Array.isArray(p.ingredientes)) {
      const ingPrevios = new Map<unknown, Obj>();
      for (const i of p.ingredientes) if (esObj(i) && typeof i.id === "string") ingPrevios.set(i.id, i);
      out.ingredientes = r.ingredientes.map((i) => {
        if (!esObj(i)) return i;
        const q = ingPrevios.get(i.id);
        // Sin nombre no es un ingrediente que haya editado un equipo viejo (su normalizar siempre lo pone).
        if (!q || typeof i.nombre !== "string") return i;
        const o: Obj = { ...i };
        // La nota (preparación o envase: «picada en cubitos», «tarro de 397 g») sigue valiendo aunque
        // corrija la cantidad, la unidad o el nombre: el editor viejo conserva el id de cada fila.
        // El «≈» y «cómo lo dijo» no: describen la cantidad de antes.
        const igual = q.nombre === i.nombre && q.cantidad === i.cantidad && q.unidad === i.unidad;
        for (const k of CAMPOS_INGREDIENTE_NUEVOS)
          if ((igual || k === "nota") && !(k in o) && q[k] !== undefined) o[k] = q[k];
        return o;
      });
    }
    return out;
  });
}

// ---------- Esquema 3: «No se compra» ----------
//
// Los equipos con el esquema 2 (la versión de antes de «No se compra») no conocen esa categoría: su normalizar
// la cambia por «Otros» y, al guardar la colección entera, la borrarían de todas las recetas. Se repone por id
// de ingrediente cuando llega «Otros» y lo guardado era «No se compra», si el equipo viejo no cambió el nombre
// (si lo cambió y el nombre nuevo sigue siendo agua de la llave o hielo, también: `esNoSeCompra`).
// Si el equipo viejo eligió otra categoría a mano (Bebidas, Congelados) sin cambiar el nombre, se respeta. Si
// cambió el nombre y llega en Bebidas o Congelados, es su editor que adivinó la categoría por el nombre nuevo
// (no la eligió nadie): si sigue siendo agua de la llave o hielo, vuelve a «No se compra».

const NO_SE_COMPRA = "No se compra";

export function conservarNoSeCompra(previas: unknown, entrantes: unknown, esNoSeCompra: (nombre: string) => boolean = () => false): unknown {
  if (!Array.isArray(previas) || !Array.isArray(entrantes)) return entrantes;
  const porId = new Map<unknown, Obj>();
  for (const r of previas) if (esObj(r) && typeof r.id === "string") porId.set(r.id, r);
  return entrantes.map((r) => {
    if (!esObj(r) || !Array.isArray(r.ingredientes)) return r;
    const p = porId.get(r.id);
    if (!p || !Array.isArray(p.ingredientes)) return r;
    const previos = new Map<unknown, Obj>();
    for (const i of p.ingredientes) if (esObj(i) && typeof i.id === "string") previos.set(i.id, i);
    let cambio = false;
    const ingredientes = r.ingredientes.map((i) => {
      if (!esObj(i)) return i;
      const q = previos.get(i.id);
      if (!q || q.categoria !== NO_SE_COMPRA) return i;
      const mismoNombre = q.nombre === i.nombre;
      const sigue = typeof i.nombre === "string" && esNoSeCompra(i.nombre);
      if (i.categoria === "Otros") {
        if (!mismoNombre && !sigue) return i;
      } else if (i.categoria === "Bebidas" || i.categoria === "Congelados") {
        if (mismoNombre || !sigue) return i;
      } else return i;
      cambio = true;
      return { ...i, categoria: NO_SE_COMPRA };
    });
    return cambio ? { ...r, ingredientes } : r;
  });
}

// ---------- Esquema 4: «No es un alimento» en los ajustes ----------
//
// Lo marcado «No es un alimento» va en los ajustes de la familia (`textosIgnorados`). El normalizar de los equipos
// anteriores (también la versión publicada el 12 y 13 dic 2026, que manda el esquema 3) arma los ajustes campo por
// campo y lo descarta: al cambiar el PIN, el nombre o el tema lo borrarían (y el aviso de lo escrito a mano volvería
// a ofrecer todo). Un equipo viejo no puede ponerlo ni quitarlo, así que si falta y estaba, se repone tal cual.

export const CAMPOS_AJUSTES_NUEVOS = ["textosIgnorados"] as const;

export function conservarAjustesNuevos(previo: unknown, entrante: unknown): unknown {
  if (!esObj(previo) || !esObj(entrante)) return entrante;
  let out: Obj | null = null;
  for (const k of CAMPOS_AJUSTES_NUEVOS) if (!(k in entrante) && previo[k] !== undefined) (out ??= { ...entrante })[k] = previo[k];
  return out ?? entrante;
}

// ---------- Tabla: qué se repone según el esquema del equipo que guarda ----------
//
// Cada fila: la colección, el esquema que la trajo (los equipos con un esquema MENOR no la conocen) y la
// función que repone (lo guardado, lo que llega) → lo que se guarda. Se aplican en orden, todas las que
// correspondan: un equipo sin esquema (versión anterior a las recetas dictadas) recibe también las del 3 y el 4.
// Sólo se aplica si el equipo partió de la versión guardada (si no, el guardado igual termina en 409).
// La colección `alimentos` y `glosario` (esquema 3) no necesitan fila: los equipos anteriores no las leen ni las
// guardan, y su «reemplazar todo» sólo reemplaza las colecciones que trae.

export type Reponer = (previo: unknown, entrante: unknown) => unknown;
export interface FilaReponer {
  coleccion: "recetas" | "plan" | "ajustes";
  esquema: number;
  que: string;
  reponer: Reponer;
}

/** Arma la tabla (las funciones del plan y de las categorías vienen de lib/, que no se importa aquí). */
export function tablaReponer(f: { conservarItemsPlan: Reponer; conservarAlimentosPlan: Reponer; esNoSeCompra: (n: string) => boolean }): FilaReponer[] {
  return [
    { coleccion: "recetas", esquema: 2, que: "dudas, enlace al audio, «≈», «cómo lo dijo» y notas de ingrediente", reponer: conservarCamposNuevos },
    { coleccion: "plan", esquema: 2, que: "los espacios 2.º en adelante de cada comida", reponer: f.conservarItemsPlan },
    { coleccion: "recetas", esquema: 3, que: "la categoría «No se compra»", reponer: (p, e) => conservarNoSeCompra(p, e, f.esNoSeCompra) },
    { coleccion: "plan", esquema: 3, que: "el alimento de la casa de cada espacio", reponer: f.conservarAlimentosPlan },
    { coleccion: "ajustes", esquema: 4, que: "lo marcado «No es un alimento»", reponer: conservarAjustesNuevos },
  ];
}

/** Las colecciones que tienen algo que reponer (las demás se guardan tal cual llegan). */
export const COLECCIONES_REPONER = ["recetas", "plan", "ajustes"] as const;

/** Aplica las filas que corresponden a un equipo con `esquema` (0 si no lo manda). */
export function reponerSegunEsquema(tabla: FilaReponer[], coleccion: string, esquema: number, previo: unknown, entrante: unknown): unknown {
  let datos = entrante;
  for (const f of tabla) if (f.coleccion === coleccion && esquema < f.esquema) datos = f.reponer(previo, datos);
  return datos;
}
