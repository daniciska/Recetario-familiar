"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import type { CategoriaCompra, ItemCompra, Unidad } from "@/lib/datos/tipos";
import { CATEGORIAS, adivinarCategoria, agruparPorCategoria, textoCantidad } from "@/lib/compras";
import { agregarSinRepetir, avisoAgregar, reponer } from "@/lib/comprasAgregar";
import { nuevoId } from "@/lib/ejemplo";
import { hoy, lunesDe, semanaCorta } from "@/lib/fechas";
import { useCelular } from "@/lib/hooks";
import { Boton, BotonIcono, Casilla, Entrada, Selector, Vacio, cx } from "./ui";

/** Unidades que se entienden al escribir a mano ("2 kilos de papas", "1 docena de huevos"). */
const ALIAS: [RegExp, Unidad, number][] = [
  [/^(kg|kgs|kilos?)$/i, "kg", 1],
  [/^(g|gr|grs|gramos?)$/i, "g", 1],
  [/^(l|lt|lts|litros?)$/i, "l", 1],
  [/^(ml|cc)$/i, "ml", 1],
  [/^(un|und|unid|unidad(es)?)$/i, "unidad", 1],
  [/^docenas?$/i, "unidad", 12],
  [/^paquetes?$/i, "paquete", 1],
  [/^latas?$/i, "lata", 1],
  [/^atados?$/i, "atado", 1],
  [/^tazas?$/i, "taza", 1],
  [/^dientes?$/i, "diente", 1],
];

/** Número escrito en Chile: "1.000" son mil, "1,5" es uno y medio, "1/2" es medio. */
function numeroCL(s: string): number {
  if (s === "½") return 0.5;
  if (s === "¼") return 0.25;
  if (s === "¾") return 0.75;
  const fr = s.match(/^(\d+)\/(\d+)$/);
  if (fr) return Number(fr[1]) / Number(fr[2] || 1);
  // El punto separa miles sólo si no parte con 0 ("0.500" es medio, "1.000" son mil).
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "");
  return Number(s.replace(",", "."));
}

/**
 * "2 kg de papas" → { cantidad: 2, unidad: "kg", nombre: "papas" }.
 * El número puede ir pegado a una unidad ("2kg"), pero no a otra palabra ("7up" queda tal cual).
 * "3x arroz" o "3 x arroz" son 3 de arroz.
 */
export function interpretar(texto: string): Pick<ItemCompra, "nombre" | "cantidad" | "unidad"> {
  const t = texto.trim().replace(/\s+/g, " ");
  const sin = { nombre: t, cantidad: null, unidad: "unidad" as Unidad };
  // La fracción va primero en la alternancia: si no, "1" calza solo y "/2" queda en el nombre.
  const m = t.match(/^(\d+\/\d+|\d+(?:[.,]\d+)*|½|¼|¾)(\s*)(.*)$/);
  if (!m || !m[3]) return sin;
  let cantidad = numeroCL(m[1]);
  if (!Number.isFinite(cantidad) || cantidad <= 0) return sin;
  let unidad: Unidad = "unidad";
  let resto = m[3];
  const pegado = m[2] === "";
  const w = resto.match(/^([a-záéíóúñ]+)\.?(?:\s+(.*))?$/i);
  const alias = w ? ALIAS.find(([re]) => re.test(w[1])) : undefined;
  if (w && alias) {
    if (!w[2]) return sin; // "2 kg" sin decir de qué
    unidad = alias[1];
    cantidad *= alias[2];
    resto = w[2];
  } else if (/^x(\s+|$)/i.test(resto)) {
    resto = resto.replace(/^x\s*/i, ""); // "3x arroz"
  } else if (pegado) {
    return sin; // "7up", "4x4": el número es parte del nombre
  }
  resto = resto.replace(/^de\s+/i, "").trim();
  if (!resto) return sin;
  return { nombre: resto, cantidad, unidad };
}

