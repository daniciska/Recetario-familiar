// Reglas de las tareas (quehaceres), puras: qué toca hoy, si está hecha, la referencia de sus estrellas y qué
// guardar al marcar o desmarcar (estrellas y, con 🐾 Regalones, la energía). Las usa components/VistaTareas.tsx;
// están aquí para probarlas sin navegador (pruebas/regalones/).

import type { EstadoApp, MovimientoEnergia, MovimientoEstrellas, Tarea } from "./datos/tipos";
import { ahoraEnSantiago, diaSemana } from "./fechas";
import { conEnergia, energiaAlEditar, esDeTarea, preguntarQuienHizo, regalonDe, sinEnergia, sinEnergiaQueNoVale, textoFestejo } from "./regalones";

/** ¿Le toca hoy? Las de una sola vez siempre se muestran (hasta que se limpian). */
export function tocaEn(t: Tarea, fecha: string): boolean {
  if (!t.repetir || t.repetir === "nunca") return true;
  if (t.repetir === "diaria") return true;
  return !!t.dias?.includes(diaSemana(fecha));
}

export function hechaEn(t: Tarea, fecha: string): boolean {
  return !t.repetir || t.repetir === "nunca" ? t.hecha : !!t.hechas?.includes(fecha);
}

export const esUnaVez = (t: Tarea) => !t.repetir || t.repetir === "nunca";

/** Referencia del movimiento de estrellas (y de energía) de un quehacer (por día si se repite). */
export const refDe = (t: Tarea, fecha: string) => (esUnaVez(t) ? t.id : `${t.id}|${fecha}`);

export function saldos(movs: MovimientoEstrellas[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of movs) m.set(x.miembroId, (m.get(x.miembroId) ?? 0) + x.cantidad);
  return m;
}

type EstadoTareas = Pick<EstadoApp, "miembros" | "estrellas" | "regalones" | "energia">;

/** Lo que hay que guardar al tocar la casilla de una tarea (cada función va en su `actualizar`). */
export type PlanMarcar =
  | { preguntar: true }
  | {
      preguntar: false;
      tareas: (l: Tarea[]) => Tarea[];
      /** Sin valor: no se toca (marcar una tarea sin estrellas). */
      estrellas?: (l: MovimientoEstrellas[]) => MovimientoEstrellas[];
      /** Sin valor: no se toca (nadie tiene regalón: exactamente como antes de los regalones). */
      energia?: (l: MovimientoEnergia[] | undefined) => MovimientoEnergia[];
      /**
       * Lo que de verdad se guarda en la energía, recién cuando la tarea quedó guardada, según lo que el equipo ve en
       * ese momento (`despues`: su estado de ese instante). null: nada. Al marcar: nada si la tarea ya no está hecha
       * (otro toque la desmarcó en el intertanto: si no, su energía quedaría guardada sin valer, y volvería a contar
       * al borrar la tarea). Al desmarcar: la energía de esa tarea que se ve en ese momento (también la de un toque
       * anterior que se guardó recién); si alguien la volvió a marcar en el intertanto, sólo la que se veía al tocar
       * (la de esa marca nueva se queda).
       */
      energiaAlGuardar?: (despues: Pick<EstadoApp, "tareas" | "energia">) => ((l: MovimientoEnergia[] | undefined) => MovimientoEnergia[]) | null;
      /** El regalón que ganó energía (para su festejo en pantalla, cuando la energía quedó guardada). */
      gana?: { regalonId: string; miembroId: string; nombre: string };
      /** El festejo completo («+2 ⭐ para Sofía · ⚡ +energía para Pudú»). */
      festejo?: string;
      /**
       * El festejo que se muestra al tiro, como siempre: el de las estrellas cuando nadie gana energía. Con regalón no
       * hay (el festejo completo sale cuando la tarea y la energía se guardaron: sin red no se festeja nada).
       */
      festejoEstrellas?: string;
    };

/**
 * Marcar o desmarcar `t` para `hoy`. «Quien pueda» pregunta quién la hizo si da estrellas o, con regalones, siempre
 * (`preguntar`). Con estrellas suma (o las devuelve al desmarcar con un movimiento en contra). Si quien la hizo tiene
 * regalón, le da energía; desmarcar se la quita. `ahora` y `nuevoId` vienen de afuera (deterministas en las pruebas).
 */
