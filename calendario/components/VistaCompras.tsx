"use client";

import { useState } from "react";
import { useDatos } from "@/lib/store";
import type { CategoriaCompra, ItemCompra } from "@/lib/datos/tipos";
import { CATEGORIAS, adivinarCategoria, agruparPorCategoria, textoCantidad } from "@/lib/compras";
// «2 kg de papas», «1 1/2 kg de papas», «½ kg», «2 cdas. de azúcar», «medio kilo de carne».
import { interpretarCompra as interpretar } from "@/lib/cantidades";
import { nuevoId } from "@/lib/ejemplo";
import { hoy, lunesDe, semanaCorta } from "@/lib/fechas";
import { useCelular } from "@/lib/hooks";
import { Boton, BotonIcono, Casilla, Entrada, Selector, Vacio, cx } from "./ui";

/** "2–8 nov" para distinguir ítems del menú de distintas semanas. */
export default function VistaCompras() {
  const { estado, actualizar } = useDatos();
  const celular = useCelular();
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState<CategoriaCompra | "auto">("auto");
  // Los "ocultos" son comprados que se sacaron de la vista; se guardan para descontarlos si se regenera la lista.
  const visibles = estado.compras.filter((c) => !c.oculto);
  const pendientes = visibles.filter((c) => !c.comprado);
  const comprados = visibles.filter((c) => c.comprado);
  const variasSemanas = new Set(visibles.filter((c) => c.origen === "menu" && c.semana).map((c) => c.semana)).size > 1;

  const agregar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    const base = interpretar(texto);
    actualizar("compras", (l) => [
      ...l,
      {
        id: nuevoId("com"),
        ...base,
        categoria: categoria === "auto" ? adivinarCategoria(base.nombre) : categoria,
        comprado: false,
        origen: "manual",
      },
    ]);
    setTexto("");
    // En el celular la categoría elegida se ve sólo como un ícono: vuelve a automática para lo siguiente.
    if (celular) setCategoria("auto");
  };
  const elegida = categoria === "auto" ? null : CATEGORIAS.find((c) => c.nombre === categoria);

  const alternar = (id: string) =>
    actualizar("compras", (l) => l.map((c) => (c.id === id ? { ...c, comprado: !c.comprado } : c)));

  /** Un comprado del menú de esta semana o de una próxima se oculta (no se borra); lo demás se borra. */
  const lunesHoy = lunesDe(hoy());
  const seGuarda = (c: ItemCompra) => c.comprado && c.origen === "menu" && !!c.semana && c.semana >= lunesHoy;
  /** Los ocultos de semanas pasadas ya no sirven para descontar nada: se limpian en cada cambio. */
  const sinViejos = (l: ItemCompra[]) => l.filter((c) => !(c.oculto && (!c.semana || c.semana < lunesHoy)));
  const quitar = (id: string) =>
    actualizar("compras", (l) =>
      sinViejos(l).flatMap((c) => (c.id !== id ? [c] : seGuarda(c) ? [{ ...c, oculto: true }] : [])),
    );
  const sacarComprados = () =>
    actualizar("compras", (l) =>
      sinViejos(l).flatMap((c) => (!c.comprado || c.oculto ? [c] : seGuarda(c) ? [{ ...c, oculto: true }] : [])),
    );

  return (
    <section className="flex h-full flex-col gap-3 cel:gap-2">
      {/* Celular: título y una fila para agregar (la categoría es automática salvo que se elija con el botón de
          al lado; «Sacar comprados» va en «En el carro»). */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 font-display text-2xl font-semibold md:text-3xl cel:text-[1.375rem]">
          Lista de compras <span className="num text-tinta-suave">· {pendientes.length}</span>
        </h1>
        {comprados.length > 0 && (
          <Boton className="ml-auto cel:hidden" onClick={sacarComprados}>
            🧹 Sacar comprados ({comprados.length})
          </Boton>
        )}
      </div>

      <form onSubmit={agregar} className="grid gap-2 md:grid-cols-[1fr_auto_auto] cel:grid-cols-[minmax(0,1fr)_auto_auto]">
        <Entrada
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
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

      <div className="desliza min-h-0 flex-1 overflow-y-auto">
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
                    <Fila key={c.id} item={c} conSemana={variasSemanas} alAlternar={() => alternar(c.id)} alQuitar={() => quitar(c.id)} />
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
                    🧹 Sacar ({comprados.length})
                  </button>
                </h2>
                <div className="space-y-1 cel:space-y-0">
                  {comprados.map((c) => (
                    <Fila key={c.id} item={c} conSemana={variasSemanas} alAlternar={() => alternar(c.id)} alQuitar={() => quitar(c.id)} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

function Fila({
  item,
  conSemana,
  alAlternar,
  alQuitar,
}: {
  item: ItemCompra;
  conSemana: boolean;
  alAlternar: () => void;
  alQuitar: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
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
