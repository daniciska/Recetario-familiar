"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { Miembro } from "@/lib/datos/tipos";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variante = "primario" | "suave" | "fantasma" | "peligro";

export function Boton({
  variante = "suave",
  grande,
  apilado,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante;
  grande?: boolean;
  /** Celular: ícono arriba y una palabra corta abajo (p. ej. «↻» y «Repetir»), angosto como un botón de barra. */
  apilado?: boolean;
}) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-2xl font-bold transition active:scale-[0.97] disabled:opacity-40",
        // Celular: 44 px (48 el grande) con letra de 17 (18), como los botones de una app de teléfono.
        // El fantasma (sin fondo, p. ej. «Cancelar») con menos relleno: no se ve y deja lugar en los pies.
        grande
          ? "min-h-16 px-6 text-xl cel:min-h-12 cel:gap-1.5 cel:px-5"
          : cx(
              "min-h-12 px-4 text-lg cel:min-h-11 cel:min-w-11",
              apilado ? "cel:flex-col cel:gap-0 cel:px-1.5" : variante === "fantasma" ? "cel:gap-1.5 cel:px-2" : "cel:gap-1.5 cel:px-3.5",
            ),
        variante === "primario" && "bg-acento text-acento-tinta shadow-sm",
        variante === "suave" && "bg-superficie-2 text-tinta",
        variante === "fantasma" && "text-tinta-suave",
        variante === "peligro" && "bg-red-600/10 text-red-700 noche:text-red-300",
        className,
      )}
    />
  );
}

