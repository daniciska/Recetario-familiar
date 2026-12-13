"use client";

import { useEffect, useMemo, useState } from "react";
import { useDatos } from "@/lib/store";
import { fechaLarga, type Ahora } from "@/lib/fechas";
import { iconoClima, type Clima } from "@/lib/hooks";
import { claveComida, sinTildes } from "@/lib/compras";
import { cuentasRegresivas, textoFaltan, type CuentaRegresiva } from "@/lib/eventos";
import { SIN_COLACION, TIPOS_COMIDA, emojiComida, nombresComida } from "@/lib/comidas";
import { alimentosDe, mapaAlimentos } from "@/lib/alimentos";
import type { TipoComida } from "@/lib/datos/tipos";
import { BotonIcono } from "./ui";

const PRIORIDAD: TipoComida[] = ["almuerzo", "cena", "desayuno", "once", "colacion"];

export default function BarraSuperior({
  ahora,
  clima,
  alIrAMenu,
}: {
  ahora: Ahora;
  clima: Clima | null;
  alIrAMenu: () => void;
}) {
  const { estado } = useDatos();
  const fecha = fechaLarga(ahora.fecha);
  const ci = clima ? iconoClima(clima.codigo) : null;

  // Qué se cocina hoy: almuerzo y cena primero (lo que más importa en la casa), después desayuno y
  // once, y la colación al último (a media mañana, casi nunca se cocina). "Sin colación" no cuenta: si
  // no, sería el titular o le quitaría el lugar a la once.
  const cuentas = useMemo(() => cuentasRegresivas(estado.eventos, ahora.fecha), [estado.eventos, ahora.fecha]);
  const recetas = new Map(estado.recetas.map((r) => [r.id, r]));
  const alimentos = mapaAlimentos(alimentosDe(estado));
  const hoyComidas = PRIORIDAD.map((id) => {
    const t = TIPOS_COMIDA.find((x) => x.id === id)!;
    const c = estado.plan[claveComida(ahora.fecha, id)];
    // Todos los ítems de la comida, en orden ("Charquicán · Ensalada · Fruta"); vacía o "Sin colación" no cuenta.
    const nombres = c ? nombresComida(c, recetas, alimentos) : [];
    if (nombres.every((n) => sinTildes(n) === sinTildes(SIN_COLACION))) return null;
    return { tipo: t, nombre: nombres.join(" · "), emoji: emojiComida(c, recetas, alimentos) ?? "🍴" };
  }).filter((x): x is NonNullable<typeof x> => !!x && !!x.nombre);
  const destacadas = hoyComidas.slice(0, 2);

  return (
    // Celular: una sola línea de unos 52 px (fecha y cuenta regresiva a la izquierda, clima a la derecha).
    // Sin reloj (el teléfono ya muestra la hora) ni «Hoy se cocina» (está en el bloque de hoy del
    // calendario y en el Menú).
    <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 px-3 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))] md:px-4 md:min-[56rem]:flex-nowrap md:pt-4 xl:gap-x-6 [@media(max-height:650px)]:md:pt-2 cel:flex-nowrap cel:gap-x-3 cel:px-seguro cel:pb-1 cel:pt-[max(0.375rem,env(safe-area-inset-top))]">
      {/* Hora y fecha. Sin min-w-0: nunca se achica bajo su contenido (si no cabe, la tarjeta de
          la comida baja a otra línea, como en el iPad vertical). En el celular sí: la fecha se corta. */}
      <div className="flex grow items-baseline gap-4 cel:min-w-0">
        <span className="num font-display text-5xl font-semibold leading-none tracking-tight md:text-6xl 2xl:text-7xl cel:hidden">
          {ahora.hora}
        </span>
        {/* Sin min-w-0: el mínimo es la palabra más larga ("septiembre"), así nunca se sale de su caja. */}
        <div className="grow leading-tight cel:min-w-0">
          <div className="text-xl font-extrabold text-balance first-letter:uppercase md:text-2xl xl:whitespace-nowrap 2xl:text-3xl cel:truncate cel:text-lg">{fecha}</div>
          <LineaCuentas cuentas={cuentas} familia={estado.ajustes.nombreFamilia} />
        </div>
      </div>

      {/* Clima */}
      {clima && ci && (
        <div className="flex shrink-0 items-center gap-2 rounded-3xl bg-superficie px-3 py-2 md:px-4 cel:gap-1 cel:rounded-2xl cel:py-1 cel:pl-2 cel:pr-2.5">
          <span className="text-3xl md:text-5xl cel:text-[1.375rem] cel:leading-none" aria-hidden>
            {ci.icono}
          </span>
          <div className="leading-tight">
            <div className="num text-2xl font-extrabold md:text-3xl cel:text-lg">{clima.actual}°</div>
            <div className="num text-sm font-bold text-tinta-suave max-sm:hidden md:text-base cel:hidden">
              {clima.max}° / {clima.min}°
              {clima.lluvia >= 30 && <span className="ml-1.5 whitespace-nowrap">💧{clima.lluvia}%</span>}
            </div>
          </div>
        </div>
      )}

      {/* Hoy se cocina */}
      <button
        type="button"
        onClick={alIrAMenu}
        className="flex min-w-0 flex-[1_1_10rem] items-center gap-2 md:flex-[1_1_14rem] rounded-3xl bg-acento-suave px-3 py-2 text-left transition active:scale-[0.99] md:gap-3 md:px-4 cel:hidden"
      >
        <span className="text-3xl md:text-4xl" aria-hidden>
          {destacadas[0]?.emoji ?? "🍳"}
        </span>
        <div className="min-w-0 leading-tight">
          <div className="truncate text-sm font-extrabold uppercase tracking-wide text-acento md:text-base">
            {destacadas[0] ? (
              <>
                <span className="md:max-xl:hidden">Hoy · </span>
                {destacadas[0].tipo.nombre}
              </>
            ) : (
              "Hoy se cocina"
            )}
          </div>
          {destacadas.length === 0 ? (
            <div className="truncate text-lg font-bold text-tinta-suave md:text-xl">Nada planificado · toca para elegir</div>
          ) : (
            <>
              <div className="line-clamp-2 text-xl font-extrabold leading-tight 2xl:text-2xl">{destacadas[0].nombre}</div>
              {destacadas[1] && (
                <div className="truncate text-base font-bold text-tinta-suave">
                  {destacadas[1].tipo.nombre}: {destacadas[1].nombre}
                </div>
              )}
            </>
          )}
        </div>
      </button>
    </header>
  );
}

