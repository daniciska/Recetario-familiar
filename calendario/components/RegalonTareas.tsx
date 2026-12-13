"use client";

// 🐾 Regalones en Tareas: la tarjeta de cada regalón (dibujo, nombre, barra de energía con su número y su estado).
// Tocarla le hace cariño: el dibujo reacciona y sale un mensaje corto. No guarda nada (no pide PIN en la pared).
// Al marcar una tarea que le da energía, salta y muestra «⚡ +energía» (useEnergiaGanada).
// Sin regalones no dibuja nada: Tareas queda igual que antes.

import { useEffect, useRef, useState } from "react";
import type { Miembro } from "@/lib/datos/tipos";
import { ANIMO_CORTO, nombreEsElAnimal, nombreLargoParaBurbuja, textoCarino, textoCarinoDurmiendo, textoSiguiente, type EstadoRegalon } from "@/lib/regalones";
import { useEnergiaGanada, useEstadoRegalon, useRegalones } from "@/lib/regalonesHooks";
import { COLOR_NIVEL, EMOJI_ANIMO } from "@/lib/regalonesDibujo";
import { DibujoRegalon } from "./RegalonDibujo";
import { cx } from "./ui";

/** Cuánto dura el cariño (la animación y el mensaje). */
export const CARINO_MS = 2400;

/** Pared (columna de la persona), lista (su filtro, pared o celular) o mini (celular, «Todos»). */
export type VarianteRegalon = "columna" | "lista" | "mini";

/** Barra de energía: el color según el nivel, siempre con el número al lado (no sólo color). */
export function BarraEnergia({ r, pista = "bg-superficie", className }: { r: EstadoRegalon; pista?: string; className?: string }) {
  return (
    <span className={cx("flex items-center gap-1.5", className)}>
      <span className={cx("h-2.5 min-w-0 flex-1 overflow-hidden rounded-full cel:h-2", pista)}>
        <span
          className="block h-full rounded-full transition-[width] duration-700 motion-reduce:transition-none"
          style={{ width: `${Math.max(4, r.energia)}%`, background: COLOR_NIVEL[r.nivel] }}
        />
      </span>
      <span className="num shrink-0 text-base font-extrabold leading-none cel:text-sm">⚡{r.energia}</span>
    </span>
  );
}

const fondoTarjeta = (color?: string) =>
  color ? { background: `color-mix(in srgb, ${color} 18%, var(--c-superficie-2))`, boxShadow: `inset 0 0 0 2px color-mix(in srgb, ${color} 45%, transparent)` } : undefined;

/**
 * `persona`: el nombre de su dueño, para el lector de pantalla («Bellotita, el regalón de Sofía: …»), que lee la frase
 * del ánimo, la energía y lo que viene (el aria-label reemplaza lo que se ve).
 */
