"use client";

import { useEffect, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import { useCandado } from "@/lib/candado";
import type { Ingrediente, PalabraFamilia, Receta, Unidad } from "@/lib/datos/tipos";
import { CATEGORIAS_INGREDIENTE, UNIDADES, adivinarCategoriaIngrediente, escalar, quitarComprasDeReceta, textoCantidad } from "@/lib/compras";
import { leerCantidad, redondeoCocina, textoParaEditar } from "@/lib/cantidades";
import { itemsLlenos, quitarRecetaDelPlan } from "@/lib/comidas";
import { alimentosDe } from "@/lib/alimentos";
import { conMedidaDeLaCasa, esMedida, glosarioDe, medidaEn, tienePalabras } from "@/lib/glosario";
import { hoy, lunesDe } from "@/lib/fechas";
import {
  buscarRecetas,
  hayCambiosReceta,
  juntarRecetas,
  mensajeFotoNoSubio,
  ponerReceta,
  sinElegir,
  type Choque,
  type Lado,
  type Puesta,
} from "@/lib/recetas-juntar";
import { MAX_PORCIONES, deshacerVarias, porcionesFamilia, textoGuardado, type Guardado } from "@/lib/varias";
import { TEXTOS_VARIAS, guardarBorradorVarias, type BorradorVarias } from "@/lib/varias-cliente";
import { nuevoId } from "@/lib/ejemplo";
import { subirFoto } from "@/lib/datos/nube";
import * as cliente from "@/lib/dictados/cliente";
import {
  TEXTOS,
  TEXTOS_IMPORTAR,
  conAprox,
  fechaDictado,
  otraVersionDaLoMismo,
  otraVersionFallo,
  sePuedeRevisar,
  textoOtraVersionFallo,
  textosDe,
} from "@/lib/dictados/textos";
import type { DictadoPublico } from "@/lib/dictados/tipos";
import { borradorVacio, borrarRevision, guardarRevision, leerRevision, limpiarReceta } from "@/lib/dictados/revision";
import { useDictados } from "@/lib/dictados/useDictados";
import DictarReceta from "./DictarReceta";
import ImportarReceta from "./ImportarReceta";
import VariasRecetas from "./VariasRecetas";
import { FRACCIONES_BOTONES, verFracciones } from "./fracciones";
import { AvisoDictados, ModalDictados } from "./Dictados";
import { OriginalReceta, mensajeNube } from "./Escuchar";
import { ListaAlimentos, TEXTOS_ALIMENTOS, useEdicionAlimentos } from "./VistaAlimentos";
import { AvisoPalabras, ConPalabras, EditorPalabra, ListaPalabras, SugerenciasPalabras, TEXTOS_PALABRAS, palabraNueva, useEdicionPalabras } from "./VistaPalabras";
import { AreaTexto, Boton, BotonIcono, Campo, Casilla, Contador, Entrada, Modal, Selector, SubPestanas, Vacio, cx } from "./ui";

export function FotoReceta({ receta, className }: { receta: Pick<Receta, "foto" | "emoji" | "nombre">; className?: string }) {
  if (receta.foto)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={receta.foto} alt={receta.nombre} className={cx("shrink-0 rounded-xl object-cover", className)} />;
  return (
    <span className={cx("inline-flex shrink-0 items-center justify-center", className)} aria-hidden>
      {receta.emoji || "🍽️"}
    </span>
  );
}

// `revision`: el borrador de una receta dictada (Receta ya tiene un campo `dictado`, por eso otro nombre).
type Editando = Receta | "nueva" | { revision: DictadoPublico };

/**
 * Las sub-pestañas de Recetas: las 🍲 recetas, los 🥛 Alimentos de la casa y las 📖 Palabras de la familia. La elegida
 * se recuerda mientras la app está abierta (al volver a la pestaña Recetas).
 */
type SubRecetas = "recetas" | "alimentos" | "palabras";
let subElegida: SubRecetas = "recetas";

export default function VistaRecetas() {
  const { estado, actualizar, nube, actual } = useDatos();
  const { proteger } = useCandado();
  const dictados = useDictados(true);
  const [sub, setSubEstado] = useState<SubRecetas>(subElegida);
  const setSub = (s: SubRecetas) => {
    subElegida = s;
    setSubEstado(s);
  };
  const ali = useEdicionAlimentos();
  const [busquedaAli, setBusquedaAli] = useState("");
  const pal = useEdicionPalabras();
  const [busquedaPal, setBusquedaPal] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [viendo, setViendo] = useState<Receta | null>(null);
  const [editando, setEditando] = useState<Editando | null>(null);
  const [dictando, setDictando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [verDictados, setVerDictados] = useState(false);
  const [varias, setVarias] = useState(false);
  // «Se agregaron N recetas · Deshacer» (como «Repetir semana» en el Menú): 15 s para deshacer.
  const [aviso, setAviso] = useState<{ texto: string; guardado?: Guardado; revisado?: BorradorVarias } | null>(null);
  const relojAviso = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ponerAviso = (a: { texto: string; guardado?: Guardado; revisado?: BorradorVarias } | null) => {
    if (relojAviso.current) clearTimeout(relojAviso.current);
    setAviso(a);
    if (a) relojAviso.current = setTimeout(() => setAviso(null), a.guardado ? 15_000 : 5_000);
  };
  useEffect(() => () => void (relojAviso.current && clearTimeout(relojAviso.current)), []);
  const deshacer = async (g: Guardado, revisado?: BorradorVarias) => {
    // Las que ya están en el menú no se quitan (el menú quedaría apuntando a nada). Con lo último de la nube: otro
    // equipo pudo ponerlas en el menú hace un momento.
    await nube?.revisar().catch(() => {});
    const enMenu = new Set(Object.values(actual().plan).flatMap((c) => itemsLlenos(c).map((i) => i.recetaId ?? "")));
    const r = { deshechas: 0, quedan: 0 };
    const ok = await actualizar("recetas", (lista) => {
      const d = deshacerVarias(lista, g, enMenu);
      r.deshechas = d.deshechas;
      r.quedan = d.quedan;
      return d.lista;
    });
    // Lo revisado vuelve a «📋 Varias recetas» (no hay que pegarlo y revisarlo otra vez).
    // (Sólo si se deshizo todo: si alguna se quedó, guardarlo de nuevo la repetiría.)
    const devolver = ok && r.deshechas > 0 && r.quedan === 0 && !!revisado;
    if (devolver) guardarBorradorVarias(revisado);
    ponerAviso({
      texto: ok ? `${TEXTOS_VARIAS.deshecho(r.deshechas, r.quedan)}${devolver ? ` ${TEXTOS_VARIAS.revisadoSigue}` : ""}` : TEXTOS_VARIAS.noSeGuardo,
    });
  };

  // Por nombre y también por ingrediente («papas» encuentra el charquicán).
  const lista = buscarRecetas(estado.recetas, busqueda);

  // Sólo un dictado «listo» con su borrador (las pantallas lo piden fresco antes): nunca un borrador vacío.
  const revisar = (d: DictadoPublico) => {
    if (!sePuedeRevisar(d)) return;
    setDictando(false);
    setVerDictados(false);
    setEditando({ revision: d });
  };
  // «Pedir otra versión» desde la revisión (borrador de rescate): se cierra y se ve cómo va en 🎙️ Dictadas.
  // Si falló al tiro (p. ej. sin la clave de Gemini), la revisión sigue abierta y dice por qué.
  const otraVersion = async (id: string) => {
    const r = await dictados.procesar(id, true);
    if (r && !otraVersionFallo(r)) {
      setEditando(null);
      setVerDictados(true);
    }
    return r;
  };

  return (
    <section className="flex h-full flex-col gap-3 cel:gap-2">
      {/* Título y botones en una fila; debajo, las sub-pestañas (Recetas · Alimentos) y el buscador: en la pared,
          uno al lado del otro; en el celular, las pestañas a todo el ancho y el buscador debajo, también a todo el
          ancho (al lado de los botones quedaba de 40 px y no se leía lo buscado). */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 font-display text-2xl font-semibold md:text-3xl cel:text-[1.375rem]">Recetario</h1>
        <div className="ml-auto flex gap-2">
          {sub === "recetas" ? (
            <>
              <Boton onClick={() => proteger(() => setDictando(true))}>
                <span className="sm:hidden">{TEXTOS.botonDictarCorto}</span>
                <span className="hidden sm:inline">{TEXTOS.botonDictar}</span>
              </Boton>
              <Boton onClick={() => proteger(() => setImportando(true))} aria-label={TEXTOS_IMPORTAR.boton} title={TEXTOS_IMPORTAR.boton}>
                <span className="lg:hidden">{TEXTOS_IMPORTAR.botonCorto}</span>
                <span className="hidden lg:inline">{TEXTOS_IMPORTAR.boton}</span>
              </Boton>
              <Boton variante="primario" onClick={() => proteger(() => setEditando("nueva"))}>
                ＋ Receta
              </Boton>
            </>
          ) : sub === "alimentos" ? (
            <Boton variante="primario" onClick={() => proteger(() => ali.nuevo())}>
              {TEXTOS_ALIMENTOS.nuevo}
            </Boton>
          ) : (
            <Boton variante="primario" onClick={() => proteger(() => pal.nuevo())}>
              {TEXTOS_PALABRAS.nuevo}
            </Boton>
          )}
        </div>
        <div className="flex basis-full flex-wrap items-center gap-2">
          <SubPestanas
            etiqueta="Qué ver en el Recetario"
            valor={sub}
            alCambiar={setSub}
            opciones={[
              // 🍲 y no 📖: el libro es de «📖 Palabras», al lado (con el mismo dibujo costaba distinguirlas).
              { valor: "recetas", nombre: "Recetas", emoji: "🍲", n: estado.recetas.length, controla: "panel-recetas" },
              { valor: "alimentos", nombre: TEXTOS_ALIMENTOS.pestana, emoji: "🥛", n: alimentosDe(estado).length, controla: "panel-alimentos" },
              { valor: "palabras", nombre: TEXTOS_PALABRAS.pestana, emoji: "📖", n: glosarioDe(estado).length, controla: "panel-palabras" },
            ]}
          />
          {sub === "recetas" ? (
            <Entrada
              key="buscar-recetas"
              type="search"
              aria-label={TEXTOS_RECETAS.buscar}
              className="min-w-64 flex-1 md:max-w-md cel:min-w-0 cel:basis-full"
              placeholder={TEXTOS_RECETAS.buscarEjemplo}
              enterKeyHint="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          ) : sub === "alimentos" ? (
            <Entrada
              key="buscar-alimentos"
              type="search"
              aria-label={TEXTOS_ALIMENTOS.buscar}
              className="min-w-64 flex-1 md:max-w-md cel:min-w-0 cel:basis-full"
              placeholder={TEXTOS_ALIMENTOS.buscarEjemplo}
              enterKeyHint="search"
              value={busquedaAli}
              onChange={(e) => setBusquedaAli(e.target.value)}
            />
          ) : (
            <Entrada
              key="buscar-palabras"
              type="search"
              aria-label={TEXTOS_PALABRAS.buscar}
              className="min-w-64 flex-1 md:max-w-md cel:min-w-0 cel:basis-full"
              placeholder={TEXTOS_PALABRAS.buscarEjemplo}
              enterKeyHint="search"
              value={busquedaPal}
              onChange={(e) => setBusquedaPal(e.target.value)}
            />
          )}
        </div>
      </div>

      {sub === "recetas" && <AvisoDictados d={dictados} alAbrir={() => setVerDictados(true)} />}
      {ali.aviso}
      <AvisoPalabras pal={pal} />
      {aviso && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl bg-acento-suave px-4 py-2 text-lg font-bold cel:gap-2 cel:py-1 cel:pl-3 cel:pr-1 cel:text-[0.9375rem] cel:leading-snug"
        >
          <span className="min-w-0 flex-1 cel:py-1.5">{aviso.texto}</span>
          {aviso.guardado && (
            <Boton
              variante="primario"
              className="shrink-0"
              onClick={() =>
                proteger(() => {
                  const g = aviso.guardado!;
                  const revisado = aviso.revisado;
                  ponerAviso(null);
                  void deshacer(g, revisado);
                })
              }
            >
              {TEXTOS_VARIAS.deshacer}
            </Boton>
          )}
        </div>
      )}

      {sub === "alimentos" ? (
        <div id="panel-alimentos" role="tabpanel" aria-labelledby="pestana-alimentos" className="desliza min-h-0 flex-1 overflow-y-auto">
          <ListaAlimentos busqueda={busquedaAli} ali={ali} />
        </div>
      ) : sub === "palabras" ? (
        <div id="panel-palabras" role="tabpanel" aria-labelledby="pestana-palabras" className="desliza min-h-0 flex-1 overflow-y-auto">
          <ListaPalabras busqueda={busquedaPal} pal={pal} />
        </div>
      ) : (
        <div id="panel-recetas" role="tabpanel" aria-labelledby="pestana-recetas" className="desliza min-h-0 flex-1 overflow-y-auto">
          {lista.length === 0 ? (
            <Vacio emoji="📖" texto={busqueda.trim() ? TEXTOS_RECETAS.sinResultados(busqueda.trim()) : TEXTOS.vacio}>
              {!busqueda && <Boton onClick={() => proteger(() => setVarias(true))}>{TEXTOS_VARIAS.botonVacio}</Boton>}
            </Vacio>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 cel:gap-2.5">
              {lista.map(({ receta: r, lleva }) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setViendo(r)}
                  className="flex flex-col overflow-hidden rounded-3xl bg-superficie text-left shadow-sm transition active:scale-[0.98]"
                >
                  <div className="flex aspect-[4/3] items-center justify-center bg-superficie-2 cel:aspect-[3/2]">
                    <FotoReceta receta={r} className={r.foto ? "size-full rounded-none" : "text-7xl"} />
                  </div>
                  <div className="p-3 cel:px-2.5 cel:py-2">
                    <div className="text-xl font-extrabold leading-tight cel:text-[1.0625rem]">{r.nombre}</div>
                    <div className="mt-1 text-base font-bold text-tinta-suave cel:mt-0.5 cel:text-[0.8125rem]">
                      👥 {r.porciones}
                      {r.tiempoMin ? ` · ⏱ ${r.tiempoMin} min` : ""} · {r.ingredientes.length} ingr.
                      {r.dictado ? (r.dictado.fuente ? " · 📥" : " · 🎙️") : ""}
                    </div>
                    {/* Encontrada por un ingrediente: cuál. */}
                    {lleva && (
                      <div className="mt-1 line-clamp-2 text-base font-bold text-acento cel:mt-0.5 cel:text-[0.8125rem]">
                        {TEXTOS_RECETAS.lleva(lleva)}
                      </div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {viendo && (
        <RecetaDetalle
          receta={estado.recetas.find((r) => r.id === viendo.id) ?? viendo}
          // Si la borraron en otro equipo mientras se miraba, se dice (y no se puede editar: revivía).
          borrada={!estado.recetas.some((r) => r.id === viendo.id)}
          alCerrar={() => setViendo(null)}
          alEditar={() =>
            proteger(() => {
              const r = estado.recetas.find((x) => x.id === viendo.id);
              if (!r) return;
              setEditando(r);
              setViendo(null);
            })
          }
        />
      )}
      {editando && (
        <EditorReceta
          key={editando === "nueva" ? "nueva" : "revision" in editando ? `d:${editando.revision.id}` : editando.id}
          receta={editando === "nueva" || "revision" in editando ? undefined : editando}
          dictado={editando !== "nueva" && "revision" in editando ? editando.revision : undefined}
          alCerrar={() => setEditando(null)}
          alAvisar={(texto) => ponerAviso({ texto })}
          alCambiarDictados={() => void dictados.refrescar()}
          alOtraVersion={otraVersion}
        />
      )}
      {dictando && <DictarReceta alCerrar={() => setDictando(false)} alRevisar={revisar} alCambiar={() => void dictados.refrescar()} />}
      {importando && (
        <ImportarReceta
          gemini={dictados.gemini}
          alCerrar={() => setImportando(false)}
          alVarias={() => {
            setImportando(false);
            setVarias(true);
          }}
          alListo={() => {
            // Desde aquí es una más de la lista: ahí se ve cómo va y se revisa cuando esté.
            setImportando(false);
            setVerDictados(true);
            void dictados.refrescar();
          }}
        />
      )}
      {verDictados && <ModalDictados d={dictados} alCerrar={() => setVerDictados(false)} alRevisar={revisar} />}
      {varias && (
        <VariasRecetas
          alCerrar={() => setVarias(false)}
          alGuardado={(g, revisado) => {
            setVarias(false);
            setBusqueda("");
            ponerAviso({ texto: textoGuardado(g), guardado: g, revisado });
          }}
        />
      )}
      {ali.modales}
      {pal.modales}
    </section>
  );
}

// ---------- Detalle ----------

/** Textos de Recetas (lista, detalle y editor) que no son del dictado. */
const TEXTOS_RECETAS = {
  buscar: "Buscar recetas por nombre o ingrediente",
  buscarEjemplo: "🔎 Buscar receta o ingrediente…",
  sinResultados: (q: string) => `No hay recetas con «${q}» en el nombre ni en los ingredientes.`,
  lleva: (ings: string[]) => `Lleva ${ings.slice(0, 3).join(", ")}${ings.length > 3 ? "…" : ""}`,
  borrada: "Esta receta la borraron en otro equipo.",
  // Editor
  salirTitulo: "¿Salir sin guardar? Se pierden los cambios.",
  salirSi: "Salir sin guardar",
  salirNo: "Seguir editando",
  confirmarBorrar: "¿Borrar? Sale de los menús que vienen y de lo que falta comprar por ella; en los días pasados queda su nombre.",
  borradaEditando: "Mientras la editabas, esta receta la borraron en otro equipo.",
  guardarDeNuevo: "Guardarla de nuevo",
  choquesTitulo: "Mientras editabas, en otro equipo cambiaron lo mismo. Elige qué queda y toca «Guardar»:",
  choquesPie: "Lo demás que cambiaron allá se junta solo con lo tuyo.",
  lo_tuyo: "✏️ Lo tuyo",
  lo_otro: "📱 Del otro equipo",
  juntada: "Receta guardada junto con lo que cambiaron en otro equipo.",
  chocaron: (que: string[]) =>
    `Receta guardada. Ojo: en otro equipo cambiaron al mismo tiempo ${que.length === 1 ? que[0] : `${que.slice(0, -1).join(", ")} y ${que[que.length - 1]}`}; quedó lo tuyo.`,
  agregarNota: (nombre: string) => `Nota para ${nombre.trim() || "este ingrediente"}`,
  paso: (n: number) => `Paso ${n}`,
  pasoHecho: "Toca un paso para tacharlo cuando esté hecho.",
};

/** Una receta sin preparación (p. ej. de «📋 Varias recetas»): sirve igual para el menú y la lista de compras. */
const TEXTOS_SIN_PASOS = {
  detalle: "Sin preparación escrita.",
  agregar: "✏️ Agregar pasos",
  editor: "Sin pasos todavía: no hacen falta para el menú ni para la lista de compras.",
};

export function RecetaDetalle({
  receta,
  alCerrar,
  alEditar: editar,
  porcionesIniciales,
  borrada,
}: {
  receta: Receta;
  alCerrar: () => void;
  alEditar?: () => void;
  porcionesIniciales?: number;
  /** Ya no está en el recetario (la borraron en otro equipo): se dice y no se edita. */
  borrada?: boolean;
}) {
  const { nube, estado } = useDatos();
  const [porciones, setPorciones] = useState(porcionesIniciales ?? receta.porciones);
  const [hechos, setHechos] = useState<Set<number>>(new Set());
  const alEditar = borrada ? undefined : editar;
  // 📖 Las palabras de la familia: subrayadas al leer (tocar una dice qué es) y sus medidas («un chorrito» = 2 cda)
  // en vez de la medida de siempre, en las cantidades estimadas que se dijeron así. Sin palabras, todo como antes.
  const palabras = glosarioDe(estado);
  const medidas = palabras.filter(esMedida);
  const cambiarHecho = (n: number) =>
    setHechos((s) => {
      const x = new Set(s);
      if (x.has(n)) x.delete(n);
      else x.add(n);
      return x;
    });
  // Un paso vacío (sólo espacios) no se muestra como un número sin texto.
  const pasos = receta.pasos.map((p, n) => ({ p: p.trim(), n })).filter((x) => x.p);
  return (
    <Modal
      titulo={receta.nombre}
      alCerrar={alCerrar}
      ancho="max-w-5xl"
      pie={
        alEditar && (
          <Boton onClick={alEditar} className="mr-auto">
            ✏️ Editar
          </Boton>
        )
      }
    >
      {borrada && (
        <p role="alert" className="mb-4 rounded-2xl bg-acento-suave px-4 py-2 text-lg font-bold">
          {TEXTOS_RECETAS.borrada}
        </p>
      )}
      <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] cel:gap-5">
        <div>
          {/* Celular: sin foto no se muestra el bloque 4:3 (sólo un emoji): el emoji va junto a las porciones. */}
          {receta.foto ? (
            <FotoReceta receta={receta} className="mb-4 aspect-[4/3] w-full cel:mb-3 cel:aspect-[16/9]" />
          ) : (
            <div className="mb-4 flex aspect-[4/3] items-center justify-center rounded-2xl bg-superficie-2 text-8xl cel:hidden">
              {receta.emoji}
            </div>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-3 cel:gap-x-2.5 cel:gap-y-1">
            {!receta.foto && (
              <span className="hidden size-11 items-center justify-center rounded-xl bg-superficie-2 text-[1.75rem] cel:inline-flex" aria-hidden>
                {receta.emoji || "🍽️"}
              </span>
            )}
            <span className="text-lg font-bold cel:text-base" aria-hidden>
              Porciones
            </span>
            <Contador valor={porciones} alCambiar={setPorciones} max={Math.max(MAX_PORCIONES, receta.porciones)} etiqueta="porciones" />
            {receta.tiempoMin ? <span className="text-lg font-bold text-tinta-suave">⏱ {receta.tiempoMin} min</span> : null}
          </div>
          <h3 className="mb-2 text-lg font-extrabold uppercase text-acento cel:mb-1 cel:text-[0.8125rem] cel:tracking-wide">Ingredientes</h3>
          <ul className="space-y-1.5">
            {receta.ingredientes.map((original) => {
              const i = medidas.length ? conMedidaDeLaCasa(original, medidas) : original;
              const cant = escalar(i.cantidad, receta, porciones);
              // En sus propias porciones, lo que dice la receta, exacto; al cambiarlas, a una medida de cocina.
              const mostrar = cant == null ? null : porciones === receta.porciones ? cant : redondeoCocina(cant, i.unidad, i.nombre);
              return (
                <li key={i.id} className="flex gap-2 border-b border-borde pb-1.5 text-lg cel:pb-1">
                  <span className="num min-w-24 shrink-0 font-extrabold cel:min-w-20">
                    {/* Sin cantidad escrita (p. ej. de «📋 Varias recetas»): nada, no «al gusto». */}
                    {cant == null && i.unidad !== "al gusto" ? "" : conAprox(textoCantidad(mostrar, i.unidad), i.estimado === true && cant != null)}
                  </span>
                  <span className="min-w-0">
                    <ConPalabras texto={i.nombre} palabras={palabras} />
                    {i.nota && (
                      <span className="text-tinta-suave">
                        {" "}
                        — <ConPalabras texto={i.nota} palabras={palabras} />
                      </span>
                    )}
                    {i.comoLoDijo && (
                      <span className="block text-base text-tinta-suave">
                        <ConPalabras texto={textosDe(receta.dictado?.fuente).dijoDetalle(i.comoLoDijo)} palabras={palabras} />
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {receta.dictado && nube && (
            <div className="mt-4 space-y-2 rounded-2xl bg-superficie-2 p-3">
              <p className="text-lg font-bold">{textosDe(receta.dictado.fuente).dictadaEl(fechaDictado(receta.dictado.fecha))}</p>
              <OriginalReceta
                dictadoId={receta.dictado.id}
                fuente={receta.dictado.fuente}
                enlace={receta.dictado.enlace}
                etiqueta={textosDe(receta.dictado.fuente).escucharComo}
              />
            </div>
          )}
        </div>
        <div>
          <h3 className="mb-2 text-lg font-extrabold uppercase text-acento cel:mb-1.5 cel:text-[0.8125rem] cel:tracking-wide">Preparación</h3>
          {pasos.length === 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 border-dashed border-borde p-3 text-lg text-tinta-suave cel:text-base">
              <span>{TEXTOS_SIN_PASOS.detalle}</span>
              {alEditar && <Boton onClick={alEditar}>{TEXTOS_SIN_PASOS.agregar}</Boton>}
            </div>
          )}
          <ol className="space-y-2" aria-label={pasos.length ? `Preparación. ${TEXTOS_RECETAS.pasoHecho}` : undefined}>
            {pasos.map(({ p, n }, k) => {
              const clase = cx(
                "flex w-full gap-3 rounded-2xl bg-superficie-2 p-3 text-left text-xl leading-snug transition cel:gap-2.5 cel:rounded-xl cel:p-2.5 cel:text-[1.0625rem]",
                hechos.has(n) && "opacity-45 line-through",
              );
              const numero = (
                <span className="num flex size-9 shrink-0 items-center justify-center rounded-full bg-acento font-extrabold text-acento-tinta cel:size-7 cel:text-sm">
                  <span className="sr-only">{TEXTOS_RECETAS.paso(k + 1)}</span>
                  <span aria-hidden>{k + 1}</span>
                </span>
              );
              return (
                <li key={n}>
                  {palabras.length && tienePalabras(p, palabras) ? (
                    // Con palabras subrayadas (botones dentro del texto) el paso no puede ser un botón: el número es
                    // el botón de «hecho» (44 px de toque, ocupa lo mismo que antes) y tocar el resto del paso
                    // también lo tacha, salvo en una palabra o en lo que dice qué es.
                    <div
                      className={clase}
                      onClick={(e) => {
                        if ((e.target as Element).closest("[data-en-linea],[data-explica]")) return;
                        cambiarHecho(n);
                      }}
                    >
                      <button
                        type="button"
                        aria-pressed={hechos.has(n)}
                        onClick={(e) => {
                          e.stopPropagation();
                          cambiarHecho(n);
                        }}
                        className="-m-1 flex size-11 shrink-0 items-start justify-center rounded-full pt-1 cel:-m-2 cel:pt-2"
                      >
                        {numero}
                      </button>
                      <span>
                        <ConPalabras texto={p} palabras={palabras} />
                      </span>
                    </div>
                  ) : (
                    <button type="button" aria-pressed={hechos.has(n)} onClick={() => cambiarHecho(n)} className={clase}>
                      {numero}
                      <span>{p}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
          {receta.nota && (
            <p className="mt-4 whitespace-pre-line rounded-2xl bg-acento-suave p-3 text-lg">
              💡 <ConPalabras texto={receta.nota} palabras={palabras} />
            </p>
          )}
          {!!receta.dudas?.length && (
            <div className="mt-4 rounded-2xl bg-acento-suave p-3">
              <h3 className="mb-1 text-lg font-extrabold">{TEXTOS.porConfirmar}</h3>
              <ul className="list-disc space-y-1 pl-6 text-lg">
                {receta.dudas.map((q, n) => (
                  <li key={n}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------- Editor ----------

const EMOJIS_RECETA = ["🍲", "🥘", "🌽", "🫘", "🥗", "🍝", "🍗", "🐟", "🥩", "🥑", "🥞", "🍰", "🍞", "🥧", "🍳", "🍜", "🟠", "🍎"];

function ingredienteVacio(): Ingrediente {
  return { id: nuevoId("ing"), nombre: "", cantidad: null, unidad: "g", categoria: "Otros" };
}

/**
 * Reduce la foto antes de guardarla (localStorage tiene ~5 MB), derecha como la tomó la cámara y sobre fondo
 * blanco: un PNG con partes transparentes quedaba negro al pasarlo a JPEG.
 */
async function reducirFoto(archivo: File, max = 640): Promise<string> {
  let fuente: ImageBitmap | HTMLImageElement;
  let liberar = () => {};
  try {
    fuente = await createImageBitmap(archivo, { imageOrientation: "from-image" });
    liberar = () => (fuente as ImageBitmap).close();
  } catch {
    const url = URL.createObjectURL(archivo);
    liberar = () => URL.revokeObjectURL(url);
    fuente = await new Promise<HTMLImageElement>((ok, mal) => {
      const img = new Image();
      img.onload = () => ok(img);
      img.onerror = () => mal(new Error("no se pudo abrir la imagen"));
      img.src = url;
    });
  }
  try {
    const escala = Math.min(1, max / Math.max(fuente.width, fuente.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(fuente.width * escala));
    c.height = Math.max(1, Math.round(fuente.height * escala));
    const g = c.getContext("2d");
    if (!g) throw new Error("sin lienzo");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(fuente, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.72);
  } finally {
    liberar();
  }
}

/** Una opción de un choque («✏️ Lo tuyo: …» o «📱 Del otro equipo: …»): se elige con un toque. */
function OpcionChoque({ elegida, titulo, texto, onClick }: { elegida: boolean; titulo: string; texto: string; onClick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={elegida}
      onClick={onClick}
      className={cx(
        "flex min-h-11 min-w-0 flex-1 basis-56 flex-col items-start rounded-xl border-2 px-3 py-1.5 text-left text-base transition active:scale-[0.98]",
        elegida ? "border-acento bg-superficie font-bold" : "border-transparent bg-superficie/60 text-tinta-suave",
      )}
    >
      <span className="text-sm font-extrabold">
        {elegida ? "● " : "○ "}
        {titulo}
      </span>
      <span className="line-clamp-3 break-words">{texto}</span>
    </button>
  );
}

function sinDictado({ dictado: _, ...r }: Receta): Receta {
  return r;
}

function EditorReceta({
  receta,
  dictado,
  alCerrar,
  alAvisar,
  alCambiarDictados,
  alOtraVersion,
}: {
  receta?: Receta;
  /** Revisar el borrador de una receta dictada (ya completo, con `borrador`). */
  dictado?: DictadoPublico;
  alCerrar: () => void;
  /** Un aviso para la lista después de guardar (p. ej. «se juntó con lo del otro equipo»). */
  alAvisar?: (texto: string) => void;
  alCambiarDictados?: () => void;
  /** «Pedir otra versión» de un borrador de rescate. null: el dictado ya no existe. Lanza si la nube no responde. */
  alOtraVersion?: (id: string) => Promise<DictadoPublico | null>;
}) {
  const { estado, actualizar, nube } = useDatos();
  const { proteger } = useCandado();
  const [inicio] = useState(() => {
    if (dictado) {
      const guardada = leerRevision(dictado);
      return { r: guardada ?? dictado.borrador ?? borradorVacio(dictado, ingredienteVacio, porcionesFamilia(estado.miembros.length)), seguiste: !!guardada };
    }
    // Una receta nueva parte con las porciones de la familia (las personas que hay; 4 si no hay nadie).
    return {
      r: receta ?? { id: nuevoId("rec"), nombre: "", emoji: "🍲", porciones: porcionesFamilia(estado.miembros.length), ingredientes: [ingredienteVacio()], pasos: [""] },
      seguiste: false,
    };
  });
  const [r, setR] = useState<Receta>(inicio.r);
  // ---- Dos equipos a la vez ----
  /**
   * La receta como estaba al abrir el editor (o el borrador de Gemini de una dictada): con ella se junta lo que
   * cambiaron en otro equipo entretanto, en vez de pisarlo (lib/recetas-juntar.ts).
   */
  const [base] = useState<Receta | null>(() => receta ?? dictado?.borrador ?? null);
  /** Se abrió una receta guardada: si la borran en otro equipo, guardar no la revive sin preguntar. */
  const existia = !!receta;
  const borradaAfuera = existia && !estado.recetas.some((x) => x.id === r.id);
  /** Los choques con el otro equipo que se están preguntando, y lo elegido en cada uno. */
  const [choques, setChoques] = useState<Choque[] | null>(null);
  const [elegidas, setElegidas] = useState<Record<string, Lado>>({});
  /** «¿Salir sin guardar?» (toque afuera, Escape, ✕ o Cancelar con cambios). */
  const [preguntarSalir, setPreguntarSalir] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [borrarAudio, setBorrarAudio] = useState(true);
  const [confirmarAudio, setConfirmarAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Lo de la foto (no se pudo leer, o la nube no la aceptó): se borra al elegir otra o quitarla. */
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  /** Ingredientes con la nota abierta a mano (📝), en una receta escrita a mano. */
  const [notasAbiertas, setNotasAbiertas] = useState<Set<string>>(new Set());
  // «Guardar» espera a la nube (hasta 15 s con mala señal): mientras, el botón dice «Guardando…» y no se repite.
  const [guardando, setGuardando] = useState(false);
  const [confirmarOtra, setConfirmarOtra] = useState(false);
  /** Cantidades que no se entienden (por id de ingrediente): borde rojo y no se puede guardar. */
  const [errores, setErrores] = useState<Record<string, string>>({});
  /** El ingrediente cuya cantidad se está escribiendo: muestra los botones ¼ ⅓ ½ ⅔ ¾. */
  const [fraccionesDe, setFraccionesDe] = useState<string | null>(null);
  /** 📖 «＋ Agregar a Palabras» de una sugerencia de Gemini: el editor de la palabra (en vez de esta ventana, un rato). */
  const [agregarPalabra, setAgregarPalabra] = useState<PalabraFamilia | null>(null);
  const medidasCasa = glosarioDe(estado).filter(esMedida);
  const hayErrores = r.ingredientes.some((i) => errores[i.id] && i.unidad !== "al gusto");
  // Una revisión de dictado queda guardada en el equipo con cada cambio: cerrarla no pierde nada.
  const hayCambios = !dictado && (hayErrores || hayCambiosReceta(inicio.r, r));
  const pedirCerrar = () => {
    if (hayCambios) setPreguntarSalir(true);
    else alCerrar();
  };
  /** Ingredientes que traían «cómo lo dijo» (el campo queda aunque lo borren, para no saltar mientras se escribe). */
  const [conDijo] = useState(() => new Set(inicio.r.ingredientes.filter((i) => i.comoLoDijo).map((i) => i.id)));
  // Ícono: los de siempre y, si la receta trae otro (p. ej. 🥟 de Gemini), ése primero, para poder volver a él.
  const [emojis] = useState(() => [...new Set([inicio.r.emoji, ...EMOJIS_RECETA].filter(Boolean))]);
  const revisar = dictado?.revisar ?? {};
  // Dictada o importada (de una foto o de un texto): mismas pantallas, con las palabras que tocan.
  const T = textosDe(dictado?.fuente ?? r.dictado?.fuente);

  // Cada cambio del borrador queda guardado en este equipo (no el primer dibujo: eso es lo que trajo Gemini).
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    if (dictado) guardarRevision(dictado, r);
  }, [r, dictado]);

  const set = <K extends keyof Receta>(k: K, v: Receta[K]) => setR((p) => ({ ...p, [k]: v }));
  // Sobre lo último (no sobre lo dibujado): al cambiar la unidad se cambia también la cantidad en el mismo toque.
  const setIng = (id: string, cambios: Partial<Ingrediente>) =>
    setR((p) => ({ ...p, ingredientes: p.ingredientes.map((i) => (i.id === id ? { ...i, ...cambios } : i)) }));

  // ---- Cantidad de cada ingrediente: se escribe como texto y se guarda el número que se entiende ----
  /** Lo escrito en cada campo de cantidad (sin valor: lo guardado, con coma o fracción). */
  const [textosCant, setTextosCant] = useState<Record<string, string>>({});
  const textoCant = (i: Ingrediente) => textosCant[i.id] ?? textoParaEditar(i.cantidad, i.unidad);
  const marcarError = (id: string, err: string | null) =>
    setErrores((x) => {
      if ((x[id] ?? null) === err) return x;
      const n = { ...x };
      if (err) n[id] = err;
      else delete n[id];
      return n;
    });
  const escribirCantidad = (i: Ingrediente, t: string, unidad: Unidad = i.unidad) => {
    setTextosCant((x) => ({ ...x, [i.id]: t }));
    const l = leerCantidad(t, { unidad });
    if (!l.ok) return marcarError(i.id, l.error);
    marcarError(i.id, null);
    // Una cantidad cambiada a mano ya no es la que calculó Gemini.
    if (l.valor !== i.cantidad) setIng(i.id, { cantidad: l.valor, estimado: undefined });
  };
  /** ¼ ⅓ ½ ⅔ ¾: queda el entero que había más la fracción («1» + ½ → «1 ½»; «1 ½» + ¾ → «1 ¾»). */
  const ponerFraccion = (i: Ingrediente, g: string) => {
    const l = leerCantidad(textoCant(i), { unidad: i.unidad, cero: true });
    const entero = l.ok && l.valor != null ? Math.floor(l.valor + 1e-9) : 0;
    escribirCantidad(i, entero > 0 ? `${entero} ${g}` : g);
    document.getElementById(`cant-${i.id}`)?.focus();
  };
  /** Al salir del campo se esconden los botones (con un respiro: un toque en uno de ellos llega después). */
  const soltarCantidad = (id: string) =>
    setTimeout(() => {
      const a = document.activeElement;
      if (a?.id === `cant-${id}` || a?.closest?.(`[data-fracciones="${id}"]`)) return;
      setFraccionesDe((x) => (x === id ? null : x));
    }, 300);

  const guardar = async (op: { revivir?: boolean } = {}) => {
    if (guardando || hayErrores) return;
    const revivir = !!op.revivir;
    if (borradaAfuera && !revivir) return;
    setError(null);
    const sinFoto = limpiarReceta(r);
    // Antes de subir nada: si en otro equipo cambiaron lo mismo, se pregunta qué queda (lo demás se junta solo).
    const actual = base ? estado.recetas.find((x) => x.id === r.id) : undefined;
    if (base && actual) {
      const j = juntarRecetas(base, sinFoto, actual, elegidas);
      const nuevos = sinElegir(j.choques, elegidas);
      if (nuevos.length) {
        setElegidas((e) => ({ ...e, ...Object.fromEntries(nuevos.map((c) => [c.clave, "mia" as Lado])) }));
        setChoques(j.choques);
        return;
      }
    }
    setGuardando(true);
    try {
      // Con la familia en la nube, la foto se sube aparte (y la receta guarda sólo su dirección).
      let foto = r.foto;
      if (nube && foto?.startsWith("data:")) {
        try {
          foto = await subirFoto(foto);
        } catch (e) {
          // Sin red lo dice; si la nube no la aceptó (muy grande, otro formato), dice eso y no «no hay conexión».
          return setErrorFoto(mensajeFotoNoSubio(e));
        }
      }
      setErrorFoto(null);
      const limpia: Receta = { ...sinFoto, foto };
      // Sobre lo último de la lista (también si la nube responde «cambió»: lib/store.tsx lo vuelve a aplicar).
      const res: { p: Puesta | null } = { p: null };
      const ok = await actualizar("recetas", (lista) => {
        res.p = ponerReceta(lista, limpia, { base, existia, revivir, elegidas });
        return res.p.lista;
      });
      if (ok && res.p?.borrada) return; // la borraron en otro equipo justo ahora: se pregunta (borradaAfuera)
      if (!ok)
        return setError(
          nube
            ? dictado
              ? "No se pudo guardar: no hay conexión con la nube. Lo que corregiste queda en este equipo: inténtalo de nuevo cuando vuelva el wifi."
              : "No se pudo guardar: no hay conexión con la nube. Revisa el wifi e inténtalo de nuevo."
            : r.foto
              ? "No se pudo guardar: el almacenamiento de este equipo está lleno. Prueba quitando la foto o borrando fotos de otras recetas."
              : "No se pudo guardar: el almacenamiento de este equipo está lleno. Prueba borrando fotos de otras recetas.",
        );
      if (dictado) {
        borrarRevision(dictado.id);
        // Si falla (o la nube todavía no tiene la receta: false), no importa: el motor de Dictadas oculta el
        // dictado (ya está rec_<id>) y lo marca como guardado después.
        void cliente
          .marcarGuardado(dictado.id, limpia.id)
          .catch(() => false)
          .finally(() => alCambiarDictados?.());
      }
      // Lo que cambió en otro equipo justo al guardar (sin alcanzar a preguntar): quedó lo de aquí, y se dice.
      const tarde = res.p ? sinElegir(res.p.choques, elegidas) : [];
      if (tarde.length) alAvisar?.(TEXTOS_RECETAS.chocaron(tarde.map((c) => c.etiqueta.toLocaleLowerCase("es"))));
      else if (res.p?.conLoDelOtro) alAvisar?.(TEXTOS_RECETAS.juntada);
      alCerrar();
    } finally {
      setGuardando(false);
    }
  };

  const borrar = () => {
    // En el menú: los días que vienen la pierden; hasta hoy queda su nombre (el que se veía en el menú).
    const nombre = estado.recetas.find((x) => x.id === r.id)?.nombre ?? receta?.nombre ?? r.nombre;
    actualizar("recetas", (lista) => lista.filter((x) => x.id !== r.id));
    actualizar("plan", (plan) => quitarRecetaDelPlan(plan, r.id, { hasta: hoy(), nombre }));
    // Lo que el menú mandó a Compras sólo por ella y no se ha comprado ya no hace falta.
    const quedan = estado.recetas.filter((x) => x.id !== r.id);
    if (quitarComprasDeReceta(estado.compras, nombre, lunesDe(hoy()), quedan) !== estado.compras)
      actualizar("compras", (lista) => quitarComprasDeReceta(lista, nombre, lunesDe(hoy()), quedan));
    // El audio y lo que se dijo se borran sin esperar (si no hay red, quedan en la nube).
    if (r.dictado && nube && borrarAudio) void cliente.quitarAudio(r.dictado.id).catch(() => {});
    alCerrar();
  };

  /** Revisión: descartar el audio y el borrador (no hay receta guardada; si otro equipo ya la guardó, no se borra nada). */
  const descartar = async () => {
    if (!dictado) return;
    setOcupado(true);
    setError(null);
    try {
      const res = await cliente.descartarBorrador(dictado.id);
      borrarRevision(dictado.id);
      alCambiarDictados?.();
      if (res === "guardada") {
        setConfirmar(false);
        return setError(T.yaGuardadaOtro);
      }
      alCerrar();
    } catch (e) {
      setError(mensajeNube(e));
    } finally {
      setOcupado(false);
    }
  };

  /** Receta guardada: borrar sólo el audio (y lo que se dijo); la receta queda sin el enlace. */
  const quitarAudio = async () => {
    if (!r.dictado) return;
    setOcupado(true);
    setError(null);
    try {
      await cliente.quitarAudio(r.dictado.id);
      setR(sinDictado);
      await actualizar("recetas", (lista) => lista.map((x) => (x.id === r.id ? sinDictado(x) : x)));
      setConfirmarAudio(false);
    } catch (e) {
      setError(mensajeNube(e));
    } finally {
      setOcupado(false);
    }
  };

  /**
   * Borrador de rescate: pedirle a Gemini otra versión. Se pregunta antes si se corrigió algo aquí o si la
   * anterior falló por el audio mismo (va a dar lo mismo).
   */
  const corregido = inicio.seguiste || JSON.stringify(r) !== JSON.stringify(inicio.r);
  const daLoMismo = otraVersionDaLoMismo(dictado);
  const pedirOtraVersion = async (confirmado = false) => {
    if (!dictado || !alOtraVersion) return;
    if (!confirmado && (corregido || daLoMismo)) return setConfirmarOtra(true);
    setConfirmarOtra(false);
    setOcupado(true);
    setError(null);
    try {
      const d = await alOtraVersion(dictado.id);
      if (!d) setError(T.yaNoExiste);
      // Falló al tiro: no se pidió nada y lo corregido aquí sigue.
      else if (otraVersionFallo(d)) setError(textoOtraVersionFallo(d));
      else borrarRevision(dictado.id);
    } catch (e) {
      setError(mensajeNube(e));
    } finally {
      setOcupado(false);
    }
  };

  const titulo = dictado ? T.tituloRevisar : receta ? "Editar receta" : "Nueva receta";
  // El error va en el pie, junto a los botones: arriba quedaba fuera de la vista en una receta larga.
  const textoError = error ?? errorFoto ?? (hayErrores ? "Hay una cantidad que no se entiende (marcada en rojo): corrígela para poder guardar." : null);
  const avisoError = textoError && (
    <p key="error" role="alert" className="basis-full rounded-2xl bg-red-600/15 px-4 py-2 text-lg font-bold text-red-700 noche:text-red-300 cel:text-base">
      {textoError}
    </p>
  );
  // Lo que se pregunta en el pie, arriba de los botones (a la vista aunque la receta sea larga).
  const preguntas = (
    <>
      {preguntarSalir && (
        <div key="salir" role="alertdialog" aria-label={TEXTOS_RECETAS.salirTitulo} className="flex basis-full flex-wrap items-center gap-2 rounded-2xl bg-acento-suave p-3">
          <span className="min-w-0 flex-1 basis-48 text-lg font-bold cel:text-base">{TEXTOS_RECETAS.salirTitulo}</span>
          <Boton variante="peligro" onClick={alCerrar}>
            {TEXTOS_RECETAS.salirSi}
          </Boton>
          <Boton variante="primario" autoFocus onClick={() => setPreguntarSalir(false)}>
            {TEXTOS_RECETAS.salirNo}
          </Boton>
        </div>
      )}
      {borradaAfuera && (
        <div key="borrada" role="alert" className="flex basis-full flex-wrap items-center gap-2 rounded-2xl bg-acento-suave p-3">
          <span className="min-w-0 flex-1 basis-48 text-lg font-bold cel:text-base">{TEXTOS_RECETAS.borradaEditando}</span>
          <Boton variante="primario" disabled={guardando || hayErrores || !r.nombre.trim()} onClick={() => void guardar({ revivir: true })}>
            {TEXTOS_RECETAS.guardarDeNuevo}
          </Boton>
        </div>
      )}
      {choques && !borradaAfuera && (
        <div key="choques" role="alert" className="basis-full space-y-2 rounded-2xl bg-acento-suave p-3">
          <p className="text-lg font-bold cel:text-base">{TEXTOS_RECETAS.choquesTitulo}</p>
          <ul className="desliza max-h-[38dvh] space-y-2 overflow-y-auto">
            {choques.map((c) => (
              <li key={c.clave}>
                <span className="mb-1 block text-base font-extrabold">{c.etiqueta}</span>
                <div role="radiogroup" aria-label={c.etiqueta} className="flex flex-wrap gap-2">
                  <OpcionChoque
                    elegida={elegidas[c.clave] !== "otra"}
                    titulo={TEXTOS_RECETAS.lo_tuyo}
                    texto={c.mia}
                    onClick={() => setElegidas((e) => ({ ...e, [c.clave]: "mia" }))}
                  />
                  <OpcionChoque
                    elegida={elegidas[c.clave] === "otra"}
                    titulo={TEXTOS_RECETAS.lo_otro}
                    texto={c.otra}
                    onClick={() => setElegidas((e) => ({ ...e, [c.clave]: "otra" }))}
                  />
                </div>
              </li>
            ))}
          </ul>
          <p className="text-base">{TEXTOS_RECETAS.choquesPie}</p>
        </div>
      )}
    </>
  );
  const pie = dictado ? (
    <>
      {avisoError}
      {preguntas}
      {confirmarOtra && (
        <div className="flex basis-full flex-wrap items-center gap-2 rounded-2xl bg-acento-suave p-3">
          <span className="text-base font-bold">
            {daLoMismo ? (corregido ? T.confirmarOtraIgualCorregida : T.confirmarOtraIgual) : T.confirmarOtraVersion}
          </span>
          {/* Si va a dar lo mismo, el botón destacado es «No». */}
          <Boton variante={daLoMismo ? "suave" : "primario"} disabled={ocupado} onClick={() => void pedirOtraVersion(true)}>
            {daLoMismo ? T.siOtraIgual : T.siOtraVersion}
          </Boton>
          <Boton variante={daLoMismo ? "primario" : "fantasma"} onClick={() => setConfirmarOtra(false)}>
            {T.no}
          </Boton>
        </div>
      )}
      {confirmar ? (
        <div className="mr-auto flex flex-wrap items-center gap-2">
          <span className="text-base font-bold">{T.confirmarDescartar}</span>
          <Boton variante="peligro" disabled={ocupado} onClick={() => proteger(() => void descartar())}>
            {T.siDescartar}
          </Boton>
          <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
            {T.no}
          </Boton>
        </div>
      ) : (
        <Boton variante="peligro" className="mr-auto" onClick={() => setConfirmar(true)}>
          {T.descartar}
        </Boton>
      )}
      {dictado.rescate && alOtraVersion && !confirmarOtra && (
        <Boton disabled={ocupado || guardando} onClick={() => void pedirOtraVersion()}>
          {T.otraVersion}
        </Boton>
      )}
      <Boton variante="fantasma" onClick={alCerrar}>
        {T.despues}
      </Boton>
      <Boton variante="primario" disabled={!r.nombre.trim() || ocupado || guardando || hayErrores || confirmar} onClick={() => void guardar()}>
        {guardando ? T.guardando : T.guardarReceta}
      </Boton>
    </>
  ) : (
    <>
      {avisoError}
      {preguntas}
      {receta &&
        (confirmar ? (
          <div className="mr-auto flex flex-wrap items-center gap-2">
            <span className="text-base font-bold">{TEXTOS_RECETAS.confirmarBorrar}</span>
            {r.dictado && nube && (
              <button
                type="button"
                role="checkbox"
                aria-checked={borrarAudio}
                onClick={() => setBorrarAudio((x) => !x)}
                className="inline-flex min-h-12 items-center gap-2 rounded-2xl px-2 text-base font-bold"
              >
                <Casilla marcada={borrarAudio} />
                {T.borrarTambienAudio}
              </button>
            )}
            <Boton variante="peligro" onClick={borrar}>
              Sí
            </Boton>
            <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
              No
            </Boton>
          </div>
        ) : (
          <Boton variante="peligro" className="mr-auto" onClick={() => setConfirmar(true)}>
            🗑 Borrar
          </Boton>
        ))}
      <Boton variante="fantasma" onClick={pedirCerrar}>
        Cancelar
      </Boton>
      {/* Mientras se confirma «Borrar» no se puede guardar (un toque de más guardaba la receta a medio borrar). */}
      <Boton variante="primario" disabled={!r.nombre.trim() || guardando || hayErrores || confirmar || borradaAfuera} onClick={() => void guardar()}>
        {guardando ? T.guardando : "Guardar"}
      </Boton>
    </>
  );

  // La revisión sigue guardada en el equipo y vuelve igual al cerrar el editor de la palabra.
  if (agregarPalabra)
    return <EditorPalabra key={agregarPalabra.id} inicial={agregarPalabra} nuevo alCerrar={() => setAgregarPalabra(null)} alGuardado={() => setAgregarPalabra(null)} />;

  return (
    // Tocar afuera, Escape o ✕ con cambios sin guardar pregunta antes de cerrar (una revisión de dictado no: queda
    // guardada en el equipo). En la pared, la fila de ingredientes necesita más ancho (unidad y categoría enteras).
    <Modal titulo={titulo} alCerrar={pedirCerrar} ancho="max-w-4xl lg:max-w-6xl" pie={pie}>
      <div className="space-y-6">
        {dictado && (
          <div className="space-y-3 rounded-2xl bg-acento-suave p-4 text-lg">
            {inicio.seguiste && <p className="font-bold">{T.seguisteDondeQuedaste}</p>}
            {otraVersionFallo(dictado) && (
              <p role="alert" className="rounded-2xl bg-superficie px-3 py-2 font-bold">
                {textoOtraVersionFallo(dictado)}
              </p>
            )}
            <p>{T.recuadroRevisar}</p>
            {!!dictado.avisos?.length && (
              <ul className="list-disc space-y-1 pl-6">
                {dictado.avisos.map((a, n) => (
                  <li key={n}>{a}</li>
                ))}
              </ul>
            )}
            <SugerenciasPalabras sugeridas={dictado.palabras} alAgregar={(s) => proteger(() => setAgregarPalabra(palabraNueva(s)))} />
            <OriginalReceta dictadoId={dictado.id} fuente={dictado.fuente} enlace={dictado.enlace} texto={dictado.transcripcion} />
          </div>
        )}
        {!dictado && r.dictado && nube && (
          <div className="space-y-3 rounded-2xl bg-superficie-2 p-4 text-lg">
            <p className="font-bold">{T.dictadaEl(fechaDictado(r.dictado.fecha))}</p>
            {confirmarAudio && (
              <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-red-600/10 p-3">
                <span className="font-bold">{T.confirmarBorrarAudio}</span>
                <Boton variante="peligro" disabled={ocupado} onClick={() => void quitarAudio()}>
                  {T.siBorrarAudio}
                </Boton>
                <Boton variante="fantasma" onClick={() => setConfirmarAudio(false)}>
                  {T.no}
                </Boton>
              </div>
            )}
            <OriginalReceta dictadoId={r.dictado.id} fuente={r.dictado.fuente} enlace={r.dictado.enlace} etiqueta={T.escucharComo}>
              {!confirmarAudio && (
                <Boton variante="peligro" onClick={() => setConfirmarAudio(true)}>
                  {T.borrarAudio}
                </Boton>
              )}
            </OriginalReceta>
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-[1fr_auto]">
          <Campo etiqueta="Nombre">
            <Entrada value={r.nombre} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej.: Pastel de papas" />
          </Campo>
          <div className="flex gap-4">
            <div>
              <span className="mb-1.5 block text-base font-bold text-tinta-suave" aria-hidden>
                Porciones
              </span>
              <Contador valor={r.porciones} alCambiar={(v) => set("porciones", v)} max={Math.max(MAX_PORCIONES, inicio.r.porciones)} etiqueta="porciones" />
            </div>
            <Campo etiqueta="Minutos">
              <Entrada
                type="number"
                inputMode="numeric"
                min={0}
                className="w-24"
                value={r.tiempoMin ?? ""}
                onChange={(e) => set("tiempoMin", e.target.value ? Number(e.target.value) : undefined)}
              />
            </Campo>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <span id="iconos-receta" className="mb-1.5 block text-base font-bold text-tinta-suave">
              Ícono
            </span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="iconos-receta">
              {emojis.map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-pressed={r.emoji === e}
                  aria-label={`Ícono ${e}`}
                  onClick={() => set("emoji", e)}
                  className={cx("size-12 rounded-xl text-3xl", r.emoji === e ? "bg-acento-suave ring-[3px] ring-acento" : "bg-superficie-2")}
                >
                  {e}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-base font-bold text-tinta-suave">Foto (opcional)</span>
            <div className="flex items-center gap-3">
              {r.foto && <FotoReceta receta={r} className="size-20" />}
              <label className="inline-flex min-h-12 cursor-pointer items-center rounded-2xl bg-superficie-2 px-4 text-lg font-bold">
                📷 {r.foto ? "Cambiar" : "Subir foto"}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const a = e.target.files?.[0];
                    e.target.value = "";
                    if (!a) return;
                    try {
                      set("foto", await reducirFoto(a));
                      setErrorFoto(null);
                    } catch {
                      setErrorFoto("No se pudo leer esa foto. Prueba con otra (JPG o PNG).");
                    }
                  }}
                />
              </label>
              {r.foto && (
                <Boton
                  variante="fantasma"
                  onClick={() => {
                    set("foto", undefined);
                    setErrorFoto(null);
                  }}
                >
                  Quitar
                </Boton>
              )}
            </div>
          </div>
        </div>

        {!!r.dudas?.length && (
          <div className="rounded-2xl bg-acento-suave p-4">
            <h3 className="mb-1 text-lg font-extrabold uppercase">{T.dudasTitulo}</h3>
            <p className="mb-3 text-base">{T.dudasAyuda}</p>
            <ul className="space-y-2">
              {r.dudas.map((q, n) => (
                <li key={`${n}:${q}`} className="flex flex-wrap items-center gap-3 rounded-2xl bg-superficie p-3">
                  <span className="min-w-0 flex-1 text-lg">{q}</span>
                  <Boton onClick={() => set("dudas", r.dudas!.filter((_, k) => k !== n))}>{T.resuelta}</Boton>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div>
          <h3 className="mb-2 text-lg font-extrabold uppercase text-acento">Ingredientes</h3>
          <div className="space-y-2">
            {r.ingredientes.map((i) => {
              // La fila de la nota: siempre en una receta dictada o importada; en una escrita a mano, si tiene
              // nota (o «≈», o cómo se dijo) o si la abrieron con 📝.
              const conDijoAqui = conDijo.has(i.id) || !!i.comoLoDijo;
              const forzada = !!r.dictado || conDijoAqui || !!i.estimado || !!i.nota;
              const extra = forzada || notasAbiertas.has(i.id);
              const errorCant = i.unidad !== "al gusto" ? errores[i.id] : undefined;
              const conFracciones = fraccionesDe === i.id && i.unidad !== "al gusto";
              const ayuda = conFracciones || !!errorCant;
              const abrirNota = () => {
                if (extra && !forzada && !i.nota) {
                  setNotasAbiertas((x) => {
                    const n = new Set(x);
                    n.delete(i.id);
                    return n;
                  });
                  return;
                }
                setNotasAbiertas((x) => new Set(x).add(i.id));
                setTimeout(() => document.getElementById(`nota-${i.id}`)?.focus(), 0);
              };
              return (
                // Celular: nombre, 📝 y ✕ / cantidad y unidad / (fracciones, justo bajo la cantidad: así el teclado no
                // las tapa) / categoría (unidad y categoría a todo el ancho, como antes del 📝). Pared vertical: nombre, 📝 y ✕ / cantidad, unidad y categoría (enteras). Pared
                // horizontal (lg, ventana más ancha): todo en una fila.
                <div
                  key={i.id}
                  className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto_auto] gap-2 rounded-2xl bg-superficie-2 p-2 md:grid-cols-[6rem_auto_minmax(0,1fr)_3rem_3rem] lg:grid-cols-[minmax(0,1fr)_6rem_auto_auto_3rem_3rem]"
                >
                  <Entrada
                    aria-label="Ingrediente"
                    placeholder="Ingrediente"
                    className="col-span-2 col-start-1 row-start-1 md:col-span-3 md:col-start-1 md:row-start-1 lg:col-span-1"
                    value={i.nombre}
                    onChange={(e) => {
                      const nombre = e.target.value;
                      // Mientras no se haya elegido a mano, la categoría se adivina por el nombre (el agua de la
                      // llave y el hielo quedan en «No se compra»).
                      const auto = i.categoria === "Otros" || i.categoria === adivinarCategoriaIngrediente(i.nombre);
                      setIng(i.id, { nombre, ...(auto ? { categoria: adivinarCategoriaIngrediente(nombre) } : {}) });
                    }}
                    onFocus={() => setFraccionesDe(null)}
                  />
                  <Entrada
                    id={`cant-${i.id}`}
                    aria-label="Cantidad"
                    aria-invalid={!!errorCant}
                    aria-describedby={errorCant ? `cant-error-${i.id}` : undefined}
                    className={cx(
                      "col-start-1 row-start-2 md:col-start-1 md:row-start-2 lg:col-start-2 lg:row-start-1",
                      errorCant ? "border-red-600 focus:border-red-600 noche:border-red-400" : i.estimado && "border-acento",
                    )}
                    // Texto (no número): se puede escribir «1/2», «1 ½», «0,5» o «media»; los botones ponen ¼ ⅓ ½ ⅔ ¾.
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    enterKeyHint="next"
                    placeholder="Cant."
                    disabled={i.unidad === "al gusto"}
                    value={i.unidad === "al gusto" ? "" : textoCant(i)}
                    onChange={(e) => escribirCantidad(i, e.target.value)}
                    onFocus={() => {
                      setFraccionesDe(i.id);
                      verFracciones(i.id);
                    }}
                    onBlur={() => soltarCantidad(i.id)}
                  />
                  <Selector
                    aria-label="Unidad"
                    className="col-span-3 col-start-2 row-start-2 md:col-span-1 md:col-start-2 md:row-start-2 lg:col-start-3 lg:row-start-1"
                    value={i.unidad}
                    onChange={(e) => {
                      const u = e.target.value as Unidad;
                      setIng(i.id, { unidad: u, cantidad: u === "al gusto" ? null : i.cantidad, estimado: undefined });
                      // Con otra unidad cambia lo que se acepta («300» tazas es demasiado; 300 g no).
                      if (u === "al gusto") {
                        setTextosCant((x) => ({ ...x, [i.id]: "" }));
                        marcarError(i.id, null);
                      } else escribirCantidad(i, textoCant(i), u);
                    }}
                    onFocus={() => setFraccionesDe(null)}
                  >
                    {UNIDADES.map((u) => (
                      <option key={u.valor} value={u.valor}>
                        {u.nombre}
                      </option>
                    ))}
                  </Selector>
                  <Selector
                    aria-label="Categoría"
                    className={cx(
                      "col-span-4 col-start-1 md:col-span-3 md:col-start-3 md:row-start-2 lg:col-span-1 lg:col-start-4 lg:row-start-1",
                      ayuda ? "row-start-4" : "row-start-3",
                    )}
                    value={i.categoria}
                    onChange={(e) => setIng(i.id, { categoria: e.target.value as Ingrediente["categoria"] })}
                    onFocus={() => setFraccionesDe(null)}
                  >
                    {CATEGORIAS_INGREDIENTE.map((c) => (
                      <option key={c.nombre} value={c.nombre}>
                        {c.emoji} {c.nombre}
                      </option>
                    ))}
                  </Selector>
                  <BotonIcono
                    etiqueta={TEXTOS_RECETAS.agregarNota(i.nombre)}
                    aria-pressed={extra}
                    aria-controls={extra ? `nota-${i.id}` : undefined}
                    className={cx(
                      "col-start-3 row-start-1 md:col-start-4 lg:col-start-5",
                      (i.nota || notasAbiertas.has(i.id)) && "bg-acento-suave ring-2 ring-acento cel:bg-acento-suave",
                    )}
                    onClick={abrirNota}
                  >
                    📝
                  </BotonIcono>
                  <BotonIcono
                    etiqueta="Quitar ingrediente"
                    className="col-start-4 row-start-1 md:col-start-5 lg:col-start-6"
                    onClick={() => set("ingredientes", r.ingredientes.filter((x) => x.id !== i.id))}
                  >
                    ✕
                  </BotonIcono>
                  {ayuda && (
                    <div className="col-span-4 col-start-1 row-start-3 flex flex-wrap items-center gap-2 md:col-span-5 md:col-start-1 md:row-start-3 lg:col-span-6 lg:row-start-2">
                      {conFracciones && (
                        <div data-fracciones={i.id} className="flex flex-wrap gap-1.5" role="group" aria-label="Fracciones">
                          {FRACCIONES_BOTONES.map(([g, nombre]) => (
                            <button
                              key={g}
                              type="button"
                              aria-label={nombre}
                              title={nombre}
                              // Sin quitarle el foco al campo (así no se cierra el teclado ni desaparecen los botones).
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => ponerFraccion(i, g)}
                              className="num inline-flex min-h-11 min-w-12 items-center justify-center rounded-xl bg-superficie px-3 text-xl font-extrabold text-tinta shadow-sm transition active:scale-[0.96]"
                            >
                              {g}
                            </button>
                          ))}
                        </div>
                      )}
                      {errorCant && (
                        <span id={`cant-error-${i.id}`} className="basis-full text-base font-bold text-red-700 noche:text-red-300">
                          ⚠ {errorCant}
                        </span>
                      )}
                    </div>
                  )}
                  {extra && (
                    <div
                      className={cx(
                        "col-span-4 col-start-1 flex flex-wrap items-center gap-2 md:col-span-5 md:col-start-1 lg:col-span-6",
                        ayuda ? "row-start-5 md:row-start-4 lg:row-start-3" : "row-start-4 md:row-start-3 lg:row-start-2",
                      )}
                    >
                      {/* «≈ estimada»: de Gemini (dictada, importada) o una cantidad propuesta; no en una escrita a mano. */}
                      {(!!r.dictado || !!i.estimado) && (
                        <button
                          type="button"
                          aria-pressed={!!i.estimado}
                          disabled={i.cantidad == null}
                          onClick={() => setIng(i.id, { estimado: i.estimado ? undefined : true })}
                          className={cx(
                            "inline-flex min-h-12 shrink-0 items-center rounded-2xl px-4 text-lg font-bold transition active:scale-[0.97] disabled:opacity-40 cel:min-h-11",
                            i.estimado ? "bg-acento text-acento-tinta" : "bg-superficie text-tinta-suave",
                          )}
                        >
                          {T.estimada}
                        </button>
                      )}
                      <Entrada
                        id={`nota-${i.id}`}
                        aria-label={TEXTOS_RECETAS.agregarNota(i.nombre)}
                        placeholder={T.notaIngrediente}
                        className="min-w-40 flex-1"
                        value={i.nota ?? ""}
                        onChange={(e) => setIng(i.id, { nota: e.target.value || undefined })}
                      />
                      {/* Cómo se dijo (o qué decía) la cantidad: se puede corregir si se entendió mal. */}
                      {conDijoAqui && (
                        <label className="flex min-w-0 basis-full items-center gap-2 text-base font-bold text-tinta-suave md:min-w-56 md:flex-1 md:basis-auto">
                          <span className="shrink-0">{T.dijoEtiqueta}</span>
                          <Entrada
                            className="min-w-0 flex-1 font-normal"
                            value={i.comoLoDijo ?? ""}
                            onChange={(e) => setIng(i.id, { comoLoDijo: e.target.value || undefined })}
                          />
                        </label>
                      )}
                      {revisar[i.id] && <span className="basis-full text-base font-bold text-red-700 noche:text-red-300">⚠ {revisar[i.id]}</span>}
                      {(() => {
                        // 📖 Dicho con una medida de la casa: lo que vale al leerla y en la lista de compras.
                        const casa = i.estimado && i.cantidad != null && medidasCasa.length ? medidaEn(i.comoLoDijo, medidasCasa) : null;
                        if (!casa || (Math.abs(casa.cantidad - (i.cantidad ?? 0)) < 1e-9 && casa.unidad === i.unidad)) return null;
                        return (
                          <span className="basis-full text-base font-bold text-tinta-suave">
                            🥄 {TEXTOS_PALABRAS.medidaEnReceta(casa.palabra.palabra, textoCantidad(casa.palabra.cantidad ?? null, casa.palabra.unidad ?? "unidad"), textoCantidad(casa.cantidad, casa.unidad))}
                          </span>
                        );
                      })()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <Boton className="mt-2" onClick={() => set("ingredientes", [...r.ingredientes, ingredienteVacio()])}>
            ＋ Ingrediente
          </Boton>
        </div>

        <div>
          <h3 className="mb-2 text-lg font-extrabold uppercase text-acento">Pasos</h3>
          {r.pasos.length === 0 && <p className="text-base text-tinta-suave">{TEXTOS_SIN_PASOS.editor}</p>}
          <div className="space-y-2">
            {r.pasos.map((p, n) => (
              <div key={n} className="flex items-start gap-2">
                <span className="num mt-2 flex size-9 shrink-0 items-center justify-center rounded-full bg-acento font-extrabold text-acento-tinta" aria-hidden>
                  {n + 1}
                </span>
                {/* Crece con el texto: en el celular se lee entero, sin una barra dentro de la ventana. */}
                <AreaTexto
                  crece
                  rows={2}
                  aria-label={TEXTOS_RECETAS.paso(n + 1)}
                  value={p}
                  onChange={(e) => set("pasos", r.pasos.map((x, k) => (k === n ? e.target.value : x)))}
                />
                <BotonIcono etiqueta={`Quitar el paso ${n + 1}`} onClick={() => set("pasos", r.pasos.filter((_, k) => k !== n))}>
                  ✕
                </BotonIcono>
              </div>
            ))}
          </div>
          <Boton className="mt-2" onClick={() => set("pasos", [...r.pasos, ""])}>
            ＋ Paso
          </Boton>
        </div>

        <Campo etiqueta="Secreto o nota (opcional)">
          <AreaTexto crece rows={3} value={r.nota ?? ""} onChange={(e) => set("nota", e.target.value || undefined)} />
        </Campo>
      </div>
    </Modal>
  );
}