export function planMarcar(
  estado: EstadoTareas,
  t: Tarea,
  hoy: string,
  op: { quienId?: string; ahoraIso: string; nuevoId: (prefijo: string) => string },
): PlanMarcar {
  const ya = hechaEn(t, hoy);
  const ref = refDe(t, hoy);
  if (!ya && !op.quienId && preguntarQuienHizo(t, estado)) return { preguntar: true }; // "Quien pueda": hay que elegir quién la hizo
  const tareas = (l: Tarea[]) =>
    l.map((x) => {
      if (x.id !== t.id) return x;
      if (!x.repetir || x.repetir === "nunca") return { ...x, hecha: !ya };
      const hechas = new Set(x.hechas ?? []);
      if (ya) hechas.delete(hoy);
      else hechas.add(hoy);
      return { ...x, hechas: [...hechas].sort().slice(-60) };
    });
  const para = op.quienId ?? t.miembroId;
  if (ya) {
    // Desmarcar devuelve las estrellas con un movimiento en contra (queda en el historial: se ve
    // si alguien desmarcó lo de otro).
    const estrellas = (l: MovimientoEstrellas[]) => {
      const neto = new Map<string, number>();
      for (const m of l) if (m.ref === ref) neto.set(m.miembroId, (neto.get(m.miembroId) ?? 0) + m.cantidad);
      const devolver = [...neto].filter(([, n]) => n > 0);
      return [
        ...l,
        ...devolver.map(([miembroId, n]) => ({ id: op.nuevoId("est"), miembroId, cantidad: -n, motivo: `↩️ Desmarcó: ${t.titulo}`, fecha: op.ahoraIso, ref })),
      ];
    };
    // La energía se quita (de quien la haya ganado): sólo los movimientos de esta tarea que se ven aquí, para no
    // borrar uno que otro equipo anotó a la vez al marcarla (ver conEnergia). Si no hay ninguno, no se toca.
    const ids = new Set((estado.energia ?? []).filter((m) => m.ref === ref).map((m) => m.id));
    const energiaAlGuardar = (despues: Pick<EstadoApp, "tareas" | "energia">) => {
      const ahora = despues.tareas.find((x) => x.id === t.id);
      const ver = ahora && hechaEn(ahora, hoy) ? ids : new Set((despues.energia ?? []).filter((m) => m.ref === ref).map((m) => m.id));
      return ver.size ? (l: MovimientoEnergia[] | undefined) => sinEnergia(l, ref, ver) : null;
    };
    return {
      preguntar: false,
      tareas,
      estrellas,
      energiaAlGuardar,
      ...(ids.size ? { energia: (l: MovimientoEnergia[] | undefined) => sinEnergia(l, ref, ids) } : {}),
    };
  }
  const plan: Extract<PlanMarcar, { preguntar: false }> = { preguntar: false, tareas };
  const textos: string[] = [];
  if ((t.estrellas ?? 0) > 0 && para) {
    plan.estrellas = (l) => [...l, { id: op.nuevoId("est"), miembroId: para, cantidad: t.estrellas!, motivo: t.titulo, fecha: op.ahoraIso, ref }];
    const nombre = estado.miembros.find((m) => m.id === para)?.nombre;
    textos.push(`+${t.estrellas} ⭐${nombre ? ` para ${nombre}` : ""}`);
  }
  const reg = regalonDe(estado, para);
  // Sin regalón, las estrellas se festejan al tiro, como siempre. Con regalón, todo junto cuando se guardó.
  if (!reg && textos.length) plan.festejoEstrellas = textos[0];
  if (reg) {
    const id = op.nuevoId("ene");
    const energia = (l: MovimientoEnergia[] | undefined) => conEnergia(l, { id, miembroId: reg.miembroId, fecha: op.ahoraIso, ref });
    plan.energia = energia;
    plan.energiaAlGuardar = (despues) => {
      const ahora = despues.tareas.find((x) => x.id === t.id);
      return ahora && hechaEn(ahora, hoy) ? energia : null;
    };
    plan.gana = { regalonId: reg.id, miembroId: reg.miembroId, nombre: reg.nombre };
    textos.push(textoFestejo(reg.nombre));
  }
  if (textos.length) plan.festejo = textos.join(" · ");
  return plan;
}

