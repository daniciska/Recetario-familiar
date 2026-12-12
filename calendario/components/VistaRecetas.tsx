"use client";

import { useEffect, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import { useCandado } from "@/lib/candado";
import type { Ingrediente, Receta, Unidad } from "@/lib/datos/tipos";
import { CATEGORIAS_INGREDIENTE, UNIDADES, adivinarCategoriaIngrediente, escalar, sinTildes, textoCantidad } from "@/lib/compras";
import { leerCantidad, redondeoCocina, textoParaEditar } from "@/lib/cantidades";
import { itemsLlenos, quitarRecetaDelPlan } from "@/lib/comidas";
import { deshacerVarias, textoGuardado, type Guardado } from "@/lib/varias";
import { TEXTOS_VARIAS } from "@/lib/varias-cliente";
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
import { FRACCIONES_BOTONES } from "./fracciones";
import { AvisoDictados, ModalDictados } from "./Dictados";
import { OriginalReceta, mensajeNube } from "./Escuchar";
import { AreaTexto, Boton, BotonIcono, Campo, Casilla, Contador, Entrada, Modal, Selector, Vacio, cx } from "./ui";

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

export default function VistaRecetas() {
  const { estado, actualizar } = useDatos();
  const { proteger } = useCandado();
  const dictados = useDictados(true);
  const [busqueda, setBusqueda] = useState("");
  const [viendo, setViendo] = useState<Receta | null>(null);
  const [editando, setEditando] = useState<Editando | null>(null);
  const [dictando, setDictando] = useState(false);
  const [importando, setImportando] = useState(false);
  const [verDictados, setVerDictados] = useState(false);
  const [varias, setVarias] = useState(false);
  // «Se agregaron N recetas · Deshacer» (como «Repetir semana» en el Menú): 15 s para deshacer.
  const [aviso, setAviso] = useState<{ texto: string; guardado?: Guardado } | null>(null);
  const relojAviso = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ponerAviso = (a: { texto: string; guardado?: Guardado } | null) => {
    if (relojAviso.current) clearTimeout(relojAviso.current);
    setAviso(a);
    if (a) relojAviso.current = setTimeout(() => setAviso(null), a.guardado ? 15_000 : 5_000);
  };
  useEffect(() => () => void (relojAviso.current && clearTimeout(relojAviso.current)), []);
  const deshacer = async (g: Guardado) => {
    // Las que ya están en el menú no se quitan (el menú quedaría apuntando a nada).
    const enMenu = new Set(Object.values(estado.plan).flatMap((c) => itemsLlenos(c).map((i) => i.recetaId ?? "")));
    const r = { deshechas: 0, quedan: 0 };
    const ok = await actualizar("recetas", (lista) => {
      const d = deshacerVarias(lista, g, enMenu);
      r.deshechas = d.deshechas;
      r.quedan = d.quedan;
      return d.lista;
    });
    ponerAviso({ texto: ok ? TEXTOS_VARIAS.deshecho(r.deshechas, r.quedan) : TEXTOS_VARIAS.noSeGuardo });
  };

  const q = sinTildes(busqueda);
  const lista = estado.recetas
    .filter((r) => sinTildes(r.nombre).includes(q))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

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
      {/* Celular: título, 🎙️ y ＋ en una fila; el buscador debajo, a todo el ancho. */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-2 font-display text-2xl font-semibold md:text-3xl cel:text-[1.375rem]">Recetario</h1>
        <Entrada
          className="max-w-sm flex-1 cel:order-last cel:max-w-none cel:basis-full"
          placeholder="🔎 Buscar…"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
        <div className="ml-auto flex gap-2">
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
        </div>
      </div>

      <AvisoDictados d={dictados} alAbrir={() => setVerDictados(true)} />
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
                  ponerAviso(null);
                  void deshacer(g);
                })
              }
            >
              {TEXTOS_VARIAS.deshacer}
            </Boton>
          )}
        </div>
      )}

      <div className="desliza min-h-0 flex-1 overflow-y-auto">
        {lista.length === 0 ? (
          <Vacio emoji="📖" texto={busqueda ? "No hay recetas con ese nombre." : TEXTOS.vacio}>
            {!busqueda && <Boton onClick={() => proteger(() => setVarias(true))}>{TEXTOS_VARIAS.botonVacio}</Boton>}
          </Vacio>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 cel:gap-2.5">
            {lista.map((r) => (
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
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {viendo && (
        <RecetaDetalle
          receta={estado.recetas.find((r) => r.id === viendo.id) ?? viendo}
          alCerrar={() => setViendo(null)}
          alEditar={() =>
            proteger(() => {
              setEditando(estado.recetas.find((r) => r.id === viendo.id) ?? viendo);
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
          alGuardado={(g) => {
            setVarias(false);
            setBusqueda("");
            ponerAviso({ texto: textoGuardado(g), guardado: g });
          }}
        />
      )}
    </section>
  );
}

// ---------- Detalle ----------

/** Una receta sin preparación (p. ej. de «📋 Varias recetas»): sirve igual para el menú y la lista de compras. */
const TEXTOS_SIN_PASOS = {
  detalle: "Sin preparación escrita.",
  agregar: "✏️ Agregar pasos",
  editor: "Sin pasos todavía: no hacen falta para el menú ni para la lista de compras.",
};

export function RecetaDetalle({
  receta,
  alCerrar,
  alEditar,
  porcionesIniciales,
}: {
  receta: Receta;
  alCerrar: () => void;
  alEditar?: () => void;
  porcionesIniciales?: number;
}) {
  const { nube } = useDatos();
  const [porciones, setPorciones] = useState(porcionesIniciales ?? receta.porciones);
  const [hechos, setHechos] = useState<Set<number>>(new Set());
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
            <span className="text-lg font-bold cel:text-base">Porciones</span>
            <Contador valor={porciones} alCambiar={setPorciones} />
            {receta.tiempoMin ? <span className="text-lg font-bold text-tinta-suave">⏱ {receta.tiempoMin} min</span> : null}
          </div>
          <h3 className="mb-2 text-lg font-extrabold uppercase text-acento cel:mb-1 cel:text-[0.8125rem] cel:tracking-wide">Ingredientes</h3>
          <ul className="space-y-1.5">
            {receta.ingredientes.map((i) => {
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
                    {i.nombre}
                    {i.nota && <span className="text-tinta-suave"> — {i.nota}</span>}
                    {i.comoLoDijo && <span className="block text-base text-tinta-suave">{textosDe(receta.dictado?.fuente).dijoDetalle(i.comoLoDijo)}</span>}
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
          {receta.pasos.length === 0 && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border-2 border-dashed border-borde p-3 text-lg text-tinta-suave cel:text-base">
              <span>{TEXTOS_SIN_PASOS.detalle}</span>
              {alEditar && <Boton onClick={alEditar}>{TEXTOS_SIN_PASOS.agregar}</Boton>}
            </div>
          )}
          <ol className="space-y-2">
            {receta.pasos.map((p, n) => (
              <li key={n}>
                <button
                  type="button"
                  onClick={() =>
                    setHechos((s) => {
                      const x = new Set(s);
                      if (x.has(n)) x.delete(n);
                      else x.add(n);
                      return x;
                    })
                  }
                  className={cx(
                    "flex w-full gap-3 rounded-2xl bg-superficie-2 p-3 text-left text-xl leading-snug transition cel:gap-2.5 cel:rounded-xl cel:p-2.5 cel:text-[1.0625rem]",
                    hechos.has(n) && "opacity-45 line-through",
                  )}
                >
                  <span className="num flex size-9 shrink-0 items-center justify-center rounded-full bg-acento font-extrabold text-acento-tinta cel:size-7 cel:text-sm">
                    {n + 1}
                  </span>
                  <span>{p}</span>
                </button>
              </li>
            ))}
          </ol>
          {receta.nota && <p className="mt-4 whitespace-pre-line rounded-2xl bg-acento-suave p-3 text-lg">💡 {receta.nota}</p>}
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

/** Reduce la foto antes de guardarla (localStorage tiene ~5 MB). */
function reducirFoto(archivo: File, max = 640): Promise<string> {
  return new Promise((ok, mal) => {
    const lector = new FileReader();
    lector.onerror = mal;
    lector.onload = () => {
      const img = new Image();
      img.onerror = mal;
      img.onload = () => {
        const escala = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * escala);
        c.height = Math.round(img.height * escala);
        c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL("image/jpeg", 0.72));
      };
      img.src = lector.result as string;
    };
    lector.readAsDataURL(archivo);
  });
}

function sinDictado({ dictado: _, ...r }: Receta): Receta {
  return r;
}

function EditorReceta({
  receta,
  dictado,
  alCerrar,
  alCambiarDictados,
  alOtraVersion,
}: {
  receta?: Receta;
  /** Revisar el borrador de una receta dictada (ya completo, con `borrador`). */
  dictado?: DictadoPublico;
  alCerrar: () => void;
  alCambiarDictados?: () => void;
  /** «Pedir otra versión» de un borrador de rescate. null: el dictado ya no existe. Lanza si la nube no responde. */
  alOtraVersion?: (id: string) => Promise<DictadoPublico | null>;
}) {
  const { actualizar, nube } = useDatos();
  const { proteger } = useCandado();
  const [inicio] = useState(() => {
    if (dictado) {
      const guardada = leerRevision(dictado);
      return { r: guardada ?? dictado.borrador ?? borradorVacio(dictado, ingredienteVacio), seguiste: !!guardada };
    }
    return {
      r: receta ?? { id: nuevoId("rec"), nombre: "", emoji: "🍲", porciones: 4, ingredientes: [ingredienteVacio()], pasos: [""] },
      seguiste: false,
    };
  });
  const [r, setR] = useState<Receta>(inicio.r);
  const [confirmar, setConfirmar] = useState(false);
  const [borrarAudio, setBorrarAudio] = useState(true);
  const [confirmarAudio, setConfirmarAudio] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // «Guardar» espera a la nube (hasta 15 s con mala señal): mientras, el botón dice «Guardando…» y no se repite.
  const [guardando, setGuardando] = useState(false);
  const [confirmarOtra, setConfirmarOtra] = useState(false);
  /** Cantidades que no se entienden (por id de ingrediente): borde rojo y no se puede guardar. */
  const [errores, setErrores] = useState<Record<string, string>>({});
  /** El ingrediente cuya cantidad se está escribiendo: muestra los botones ¼ ⅓ ½ ⅔ ¾. */
  const [fraccionesDe, setFraccionesDe] = useState<string | null>(null);
  const hayErrores = r.ingredientes.some((i) => errores[i.id] && i.unidad !== "al gusto");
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

  const guardar = async () => {
    if (guardando || hayErrores) return;
    setGuardando(true);
    setError(null);
    try {
      // Con la familia en la nube, la foto se sube aparte (y la receta guarda sólo su dirección).
      let foto = r.foto;
      if (nube && foto?.startsWith("data:")) {
        try {
          foto = await subirFoto(foto);
        } catch {
          return setError("No se pudo subir la foto: no hay conexión con la nube. Revisa el wifi e inténtalo de nuevo.");
        }
      }
      const limpia: Receta = { ...limpiarReceta(r), foto };
      const ok = await actualizar("recetas", (lista) =>
        lista.some((x) => x.id === limpia.id) ? lista.map((x) => (x.id === limpia.id ? limpia : x)) : [...lista, limpia],
      );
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
      alCerrar();
    } finally {
      setGuardando(false);
    }
  };

  const borrar = () => {
    actualizar("recetas", (lista) => lista.filter((x) => x.id !== r.id));
    actualizar("plan", (plan) => quitarRecetaDelPlan(plan, r.id));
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
  const avisoError = (error || hayErrores) && (
    <p key="error" role="alert" className="basis-full rounded-2xl bg-red-600/15 px-4 py-2 text-lg font-bold text-red-700 noche:text-red-300">
      {error ?? "Hay una cantidad que no se entiende (marcada en rojo): corrígela para poder guardar."}
    </p>
  );
  const pie = dictado ? (
    <>
      {avisoError}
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
      <Boton variante="primario" disabled={!r.nombre.trim() || ocupado || guardando || hayErrores} onClick={() => void guardar()}>
        {guardando ? T.guardando : T.guardarReceta}
      </Boton>
    </>
  ) : (
    <>
      {avisoError}
      {receta &&
        (confirmar ? (
          <div className="mr-auto flex flex-wrap items-center gap-2">
            <span className="text-base font-bold">¿Borrar? También sale del menú.</span>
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
      <Boton variante="fantasma" onClick={alCerrar}>
        Cancelar
      </Boton>
      <Boton variante="primario" disabled={!r.nombre.trim() || guardando || hayErrores} onClick={() => void guardar()}>
        {guardando ? T.guardando : "Guardar"}
      </Boton>
    </>
  );

  return (
    <Modal titulo={titulo} alCerrar={alCerrar} ancho="max-w-4xl" pie={pie}>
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
              <span className="mb-1.5 block text-base font-bold text-tinta-suave">Porciones</span>
              <Contador valor={r.porciones} alCambiar={(v) => set("porciones", v)} />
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
            <span className="mb-1.5 block text-base font-bold text-tinta-suave">Ícono</span>
            <div className="flex flex-wrap gap-1.5">
              {EMOJIS_RECETA.map((e) => (
                <button
                  key={e}
                  type="button"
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
                    } catch {
                      setError("No se pudo leer esa foto. Prueba con otra (JPG o PNG).");
                    }
                  }}
                />
              </label>
              {r.foto && (
                <Boton variante="fantasma" onClick={() => set("foto", undefined)}>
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
              const extra = !!r.dictado || !!i.comoLoDijo || !!i.estimado || !!i.nota;
              const errorCant = i.unidad !== "al gusto" ? errores[i.id] : undefined;
              const conFracciones = fraccionesDe === i.id && i.unidad !== "al gusto";
              const ayuda = conFracciones || !!errorCant;
              return (
                <div
                  key={i.id}
                  className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] gap-2 rounded-2xl bg-superficie-2 p-2 md:grid-cols-[minmax(0,1fr)_6rem_9rem_13rem_auto]"
                >
                  <Entrada
                    aria-label="Ingrediente"
                    placeholder="Ingrediente"
                    className="col-span-2 col-start-1 row-start-1 md:col-span-1 md:col-start-1 md:row-start-1"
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
                      "col-start-1 row-start-2 md:col-start-2 md:row-start-1",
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
                    onFocus={() => setFraccionesDe(i.id)}
                    onBlur={() => soltarCantidad(i.id)}
                  />
                  <Selector
                    aria-label="Unidad"
                    className="col-span-2 col-start-2 row-start-2 md:col-span-1 md:col-start-3 md:row-start-1"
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
                    className="col-span-3 col-start-1 row-start-3 md:col-span-1 md:col-start-4 md:row-start-1"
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
                    etiqueta="Quitar ingrediente"
                    className="col-start-3 row-start-1 md:col-start-5"
                    onClick={() => set("ingredientes", r.ingredientes.filter((x) => x.id !== i.id))}
                  >
                    ✕
                  </BotonIcono>
                  {ayuda && (
                    <div className="col-span-3 col-start-1 row-start-4 flex flex-wrap items-center gap-2 md:col-span-5 md:col-start-1 md:row-start-2">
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
                        "col-span-3 col-start-1 flex flex-wrap items-center gap-2 md:col-span-5 md:col-start-1",
                        ayuda ? "row-start-5 md:row-start-3" : "row-start-4 md:row-start-2",
                      )}
                    >
                      <button
                        type="button"
                        aria-pressed={!!i.estimado}
                        disabled={i.cantidad == null}
                        onClick={() => setIng(i.id, { estimado: i.estimado ? undefined : true })}
                        className={cx(
                          "inline-flex min-h-12 shrink-0 items-center rounded-2xl px-4 text-lg font-bold transition active:scale-[0.97] disabled:opacity-40",
                          i.estimado ? "bg-acento text-acento-tinta" : "bg-superficie text-tinta-suave",
                        )}
                      >
                        {T.estimada}
                      </button>
                      <Entrada
                        aria-label="Nota del ingrediente"
                        placeholder={T.notaIngrediente}
                        className="min-w-40 flex-1"
                        value={i.nota ?? ""}
                        onChange={(e) => setIng(i.id, { nota: e.target.value || undefined })}
                      />
                      {i.comoLoDijo && <span className="basis-full text-base text-tinta-suave md:basis-auto">{T.dijo(i.comoLoDijo)}</span>}
                      {revisar[i.id] && <span className="basis-full text-base font-bold text-red-700 noche:text-red-300">⚠ {revisar[i.id]}</span>}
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
                <span className="num mt-2 flex size-9 shrink-0 items-center justify-center rounded-full bg-acento font-extrabold text-acento-tinta">
                  {n + 1}
                </span>
                <AreaTexto
                  rows={2}
                  value={p}
                  onChange={(e) => set("pasos", r.pasos.map((x, k) => (k === n ? e.target.value : x)))}
                />
                <BotonIcono etiqueta="Quitar paso" onClick={() => set("pasos", r.pasos.filter((_, k) => k !== n))}>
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
          <AreaTexto value={r.nota ?? ""} onChange={(e) => set("nota", e.target.value || undefined)} />
        </Campo>
      </div>
    </Modal>
  );
}