export function TarjetaRegalon({
  miembroId,
  variante,
  color,
  persona,
}: {
  miembroId: string | undefined;
  variante: VarianteRegalon;
  color?: string;
  persona?: string;
}) {
  const r = useEstadoRegalon(miembroId);
  const gana = useEnergiaGanada(miembroId ?? "\u0000");
  const [carino, setCarino] = useState<number | null>(null);
  const veces = useRef(0);
  useEffect(() => {
    if (carino == null) return;
    const t = setTimeout(() => setCarino(null), CARINO_MS);
    return () => clearTimeout(t);
  }, [carino]);
  if (!r || !miembroId) return null;

  const { regalon, animal } = r;
  const nombre = regalon.nombre;
  // En las burbujas chicas (columna de la pared y celular en «Todos») un nombre largo no cabe: el cariño va sin él.
  const sinNombre = variante !== "lista" && nombreLargoParaBurbuja(nombre);
  const mensaje = carino == null ? null : r.durmiendo ? textoCarinoDurmiendo(nombre, sinNombre) : textoCarino(regalon.animal, nombre, carino, sinNombre);
  const siguiente = textoSiguiente(r.siguiente, nombre);
  const etiqueta = [
    `${nombre}, ${persona ? `el regalón de ${persona}` : "regalón"} (${animal.nombre.toLowerCase()}, ${r.etapa.nombre.toLowerCase()}): ${r.texto}`,
    `Energía ${r.energia} de 100.`,
    siguiente && `${siguiente}.`,
    "Tócalo para hacerle cariño.",
  ]
    .filter(Boolean)
    .join(" ");
  const dibujo = (clase: string) => (
    <DibujoRegalon
      animal={regalon.animal}
      etapa={r.etapa.id}
      detalles={r.detalles}
      animo={r.animo}
      carino={carino}
      gana={!!gana}
      className={cx("shrink-0", clase)}
    />
  );
  const comun = {
    type: "button" as const,
    onClick: () => setCarino(veces.current++),
    "aria-label": etiqueta,
    "data-regalon": regalon.id,
    "data-energia": r.energia,
    "data-animo": r.animo,
    style: fondoTarjeta(color),
  };
  // «+⚡» en la esquina del dibujo (no tapa el nombre); el texto completo va en el aviso de abajo.
  const ganada = gana && (
    <span
      aria-hidden
      key={gana.cuando}
      className="reg-sube pointer-events-none absolute left-0.5 top-0.5 z-10 whitespace-nowrap rounded-full bg-acento px-1.5 py-0.5 text-sm font-extrabold text-acento-tinta shadow-md"
    >
      +⚡
    </span>
  );
  const burbuja = (izquierda: string) =>
    mensaje && (
      <span
        role="status"
        className={cx(
          "reg-burbuja pointer-events-none absolute inset-y-1 right-1 z-10 flex items-center rounded-xl bg-superficie px-2.5 font-extrabold leading-tight text-tinta shadow-lg",
          izquierda,
        )}
      >
        {/* Si igual no cupiera, se corta en 3 líneas (no se sale de la burbuja). */}
        <span className="line-clamp-3 overflow-hidden">{mensaje}</span>
      </span>
    );

  if (variante === "columna")
    return (
      <button {...comun} className="relative flex w-full min-w-0 items-center gap-2 rounded-2xl p-1.5 pr-2 text-left transition active:scale-[0.98]">
        {dibujo("size-16")}
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-1">
            <span className="min-w-0 flex-1 truncate text-lg font-extrabold leading-tight">{nombre}</span>
            <span className="shrink-0 text-lg leading-none" aria-hidden>
              {EMOJI_ANIMO[r.animo]}
            </span>
          </span>
          <BarraEnergia r={r} className="my-1" />
          <span className="block text-base font-bold leading-tight text-tinta-suave">{ANIMO_CORTO[r.animo]}</span>
        </span>
        {burbuja("left-[4.5rem] text-base")}
        {ganada}
      </button>
    );

  if (variante === "mini")
    return (
      <button {...comun} className="relative flex min-h-16 w-full min-w-0 items-center gap-1.5 rounded-xl p-1 pr-2 text-left transition active:scale-[0.98]">
        {dibujo("size-14")}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-extrabold leading-tight">{nombre}</span>
          <BarraEnergia r={r} className="my-0.5" />
          <span className="block text-sm font-bold leading-tight text-tinta-suave">{ANIMO_CORTO[r.animo]}</span>
        </span>
        {burbuja("left-1 text-sm")}
        {ganada}
      </button>
    );

  return (
    <button {...comun} className="relative flex w-full min-w-0 items-center gap-3 rounded-2xl p-2 pr-3 text-left transition active:scale-[0.99] cel:gap-2.5 cel:rounded-xl cel:p-1.5 cel:pr-2.5">
      {dibujo("size-24 cel:size-[4.5rem]")}
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-xl font-extrabold leading-tight cel:text-lg">{nombre}</span>
          <span className="shrink-0 text-base font-bold text-tinta-suave cel:text-sm">
            {/* Con el nombre sugerido igual al animal («Pudú») no se repite: «Pudú · cría». */}
            {nombreEsElAnimal(nombre, regalon.animal) ? r.etapa.nombre.toLowerCase() : `${animal.corto} · ${r.etapa.nombre.toLowerCase()}`}
          </span>
        </span>
        <BarraEnergia r={r} className="my-1" />
        <span className="block text-lg font-bold leading-snug cel:text-[0.9375rem]">{r.texto}</span>
        {siguiente && <span className="mt-0.5 block text-base text-tinta-suave cel:text-sm">🎁 {siguiente}</span>}
      </span>
      {burbuja("left-[6.75rem] text-lg cel:left-[5.25rem] cel:text-base")}
      {ganada}
    </button>
  );
}

/**
 * Celular, «Todos»: los regalones de la familia, compactos (dos por fila). Con 3 o más, en el celular van en una sola
 * fila que se desliza de lado (si no, en un celular chico casi no se verían las tareas). Sin regalones, nada.
 */
export function RegalonesDeHoy({ miembros }: { miembros: Miembro[] }) {
  const { activos } = useRegalones();
  const con = miembros.filter((m) => activos.some((r) => r.miembroId === m.id));
  if (!con.length) return null;
  const fila = con.length >= 3;
  return (
    <div
      data-regalones-fila={fila || undefined}
      className={cx(
        "grid gap-2",
        con.length > 1 && "grid-cols-2",
        fila &&
          "cel:flex cel:snap-x cel:snap-mandatory cel:overflow-x-auto cel:overscroll-x-contain cel:[scrollbar-width:none]",
      )}
    >
      {con.map((m) => (
        <div key={m.id} className={cx("min-w-0", fila && "cel:w-[9.25rem] cel:shrink-0 cel:snap-start")}>
          <TarjetaRegalon miembroId={m.id} variante="mini" color={m.color} persona={m.nombre} />
        </div>
      ))}
    </div>
  );
}