/** Lo que hay que guardar al editar una tarea (EditorTarea → Guardar). */
export interface PlanEditar {
  limpio: Tarea;
  /** Mover las estrellas de hoy a la referencia nueva: [de, a]. */
  moverEstrellas: [string, string] | null;
  /** Mover la energía de hoy a la referencia nueva: [de, a] (va dentro de `energia`). */
  moverEnergia: [string, string] | null;
  /**
   * Todo lo que cambia en la energía (va en su `actualizar`, después de guardar la tarea): null si no se toca (no
   * cambia de una vez a repetida o al revés, o la tarea no tiene energía: sin regalones, exactamente como antes).
   */
  energia: ((l: MovimientoEnergia[] | undefined) => MovimientoEnergia[]) | null;
}

/**
 * Si pasa de "una vez" a repetirse (o al revés), lo hecho hoy sigue hecho y sus estrellas y su energía cambian de
 * referencia; si no, aparecería pendiente y se podría cobrar (o dar energía) dos veces. Una de "una vez" no guarda
 * cuándo se hizo: cuenta como de hoy si sus estrellas (o su energía, si no tiene estrellas) son de hoy.
 */
export function planEditar(estado: EstadoTareas, tarea: Tarea | undefined, f: Tarea, hoy: string): PlanEditar {
  const repetir = f.repetir ?? "nunca";
  const limpio: Tarea = {
    ...f,
    titulo: f.titulo.trim(),
    dias: repetir === "dias" ? [...(f.dias ?? [])].sort() : undefined,
    hechas: repetir === "nunca" ? undefined : (f.hechas ?? []),
    estrellas: f.estrellas || undefined,
  };
  let moverEstrellas: [string, string] | null = null;
  let moverEnergia: [string, string] | null = null;
  let energia: PlanEditar["energia"] = null;
  if (tarea && esUnaVez(tarea) !== esUnaVez(limpio)) {
    const refVieja = refDe(tarea, hoy);
    const mov = estado.estrellas.find((m) => m.ref === refVieja);
    const ene = estado.energia?.find((m) => m.ref === refVieja);
    const cuando = mov?.fecha ?? ene?.fecha;
    const hechaHoy = esUnaVez(tarea) ? tarea.hecha && (!cuando || ahoraEnSantiago(new Date(cuando)).fecha === hoy) : hechaEn(tarea, hoy);
    if (esUnaVez(limpio)) limpio.hecha = hechaHoy;
    else {
      limpio.hecha = false;
      if (hechaHoy && tocaEn(limpio, hoy)) limpio.hechas = [...new Set([...(limpio.hechas ?? []), hoy])].sort().slice(-60);
    }
    const sigueHecha = hechaEn(limpio, hoy) && tocaEn(limpio, hoy);
    if (mov && sigueHecha) moverEstrellas = [refVieja, refDe(limpio, hoy)];
    if (ene && sigueHecha) moverEnergia = [refVieja, refDe(limpio, hoy)];
    // Con regalones: la energía de la tarea (energiaAlEditar). De una vez a repetida, la de otros días con ref de
    // día (de cuando fue repetida antes) sigue valiendo si ese día queda en `hechas` (el historial de la tarea).
    if (estado.energia?.some((m) => esDeTarea(m, tarea.id))) {
      const suya = sinEnergiaQueNoVale(estado.energia, tarea).filter((m) => esDeTarea(m, tarea.id));
      const mover = moverEnergia;
      energia = (l) => energiaAlEditar(l, tarea, mover);
      if (!esUnaVez(limpio)) {
        const dias = suya
          .map((m) => m.ref!.slice(tarea.id.length + 1, tarea.id.length + 11))
          .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && d < hoy);
        if (dias.length) limpio.hechas = [...new Set([...(limpio.hechas ?? []), ...dias])].sort().slice(-60);
      }
    }
  }
  return { limpio, moverEstrellas, moverEnergia, energia };
}
