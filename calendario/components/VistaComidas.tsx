"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import { useCandado } from "@/lib/candado";
import type { Alimento, ComidaPlanificada, ItemComida, PlanComidas, Receta, TipoComida } from "@/lib/datos/tipos";
import { DIAS_CORTOS, DIAS_LARGOS, diasDeSemana, lunesDe, partes, rangoSemana, semanaCorta, semanaDeUnMes, semanaMinima, sumarDias } from "@/lib/fechas";
import {
  agruparPorCategoria,
  generarLista,
  hayParaLista,
  lineaAItem,
  noSeCompranDeSemana,
  parteMarcada,
  sinTildes,
  textoCantidad,
  textosSinCantidad,
  type LineaGenerada,
} from "@/lib/compras";
import {
  alimentoPorNombre,
  alimentosDe,
  buscarAlimentos,
  itemDeAlimento,
  itemDesdeTexto,
  mapaAlimentos,
  masUsados,
  nombreDesdeBusqueda,
  nuevoAlimento,
  porcionesIniciales,
  textoTotal,
} from "@/lib/alimentos";
import { glosarioDe } from "@/lib/glosario";
import {
  ESPACIOS_COMIDA,
  TIPOS_COMIDA,
  atajosComida,
  claveComida,
  claveTexto,
  crearFila,
  emojiComida,
  esComidaEntera,
  itemsVisibles,
  nombreItem,
  ponerComida,
  ponerItem,
  deshacerRepetir,
  repetirSemana,
  type Espacio,
} from "@/lib/comidas";
import { anotadoAMano, avisoAMano } from "@/lib/comprasAgregar";
import { nuevoId } from "@/lib/ejemplo";
import { conAprox } from "@/lib/dictados/textos";
import { MAX_PORCIONES } from "@/lib/varias";
import { useIrAHoyEnMovil } from "@/lib/hooks";
import { Boton, BotonIcono, Casilla, Contador, Entrada, Modal, TextoQueCabe, cx } from "./ui";
import { FotoReceta, RecetaDetalle } from "./VistaRecetas";
import { EditorAlimento, TEXTOS_ALIMENTOS } from "./VistaAlimentos";

/**
 * Lo que copió un «Repetir» en la semana de `lunes`. `final` es lo que copió el intento que quedó guardado
 * (null si no se guardó) y falta mientras se guarda; `listo` resuelve con lo mismo.
 */
type Copia = { lunes: string; final?: PlanComidas | null; listo: Promise<PlanComidas | null> };
/** `espera`: «Copiando…» / «Quitando…» mientras se guarda lo anterior; no se cierra solo a los 4 s. */
type Aviso = { texto: string; copia?: Copia; espera?: boolean };

/**
 * «Repetir» y «Deshacer» del menú, de a uno: cada uno espera que el anterior termine de guardarse (ver
 * `crearFila`). Está fuera del componente para que siga valiendo si se cambia de pestaña y se vuelve.
 */
const filaMenu = crearFila();