export function BotonIcono({
  etiqueta,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { etiqueta: string }) {
  return (
    <button
      type="button"
      aria-label={etiqueta}
      title={etiqueta}
      {...props}
      className={cx(
        "inline-flex size-12 shrink-0 items-center justify-center rounded-2xl bg-superficie-2 text-2xl transition active:scale-95 cel:size-11 cel:rounded-xl",
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * Clases de `TextoQueCabe`, escritas completas (Tailwind sólo genera las que ve en el código). La medida es
 * lo que ocupa el texto largo más ancho de ese tipo en los títulos del celular: a 20 px (Fredoka semibold)
 * «23–29 nov» 94 px, «30 nov–6 dic» 114 px, «Septiembre 2026» 153 px; a 13 px (Nunito bold) «Esta semana»
 * 77 px y «↩ Volver a esta semana» 148 px.
 */
const CABE = {
  "4.875rem": ["@max-[4.875rem]:hidden", "hidden @max-[4.875rem]:inline"],
  "6rem": ["@max-[6rem]:hidden", "hidden @max-[6rem]:inline"],
  "7.25rem": ["@max-[7.25rem]:hidden", "hidden @max-[7.25rem]:inline"],
  "9.25rem": ["@max-[9.25rem]:hidden", "hidden @max-[9.25rem]:inline"],
  "9.75rem": ["@max-[9.75rem]:hidden", "hidden @max-[9.75rem]:inline"],
} as const;

/**
 * Título del celular que, si no cabe, se cambia por uno más corto («9–15 nov» → «9–15»), en vez de
 * cortarse con «…» (con `corto` vacío, desaparece). Es CSS (consulta de contenedor), así que no salta al
 * cargar: el que lo usa pone `@container` en el elemento que da el ancho. Sin consultas de contenedor
 * (iOS < 16) queda el largo.
 */
export function TextoQueCabe({ largo, corto, minimo, className }: { largo: string; corto: string; minimo: keyof typeof CABE; className?: string }) {
  if (largo === corto) return <span className={cx("max-w-full truncate", className)}>{largo}</span>;
  return (
    <>
      <span className={cx("max-w-full truncate", CABE[minimo][0], className)}>{largo}</span>
      {corto && (
        <span aria-hidden className={cx("max-w-full truncate", CABE[minimo][1], className)}>
          {corto}
        </span>
      )}
    </>
  );
}

/** Ventana emergente: hoja inferior en el teléfono, centrada en el tablet. */
export function Modal({
  titulo,
  tituloCorto,
  alCerrar,
  children,
  pie,
  ancho = "max-w-2xl",
}: {
  titulo: string;
  /** Título para el celular (una sola línea); en el tablet se ve `titulo`. */
  tituloCorto?: string;
  alCerrar: () => void;
  children: React.ReactNode;
  pie?: React.ReactNode;
  ancho?: string;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && alCerrar();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [alCerrar]);
  // Se cierra con un toque que empieza Y termina afuera: no al soltar afuera algo que se empezó adentro (p. ej.
  // al seleccionar el texto de un campo y levantar el dedo fuera de la ventana).
  const tocoAfuera = useRef(false);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 md:items-center md:p-6"
      onPointerDown={(e) => {
        tocoAfuera.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && tocoAfuera.current) alCerrar();
        tocoAfuera.current = false;
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        onClick={(e) => e.stopPropagation()}
        className={cx(
          "aparecer flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-superficie shadow-2xl md:rounded-3xl",
          ancho,
        )}
      >
        {/* Celular: encabezado de 52 px con el título (20 px) en una línea y el ✕ sin fondo. */}
        <div className="flex items-center gap-3 border-b border-borde px-5 py-4 cel:gap-2 cel:py-1 cel:pl-[max(1rem,env(safe-area-inset-left))] cel:pr-[max(0.5rem,env(safe-area-inset-right))]">
          <h2 className="flex-1 font-display text-2xl font-semibold cel:min-w-0 cel:truncate">
            {tituloCorto ? (
              <>
                <span className="cel:hidden">{titulo}</span>
                <span className="hidden cel:inline">{tituloCorto}</span>
              </>
            ) : (
              titulo
            )}
          </h2>
          <BotonIcono etiqueta="Cerrar" onClick={alCerrar} className="cel:bg-transparent cel:text-xl cel:text-tinta-suave">
            ✕
          </BotonIcono>
        </div>
        {/* Sin pie, el final del contenido deja la zona segura de abajo (la barra de inicio del iPhone). */}
        <div className={cx("desliza flex-1 overflow-y-auto px-5 py-5 cel:px-seguro cel:py-4", !pie && "cel:pb-[max(1rem,env(safe-area-inset-bottom))]")}>
          {children}
        </div>
        {/* Teléfono angosto (≤ 352 px, p. ej. 320): los botones del pie con letra de 15 px y menos relleno, para
            que «Borrar · Cancelar · Guardar» o «Cancelar · Mandar 35 a la lista» quepan en una fila. */}
        {pie && (
          <div data-pie-ventana="" className="flex flex-wrap items-center justify-end gap-3 border-t border-borde px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] cel:gap-2 cel:px-seguro cel:pt-2.5 cel:pb-[max(0.625rem,env(safe-area-inset-bottom))] cel:max-[22rem]:[&_button]:px-2.5 cel:max-[22rem]:[&_button]:text-[0.9375rem]">
            {pie}
          </div>
        )}
      </div>
    </div>
  );
}

export function Campo({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm">{etiqueta}</span>
      {children}
    </label>
  );
}

/** En el celular, 44 px de alto con letra de 17 (16 o más: el iPhone no se acerca al enfocar). */
export const claseInput =
  "w-full min-h-13 rounded-2xl border-2 border-borde bg-fondo px-4 py-2.5 text-lg text-tinta outline-none focus:border-acento cel:min-h-11 cel:rounded-xl cel:px-3 cel:py-2";

export function Entrada(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(claseInput, props.className)} />;
}

export function Selector(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(claseInput, "appearance-auto", props.className)} />;
}

export function AreaTexto({ crece, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { crece?: boolean }) {
  if (crece) return <AreaQueCrece {...props} />;
  return <textarea rows={3} {...props} className={cx(claseInput, props.className)} />;
}

/**
 * Caja de texto que crece con lo escrito (sin barra propia: en el celular no queda un scroll dentro del scroll).
 * `rows` es el alto mínimo. Con `field-sizing: content` lo hace el navegador; si no lo tiene, se mide aquí.
 */
function AreaQueCrece(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const medir = () => {
    const t = ref.current;
    if (!t || CSS.supports?.("field-sizing", "content")) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`;
  };
  useLayoutEffect(medir, [props.value]);
  useEffect(() => {
    const t = ref.current;
    if (!t || typeof ResizeObserver === "undefined") return;
    // Al cambiar el ancho (girar el teléfono) cambia cuántas líneas ocupa.
    let ancho = t.clientWidth;
    const ro = new ResizeObserver(() => {
      if (t.clientWidth === ancho) return;
      ancho = t.clientWidth;
      medir();
    });
    ro.observe(t);
    return () => ro.disconnect();
  }, []);
  return (
    <textarea
      rows={2}
      {...props}
      ref={ref}
      className={cx(claseInput, "resize-none overflow-hidden [field-sizing:content]", props.className)}
      style={{ minHeight: `calc(${props.rows ?? 2}lh + 1.25rem + 4px)`, ...props.style }}
    />
  );
}

/** Botones segmentados (Día / Semana / Mes, etc.) */
export function Segmentos<T extends string>({
  opciones,
  valor,
  alCambiar,
  lleno,
  className,
}: {
  opciones: { valor: T; texto: string }[];
  valor: T;
  alCambiar: (v: T) => void;
  /** En el celular, a todo el ancho con las opciones del mismo ancho. */
  lleno?: boolean;
  className?: string;
}) {
  return (
    <div className={cx("inline-flex rounded-2xl bg-superficie-2 p-1 cel:rounded-xl cel:p-0.5", lleno && "cel:flex cel:w-full", className)}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={o.valor === valor}
          onClick={() => alCambiar(o.valor)}
          className={cx(
            // Teléfono: al menos 44 px de ancho también («Sí» solo quedaba en 39).
            "min-h-11 rounded-xl px-4 text-lg font-bold transition cel:min-w-11 cel:rounded-[0.625rem] cel:px-3",
            lleno && "cel:flex-1",
            o.valor === valor ? "bg-superficie text-tinta shadow-sm" : "text-tinta-suave",
          )}
        >
          {o.texto}
        </button>
      ))}
    </div>
  );
}

/**
 * Sub-pestañas de una vista (Recetas: «🍲 Recetas · 6», «🥛 Alimentos · 17» y «📖 Palabras · 0»). En el celular
 * van a todo el ancho, del mismo ancho cada una; si no cabe el nombre con la cuenta (320 px con tres), la cuenta pasa
 * abajo y el emoji se esconde (consulta de contenedor), sin cortar el nombre.
 */
export function SubPestanas<T extends string>({
  opciones,
  valor,
  alCambiar,
  etiqueta,
  className,
}: {
  opciones: { valor: T; nombre: string; emoji: string; n: number; controla?: string }[];
  valor: T;
  alCambiar: (v: T) => void;
  etiqueta: string;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={etiqueta}
      // Contenedor sólo en el celular (a todo el ancho): en la pared el ancho sale de lo que dice.
      className={cx("inline-flex shrink-0 gap-1 rounded-2xl bg-superficie-2 p-1 cel:flex cel:w-full cel:gap-0.5 cel:rounded-xl cel:p-0.5 cel:@container", className)}
    >
      {opciones.map((o) => {
        const activa = o.valor === valor;
        return (
          <button
            key={o.valor}
            type="button"
            role="tab"
            id={`pestana-${o.valor}`}
            aria-selected={activa}
            aria-controls={o.controla}
            tabIndex={activa ? 0 : -1}
            onClick={() => alCambiar(o.valor)}
            onKeyDown={(e) => {
              // Flechas: la pestaña de al lado (como las pestañas de un sistema).
              const i = opciones.findIndex((x) => x.valor === valor);
              const j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -2;
              if (j < -1) return;
              const sig = opciones[(j + opciones.length) % opciones.length];
              e.preventDefault();
              alCambiar(sig.valor);
              document.getElementById(`pestana-${sig.valor}`)?.focus();
            }}
            // En el celular: cada una del ancho de lo que dice (flex-auto) y sin el emoji (salvo con más de 28rem),
            // así «Alimentos · 17» no baja a dos líneas; a 320 px, la letra un poco más chica.
            className={cx(
              "flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-x-1.5 rounded-xl px-4 text-lg font-bold leading-tight transition cel:flex-auto cel:gap-x-1 cel:rounded-[0.625rem] cel:px-1.5 cel:py-1 cel:text-[0.9375rem] cel:@max-[20rem]:text-[0.875rem]",
              activa ? "bg-superficie text-tinta shadow-sm" : "text-tinta-suave",
            )}
          >
            <span className="whitespace-nowrap">
              <span aria-hidden className="mr-1.5 cel:mr-1 cel:@max-[28rem]:hidden">
                {o.emoji}
              </span>
              {o.nombre}
            </span>
            <span className="num whitespace-nowrap font-bold text-tinta-suave">· {o.n}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Contador({
  valor,
  alCambiar,
  min = 1,
  max = 30,
  etiqueta,
}: {
  valor: number;
  alCambiar: (v: number) => void;
  min?: number;
  max?: number;
  /** Qué se cuenta («porciones»): los botones se llaman «Menos porciones» y «Más porciones». */
  etiqueta?: string;
}) {
  // Un valor que ya viene fuera del rango (p. ej. guardado con otro tope) no salta al otro extremo al tocar.
  return (
    <div className="inline-flex items-center gap-2 cel:gap-1" role={etiqueta ? "group" : undefined} aria-label={etiqueta ? `${etiqueta}: ${valor}` : undefined}>
      <BotonIcono etiqueta={etiqueta ? `Menos ${etiqueta}` : "Menos"} onClick={() => alCambiar(valor <= min ? valor : valor - 1)}>
        −
      </BotonIcono>
      <span className="num min-w-10 text-center text-2xl font-extrabold" aria-live={etiqueta ? "polite" : undefined}>
        {valor}
      </span>
      <BotonIcono etiqueta={etiqueta ? `Más ${etiqueta}` : "Más"} onClick={() => alCambiar(valor >= max ? valor : valor + 1)}>
        +
      </BotonIcono>
    </div>
  );
}

export function Avatar({ miembro, tam = "md" }: { miembro: Miembro; tam?: "sm" | "md" | "lg" }) {
  const t = tam === "sm" ? "size-7 text-base" : tam === "lg" ? "size-16 text-4xl cel:size-11 cel:text-2xl" : "size-10 text-2xl cel:size-8 cel:text-lg";
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full", t)}
      style={{ background: miembro.color }}
      title={miembro.nombre}
    >
      <span aria-hidden>{miembro.emoji}</span>
    </span>
  );
}

/** Chip para elegir personas (varias a la vez). */
export function ChipMiembro({
  miembro,
  activo,
  onClick,
}: {
  miembro: Miembro;
  activo: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={cx(
        "inline-flex min-h-12 items-center gap-2 rounded-full border-[3px] py-1 pl-1 pr-4 text-lg font-bold transition active:scale-95 cel:min-h-11 cel:gap-1.5 cel:border-2 cel:pr-3 cel:text-base",
        activo ? "text-tinta" : "border-transparent bg-superficie-2 text-tinta-suave opacity-70",
      )}
      style={activo ? { borderColor: miembro.color, background: `color-mix(in srgb, ${miembro.color} 30%, var(--c-superficie))` } : undefined}
    >
      <Avatar miembro={miembro} tam="sm" />
      {miembro.nombre}
    </button>
  );
}

export function Vacio({ emoji, texto, children }: { emoji: string; texto: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-tinta-suave cel:gap-2 cel:py-8">
      <span className="text-6xl">{emoji}</span>
      <p className="text-xl cel:text-base">{texto}</p>
      {children}
    </div>
  );
}

export function Casilla({ marcada, color }: { marcada: boolean; color?: string }) {
  return (
    <span
      className={cx(
        "inline-flex size-10 shrink-0 items-center justify-center rounded-xl border-[3px] text-2xl font-black transition cel:size-7 cel:rounded-lg cel:border-2 cel:text-base",
        marcada ? "border-ok bg-ok text-white" : "border-borde bg-superficie",
      )}
      style={!marcada && color ? { borderColor: color } : undefined}
      aria-hidden
    >
      {marcada ? "✓" : ""}
    </span>
  );
}

const HORAS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
/** Propia (sin el px-4 de claseInput ni la flecha nativa) para que "09" quepa entero en el teléfono. */
const claseHora =
  "num min-h-13 w-auto min-w-0 flex-1 appearance-none rounded-2xl border-2 border-borde bg-fondo px-1 py-2.5 text-center text-xl font-bold text-tinta outline-none focus:border-acento disabled:opacity-60 cel:min-h-11 cel:rounded-xl cel:py-1.5";
const MINUTOS = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));

/** Hora en formato 24 h (independiente del idioma del tablet). */
export function SelectorHora({
  valor,
  alCambiar,
  opcional,
  etiqueta,
}: {
  valor?: string;
  alCambiar: (v: string | undefined) => void;
  opcional?: boolean;
  etiqueta: string;
}) {
  const [h, m] = valor ? valor.split(":") : ["", ""];
  const mm = MINUTOS.includes(m) ? m : m ? m : "00";
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={etiqueta}>
      <select
        aria-label={`${etiqueta}: hora`}
        className={claseHora}
        value={h}
        onChange={(e) => alCambiar(e.target.value ? `${e.target.value}:${mm}` : undefined)}
      >
        {opcional && <option value="">—</option>}
        {HORAS.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
      <span className="text-2xl font-black">:</span>
      <select
        aria-label={`${etiqueta}: minutos`}
        className={claseHora}
        value={h ? mm : ""}
        disabled={!h}
        onChange={(e) => alCambiar(`${h}:${e.target.value}`)}
      >
        {!h && <option value="">—</option>}
        {!MINUTOS.includes(mm) && <option value={mm}>{mm}</option>}
        {MINUTOS.map((x) => (
          <option key={x} value={x}>
            {x}
          </option>
        ))}
      </select>
    </div>
  );
}