/**
 * Bajo la fecha: las cuentas regresivas, una a la vez (rotan cada 8 s), o el nombre de la familia si no
 * hay. `w-0 min-w-full`: la línea ocupa el ancho de su columna (que crece hacia el espacio libre de la
 * fila) sin ensancharla, así el encabezado no se mueve al rotar; si no cabe, se corta con "…".
 */
function LineaCuentas({ cuentas, familia }: { cuentas: CuentaRegresiva[]; familia: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (cuentas.length < 2) return;
    const t = setInterval(() => setI((n) => n + 1), 8000);
    return () => clearInterval(t);
  }, [cuentas.length]);
  const c = cuentas.length ? cuentas[i % cuentas.length] : null;
  return (
    <div className="w-0 min-w-full truncate text-base font-bold text-tinta-suave md:text-xl cel:text-sm" title={c ? undefined : familia}>
      {c ? (
        <>
          {/* Primero cuánto falta: si el título no cabe, se corta el título y no los días. */}
          ⏳ <span className={c.dias <= 1 ? "text-acento" : undefined}>{mayuscula(textoFaltan(c.dias))}</span> · {c.evento.titulo}
        </>
      ) : (
        familia
      )}
    </div>
  );
}

const mayuscula = (t: string) => t.replace(/^(¡?)(.)/, (_, a: string, b: string) => a + b.toUpperCase());

/** Botón ⛶ (va en el riel lateral del tablet). */
export function PantallaCompleta() {
  const [puede, setPuede] = useState(false);
  const [activa, setActiva] = useState(false);
  useEffect(() => {
    setPuede(!!document.documentElement.requestFullscreen);
    const f = () => setActiva(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", f);
    return () => document.removeEventListener("fullscreenchange", f);
  }, []);
  if (!puede) return null;
  return (
    <BotonIcono
      etiqueta={activa ? "Salir de pantalla completa" : "Pantalla completa"}
      onClick={() =>
        activa ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})
      }
    >
      {activa ? "🗗" : "⛶"}
    </BotonIcono>
  );
}