export default function VistaComidas({ hoy, alIrACompras }: { hoy: string; alIrACompras: () => void }) {
  const { estado, actualizar } = useDatos();
  const { proteger } = useCandado();
  // null = la semana de hoy (sigue sola al cambiar de semana).
  const [semana, setSemana] = useState<string | null>(null);
  const lunes = semana ?? lunesDe(hoy);
  const [celda, setCelda] = useState<{ fecha: string; tipo: TipoComida } | null>(null);
  // Lunes de la semana para la que se abrió "Generar lista" (fijo aunque pase la medianoche del domingo).
  const [generando, setGenerando] = useState<string | null>(null);
  // Aviso bajo la barra («Se copiaron 5 comidas…»). Con `copia`, ofrece «Deshacer» un rato.
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const avisoActual = useRef<Aviso | null>(null);
  const relojAviso = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(relojAviso.current), []);
  const ponerAviso = (a: Aviso | null) => {
    clearTimeout(relojAviso.current);
    avisoActual.current = a;
    setAviso(a);
    // El de espera lo reemplaza el resultado; el minuto es sólo un tope por si algo no termina nunca.
    if (a) relojAviso.current = setTimeout(() => ponerAviso(null), a.espera ? 60_000 : a.copia ? 15_000 : 4_000);
    return a;
  };
  /** Cambia el aviso sólo si sigue siendo `de` (si ya se cerró o hay otro, no se toca). */
  const corregirAviso = (de: Aviso | null, a: Aviso | null) => {
    if (avisoActual.current === de) ponerAviso(a);
  };
  const dias = diasDeSemana(lunes);
  const recetas = useMemo(() => new Map(estado.recetas.map((r) => [r.id, r])), [estado.recetas]);
  const alimentos = useMemo(() => mapaAlimentos(alimentosDe({ alimentos: estado.alimentos })), [estado.alimentos]);
  useIrAHoyEnMovil(lunes);
  // ¿Hay algo para la lista? Una receta, un alimento que se compra o algo escrito que no sea «Comemos fuera».
  const conLista = hayParaLista(estado.plan, lunes, alimentosDe(estado));

  const textoCopiadas = (n: number) =>
    n ? `Se ${n === 1 ? "copió 1 comida" : `copiaron ${n} comidas`} de la semana pasada.` : "No había nada nuevo que copiar.";

  /**
   * Copia la semana pasada en los espacios vacíos de esta (para toda la familia) y ofrece deshacerlo.
   * Si otro equipo guardó antes, `actualizar` vuelve a aplicar el cambio sobre lo último: lo que se deshace
   * es lo que quedó guardado (el último intento), no lo del primero. Va en `filaMenu`: espera que termine
   * de guardarse un «Deshacer» anterior.
   */
  const repetirSemanaPasada = () => {
    // Si todavía se guarda un «Deshacer», el toque se nota al tiro (si no, no pasaría nada hasta que termine).
    // Si en cambio se ve el «Deshacer» de una copia de esta semana (Repetir tocado dos veces), se deja: el
    // segundo toque no tiene nada nuevo que copiar y no debe quitarle el «Deshacer» al primero.
    if (filaMenu.ocupada() && avisoActual.current?.copia?.lunes !== lunes)
      ponerAviso({ texto: "Copiando la semana pasada…", espera: true });
    return filaMenu.poner(async () => {
      let copias: PlanComidas = {};
      const guardado = actualizar("plan", (plan) => {
        const r = repetirSemana(plan, dias);
        copias = r.copias;
        return r.plan;
      });
      const n = Object.keys(copias).length;
      const copia: Copia = {
        lunes,
        listo: guardado.then(
          (ok) => (copia.final = ok ? copias : null),
          () => (copia.final = null),
        ),
      };
      // Tocado dos veces: la segunda no tiene nada nuevo que copiar y no le quita el «Deshacer» a la primera.
      const previo = avisoActual.current;
      const mostrado = !n && previo?.copia?.lunes === lunes ? previo : ponerAviso({ texto: textoCopiadas(n), copia: n ? copia : undefined });
      const f = await copia.listo;
      // No se guardó (sin conexión o sin espacio): el cambio ya se deshizo solo y la app muestra por qué.
      if (!f) {
        if (n) corregirAviso(mostrado, null);
      } else if (Object.keys(f).length !== n) {
        // Otro equipo guardó antes y el último intento copió otra cantidad.
        const m = Object.keys(f).length;
        corregirAviso(mostrado, { texto: textoCopiadas(m), copia: m ? copia : undefined });
      }
    });
  };

  const textoDeshecho = ({ quitadas, cambiadas }: { quitadas: number; cambiadas: number }) => {
    const quedan = cambiadas ? ` ${cambiadas === 1 ? "Una ya la habían cambiado y quedó" : `${cambiadas} ya las habían cambiado y quedaron`}.` : "";
    return quitadas
      ? `Listo: se ${quitadas === 1 ? "quitó la comida copiada" : `quitaron las ${quitadas} comidas copiadas`}.${quedan}`
      : `No quedaba nada copiado que quitar.${quedan}`;
  };

  /**
   * Quita exactamente lo que se copió y sigue igual; lo que alguien cambió entretanto se queda. Si «Repetir»
   * todavía se está guardando, lo espera (`filaMenu`) y usa lo que copió su último intento.
   */
  const deshacerCopia = (copia: Copia) => {
    // Mientras espera, el aviso dice qué pasa y ya no ofrece «Deshacer» (no se puede tocar dos veces).
    const espera = filaMenu.ocupada() ? ponerAviso({ texto: "Quitando las comidas copiadas…", espera: true }) : avisoActual.current;
    return filaMenu.poner(async () => {
      // Sin espera (lo normal) `final` ya está y todo pasa en el mismo toque, como antes.
      const copias = copia.final !== undefined ? copia.final : await copia.listo;
      // «Repetir» no se guardó: ya se deshizo solo y la app muestra por qué.
      if (!copias) return corregirAviso(espera, null);
      let r = { quitadas: 0, cambiadas: 0 };
      const guardado = actualizar("plan", (plan) => {
        const d = deshacerRepetir(plan, copias);
        r = d;
        return d.plan;
      });
      const primero = r;
      const mostrado = ponerAviso({ texto: textoDeshecho(r) });
      const ok = await guardado;
      // No se guardó: el plan volvió a como estaba y la app ya muestra por qué; el «Listo» sería falso.
      if (!ok) corregirAviso(mostrado, null);
      // Otro equipo guardó antes: se volvió a aplicar sobre lo último y la cuenta puede ser otra.
      else if (r !== primero) corregirAviso(mostrado, { texto: textoDeshecho(r) });
    });
  };

  return (
    <section className="flex h-full flex-col gap-3 cel:gap-2">
      {/* Celular (una fila): ‹ semana › ↻ Repetir 🛒 Lista; tocar la semana vuelve a esta semana. Los dos
          botones llevan el ícono arriba y la palabra abajo (13 px): así caben con el rango aun en 320 px. */}
      <div className="flex flex-wrap items-center gap-2 md:flex-nowrap cel:grid cel:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] cel:gap-x-1">
        <BotonIcono etiqueta="Semana anterior" onClick={() => setSemana(sumarDias(lunes, -7))} className="cel:col-start-1 cel:row-start-1">
          ‹
        </BotonIcono>
        <Boton onClick={() => setSemana(null)} className={cx("whitespace-nowrap", lunes === lunesDe(hoy) && "opacity-60", "cel:hidden")}>
          {/* En el tablet angosto (iPad vertical) "Hoy" deja espacio para el rango de la semana. */}
          <span className="md:max-[56rem]:hidden">Esta semana</span>
          <span className="hidden md:max-[56rem]:inline">Hoy</span>
        </Boton>
        <BotonIcono etiqueta="Semana siguiente" onClick={() => setSemana(sumarDias(lunes, 7))} className="cel:col-start-3 cel:row-start-1">
          ›
        </BotonIcono>
        <button
          type="button"
          onClick={() => setSemana(null)}
          aria-label={`Menú ${rangoSemana(lunes)}${lunes === lunesDe(hoy) ? "" : ". Volver a esta semana"}`}
          className="@container hidden min-h-11 min-w-0 flex-col items-center justify-center rounded-xl px-1 leading-tight transition active:scale-[0.97] cel:col-start-2 cel:row-start-1 cel:flex"
        >
          {/* Si no cabe (320 px): «9–15» en vez de «9–15 nov» cortado. */}
          <TextoQueCabe
            largo={semanaCorta(lunes)}
            corto={semanaMinima(lunes)}
            minimo={semanaDeUnMes(lunes) ? "6rem" : "7.25rem"}
            className="font-display text-2xl font-semibold"
          />
          {/* En 320 px «Esta semana» no cabe y no se muestra (el día de hoy ya lo dice); «↩ Volver». */}
          <TextoQueCabe
            largo={lunes === lunesDe(hoy) ? "Esta semana" : "↩ Volver a esta semana"}
            corto={lunes === lunesDe(hoy) ? "" : "↩ Volver"}
            minimo={lunes === lunesDe(hoy) ? "4.875rem" : "9.25rem"}
            className={cx("text-xs font-bold", lunes === lunesDe(hoy) ? "text-tinta-suave" : "text-acento")}
          />
        </button>
        <h1 className="mx-1 min-w-0 text-balance font-display text-2xl font-semibold leading-tight md:flex-1 xl:text-3xl cel:hidden">
          <span className="md:max-xl:hidden">Menú </span>
          <span className="text-tinta-suave">
            <span className="md:max-xl:hidden">· </span>
            <span className="md:max-[56rem]:hidden">{rangoSemana(lunes)}</span>
            <span className="hidden md:max-[56rem]:inline">{semanaCorta(lunes)}</span>
          </span>
        </h1>
        <div className="flex flex-1 flex-wrap justify-end gap-2 md:flex-none md:flex-nowrap cel:contents">
          <Boton
            onClick={() => proteger(repetirSemanaPasada)}
            apilado
            className="whitespace-nowrap cel:col-start-4 cel:row-start-1 cel:ml-1"
            aria-label="Repetir la semana pasada"
            title="Repetir la semana pasada"
          >
            <span className="cel:text-xl cel:leading-none">↻</span>
            <span className="md:max-xl:hidden cel:hidden"> Repetir semana</span>
            <span className="hidden cel:inline cel:text-xs cel:leading-tight">Repetir</span>
          </Boton>
          <Boton
            variante="primario"
            apilado
            className="whitespace-nowrap cel:col-start-5 cel:row-start-1"
            aria-label="Generar lista de compras"
            title="Generar lista de compras"
            onClick={() => proteger(() => setGenerando(lunes))}
            disabled={!conLista}
          >
            <span className="cel:text-lg cel:leading-none">🛒</span> <span className="md:max-xl:hidden cel:hidden">Generar lista de compras</span>
            <span className="hidden md:max-xl:inline">Lista de compras</span>
            <span className="hidden cel:inline cel:text-xs cel:leading-tight">Lista</span>
          </Boton>
        </div>
      </div>
      {aviso && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl bg-acento-suave px-4 py-2 text-lg font-bold cel:gap-2 cel:py-1 cel:pl-3 cel:pr-1 cel:text-[0.9375rem] cel:leading-snug"
        >
          <span className="min-w-0 flex-1 cel:py-1.5">{aviso.texto}</span>
          {aviso.copia && (
            <Boton variante="primario" className="shrink-0" onClick={() => proteger(() => deshacerCopia(aviso.copia!))}>
              Deshacer
            </Boton>
          )}
        </div>
      )}

      {/* Tablet: grilla días × comidas */}
      <div className="desliza hidden min-h-0 flex-1 grid-cols-[6.5rem_repeat(7,minmax(0,1fr))] grid-rows-[auto_repeat(5,minmax(3rem,1fr))] gap-2 overflow-y-auto md:grid [@media(max-height:700px)]:gap-1.5">
        <div className="sticky top-0 z-10 bg-fondo" />
        {dias.map((f, i) => (
          <div
            key={f}
            className={cx(
              "sticky top-0 z-10 rounded-2xl py-1.5 text-center",
              f === hoy ? "bg-acento text-acento-tinta" : "bg-fondo text-tinta-suave",
            )}
          >
            <span className="text-lg font-extrabold uppercase">{DIAS_CORTOS[i]}</span>{" "}
            <span className="num font-display text-2xl font-semibold">{partes(f).dia}</span>
          </div>
        ))}
        {TIPOS_COMIDA.map((t) => (
          <FilaComida key={t.id} tipo={t} dias={dias} hoy={hoy} recetas={recetas} alimentos={alimentos} alElegir={(fecha) => setCelda({ fecha, tipo: t.id })} />
        ))}
      </div>

      {/* Teléfono: un bloque por día con una fila por comida (unos 2 días por pantalla) */}
      <div className="desliza min-h-0 flex-1 space-y-2.5 overflow-y-auto md:hidden">
        {dias.map((f, i) => (
          <div
            key={f}
            data-hoy-movil={f === hoy || undefined}
            className={cx("scroll-mt-1 rounded-2xl border-2 px-2 pb-1 pt-2", f === hoy ? "border-hoy-borde bg-hoy" : "border-transparent bg-superficie")}
          >
            <div className="pb-0.5 pl-2 text-[1.0625rem] font-bold">
              {DIAS_LARGOS[i]} <span className="num">{partes(f).dia}</span>
              {f === hoy && <span className="ml-1.5 text-acento">· Hoy</span>}
            </div>
            <div className="divide-y divide-borde">
              {TIPOS_COMIDA.map((t) => (
                <FilaComidaCel
                  key={t.id}
                  tipo={t}
                  comida={estado.plan[claveComida(f, t.id)]}
                  recetas={recetas}
                  alimentos={alimentos}
                  onClick={() => setCelda({ fecha: f, tipo: t.id })}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {celda && <AsignarComida {...celda} hoy={hoy} alCerrar={() => setCelda(null)} />}
      {generando && (
        <GenerarLista
          lunes={generando}
          alCerrar={() => setGenerando(null)}
          alEnviar={() => {
            setGenerando(null);
            alIrACompras();
          }}
        />
      )}
    </section>
  );
}

/**
 * Ícono de la celda de la grilla según el alto disponible dentro de la celda (sin borde ni relleno):
 * completo si caben ícono + 2 líneas (≈ 75 px), chico hasta 3,5rem (ícono de 20 px + 2 líneas en
 * text-sm ≈ 57 px) y oculto por debajo (el nombre solo ≈ 35 px).
 */
// (Clases escritas completas: Tailwind sólo genera las que encuentra literalmente en el código.)
const ICONO_BAJO =
  "[@container(max-height:4.75rem)]:size-5 [@container(max-height:4.75rem)]:text-lg [@container(max-height:4.75rem)]:leading-none [@container(max-height:3.5rem)]:hidden";
const NOMBRE_BAJO = "[@container(max-height:4.75rem)]:text-sm [@container(max-height:4.75rem)]:leading-tight";
/**
 * En pantallas 2xl el ícono (48 px) y el nombre (text-lg) crecen sólo si la celda tiene alto para los dos
 * (48 + 2 líneas de 20,7 px ≈ 92 px); si no, quedan del tamaño normal (≈ 75 px) y nada se corta.
 */
const ICONO_GRANDE = "2xl:[@container(min-height:5.75rem)]:size-12 2xl:[@container(min-height:5.75rem)]:text-4xl";
const NOMBRE_GRANDE = "2xl:[@container(min-height:5.75rem)]:text-lg";
/**
 * En una celda angosta y no muy alta (iPad de 1024 px apaisado) la foto de 36 px queda a la altura del 👥,
 * y "👥12" se montaría sobre su esquina: con 2 dígitos de porciones la foto baja a 24 px.
 */
const ICONO_ANGOSTO =
  "[@container(max-width:6.4rem)_and_(min-height:4.76rem)_and_(max-height:6.9rem)]:size-6 [@container(max-width:6.4rem)_and_(min-height:4.76rem)_and_(max-height:6.9rem)]:text-xl [@container(max-width:6.4rem)_and_(min-height:4.76rem)_and_(max-height:6.9rem)]:leading-none";

function FilaComida({
  tipo,
  dias,
  hoy,
  recetas,
  alimentos,
  alElegir,
}: {
  tipo: (typeof TIPOS_COMIDA)[number];
  dias: string[];
  hoy: string;
  recetas: Map<string, Receta>;
  alimentos: Map<string, Alimento>;
  alElegir: (fecha: string) => void;
}) {
  const { estado } = useDatos();
  return (
    <>
      <div className="flex flex-col items-center justify-center rounded-2xl bg-superficie-2 text-center [container-type:size]">
        <span className="text-3xl [@container(max-height:4.5rem)]:text-xl [@container(max-height:3.5rem)]:hidden">{tipo.emoji}</span>
        <span className="text-base font-extrabold">{tipo.nombre}</span>
      </div>
      {dias.map((f) => (
        <Celda
          key={f}
          tipo={tipo}
          comida={estado.plan[claveComida(f, tipo.id)]}
          recetas={recetas}
          alimentos={alimentos}
          esHoy={f === hoy}
          enGrilla
          onClick={() => alElegir(f)}
        />
      ))}
    </>
  );
}

/**
 * Celda con varios ítems: una línea por ítem lleno (cortada con "…") y, abajo, un "＋" por espacio
 * vacío. En una fila baja la letra se achica y el pie (los "＋" y las porciones) se oculta, para que
 * los nombres nunca se monten.
 */
const LINEA_BAJA = "[@container(max-height:5.25rem)]:text-xs";
const LINEA_GRANDE = "2xl:[@container(min-height:7.5rem)]:text-base";
const PIE_BAJO = "[@container(max-height:6rem)]:hidden";
/**
 * Si ni así caben una línea por ítem (Fire HD 8 en el navegador, ≈ 53 px), van seguidos en el mismo
 * párrafo, "Pan con palta · Plátano · Leche · Té", en 3 líneas como máximo (2 si es más baja).
 */
const LISTA_SEGUIDA =
  "[@container(max-height:4rem)]:line-clamp-3 [@container(max-height:3rem)]:line-clamp-2 [@container(max-height:4rem)]:text-xs [@container(max-height:4rem)]:leading-tight";
const ITEM_SEGUIDO =
  "[@container(max-height:4rem)]:inline [@container(max-height:4rem)]:[&:not(:last-child)]:after:content-['_·_']";
const NOMBRE_SEGUIDO = "[@container(max-height:4rem)]:whitespace-normal";
const EMOJI_SEGUIDO = "[@container(max-height:4rem)]:mr-0.5";

function Celda({
  tipo,
  comida,
  recetas,
  alimentos,
  esHoy,
  enGrilla,
  onClick,
}: {
  tipo: (typeof TIPOS_COMIDA)[number];
  comida?: ComidaPlanificada;
  recetas: Map<string, Receta>;
  alimentos: Map<string, Alimento>;
  esHoy: boolean;
  /** En la grilla del tablet la celda se ajusta a su fila (pantallas bajas como el Fire HD 8). */
  enGrilla?: boolean;
  onClick: () => void;
}) {
  // Una receta que se borró de la biblioteca cuenta como espacio vacío.
  const items = itemsVisibles(comida, tipo.id, recetas, alimentos);
  const llenos = items.filter((x): x is ItemComida => !!x);
  // «Comemos fuera», «Sin colación»…: es la comida entera, no le quedan espacios por llenar.
  const vacios = esComidaEntera(comida, tipo.id, recetas, alimentos) ? 0 : items.length - llenos.length;
  const varios = llenos.length > 1;
  // Las porciones (👥) se ven si multiplican algo en la lista: una receta o un alimento que se compra.
  const conReceta = llenos.some((x) => x.recetaId || alimentoQueSeCompra(x, alimentos));
  const receta = !varios && llenos[0]?.recetaId ? recetas.get(llenos[0].recetaId) : undefined;
  const alimento = !varios && !receta ? alimentoDe(llenos[0], alimentos) : undefined;
  const nombres = llenos.map((x) => nombreItem(x, recetas, alimentos));
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${tipo.nombre}: ${nombres.length ? nombres.join(", ") : "nada todavía"}${vacios && nombres.length ? ` (${vacios} ${vacios === 1 ? "espacio libre" : "espacios libres"})` : ""}`}
      className={cx(
        "relative flex min-w-0 flex-col items-center justify-center gap-0.5 overflow-hidden rounded-2xl border-[3px] text-center transition active:scale-[0.97]",
        // En la grilla la celda toma el alto de su fila y es un contenedor: si la fila es baja (Fire HD 8
        // en el navegador), el ícono se achica y luego se oculta, para que las 5 comidas se vean sin
        // desplazar y el nombre nunca se corte. Casi sin relleno lateral: el nombre usa todo el ancho y
        // sólo se corta en sílabas cuando de verdad no cabe (iPad vertical).
        enGrilla ? "min-h-0 px-0.5 py-0.5 [container-type:size]" : "min-h-20 px-1.5 py-1",
        esHoy ? "border-hoy-borde bg-hoy shadow-md" : "border-transparent bg-superficie",
        !llenos.length && "border-dashed border-borde",
      )}
    >
      {!llenos.length ? (
        <span className="text-3xl text-borde">＋</span>
      ) : !varios ? (
        <>
          {receta ? (
            <FotoReceta
              receta={receta}
              className={cx(
                "size-9 text-3xl",
                enGrilla && ICONO_GRANDE,
                enGrilla && ICONO_BAJO,
                enGrilla && comida!.porciones >= 10 && ICONO_ANGOSTO,
              )}
            />
          ) : (
            <span className={cx("text-2xl", enGrilla && ICONO_BAJO)}>{alimento?.emoji || "🍴"}</span>
          )}
          <span
            className={cx(
              // Una palabra más ancha que la celda ("Charquicán" en el iPad vertical) se corta en
              // sílabas en vez de quedar recortada por los lados.
              "line-clamp-2 max-w-full break-words hyphens-auto text-base font-extrabold leading-[1.15] md:max-[56rem]:text-sm",
              enGrilla && NOMBRE_GRANDE,
              enGrilla && NOMBRE_BAJO,
            )}
          >
            {nombres[0]}
          </span>
          {(receta || (alimento && !alimento.noComprar)) && (
            <span
              className={cx(
                "num absolute right-1.5 top-1 text-xs font-bold text-tinta-suave",
                // Sin ícono (fila muy baja) el nombre sube y el 👥 lo taparía.
                enGrilla && "[@container(max-height:3.5rem)]:hidden",
              )}
            >
              👥{comida!.porciones}
            </span>
          )}
        </>
      ) : (
        <span className={cx("flex w-full min-w-0 flex-col items-center gap-px", enGrilla && LISTA_SEGUIDA)}>
          {llenos.map((x, i) => {
            const r = x.recetaId ? recetas.get(x.recetaId) : undefined;
            const a = r ? undefined : alimentoDe(x, alimentos);
            return (
              <span
                key={i}
                className={cx(
                  "flex max-w-full items-baseline justify-center gap-1 font-bold leading-tight",
                  enGrilla ? cx("text-sm", LINEA_GRANDE, LINEA_BAJA, ITEM_SEGUIDO) : "text-base",
                  r ? "font-extrabold" : "text-tinta",
                )}
              >
                {(r || a) && (
                  <span aria-hidden className={cx("shrink-0", enGrilla && EMOJI_SEGUIDO)}>
                    {(r ?? a)!.emoji || "🍽️"}
                  </span>
                )}
                {/* En el teléfono hay alto de sobra: un nombre largo sigue en una segunda línea. */}
                <span className={cx("min-w-0", enGrilla ? cx("truncate", NOMBRE_SEGUIDO) : "line-clamp-2 break-words")}>{nombres[i]}</span>
              </span>
            );
          })}
        </span>
      )}
      {llenos.length > 0 && (vacios > 0 || (varios && conReceta)) && (
        <span aria-hidden className={cx("num flex items-center gap-2 text-xs font-bold leading-none", enGrilla && PIE_BAJO)}>
          {vacios > 0 && <span className="tracking-[0.2em] text-borde">{"＋".repeat(vacios)}</span>}
          {varios && conReceta && <span className="text-tinta-suave">👥{comida!.porciones}</span>}
        </span>
      )}
    </button>
  );
}

/**
 * Celular: una comida en una fila: el emoji (de la receta o de la comida), el tipo en mayúsculas y lo que
 * hay seguido ("Charquicán · Ensalada · Fruta", hasta 2 líneas); vacía, un ＋. Lo mismo que la celda.
 */
function FilaComidaCel({
  tipo,
  comida,
  recetas,
  alimentos,
  onClick,
}: {
  tipo: (typeof TIPOS_COMIDA)[number];
  comida?: ComidaPlanificada;
  recetas: Map<string, Receta>;
  alimentos: Map<string, Alimento>;
  onClick: () => void;
}) {
  const items = itemsVisibles(comida, tipo.id, recetas, alimentos);
  const llenos = items.filter((x): x is ItemComida => !!x);
  const vacios = esComidaEntera(comida, tipo.id, recetas, alimentos) ? 0 : items.length - llenos.length;
  const nombres = llenos.map((x) => nombreItem(x, recetas, alimentos));
  const conReceta = llenos.some((x) => x.recetaId || alimentoQueSeCompra(x, alimentos));
  const emoji = emojiComida(comida, recetas, alimentos) ?? (llenos.length ? "🍴" : tipo.emoji);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${tipo.nombre}: ${nombres.length ? nombres.join(", ") : "nada todavía"}${vacios && nombres.length ? ` (${vacios} ${vacios === 1 ? "espacio libre" : "espacios libres"})` : ""}`}
      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 py-1 text-left transition active:bg-superficie-2"
    >
      <span aria-hidden className={cx("w-7 shrink-0 text-center text-[1.375rem] leading-none", !llenos.length && "opacity-45 grayscale")}>
        {emoji}
      </span>
      <span className="w-[5rem] shrink-0 text-xs font-bold uppercase tracking-wide text-tinta-suave">{tipo.nombre}</span>
      <span className="line-clamp-2 min-w-0 flex-1 break-words text-[0.9375rem] font-semibold leading-snug">{nombres.join(" · ")}</span>
      {llenos.length > 0 && conReceta && <span className="num shrink-0 text-xs font-bold text-tinta-suave">👥{comida!.porciones}</span>}
      {/* Vacía: un ＋ punteado (como la celda del tablet). Con espacios libres, sólo un ＋ tenue. */}
      {!llenos.length ? (
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-borde text-base leading-none text-tinta-suave">
          ＋
        </span>
      ) : (
        vacios > 0 && (
          <span aria-hidden className="w-7 shrink-0 text-center text-base leading-none text-borde">
            ＋
          </span>
        )
      )}
    </button>
  );
}

/** El alimento (del catálogo) de un espacio sin receta, si tiene. */
const alimentoDe = (x: ItemComida | null | undefined, alimentos: Map<string, Alimento>) =>
  x && !x.recetaId && x.alimentoId ? alimentos.get(x.alimentoId) : undefined;
const alimentoQueSeCompra = (x: ItemComida, alimentos: Map<string, Alimento>) => {
  const a = alimentoDe(x, alimentos);
  return !!a && !a.noComprar;
};

// ---------- Elegir qué se come ----------

const textoLibre = (x: ItemComida | null | undefined) => (x && !x.recetaId && !x.alimentoId ? (x.texto ?? "") : "");

/** Hasta cuántos espacios puede tener una comida (el mismo tope de normalizar: MAX_ITEMS_COMIDA). */
const MAX_ESPACIOS = 12;
/** Un segundo toque del mismo ítem antes de esto (ms) es un doble toque: no se pone otra vez. */
const DOBLE_TOQUE_MS = 600;
/** Qué ítem es, para reconocer un doble toque: la receta, el alimento o el texto (sin tildes ni mayúsculas). */
const claveDeItem = (x: ItemComida): string => (x.recetaId ? `r:${x.recetaId}` : x.alimentoId ? `a:${x.alimentoId}` : `t:${claveTexto(x.texto ?? "")}`);
/** «Más usados en la colación»: el nombre de la comida con su artículo. */
const CON_ARTICULO: Record<TipoComida, string> = {
  desayuno: "el desayuno",
  colacion: "la colación",
  almuerzo: "el almuerzo",
  once: "la once",
  cena: "la cena",
};
/** En el desayuno, la colación y la once se ofrecen primero los alimentos; en el almuerzo y la cena, las recetas. */
const ALIMENTOS_PRIMERO = new Set<TipoComida>(["desayuno", "colacion", "once"]);

/** Los textos del editor del menú (también los usan las pruebas en el navegador). */
export const TEXTOS_ASIGNAR = {
  buscar: "Buscar receta o alimento",
  buscarEjemplo: "🔎 Buscar receta o alimento…",
  masUsados: (tipo: TipoComida) => `Más usados en ${CON_ARTICULO[tipo]}`,
  todos: "Todos los alimentos ›",
  soloMasUsados: "‹ Sólo los más usados",
  todosTitulo: "Todos los alimentos",
  alimentos: "🥛 Alimentos",
  recetas: "📖 Recetas",
  nada: (q: string) => `No hay recetas ni alimentos con «${q}».`,
  comoTexto: "Ponerlo como texto",
  escribe: "…o escribe algo (no va a la lista)",
  otroItem: "＋ Otro ítem",
  sinRecetas: "Todavía no hay recetas. Créalas en la pestaña Recetas.",
};

/**
 * Lo que se come en una comida, espacio por espacio (ver ESPACIOS_COMIDA): se elige un espacio arriba
 * y se llena abajo con un alimento de la casa, una receta o texto libre. Un solo buscador («Buscar receta o
 * alimento…») con dos grupos; sin escribir, «Más usados» (lib/alimentos.ts, masUsados) y «Todos los alimentos ›».
 * Si no encuentra nada, «＋ Agregar «Kiwi» a los alimentos» (abre el editor de alimentos y lo pone al guardar) o
 * «Ponerlo como texto». «＋ Otro ítem» suma un espacio (hasta 12). Cada cambio se guarda al tiro y pasa al espacio
 * vacío que sigue; cuando no queda ninguno vacío, se cierra (con un solo espacio, como antes).
 */
function AsignarComida({ fecha, tipo, hoy, alCerrar }: { fecha: string; tipo: TipoComida; hoy: string; alCerrar: () => void }) {
  const { estado, actualizar } = useDatos();
  const { proteger } = useCandado();
  const clave = claveComida(fecha, tipo);
  const actual = estado.plan[clave];
  const recetas = useMemo(() => new Map(estado.recetas.map((r) => [r.id, r])), [estado.recetas]);
  const catalogo = alimentosDe(estado);
  const alimentos = useMemo(() => mapaAlimentos(alimentosDe({ alimentos: estado.alimentos })), [estado.alimentos]);
  // «＋ Otro ítem»: cuántos espacios mostrar como mínimo (los de más quedan vacíos hasta que se llenen).
  const [minimo, setMinimo] = useState(0);
  const guardados = itemsVisibles(actual, tipo, recetas, alimentos);
  const items = guardados.length >= minimo ? guardados : [...guardados, ...Array<null>(minimo - guardados.length).fill(null)];
  const espacios = ESPACIOS_COMIDA[tipo];
  const tamFamilia = Math.max(1, estado.miembros.length);
  // Una comida nueva parte con las porciones de la última de su tipo (la colación suele ser para menos).
  const [porciones, setPorciones] = useState(() => actual?.porciones ?? porcionesIniciales(estado.plan, tipo, fecha, tamFamilia));
  // La comida entera («Comemos fuera») se abre en su primer espacio: lo que se elija la reemplaza.
  const entera = esComidaEntera(actual, tipo, recetas, alimentos);
  const primerVacio = entera ? 0 : Math.max(0, items.findIndex((x) => !x));
  const [elegido, setElegido] = useState(primerVacio);
  const [busqueda, setBusqueda] = useState("");
  const [texto, setTexto] = useState(() => textoLibre(items[primerVacio]));
  const [verReceta, setVerReceta] = useState<Receta | null>(null);
  const [verTodos, setVerTodos] = useState(false);
  // «＋ Agregar «Kiwi» a los alimentos»: el editor de alimentos, y al guardar se pone en el espacio elegido.
  const [creando, setCreando] = useState<Alimento | null>(null);
  const listaRef = useRef<HTMLDivElement>(null);
  const elegirRef = useRef<HTMLDivElement>(null);
  const t = TIPOS_COMIDA.find((x) => x.id === tipo)!;
  const dia = DIAS_LARGOS[(new Date(fecha + "T12:00:00Z").getUTCDay() + 6) % 7];
  const unSolo = items.length === 1;
  // Si otro equipo dejó la comida con menos espacios mientras está abierta.
  const sel = Math.min(elegido, items.length - 1);
  const espacio: Espacio | undefined = espacios[sel];

  const seleccionar = (i: number, mostrarAbajo = false) => {
    setElegido(i);
    setTexto(textoLibre(items[i]));
    setBusqueda("");
    setVerTodos(false);
    if (mostrarAbajo) elegirRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  // Doble toque rápido en un botón («🍎 Manzana»): el primer toque lo pone y pasa al espacio siguiente, y el botón
  // queda en el mismo lugar, así que el segundo lo pondría también ahí (y la lista lo contaría doble). El mismo ítem
  // otra vez antes de DOBLE_TOQUE_MS se ignora; para ponerlo en dos espacios basta tocarlo de nuevo un rato después.
  const ultimoPuesto = useRef<{ clave: string; t: number } | null>(null);
  // Mirar qué hay (y ver una receta) es libre; cambiar el menú pide el PIN en la pared.
  const ponerEn = (i: number, item: ItemComida | null) =>
    proteger(() => {
      if (item) {
        const k = claveDeItem(item);
        const ahora = Date.now();
        const u = ultimoPuesto.current;
        if (u && u.clave === k && ahora - u.t < DOBLE_TOQUE_MS) return;
        ultimoPuesto.current = { clave: k, t: ahora };
      }
      // Se aplica sobre lo último guardado: si otro equipo cambió otro espacio, no se pisa.
      void actualizar("plan", (plan) => ponerItem(plan, clave, tipo, i, item, porciones));
      if (!item) return seleccionar(i);
      const despues = items.map((x, j) => (j === i ? item : x));
      const siguiente = despues.findIndex((x, j) => j > i && !x);
      const otro = siguiente >= 0 ? siguiente : despues.findIndex((x) => !x);
      if (otro < 0) return alCerrar();
      seleccionar(otro);
      // En el teléfono: que se vea qué quedó puesto y cuál sigue.
      listaRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });

  /** La comida entera de una vez ("Comemos fuera", "Sin colación") o, con null, quitarla. */
  const ponerTodo = (c: ComidaPlanificada | null) =>
    proteger(() => {
      void actualizar("plan", (plan) => ponerComida(plan, clave, c));
      alCerrar();
    });

  // Las porciones se guardan al cerrar (o con el próximo ítem que se ponga).
  const cerrar = () => {
    if (actual && porciones !== actual.porciones)
      proteger(() => void actualizar("plan", (plan) => (plan[clave] ? { ...plan, [clave]: { ...plan[clave], porciones } } : plan)));
    alCerrar();
  };

  const q = busqueda.trim();
  const qSin = sinTildes(busqueda);
  const filtradas = estado.recetas
    .filter((r) => sinTildes(r.nombre).includes(qSin))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  // Sin escribir: los más usados en este tipo de comida, ordenados por lo que se espera en el espacio (o todos).
  const aliVisibles = q ? buscarAlimentos(catalogo, q) : verTodos ? buscarAlimentos(catalogo, "") : masUsados(estado.plan, catalogo, tipo, { hoy, espacio: sel });
  const nada = !!q && !aliVisibles.length && !filtradas.length;
  const paraCrear = q ? nuevoAlimento(nombreDesdeBusqueda(q)) : null;
  // Los atajos de texto que quedan («Pan con palta», «Fruta», «Ensalada»): los que se llaman como un alimento ya
  // están arriba, como alimento.
  const atajosItem = (espacio?.atajos ?? []).filter((a) => !alimentoPorNombre(catalogo, a));
  const atajosTodo = atajosComida(tipo);
  const actualSel = items[sel];

  if (verReceta) return <RecetaDetalle receta={verReceta} alCerrar={() => setVerReceta(null)} porcionesIniciales={porciones} />;
  if (creando)
    return (
      <EditorAlimento
        key={creando.id}
        inicial={creando}
        nuevo
        alCerrar={() => setCreando(null)}
        alGuardado={(a) => {
          setCreando(null);
          setBusqueda("");
          ponerEn(sel, itemDeAlimento(a));
        }}
      />
    );

  const chipAlimento = (a: Alimento) => {
    const puesto = !!actualSel && !actualSel.recetaId && actualSel.alimentoId === a.id;
    return (
      <button
        key={a.id}
        type="button"
        aria-pressed={puesto}
        onClick={() => ponerEn(sel, itemDeAlimento(a))}
        className={cx(
          "inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full px-4 text-base font-bold transition active:scale-95 cel:px-3",
          puesto ? "bg-acento text-acento-tinta" : "bg-superficie-2",
        )}
      >
        <span aria-hidden className="shrink-0 text-xl leading-none">
          {a.emoji || "🍽️"}
        </span>
        <span className="min-w-0 truncate">{a.nombre}</span>
      </button>
    );
  };

  const titulo = (texto: string) => <h4 className="mb-1.5 text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm">{texto}</h4>;
  const bloqueAlimentos =
    (aliVisibles.length > 0 || (!q && catalogo.length > 0)) && (
      <div key="alimentos">
        {titulo(q ? TEXTOS_ASIGNAR.alimentos : verTodos ? TEXTOS_ASIGNAR.todosTitulo : TEXTOS_ASIGNAR.masUsados(tipo))}
        <div className="flex flex-wrap gap-2">
          {aliVisibles.map(chipAlimento)}
          {!q && (
            <button
              type="button"
              aria-expanded={verTodos}
              onClick={() => setVerTodos((v) => !v)}
              className="inline-flex min-h-11 items-center rounded-full border-2 border-borde px-4 text-base font-bold text-acento transition active:scale-95 cel:px-3"
            >
              {verTodos ? TEXTOS_ASIGNAR.soloMasUsados : TEXTOS_ASIGNAR.todos}
            </button>
          )}
        </div>
      </div>
    );
  const bloqueRecetas = (filtradas.length > 0 || !q) && (
    <div key="recetas">
      {(q || ALIMENTOS_PRIMERO.has(tipo)) && filtradas.length > 0 && titulo(TEXTOS_ASIGNAR.recetas)}
      {/* Celular: baldosas de 3 columnas (unas 9 recetas por pantalla). */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 cel:grid-cols-3 cel:gap-1.5">
        {filtradas.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => ponerEn(sel, { recetaId: r.id })}
            className={cx(
              "flex min-h-24 flex-col items-center justify-center gap-1 rounded-2xl border-[3px] bg-superficie p-2 text-center transition active:scale-95 cel:min-h-20 cel:gap-0.5 cel:rounded-xl cel:border-2 cel:p-1.5",
              actualSel?.recetaId === r.id ? "border-acento" : "border-borde",
            )}
          >
            <FotoReceta receta={r} className="size-12 text-4xl cel:size-9 cel:text-[1.75rem]" />
            <span className="text-lg font-extrabold leading-tight cel:line-clamp-2 cel:text-sm cel:break-words">{r.nombre}</span>
          </button>
        ))}
        {filtradas.length === 0 && <p className="col-span-full py-4 text-center text-lg text-tinta-suave">{TEXTOS_ASIGNAR.sinRecetas}</p>}
      </div>
    </div>
  );

  return (
    <Modal
      titulo={`${t.emoji} ${t.nombre} del ${dia.toLowerCase()} ${partes(fecha).dia}`}
      alCerrar={cerrar}
      ancho="max-w-3xl"
      pie={
        <>
          {actual && (
            <Boton variante="peligro" className="mr-auto" onClick={() => ponerTodo(null)}>
              {unSolo ? "Quitar" : "Quitar todo"}
            </Boton>
          )}
          <Boton variante="primario" onClick={cerrar}>
            Listo
          </Boton>
        </>
      }
    >
      <div className="space-y-5 cel:space-y-4">
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-superficie-2 p-3 cel:gap-x-3 cel:gap-y-0 cel:py-1.5 cel:pl-3 cel:pr-1.5">
          <span className="text-lg font-bold cel:flex-1 cel:text-base">¿Para cuántos?</span>
          <Contador valor={porciones} alCambiar={setPorciones} max={Math.max(MAX_PORCIONES, porciones)} etiqueta="porciones" />
          <span className="text-base text-tinta-suave cel:basis-full cel:pb-1 cel:text-xs">Las cantidades se ajustan solas.</span>
        </div>

        {/* grid-cols-1 (minmax(0, 1fr)): un nombre largo se corta con "…" en vez de ensanchar la columna. */}
        <div ref={listaRef} className={cx("grid scroll-mt-2 grid-cols-1 gap-2", !unSolo && "sm:grid-cols-2")}>
          {items.map((x, i) => (
            <EspacioFila
              key={i}
              etiqueta={espacios[i]?.nombre ?? (unSolo ? t.nombre : `Ítem ${i + 1}`)}
              ejemplo={espacios[i]?.ejemplo}
              item={x}
              recetas={recetas}
              alimentos={alimentos}
              porciones={porciones}
              elegido={i === sel && !unSolo}
              alElegir={() => seleccionar(i, true)}
              alVaciar={() => ponerEn(i, null)}
              alVer={(r) => setVerReceta(r)}
            />
          ))}
          {items.length < MAX_ESPACIOS && !entera && (
            <button
              type="button"
              onClick={() => {
                const i = items.length;
                setMinimo(i + 1);
                setElegido(i);
                setTexto("");
                setBusqueda("");
                setVerTodos(false);
                setTimeout(() => elegirRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 0);
              }}
              className="flex min-h-16 items-center justify-center rounded-2xl border-[3px] border-dashed border-borde px-3 text-lg font-bold text-tinta-suave transition active:scale-[0.98] cel:min-h-12 cel:rounded-xl cel:border-2 cel:text-base"
            >
              {TEXTOS_ASIGNAR.otroItem}
            </button>
          )}
        </div>

        <div ref={elegirRef} className="scroll-mt-2 space-y-4 cel:space-y-3">
          {!unSolo && (
            <h3 className="text-xl font-extrabold cel:text-[1.0625rem]">
              Para {espacio?.nombre ? `«${espacio.nombre}»` : `el ítem ${sel + 1}`}
              {espacio && !espacio.nombre && <span className="font-bold text-tinta-suave"> · p. ej. {espacio.ejemplo.toLowerCase()}</span>}
            </h3>
          )}
          <Entrada
            type="search"
            aria-label={TEXTOS_ASIGNAR.buscar}
            placeholder={TEXTOS_ASIGNAR.buscarEjemplo}
            enterKeyHint="search"
            autoComplete="off"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
          {nada ? (
            <div className="rounded-2xl bg-superficie-2 p-3">
              <p className="text-lg text-tinta-suave cel:text-base">{TEXTOS_ASIGNAR.nada(q)}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {paraCrear && (
                  <Boton variante="primario" onClick={() => proteger(() => setCreando(nuevoAlimento(nombreDesdeBusqueda(q))))}>
                    {TEXTOS_ALIMENTOS.agregar(paraCrear.nombre)}
                  </Boton>
                )}
                <Boton className="bg-superficie" onClick={() => ponerEn(sel, itemDesdeTexto(q, catalogo))}>
                  {TEXTOS_ASIGNAR.comoTexto}
                </Boton>
              </div>
            </div>
          ) : ALIMENTOS_PRIMERO.has(tipo) ? (
            [bloqueAlimentos, bloqueRecetas]
          ) : (
            [bloqueRecetas, bloqueAlimentos]
          )}
        </div>

        <div>
          <span className="mb-1.5 block text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm">{TEXTOS_ASIGNAR.escribe}</span>
          <div className="mb-2 flex flex-wrap gap-2 empty:hidden">
            {/* Con un solo espacio, ponerlo o poner la comida entera es lo mismo: van todos juntos. */}
            {(unSolo ? [...new Set([...atajosItem, ...atajosTodo])] : atajosItem).map((a) => (
              <button
                key={a}
                type="button"
                // Si es el nombre de un alimento, va el alimento (suma a la lista).
                onClick={() => (unSolo ? ponerTodo({ ...itemDesdeTexto(a, catalogo), porciones }) : ponerEn(sel, itemDesdeTexto(a, catalogo)))}
                className={cx(
                  "min-h-11 rounded-full px-4 text-base font-bold",
                  actualSel && !actualSel.recetaId && !actualSel.alimentoId && actualSel.texto === a ? "bg-acento text-acento-tinta" : "bg-superficie-2",
                )}
              >
                {a}
              </button>
            ))}
          </div>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              // Escrito igual que un alimento: el alimento; si no, el texto tal cual.
              if (texto.trim()) ponerEn(sel, itemDesdeTexto(texto, catalogo));
            }}
          >
            <Entrada
              value={texto}
              aria-label="Escribe algo sin receta"
              onChange={(e) => setTexto(e.target.value)}
              placeholder={`Ej.: ${espacio?.ejemplo ?? "Completos"}`}
            />
            <Boton type="submit" variante="primario" disabled={!texto.trim()}>
              Poner
            </Boton>
          </form>
        </div>

        {!unSolo && (
          <div>
            <span className="mb-1.5 block text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm">Para toda la comida (vacía los demás espacios)</span>
            <div className="flex flex-wrap gap-2">
              {atajosTodo.map((a) => (
                <button
                  key={a}
                  type="button"
                  onClick={() => ponerTodo({ texto: a, porciones })}
                  className={cx(
                    "min-h-11 rounded-full border-2 px-4 text-base font-bold",
                    entera && actual?.texto === a ? "border-acento bg-acento text-acento-tinta" : "border-borde",
                  )}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Un espacio de la comida en el editor: tocarlo lo elige para llenarlo abajo. Con un alimento, «2 en total». */
function EspacioFila({
  etiqueta,
  ejemplo,
  item,
  recetas,
  alimentos,
  porciones,
  elegido,
  alElegir,
  alVaciar,
  alVer,
}: {
  etiqueta: string;
  ejemplo?: string;
  item: ItemComida | null;
  recetas: Map<string, Receta>;
  alimentos: Map<string, Alimento>;
  porciones: number;
  elegido: boolean;
  alElegir: () => void;
  alVaciar: () => void;
  alVer: (r: Receta) => void;
}) {
  const r = item?.recetaId ? recetas.get(item.recetaId) : undefined;
  const a = r ? undefined : alimentoDe(item, alimentos);
  return (
    <div
      className={cx(
        "flex min-h-16 items-center gap-1 rounded-2xl border-[3px] pr-1.5 transition cel:min-h-13 cel:rounded-xl cel:border-2 cel:pr-1",
        elegido ? "border-acento bg-acento-suave" : item ? "border-borde bg-superficie" : "border-dashed border-borde bg-superficie",
      )}
    >
      <button type="button" onClick={alElegir} aria-pressed={elegido} className="flex min-w-0 flex-1 items-center gap-2.5 self-stretch py-1.5 pl-3 text-left cel:gap-2 cel:py-1 cel:pl-2">
        {r ? (
          <FotoReceta receta={r} className="size-10 text-3xl cel:size-8 cel:text-2xl" />
        ) : (
          <span aria-hidden className={cx("w-10 shrink-0 text-center text-2xl cel:w-8 cel:text-xl", !item && "text-borde")}>
            {item ? a?.emoji || "🍴" : "＋"}
          </span>
        )}
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-sm font-extrabold uppercase text-tinta-suave cel:text-xs">{etiqueta}</span>
          <span className="flex min-w-0 items-baseline gap-1.5">
            <span className={cx("min-w-0 truncate text-lg", item ? "font-extrabold" : "text-tinta-suave")}>
              {item ? nombreItem(item, recetas, alimentos) : ejemplo ? `Ej.: ${ejemplo}` : "Vacío"}
            </span>
            {/* Lo que va a la lista por esta comida: las porciones × lo de una persona. */}
            {a && <span className="num shrink-0 whitespace-nowrap text-base font-bold text-tinta-suave cel:text-sm">· {textoTotal(a, porciones)}</span>}
          </span>
        </span>
      </button>
      {r && (
        <BotonIcono etiqueta={`Ver la receta: ${r.nombre}`} onClick={() => alVer(r)}>
          📖
        </BotonIcono>
      )}
      {item && (
        <BotonIcono etiqueta={`Vaciar ${etiqueta.toLowerCase()}`} onClick={alVaciar}>
          ✕
        </BotonIcono>
      )}
    </div>
  );
}

// ---------- Generar lista de compras ----------

// Qué parte marcado al abrir: parteMarcada (lib/compras.ts).

function GenerarLista({ lunes, alCerrar, alEnviar }: { lunes: string; alCerrar: () => void; alEnviar: () => void }) {
  const { estado, actualizar } = useDatos();
  // Se calcula una vez al abrir: descuenta lo que ya está en el carro de esta semana. Con los alimentos de la casa.
  // 📖 Las medidas de la casa («un chorrito» = 2 cda) en vez de las de siempre (sin palabras, la lista de antes).
  const [lineas] = useState(() => generarLista(estado.plan, estado.recetas, lunes, estado.compras, alimentosDe(estado), glosarioDe(estado)));
  // Lo escrito a mano en el menú («Fruta picada»): aparte, sin cantidad y desmarcado.
  const [escritos] = useState(() => textosSinCantidad(estado.plan, lunes, alimentosDe(estado), estado.compras, lineas));
  const todas = useMemo(() => [...lineas, ...escritos], [lineas, escritos]);
  // Lo «No se compra» (agua de la llave, hielo de la casa) no aparece en la lista: se dice abajo.
  const [noSeCompran] = useState(() => noSeCompranDeSemana(estado.plan, estado.recetas, lunes, alimentosDe(estado)));
  // Qué parte marcado al abrir: ver parteMarcada.
  const [incluir, setIncluir] = useState<Set<string>>(() => new Set(todas.filter(parteMarcada).map((l) => l.clave)));
  const grupos = agruparPorCategoria(lineas);
  const delMenu = estado.compras.filter((c) => c.origen === "menu" && c.semana === lunes);
  const yaHabia = delMenu.length > 0;
  const nPendientes = delMenu.filter((c) => !c.comprado).length;
  const nDescontados = lineas.filter((l) => l.yaComprado || l.descontado).length;
  // Lo mismo anotado a mano en Compras (no se junta: ver anotadoAMano); se avisa en su línea.
  const [aMano] = useState(() => {
    const m = new Map<string, string>();
    for (const l of todas) {
      const c = anotadoAMano(estado.compras, l.nombre);
      if (c) m.set(l.clave, avisoAMano(c));
    }
    return m;
  });

  const elegidas = todas.filter((l) => incluir.has(l.clave) && !(l.yaComprado && l.cantidad === 0));
  // El usuario desmarcó algo que partió marcado (ver parteMarcada).
  const quedaPorMandar = todas.some((l) => parteMarcada(l) && !incluir.has(l.clave));
  const enviar = () => {
    actualizar("compras", (lista) => [
      // Reemplaza lo que el menú de esta semana había mandado antes y aún no se compra.
      ...lista.filter((c) => !(c.origen === "menu" && c.semana === lunes && !c.comprado)),
      ...elegidas.map((l: LineaGenerada) => lineaAItem(l, lunes, nuevoId("com"))),
    ]);
    alEnviar();
  };

  /** Una línea para marcar o desmarcar (la lista y lo escrito a mano usan la misma). */
  const fila = (l: LineaGenerada) => {
    const marcado = incluir.has(l.clave);
    const todoComprado = l.yaComprado && (l.cantidad === 0 || l.cantidad == null);
    // Lo que ya está entero en el carro no se puede volver a mandar (no queda cantidad).
    const fijo = l.yaComprado && l.cantidad === 0;
    return (
      <button
        key={l.clave}
        type="button"
        disabled={fijo}
        onClick={() =>
          setIncluir((s) => {
            const n = new Set(s);
            if (n.has(l.clave)) n.delete(l.clave);
            else n.add(l.clave);
            return n;
          })
        }
        className={cx(
          "flex w-full items-center gap-3 rounded-2xl bg-superficie-2 px-3 py-2 text-left transition cel:min-h-12 cel:gap-2.5 cel:rounded-xl cel:py-1.5",
          !marcado && "opacity-50",
        )}
      >
        <Casilla marcada={marcado} />
        <div className="min-w-0 flex-1">
          <div className="text-xl font-extrabold cel:text-[1.0625rem] cel:leading-snug">
            {l.emoji && <span aria-hidden>{l.emoji} </span>}
            {l.nombre}{" "}
            {todoComprado ? (
              <span className="font-bold text-ok">✓ ya en el carro</span>
            ) : l.cantidad == null && l.unidad !== "al gusto" ? null : (
              // Sin cantidad escrita (p. ej. «Cazuela: pollo, papas»): sólo el nombre, como en la lista.
              <span className="num font-bold text-acento">{conAprox(textoCantidad(l.cantidad, l.unidad), l.estimado && l.cantidad != null)}</span>
            )}
          </div>
          {/* En el teléfono, en dos líneas: la marca «(sin cantidad)» va al final y no se puede cortar. */}
          <div className="truncate text-sm text-tinta-suave cel:line-clamp-2 cel:whitespace-normal">
            {l.deLaLlave && "🚰 márcala sólo si la compras · "}
            {aMano.has(l.clave) && `${aMano.get(l.clave)} · `}
            {l.descontado && !todoComprado && `ya compraste ${l.descontado} · `}
            {l.necesario && !todoComprado && `${l.necesario} en total · `}
            {l.recetas.join(" · ")}
          </div>
        </div>
      </button>
    );
  };

  return (
    <Modal
      titulo={`🛒 Compras del menú · ${rangoSemana(lunes)}`}
      tituloCorto={`🛒 Compras · ${semanaCorta(lunes)}`}
      alCerrar={alCerrar}
      ancho="max-w-3xl"
      pie={
        <>
          <span className="mr-auto text-base text-tinta-suave cel:hidden">Desmarca lo que ya tienes en casa.</span>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton variante="primario" grande disabled={elegidas.length === 0 && nPendientes === 0} onClick={enviar}>
            {elegidas.length > 0 ? (
              `Mandar ${elegidas.length} a la lista`
            ) : nPendientes > 0 ? (
              <>
                {/* Celular: sin «pendientes», para que quepa en una fila con «Cancelar» aun en 320 px. */}
                <span className="cel:hidden">{`Quitar ${nPendientes} ${nPendientes === 1 ? "pendiente" : "pendientes"} de la lista`}</span>
                <span className="hidden cel:inline">{`Quitar ${nPendientes} de la lista`}</span>
              </>
            ) : (
              "Nada que mandar"
            )}
          </Boton>
        </>
      }
    >
      {/* Celular: la ayuda va arriba de la lista (en el pie no cabe junto a los botones). */}
      <p className="mb-3 hidden text-sm text-tinta-suave cel:block">Desmarca lo que ya tienes en casa.</p>
      {yaHabia && (
        <p className="mb-4 rounded-2xl bg-acento-suave px-4 py-3 text-lg cel:mb-3 cel:px-3 cel:py-2 cel:text-[0.9375rem]">
          {elegidas.length === 0 && nPendientes > 0 ? (
            `${quedaPorMandar ? "Desmarcaste todo." : "No queda nada por mandar."} Al confirmar se quitan de la lista ${nPendientes === 1 ? "el pendiente" : `los ${nPendientes} pendientes`} que había mandado el menú de esta semana.`
          ) : (
            <>
              Ya habías mandado la lista de esta semana.
              {nPendientes > 0 && " Lo pendiente se reemplaza por esta."}
              {nDescontados === 1
                ? " A 1 ingrediente se le descontó lo que ya compraste."
                : nDescontados > 1
                  ? ` A ${nDescontados} ingredientes se les descontó lo que ya compraste.`
                  : ""}
            </>
          )}
        </p>
      )}
      <div className="space-y-5 cel:space-y-4">
        {grupos.map((g) => (
          <div key={g.nombre}>
            <h3 className="mb-2 text-lg font-extrabold uppercase text-tinta-suave cel:mb-1.5 cel:text-[0.8125rem] cel:tracking-wide">
              {g.emoji} {g.nombre}
            </h3>
            <div className="space-y-1.5">
              {g.items.map(fila)}
            </div>
          </div>
        ))}
        {escritos.length > 0 && (
          <div>
            <h3 className="mb-2 text-lg font-extrabold uppercase text-tinta-suave cel:mb-1.5 cel:text-[0.8125rem] cel:tracking-wide">
              ✍️ Escrito a mano en el menú (sin cantidad)
            </h3>
            <p className="mb-2 text-base text-tinta-suave cel:mb-1.5 cel:text-sm">No se sabe cuánto: márcalo si hay que comprarlo.</p>
            <div className="space-y-1.5">{escritos.map(fila)}</div>
          </div>
        )}
      </div>
      {noSeCompran.length > 0 && (
        <p className="mt-4 text-base text-tinta-suave cel:mt-3 cel:text-sm">
          🚰 No van a la lista (no se compran): {noSeCompran.join(", ")}.
        </p>
      )}
      {lineas.some((l) => l.estimado && l.cantidad != null) && (
        <p className="mt-4 text-base text-tinta-suave cel:mt-3 cel:text-sm">≈ quiere decir cantidad aproximada: la calculó o la propuso la app.</p>
      )}
    </Modal>
  );
}
