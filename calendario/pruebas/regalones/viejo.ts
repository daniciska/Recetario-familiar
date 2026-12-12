// Lo que hacía Tareas en la versión publicada el 12 dic 2026 (antes de los regalones), copiado de
// components/VistaTareas.tsx (commit 3f12545) y puesto como funciones puras, para comprobar que sin regalones
// marcar y editar hacen exactamente lo mismo que antes (pruebas/regalones/logica.test.ts).
import type { EstadoApp, MovimientoEstrellas, Tarea } from "@/lib/datos/tipos";
import { ahoraEnSantiago } from "@/lib/fechas";
import { hechaEn, refDe, tocaEn } from "@/lib/tareas";

type Plan =
  | { preguntar: true }
  | { preguntar: false; tareas: (l: Tarea[]) => Tarea[]; estrellas?: (l: MovimientoEstrellas[]) => MovimientoEstrellas[]; festejo?: string };

export function viejoMarcar(
  estado: Pick<EstadoApp, "miembros">,
  t: Tarea,
  hoy: string,
  op: { quienId?: string; ahoraIso: string; nuevoId: (p: string) => string },
): Plan {
  const { quienId, ahoraIso, nuevoId } = op;
  const miembros = new Map(estado.miembros.map((m) => [m.id, m]));
  const ya = hechaEn(t, hoy);
  const ref = refDe(t, hoy);
  if (!ya && (t.estrellas ?? 0) > 0 && !t.miembroId && !quienId && estado.miembros.length > 0) {
    return { preguntar: true };
  }
  const plan: Extract<Plan, { preguntar: false }> = {
    preguntar: false,
    tareas: (l) =>
      l.map((x) => {
        if (x.id !== t.id) return x;
        if (!x.repetir || x.repetir === "nunca") return { ...x, hecha: !ya };
        const hechas = new Set(x.hechas ?? []);
        if (ya) hechas.delete(hoy);
        else hechas.add(hoy);
        return { ...x, hechas: [...hechas].sort().slice(-60) };
      }),
  };
  const para = quienId ?? t.miembroId;
  if (ya) {
    plan.estrellas = (l) => {
      const neto = new Map<string, number>();
      for (const m of l) if (m.ref === ref) neto.set(m.miembroId, (neto.get(m.miembroId) ?? 0) + m.cantidad);
      const devolver = [...neto].filter(([, n]) => n > 0);
      return [
        ...l,
        ...devolver.map(([miembroId, n]) => ({ id: nuevoId("est"), miembroId, cantidad: -n, motivo: `↩️ Desmarcó: ${t.titulo}`, fecha: ahoraIso, ref })),
      ];
    };
  } else if ((t.estrellas ?? 0) > 0 && para) {
    plan.estrellas = (l) => [...l, { id: nuevoId("est"), miembroId: para, cantidad: t.estrellas!, motivo: t.titulo, fecha: ahoraIso, ref }];
    const nombre = miembros.get(para)?.nombre;
    plan.festejo = `+${t.estrellas} ⭐${nombre ? ` para ${nombre}` : ""}`;
  }
  return plan;
}

export function viejoEditar(estado: Pick<EstadoApp, "estrellas">, tarea: Tarea | undefined, f: Tarea, hoy: string) {
  const repetir = f.repetir ?? "nunca";
  const limpio: Tarea = {
    ...f,
    titulo: f.titulo.trim(),
    dias: repetir === "dias" ? [...(f.dias ?? [])].sort() : undefined,
    hechas: repetir === "nunca" ? undefined : (f.hechas ?? []),
    estrellas: f.estrellas || undefined,
  };
  let mover: [string, string] | null = null;
  const unaVez = (t: Tarea) => !t.repetir || t.repetir === "nunca";
  if (tarea && unaVez(tarea) !== unaVez(limpio)) {
    const refVieja = refDe(tarea, hoy);
    const mov = estado.estrellas.find((m) => m.ref === refVieja);
    const hechaHoy = unaVez(tarea) ? tarea.hecha && (!mov || ahoraEnSantiago(new Date(mov.fecha)).fecha === hoy) : hechaEn(tarea, hoy);
    if (unaVez(limpio)) limpio.hecha = hechaHoy;
    else {
      limpio.hecha = false;
      if (hechaHoy && tocaEn(limpio, hoy)) limpio.hechas = [...new Set([...(limpio.hechas ?? []), hoy])].sort().slice(-60);
    }
    if (mov && hechaEn(limpio, hoy) && tocaEn(limpio, hoy)) mover = [refVieja, refDe(limpio, hoy)];
  }
  return { limpio, mover };
}