/**
 * Lo que se acaba de marcar o desmarcar se queda donde estaba (tachado arriba, o en el carro) hasta que
 * pasa este rato sin tocar la lista: así no se corre lo de abajo bajo el dedo y dos toques seguidos no
 * marcan otra cosa. Al salir de Compras, todo queda en su lugar.
 */
const PAUSA_ANTES_DE_ORDENAR = 4000;
/** Cuánto se ofrece «↩ Deshacer» después de quitar algo o de sacar los comprados. */
const DESHACER_DURANTE = 10000;

export default function VistaCompras() {
  const { estado, actualizar } = useDatos();
  const celular = useCelular();
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState<CategoriaCompra | "auto">("auto");
  /** «Ya está en la lista»: el aviso y, si se puede, lo escrito para «Agregar igual». */
  const [aviso, setAviso] = useState<{ texto: string; igual?: ItemCompra } | null>(null);
  /** Lo último que se quitó o se sacó, para volver a ponerlo (abajo, unos segundos). */
  const [deshacer, setDeshacer] = useState<{ texto: string; hacer: () => void } | null>(null);
  useEffect(() => {
    if (!deshacer) return;
    const t = setTimeout(() => setDeshacer(null), DESHACER_DURANTE);
    return () => clearTimeout(t);
  }, [deshacer]);
  /** El ítem que se juntó o que ya estaba: se marca un rato para encontrarlo. */
  const [resaltado, setResaltado] = useState<string | null>(null);
  /** id → dónde se veía al tocarlo (true: en el carro). Ver PAUSA_ANTES_DE_ORDENAR. */
  const [fijos, setFijos] = useState<ReadonlyMap<string, boolean>>(() => new Map());
  const pausa = useRef<ReturnType<typeof setTimeout>>(undefined);
  const tocando = useRef(false);
  const ordenarLuego = useCallback(() => {
    clearTimeout(pausa.current);
    const esperar = () => {
      pausa.current = setTimeout(() => (tocando.current ? esperar() : setFijos(new Map())), PAUSA_ANTES_DE_ORDENAR);
    };
    esperar();
  }, []);
  useEffect(() => () => clearTimeout(pausa.current), []);
  useEffect(() => {
    if (!resaltado) return;
    document.getElementById(`compra-${resaltado}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const t = setTimeout(() => setResaltado(null), 2500);
    return () => clearTimeout(t);
  }, [resaltado]);

  // Los "ocultos" son comprados que se sacaron de la vista; se guardan para descontarlos si se regenera la lista.
  const visibles = estado.compras.filter((c) => !c.oculto);
  const enElCarro = (c: ItemCompra) => fijos.get(c.id) ?? c.comprado;
  const pendientes = visibles.filter((c) => !enElCarro(c));
  const comprados = visibles.filter(enElCarro);
  const nPorComprar = visibles.filter((c) => !c.comprado).length;
  const nComprados = visibles.length - nPorComprar;
  const variasSemanas = new Set(visibles.filter((c) => c.origen === "menu" && c.semana).map((c) => c.semana)).size > 1;

  const agregar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    const base = interpretar(texto);
    const nuevo: ItemCompra = {
      id: nuevoId("com"),
      ...base,
      categoria: categoria === "auto" ? adivinarCategoria(base.nombre) : categoria,
      comprado: false,
      origen: "manual",
    };
    // Lo mismo por comprar no se repite: se junta con lo escrito a mano o se avisa (lib/comprasAgregar.ts).
    const r = agregarSinRepetir(estado.compras, nuevo);
    if (r.tipo !== "ya-esta")
      actualizar("compras", (l) => {
        const r2 = agregarSinRepetir(l, nuevo);
        return r2.tipo === "ya-esta" ? l : r2.lista;
      });
    const msg = avisoAgregar(r, texto);
    setAviso(msg ? { texto: msg, igual: r.tipo === "ya-esta" && r.sePuedeIgual ? nuevo : undefined } : null);
    setResaltado(r.tipo === "nuevo" ? null : r.item.id);
    setTexto("");
    // En el celular la categoría elegida se ve sólo como un ícono: vuelve a automática para lo siguiente.
    if (celular) setCategoria("auto");
  };
  const agregarIgual = (nuevo: ItemCompra) => {
    actualizar("compras", (l) => [...l, nuevo]);
    setAviso(null);
    setResaltado(nuevo.id);
  };
  const elegida = categoria === "auto" ? null : CATEGORIAS.find((c) => c.nombre === categoria);

  const alternar = (item: ItemCompra) => {
    setFijos((m) => (m.has(item.id) ? m : new Map(m).set(item.id, enElCarro(item))));
    ordenarLuego();
    actualizar("compras", (l) => l.map((c) => (c.id === item.id ? { ...c, comprado: !c.comprado } : c)));
  };

  /** Un comprado del menú de esta semana o de una próxima se oculta (no se borra); lo demás se borra. */
  const lunesHoy = lunesDe(hoy());
  const seGuarda = (c: ItemCompra) => c.comprado && c.origen === "menu" && !!c.semana && c.semana >= lunesHoy;
  /** Los ocultos de semanas pasadas ya no sirven para descontar nada: se limpian en cada cambio. */
  const sinViejos = (l: ItemCompra[]) => l.filter((c) => !(c.oculto && (!c.semana || c.semana < lunesHoy)));
  /** Vuelve a poner esos ítems como estaban en `antes`, sin tocar lo que cambió después (otro equipo, por ejemplo). */
  const ofrecerDeshacer = (texto: string, antes: ItemCompra[], ids: Set<string>) =>
    setDeshacer({
      texto,
      hacer: () => {
        actualizar("compras", (l) => reponer(l, antes, ids));
        setDeshacer(null);
      },
    });
  const quitar = (item: ItemCompra) => {
    const antes = estado.compras;
    actualizar("compras", (l) =>
      sinViejos(l).flatMap((c) => (c.id !== item.id ? [c] : seGuarda(c) ? [{ ...c, oculto: true }] : [])),
    );
    ofrecerDeshacer(`Quitaste «${item.nombre}».`, antes, new Set([item.id]));
  };
  const sacarComprados = () => {
    const antes = estado.compras;
    const ids = new Set(visibles.filter((c) => c.comprado).map((c) => c.id));
    setFijos(new Map());
    actualizar("compras", (l) =>
      sinViejos(l).flatMap((c) => (!c.comprado || c.oculto ? [c] : seGuarda(c) ? [{ ...c, oculto: true }] : [])),
    );
    if (ids.size) ofrecerDeshacer(ids.size === 1 ? "Sacaste 1 comprado de la lista." : `Sacaste ${ids.size} comprados de la lista.`, antes, ids);
  };

  return (
    <section className="flex h-full flex-col gap-3 cel:gap-2">
      {/* Celular: título y una fila para agregar (la categoría es automática salvo que se elija con el botón de
          al lado; «Sacar comprados» va en «En el carro»). */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 font-display text-2xl font-semibold md:text-3xl cel:text-[1.375rem]">
          Lista de compras <span className="num text-tinta-suave">· {nPorComprar}</span>
        </h1>
        {nComprados > 0 && (
          <Boton className="ml-auto cel:hidden" onClick={sacarComprados}>
            🧹 Sacar comprados ({nComprados})
          </Boton>
        )}
      </div>

      <form onSubmit={agregar} className="grid gap-2 md:grid-cols-[1fr_auto_auto] cel:grid-cols-[minmax(0,1fr)_auto_auto]">
        <Entrada
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAviso(null);
          }}
          placeholder={celular ? "Ej.: 2 kg papas" : "Agregar: “2 kg papas”, “leche”, “detergente”…"}
          aria-label="Agregar a la lista"
          enterKeyHint="done"
        />
        <Selector className="md:w-auto cel:hidden" value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaCompra | "auto")}>
          <option value="auto">✨ Categoría automática</option>
          {CATEGORIAS.map((c) => (
            <option key={c.nombre} value={c.nombre}>
              {c.emoji} {c.nombre}
            </option>
          ))}
        </Selector>
        {/* Celular: la categoría en un botón de ícono (✨ = automática). Encima va el selector del sistema,
            invisible, que es el que se toca: abre la lista del iPhone o de Android. Letra de 16 px o más para
            que el iPhone no se acerque al tocarlo. */}
        <label
          className={cx(
            "relative hidden size-11 shrink-0 items-center justify-center rounded-xl border-2 text-xl transition cel:flex has-[:focus-visible]:border-acento",
            elegida ? "border-acento bg-acento-suave" : "border-borde bg-superficie-2",
          )}
          title={elegida ? `Categoría: ${elegida.nombre}` : "Categoría: automática"}
        >
          <span aria-hidden>{elegida ? elegida.emoji : "✨"}</span>
          <select
            value={categoria}
            onChange={(e) => setCategoria(e.target.value as CategoriaCompra | "auto")}
            aria-label={elegida ? `Categoría: ${elegida.nombre}` : "Categoría: automática"}
            className="absolute -left-0.5 -top-0.5 size-11 cursor-pointer appearance-none rounded-xl text-lg opacity-0"
          >
            <option value="auto">✨ Categoría automática</option>
            {CATEGORIAS.map((c) => (
              <option key={c.nombre} value={c.nombre}>
                {c.emoji} {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <Boton type="submit" variante="primario" disabled={!texto.trim()} aria-label="Agregar" className="cel:min-w-11 cel:px-0">
          <span className="cel:hidden">＋ Agregar</span>
          <span className="hidden text-xl cel:inline">＋</span>
        </Boton>
      </form>

      {aviso && (
        <div role="status" className="flex items-start gap-2 rounded-2xl bg-acento-suave py-1 pl-4 pr-1 cel:rounded-xl cel:pl-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 py-2 cel:py-1.5">
            <p className="min-w-0 flex-[1_1_14rem] text-lg font-bold cel:text-[0.9375rem] cel:leading-snug">{aviso.texto}</p>
            {aviso.igual && (
              <Boton onClick={() => agregarIgual(aviso.igual!)} className="bg-superficie">
                ＋ Agregar igual
              </Boton>
            )}
          </div>
          <BotonIcono etiqueta="Cerrar aviso" className="bg-transparent text-xl" onClick={() => setAviso(null)}>
            ✕
          </BotonIcono>
        </div>
      )}

      <div
        className="desliza min-h-0 flex-1 overflow-y-auto"
        // Mientras se toca la lista (o se desliza) no se reordena; la pausa vuelve a empezar.
        onPointerDown={() => {
          tocando.current = true;
          if (fijos.size) ordenarLuego();
        }}
        onPointerUp={() => (tocando.current = false)}
        onPointerCancel={() => (tocando.current = false)}
      >
        {visibles.length === 0 ? (
          <Vacio emoji="🛒" texto="La lista está vacía. Genérala desde el Menú o agrega cosas arriba." />
        ) : (
          <div className="columns-1 gap-3 md:columns-2 xl:columns-3">
            {agruparPorCategoria(pendientes).map((g) => (
              <div key={g.nombre} className="mb-3 break-inside-avoid rounded-3xl bg-superficie p-3 cel:mb-2.5 cel:px-2 cel:pb-1 cel:pt-2">
                <h2 className="mb-2 px-1 text-lg font-extrabold uppercase text-tinta-suave cel:mb-0 cel:px-2 cel:text-[0.8125rem] cel:tracking-wide">
                  {g.emoji} {g.nombre}
                </h2>
                <div className="space-y-1 cel:space-y-0">
                  {g.items.map((c) => (
                    <Fila key={c.id} item={c} conSemana={variasSemanas} resaltada={resaltado === c.id} alAlternar={() => alternar(c)} alQuitar={() => quitar(c)} />
                  ))}
                </div>
              </div>
            ))}
            {comprados.length > 0 && (
              <div className="mb-3 break-inside-avoid rounded-3xl bg-superficie p-3 opacity-80 cel:mb-2.5 cel:px-2 cel:pb-1 cel:pt-1">
                <h2 className="mb-2 px-1 text-lg font-extrabold uppercase text-ok cel:mb-0 cel:flex cel:items-center cel:justify-between cel:gap-2 cel:px-2 cel:text-[0.8125rem] cel:tracking-wide">
                  ✓ En el carro
                  <button
                    type="button"
                    onClick={sacarComprados}
                    className="-mr-1 hidden min-h-11 items-center rounded-xl px-2 text-[0.9375rem] font-bold normal-case tracking-normal text-acento active:bg-superficie-2 cel:inline-flex"
                  >
                    🧹 Sacar ({nComprados})
                  </button>
                </h2>
                <div className="space-y-1 cel:space-y-0">
                  {comprados.map((c) => (
                    <Fila key={c.id} item={c} conSemana={variasSemanas} resaltada={resaltado === c.id} alAlternar={() => alternar(c)} alQuitar={() => quitar(c)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {/* Abajo y pegado al borde (no empuja la lista): lo quitado se puede volver a poner unos segundos. */}
        {deshacer && (
          <div className="sticky bottom-2 z-10 mt-2 flex justify-center">
            <div
              role="status"
              className="flex max-w-full items-center gap-3 rounded-2xl bg-tinta py-1.5 pl-4 pr-1.5 text-fondo shadow-lg cel:gap-2 cel:rounded-xl cel:pl-3"
            >
              <p className="min-w-0 text-lg font-bold cel:text-[0.9375rem] cel:leading-snug">{deshacer.texto}</p>
              <Boton variante="primario" onClick={deshacer.hacer} className="shrink-0">
                ↩ Deshacer
              </Boton>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function Fila({
  item,
  conSemana,
  resaltada,
  alAlternar,
  alQuitar,
}: {
  item: ItemCompra;
  conSemana: boolean;
  resaltada?: boolean;
  alAlternar: () => void;
  alQuitar: () => void;
}) {
  return (
    <div id={`compra-${item.id}`} className={cx("flex items-center gap-1 rounded-2xl cel:rounded-xl", resaltada && "bg-acento-suave ring-2 ring-acento")}>
      <button
        type="button"
        onClick={alAlternar}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-1 text-left transition active:bg-superficie-2 cel:min-h-12 cel:gap-2.5 cel:rounded-xl cel:pl-2"
      >
        <Casilla marcada={item.comprado} />
        <div className="min-w-0">
          <div className={cx("text-xl font-extrabold leading-tight cel:text-[1.0625rem] cel:leading-snug", item.comprado && "text-tinta-suave line-through")}>
            {item.nombre}
            {item.cantidad != null && (
              <span className="num ml-2 font-bold text-acento cel:ml-1.5 cel:whitespace-nowrap">{textoCantidad(item.cantidad, item.unidad)}</span>
            )}
          </div>
          {item.origen === "menu" && item.detalle && (
            <div className="truncate text-sm font-bold text-tinta-suave cel:font-semibold">
              🍽️ {conSemana && item.semana ? `${semanaCorta(item.semana)} · ` : ""}
              {item.detalle}
            </div>
          )}
        </div>
      </button>
      <BotonIcono etiqueta={`Quitar ${item.nombre}`} className="bg-transparent text-xl text-tinta-suave" onClick={alQuitar}>
        ✕
      </BotonIcono>
    </div>
  );
}
