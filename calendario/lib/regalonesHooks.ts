"use client";

// 🐾 Regalones: lo que necesitan las pantallas (hooks de React sobre lib/regalones.ts, que es la lógica pura).
//
//   const { activos, de, hay } = useRegalones();          // los regalones de personas que existen
//   const r = useEstadoRegalon(miembroId);                 // EstadoRegalon | null: energía, nivel, ánimo, texto, etapa…
//   const g = useEnergiaGanada(miembroId);                 // { cuando, nombre } un rato después de ganar energía aquí
//   const { adoptar, cambiar, quitar } = useAccionesRegalones();   // escriben (el PIN lo pide quien llama: proteger)
//
// Apagado (nadie con regalón): `hay` es false y nada de esto escribe ni muestra algo.

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { AnimalRegalon, Regalon } from "./datos/tipos";
import { nuevoId } from "./ejemplo";
import { useDatos } from "./store";
import { conAdoptado, conCambio, estadoRegalon, regalonesActivos, sinEnergiaDe, sinRegalon, type EstadoRegalon } from "./regalones";

// ---------- Reloj de minutos ----------

/**
 * La hora (ms) que se actualiza cada minuto (la energía cambia a medianoche y el sueño en el horario de noche: no
 * hace falta cada segundo). Al volver a la app se pone al día.
 */
export function useMinuto(): number {
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const programar = () => {
      setAhora(Date.now());
      t = setTimeout(programar, 60_000 - (Date.now() % 60_000) + 50);
    };
    t = setTimeout(programar, 60_000 - (Date.now() % 60_000) + 50);
    const alVolver = () => document.visibilityState === "visible" && setAhora(Date.now());
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearTimeout(t);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, []);
  return ahora;
}

// ---------- Leer ----------

/** Los regalones activos (de personas que existen, uno por persona). `hay`: false = apagado, no se muestra nada. */
export function useRegalones(): { activos: Regalon[]; de: (miembroId: string | undefined) => Regalon | undefined; hay: boolean } {
  const { estado } = useDatos();
  return useMemo(() => {
    const activos = regalonesActivos(estado);
    const porPersona = new Map(activos.map((r) => [r.miembroId, r]));
    return { activos, de: (id) => (id ? porPersona.get(id) : undefined), hay: activos.length > 0 };
  }, [estado]);
}

/**
 * El regalón de una persona ahora: energía (0–100), nivel, si duerme (horario de noche), ánimo, frase, tareas de hoy
 * y totales, etapa, detalles ganados y lo próximo. null si no tiene. `ahora` (ms) es opcional (por omisión, un reloj
 * de minutos).
 */
export function useEstadoRegalon(miembroId: string | undefined, ahora?: number): EstadoRegalon | null {
  const { estado } = useDatos();
  const minuto = useMinuto();
  const t = ahora ?? minuto;
  return useMemo(() => {
    const r = miembroId ? regalonesActivos(estado).find((x) => x.miembroId === miembroId) : undefined;
    return r ? estadoRegalon(r, estado.energia ?? [], estado.ajustes, t) : null;
  }, [estado, miembroId, t]);
}

// ---------- Festejo al ganar energía ----------

export interface EnergiaGanada {
  regalonId: string;
  miembroId: string;
  nombre: string;
  /** Date.now() de cuando se ganó (para que la animación se reinicie si gana otra vez). */
  cuando: number;
}

/** Cuánto dura el festejo (igual que el «+2 ⭐» de Tareas). */
export const FESTEJO_MS = 2500;

let ultima: EnergiaGanada | null = null;
const oyentes = new Set<() => void>();

/** Lo llama Tareas al marcar una tarea que le da energía a un regalón (en este equipo). */
export function avisarEnergia(g: Omit<EnergiaGanada, "cuando">): void {
  ultima = { ...g, cuando: Date.now() };
  oyentes.forEach((f) => f());
}

/**
 * La última energía ganada en este equipo (de esa persona, si se da `miembroId`) durante FESTEJO_MS; si no, null.
 * Sirve para que el dibujo salte o brille al marcar una tarea.
 */
export function useEnergiaGanada(miembroId?: string): EnergiaGanada | null {
  const g = useSyncExternalStore(
    (cb) => {
      oyentes.add(cb);
      return () => oyentes.delete(cb);
    },
    () => ultima,
    () => null,
  );
  const [, refrescar] = useState(0);
  const vigente = !!g && (!miembroId || g.miembroId === miembroId) && Date.now() - g.cuando < FESTEJO_MS;
  useEffect(() => {
    if (!vigente || !g) return;
    const t = setTimeout(() => refrescar((n) => n + 1), Math.max(0, FESTEJO_MS - (Date.now() - g.cuando)) + 20);
    return () => clearTimeout(t);
  }, [vigente, g]);
  return vigente ? g : null;
}

// ---------- Escribir (Familia → 🐾 Regalones) ----------

/**
 * Adoptar, cambiar y quitar. Devuelven lo mismo que `actualizar` (false si no se pudo guardar). Proteger con el PIN
 * de la pared lo hace la pantalla (`proteger(() => adoptar(…))`), igual que los demás cambios. Hacerle cariño no
 * escribe nada (no necesita PIN).
 */
export function useAccionesRegalones() {
  const { estado, actualizar } = useDatos();
  const adoptar = useCallback(
    (miembroId: string, animal: AnimalRegalon, nombre: string) =>
      actualizar("regalones", (l) => conAdoptado(l, { id: nuevoId("reg"), miembroId, animal, nombre, desde: new Date().toISOString() })),
    [actualizar],
  );
  const cambiar = useCallback(
    (id: string, cambios: { nombre?: string; animal?: AnimalRegalon }) => actualizar("regalones", (l) => conCambio(l, id, cambios)),
    [actualizar],
  );
  /** Quita el regalón y su energía (si la persona adopta otro después, parte de cero). */
  const quitar = useCallback(
    async (miembroId: string) => {
      const ok = await actualizar("regalones", (l) => sinRegalon(l, miembroId));
      if (ok && estado.energia?.some((m) => m.miembroId === miembroId)) await actualizar("energia", (l) => sinEnergiaDe(l, miembroId));
      return ok;
    },
    [actualizar, estado.energia],
  );
  return { adoptar, cambiar, quitar };
}
