"use client";

// 🥛 Alimentos de la casa: la sub-pestaña «Alimentos» de Recetas (lista por categoría, aviso de lo escrito a mano en
// el menú) y el editor de un alimento, que también abre el Menú («＋ Agregar «Kiwi» a los alimentos»). La lógica está
// en lib/alimentos.ts; aquí sólo la pantalla. En la pared, crear, cambiar y borrar pide el PIN (quien abre el editor
// lo hace con `proteger`); en el celular no.

import { useEffect, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import { useCandado } from "@/lib/candado";
import type { Alimento, CategoriaCompra, Unidad } from "@/lib/datos/tipos";
import { CATEGORIAS, UNIDADES, adivinarCategoria, agruparPorCategoria, compraDirecta } from "@/lib/compras";
import { leerCantidad, palabraUnidad, textoParaEditar } from "@/lib/cantidades";
import {
  MAX_NOMBRE_ALIMENTO,
  SEMANAS_TEXTOS,
  adivinarEmoji,
  alimentosBase,
  alimentosDe,
  borrarAlimento,
  buscarAlimentos,
  convertirTexto,
  dejarDeIgnorar,
  editarCatalogo,
  guardarAlimento,
  idAlimento,
  ignorarTexto,
  limpiarNombre,
  mismoNombre,
  nombreDesdeBusqueda,
  nuevoAlimento,
  problemaAlimento,
  renombrarEnPlan,
  resumenAlimento,
  resumenTextos,
  textoPorPersona,
  textoTotal,
  textosLibres,
  usosAlimento,
  type TextoLibre,
} from "@/lib/alimentos";
import { hoy as hoyFecha, sumarDias } from "@/lib/fechas";
import { FRACCIONES_BOTONES, verFracciones } from "./fracciones";
import { Boton, Campo, Casilla, Entrada, Modal, Selector, Vacio, cx } from "./ui";

/** Los textos de Alimentos (también los usan las pruebas en el navegador). */
export const TEXTOS_ALIMENTOS = {
  pestana: "Alimentos",
  nuevo: "＋ Alimento",
  buscar: "Buscar alimento",
  buscarEjemplo: "🔎 Buscar alimento…",
  intro: "Lo que comen tal cual, sin receta. En el Menú suma a la lista de compras según cuántos son.",
  vacio: "Todavía no hay alimentos. Agrega lo que comen tal cual: plátano, yogur, leche…",
  usarSugerida: (n: number) => `Poner la lista sugerida (${n})`,
  sinResultados: (q: string) => `No hay alimentos con «${q}».`,
  agregar: (q: string) => `＋ Agregar «${q}» a los alimentos`,
  noVa: "no va a la lista",
  avisoTitulo: "En el menú hay cosas escritas a mano que podrían ser alimentos",
  avisoAyuda: "Como alimento suman a la lista de compras.",
  convertir: "Convertir en alimento",
  usar: (nombre: string) => `Usar «${nombre}»`,
  noEsAlimento: "No es un alimento",
  revisar: "Revisar",
  ocultar: "Ocultar",
  verTodos: (n: number) => `Ver los ${n}`,
  verMenos: "Ver menos",
  ignorado: (t: string) => `«${t}» ya no aparece aquí.`,
  usarEnComidas: (nombre: string, n: number) =>
    `Usar «${nombre}» en ${n === 1 ? "la comida" : `las ${n} comidas`} donde está escrito`,
  preguntaUsar: (texto: string, n: number) =>
    `«${texto}» está escrito a mano en ${n === 1 ? "1 comida" : `${n} comidas`} del menú. Si usas el alimento, suma a la lista de compras.`,
  usado: (nombre: string, n: number) => `Listo: «${nombre}» quedó en ${n === 1 ? "1 comida" : `${n} comidas`} del menú.`,
  agregado: (nombre: string) => `«${nombre}» quedó en tus alimentos.`,
  ahoraNo: "Ahora no",
  // Editor
  tituloNuevo: "Nuevo alimento",
  tituloCambiar: (nombre: string) => `Cambiar «${nombre}»`,
  nombre: "Nombre",
  icono: "Ícono",
  otroIcono: "Otro…",
  categoria: "Dónde va en la lista",
  porPersona: "Cuánto come una persona en una comida",
  seCompraEn: "Se compra en",
  igual: "Igual que la cantidad",
  trae: (envase: string) => `Cada ${envase} trae`,
  noVaCasilla: "🚰 No va a la lista (no se compra)",
  paraFamilia: (n: number, total: string) => `Para ${n} ${n === 1 ? "persona" : "personas"}: ${total}`,
  borrar: "🗑 Borrar",
  confirmarBorrar: (n: number) => (n ? `Está en ${n} ${n === 1 ? "comida" : "comidas"}: quedará escrito como texto. ¿Borrar?` : "¿Borrar este alimento?"),
  guardar: "Guardar",
  guardando: "Guardando…",
  sinCantidad: "Escribe cuánto come una persona (o elige «al gusto»).",
  sinTrae: (envase: string) => `Escribe cuánto trae cada ${envase}.`,
  repetidoAfuera: (nombre: string) => `Ya tienes «${nombre}» en tus alimentos (lo agregó otro equipo recién).`,
  borradoAfuera: "Otro equipo borró este alimento mientras lo cambiabas. Toca Guardar para volver a agregarlo.",
  sinRed: "No se pudo guardar: no hay conexión con la nube. Revisa el wifi e inténtalo de nuevo.",
  sinEspacio: "No se pudo guardar: el almacenamiento de este equipo está lleno.",
  menuSinRed: "No se pudo cambiar el menú: no hay conexión con la nube. Inténtalo de nuevo cuando vuelva el wifi.",
};

/** Desde cuándo mira el aviso de lo escrito a mano (4 semanas atrás, y lo que viene). */
const desdeTextos = () => sumarDias(hoyFecha(), -7 * SEMANAS_TEXTOS);

/** «1 por persona · se compra en litros» (sin el «no se compra»: eso va en su etiqueta). */
export const resumenSinNoComprar = (a: Alimento) => (a.noComprar ? `${textoPorPersona(a)} por persona` : resumenAlimento(a));

// ---------- Editar el catálogo: el editor, «Usar en N comidas» y «No es un alimento» ----------

type Edicion = { alimento: Alimento; nuevo: boolean; texto?: TextoLibre };
type Pregunta = { texto: TextoLibre; alimento: Alimento };
type AvisoAli = { texto: string; deshacer?: () => void };

/**
 * Lo de la sub-pestaña Alimentos que abre ventanas: el editor (nuevo, cambiar, «Convertir en alimento»), la pregunta
 * «Usar «Yogur» en las 3 comidas donde está escrito» y el aviso de lo que pasó. Quien llama pone `proteger`.
 */
export function useEdicionAlimentos() {
  const { actualizar, actual } = useDatos();
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [pregunta, setPregunta] = useState<Pregunta | null>(null);
  const [aviso, setAviso] = useState<AvisoAli | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ocupado = useRef(false);
  useEffect(() => () => clearTimeout(reloj.current), []);
  const ponerAviso = (a: AvisoAli | null) => {
    clearTimeout(reloj.current);
    setAviso(a);
    if (a) reloj.current = setTimeout(() => setAviso(null), a.deshacer ? 10_000 : 6_000);
  };

  const nuevo = (nombre = "") => setEdicion({ alimento: (nombre && nuevoAlimento(nombre)) || alimentoVacio(), nuevo: true });
  const editar = (a: Alimento) => setEdicion({ alimento: a, nuevo: false });
  /** «Convertir en alimento» (o, si ya hay uno con ese nombre, «Usar «Yogur»»). */
  const convertir = (t: TextoLibre) => {
    const existente = t.alimentoId ? alimentosDe(actual()).find((a) => a.id === t.alimentoId) : undefined;
    if (existente) return setPregunta({ texto: t, alimento: existente });
    const a = nuevoAlimento(t.texto);
    if (a) setEdicion({ alimento: a, nuevo: true, texto: t });
  };
  /** «No es un alimento»: deja de ofrecerse (en todos los equipos), con «Deshacer» un rato. */
  const ignorar = async (t: TextoLibre) => {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      const ok = await actualizar("ajustes", (a) => ignorarTexto(a, t.texto));
      if (!ok) return ponerAviso({ texto: TEXTOS_ALIMENTOS.sinRed });
      ponerAviso({
        texto: TEXTOS_ALIMENTOS.ignorado(t.texto),
        deshacer: () => {
          ponerAviso(null);
          void actualizar("ajustes", (a) => dejarDeIgnorar(a, t.texto));
        },
      });
    } finally {
      ocupado.current = false;
    }
  };
  /** Cuántos espacios del menú cambiaría «Usar en N comidas» ahora (con lo último). */
  const cuantos = (p: Pregunta) => convertirTexto(actual().plan, p.texto.texto, p.alimento, { desde: desdeTextos(), alimentos: alimentosDe(actual()) }).n;
  const usarEnComidas = async (p: Pregunta) => {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      let n = 0;
      // Sobre lo último guardado (si otro equipo guardó antes, se vuelve a aplicar): un solo cambio del plan.
      const ok = await actualizar("plan", (plan) => {
        const r = convertirTexto(plan, p.texto.texto, p.alimento, { desde: desdeTextos(), alimentos: alimentosDe(actual()) });
        n = r.n;
        return r.plan;
      });
      setPregunta(null);
      ponerAviso({ texto: ok ? TEXTOS_ALIMENTOS.usado(p.alimento.nombre, n) : TEXTOS_ALIMENTOS.menuSinRed });
    } finally {
      ocupado.current = false;
    }
  };

  const n = pregunta ? cuantos(pregunta) : 0;
  const modales = (
    <>
      {edicion && (
        <EditorAlimento
          key={edicion.alimento.id}
          inicial={edicion.alimento}
          nuevo={edicion.nuevo}
          alCerrar={() => setEdicion(null)}
          alGuardado={(a) => {
            const t = edicion.texto;
            setEdicion(null);
            if (t) setPregunta({ texto: t, alimento: a });
            else if (edicion.nuevo) ponerAviso({ texto: TEXTOS_ALIMENTOS.agregado(a.nombre) });
          }}
        />
      )}
      {pregunta && !edicion && (
        <Modal
          titulo={`${pregunta.alimento.emoji} ${pregunta.alimento.nombre}`}
          alCerrar={() => setPregunta(null)}
          pie={
            <>
              <Boton variante="fantasma" onClick={() => setPregunta(null)}>
                {TEXTOS_ALIMENTOS.ahoraNo}
              </Boton>
              <Boton variante="primario" disabled={!n} onClick={() => void usarEnComidas(pregunta)}>
                {TEXTOS_ALIMENTOS.usarEnComidas(pregunta.alimento.nombre, n)}
              </Boton>
            </>
          }
        >
          <p className="text-xl cel:text-base">{TEXTOS_ALIMENTOS.preguntaUsar(pregunta.texto.texto, n)}</p>
        </Modal>
      )}
    </>
  );
  const avisoVisible = aviso && (
    <div
      role="status"
      className="flex items-center gap-3 rounded-2xl bg-acento-suave px-4 py-2 text-lg font-bold cel:gap-2 cel:py-1 cel:pl-3 cel:pr-1 cel:text-[0.9375rem] cel:leading-snug"
    >
      <span className="min-w-0 flex-1 cel:py-1.5">{aviso.texto}</span>
      {aviso.deshacer && (
        <Boton variante="primario" className="shrink-0" onClick={aviso.deshacer}>
          ↩ Deshacer
        </Boton>
      )}
    </div>
  );
  return { nuevo, editar, convertir, ignorar, modales, aviso: avisoVisible };
}

export type EdicionAlimentos = ReturnType<typeof useEdicionAlimentos>;

const alimentoVacio = (): Alimento => ({ id: idAlimento(), nombre: "", emoji: "🍽️", categoria: "Otros", porPersona: 1, unidad: "unidad" });

// ---------- La lista ----------

/** La sub-pestaña «Alimentos» de Recetas: el aviso de lo escrito a mano y los alimentos por categoría. */
export function ListaAlimentos({ busqueda, ali }: { busqueda: string; ali: EdicionAlimentos }) {
  const { estado, actualizar } = useDatos();
  const { proteger } = useCandado();
  const catalogo = alimentosDe(estado);
  const q = busqueda.trim();
  const grupos = agruparPorCategoria(buscarAlimentos(catalogo, q));
  const textos = q ? [] : textosLibres(estado.plan, catalogo, { desde: desdeTextos(), ignorados: estado.ajustes.textosIgnorados });
  const [abierto, setAbierto] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const MOSTRAR = 5;
  const visibles = verTodos ? textos : textos.slice(0, MOSTRAR);
  const nombreDe = (id?: string) => (id ? catalogo.find((a) => a.id === id)?.nombre : undefined);

  return (
    <div className="space-y-3 cel:space-y-2.5">
      {textos.length > 0 && (
        <section aria-labelledby="aviso-escritos" className="rounded-3xl bg-acento-suave px-4 py-2 cel:rounded-2xl cel:px-3 cel:py-1.5">
          {/* Cerrado: una frase con los primeros y «Revisar» (no tapa la lista de alimentos). */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 cel:gap-x-2">
            <p id="aviso-escritos" className="min-w-0 flex-[1_1_16rem] py-1 text-lg leading-snug cel:flex-[1_1_12rem] cel:text-[0.9375rem]">
              <span aria-hidden>✍️ </span>
              <span className="font-bold">{TEXTOS_ALIMENTOS.avisoTitulo}:</span> {resumenTextos(textos)}
            </p>
            <Boton
              variante={abierto ? "fantasma" : "primario"}
              aria-expanded={abierto}
              aria-controls="aviso-escritos-lista"
              className="shrink-0 cel:ml-auto"
              onClick={() => setAbierto((v) => !v)}
            >
              {abierto ? TEXTOS_ALIMENTOS.ocultar : TEXTOS_ALIMENTOS.revisar}
            </Boton>
          </div>
          {abierto && (
            <div id="aviso-escritos-lista" className="pb-1">
              <p className="text-base text-tinta-suave cel:text-sm">{TEXTOS_ALIMENTOS.avisoAyuda}</p>
              <ul className="mt-1 divide-y divide-borde">
                {visibles.map((t) => {
                  const existente = nombreDe(t.alimentoId);
                  return (
                    <li key={t.clave} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 cel:gap-x-2 cel:py-1.5">
                      <span className="min-w-0 flex-[1_1_10rem] break-words text-xl font-extrabold cel:text-[1.0625rem]">
                        {t.texto}{" "}
                        <span className="num font-bold text-tinta-suave" aria-label={`, en ${t.n} ${t.n === 1 ? "comida" : "comidas"}`}>
                          · {t.n}
                        </span>
                      </span>
                      {/* Celular: los dos botones lado a lado (el texto se corta en dos líneas dentro del botón). */}
                      <span className="flex flex-wrap gap-2 cel:grid cel:w-full cel:grid-cols-2">
                        <Boton
                          variante="primario"
                          className="cel:px-2! cel:text-center cel:text-[0.9375rem] cel:leading-tight"
                          onClick={() => proteger(() => ali.convertir(t))}
                        >
                          {existente ? TEXTOS_ALIMENTOS.usar(existente) : TEXTOS_ALIMENTOS.convertir}
                        </Boton>
                        <Boton
                          className="bg-superficie cel:px-2! cel:text-center cel:text-[0.9375rem] cel:leading-tight"
                          onClick={() => proteger(() => void ali.ignorar(t))}
                        >
                          {TEXTOS_ALIMENTOS.noEsAlimento}
                        </Boton>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {textos.length > MOSTRAR && (
                <button
                  type="button"
                  aria-expanded={verTodos}
                  onClick={() => setVerTodos((v) => !v)}
                  className="inline-flex min-h-11 items-center rounded-xl px-1 text-lg font-bold text-acento cel:text-[0.9375rem]"
                >
                  {verTodos ? TEXTOS_ALIMENTOS.verMenos : TEXTOS_ALIMENTOS.verTodos(textos.length)}
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {catalogo.length === 0 && !q ? (
        <Vacio emoji="🥛" texto={TEXTOS_ALIMENTOS.vacio}>
          <div className="flex flex-wrap justify-center gap-2">
            <Boton variante="primario" onClick={() => proteger(() => ali.nuevo())}>
              {TEXTOS_ALIMENTOS.nuevo}
            </Boton>
            <Boton
              onClick={() =>
                proteger(() =>
                  // Lo que ya esté (por id o por nombre) no se repite.
                  void actualizar(
                    "alimentos",
                    editarCatalogo((l) => [...l, ...alimentosBase().filter((b) => !l.some((x) => x.id === b.id) && !mismoNombre(l, b.nombre))]),
                  ),
                )
              }
            >
              {TEXTOS_ALIMENTOS.usarSugerida(alimentosBase().length)}
            </Boton>
          </div>
        </Vacio>
      ) : grupos.length === 0 ? (
        <Vacio emoji="🔎" texto={TEXTOS_ALIMENTOS.sinResultados(q)}>
          {nombreDesdeBusqueda(q) && (
            <Boton variante="primario" onClick={() => proteger(() => ali.nuevo(nombreDesdeBusqueda(q)))}>
              {TEXTOS_ALIMENTOS.agregar(nombreDesdeBusqueda(q))}
            </Boton>
          )}
        </Vacio>
      ) : (
        <>
          {!q && <p className="px-1 text-base text-tinta-suave cel:text-sm">{TEXTOS_ALIMENTOS.intro}</p>}
          <div className="columns-1 gap-3 md:columns-2 xl:columns-3">
            {grupos.map((g) => (
              <section key={g.nombre} className="mb-3 break-inside-avoid rounded-3xl bg-superficie p-3 cel:mb-2.5 cel:px-2 cel:pb-1 cel:pt-2">
                <h2 className="mb-1 px-1 text-lg font-extrabold uppercase text-tinta-suave cel:mb-0 cel:px-2 cel:text-[0.8125rem] cel:tracking-wide">
                  {g.emoji} {g.nombre}
                </h2>
                <ul>
                  {g.items.map((a) => (
                    <li key={a.id}>
                      <button
                        type="button"
                        onClick={() => proteger(() => ali.editar(a))}
                        aria-label={`${a.nombre}: ${resumenSinNoComprar(a)}${a.noComprar ? `, ${TEXTOS_ALIMENTOS.noVa}` : ""}. Cambiar`}
                        className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-1 text-left transition active:bg-superficie-2 cel:min-h-12 cel:gap-2.5 cel:rounded-xl cel:pl-2"
                      >
                        <span aria-hidden className="w-10 shrink-0 text-center text-3xl leading-none cel:w-8 cel:text-2xl">
                          {a.emoji || "🍽️"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block break-words text-xl font-extrabold leading-tight cel:text-[1.0625rem] cel:leading-snug">{a.nombre}</span>
                          <span className="block text-base font-bold text-tinta-suave cel:text-[0.8125rem] cel:font-semibold">
                            {resumenSinNoComprar(a)}
                            {a.noComprar && (
                              <span className="ml-2 inline-block whitespace-nowrap rounded-full bg-superficie-2 px-2 text-sm font-bold text-tinta-suave cel:ml-1.5 cel:text-[0.8125rem]">
                                🚰 {TEXTOS_ALIMENTOS.noVa}
                              </span>
                            )}
                          </span>
                        </span>
                        <span aria-hidden className="shrink-0 pr-1 text-2xl text-tinta-suave">
                          ›
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ---------- El editor ----------

/** Íconos para elegir de un toque (el adivinado por el nombre va primero). */
const EMOJIS_ALIMENTO = ["🍌", "🍎", "🍊", "🍇", "🍓", "🥝", "🥑", "🥛", "🥣", "🧀", "🥚", "🍖", "🥖", "🍞", "🍪", "🌾", "🧃", "🍵", "☕", "💧", "🥕", "🍅", "🥜", "🍫"];

/** Cómo se puede comprar (además de «Igual que la cantidad»). */
const COMPRAS: { valor: Unidad; nombre: string; uno: string }[] = [
  { valor: "l", nombre: "Litros", uno: "litro" },
  { valor: "kg", nombre: "Kilos", uno: "kilo" },
  { valor: "g", nombre: "Gramos", uno: "gramo" },
  { valor: "ml", nombre: "Mililitros (ml)", uno: "ml" },
  { valor: "unidad", nombre: "Unidades", uno: "unidad" },
  { valor: "paquete", nombre: "Paquetes", uno: "paquete" },
  { valor: "lata", nombre: "Latas", uno: "lata" },
  { valor: "atado", nombre: "Atados", uno: "atado" },
];

/** El primer emoji (o carácter) de lo escrito en «Otro…». */
function primerIcono(t: string): string {
  const s = t.trim();
  if (!s) return "";
  const Seg = (Intl as unknown as { Segmenter?: new (l: string, o: { granularity: string }) => { segment(t: string): Iterable<{ segment: string }> } }).Segmenter;
  const primero = Seg ? ([...new Seg("es", { granularity: "grapheme" }).segment(s)][0]?.segment ?? "") : [...s][0];
  return [...primero].slice(0, 8).join("");
}

/**
 * El editor de un alimento (nuevo o existente). Guarda en el catálogo de la familia con `editarCatalogo` (sobre lo
 * último: si otro equipo cambió otro alimento, no se pisa). `alGuardado` se llama sólo si quedó guardado; sin red no
 * se cierra y dice por qué. Al cambiar el nombre, el menú pasa a decir el nombre nuevo (`renombrarEnPlan`).
 */
export function EditorAlimento({
  inicial,
  nuevo,
  alCerrar,
  alGuardado,
}: {
  inicial: Alimento;
  nuevo: boolean;
  alCerrar: () => void;
  alGuardado: (a: Alimento) => void;
}) {
  const { estado, actualizar, actual, nube } = useDatos();
  const [nombre, setNombre] = useState(inicial.nombre);
  const [emoji, setEmoji] = useState(inicial.emoji || "🍽️");
  // Mientras no se elija a mano, el ícono y la categoría se adivinan por el nombre.
  const [emojiAuto, setEmojiAuto] = useState(nuevo && (!inicial.nombre || inicial.emoji === adivinarEmoji(inicial.nombre)));
  const [categoria, setCategoria] = useState<CategoriaCompra>(inicial.categoria);
  const [categoriaAuto, setCategoriaAuto] = useState(nuevo && (!inicial.nombre || inicial.categoria === adivinarCategoria(inicial.nombre)));
  const [otroEmoji, setOtroEmoji] = useState(false);
  const [unidad, setUnidad] = useState<Unidad>(inicial.unidad);
  const [textoCant, setTextoCant] = useState(() => textoParaEditar(inicial.porPersona, inicial.unidad));
  const [conFracciones, setConFracciones] = useState(false);
  const [compraUnidad, setCompraUnidad] = useState<Unidad | "">(inicial.compra?.unidad ?? "");
  const [textoTrae, setTextoTrae] = useState(() => (inicial.compra?.trae != null ? textoParaEditar(inicial.compra.trae, inicial.unidad) : ""));
  const [noComprar, setNoComprar] = useState(!!inicial.noComprar);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [revivir, setRevivir] = useState(false);
  const ocupado = useRef(false);
  const catalogo = alimentosDe(estado);
  const tamFamilia = Math.max(1, estado.miembros.length);

  const lectura = unidad === "al gusto" ? ({ ok: true, valor: null } as const) : leerCantidad(textoCant, { unidad });
  const errorCant = !lectura.ok ? lectura.error : lectura.valor == null && unidad !== "al gusto" && intento ? TEXTOS_ALIMENTOS.sinCantidad : null;
  const lecturaTrae = leerCantidad(textoTrae);
  const trae = lecturaTrae.ok && lecturaTrae.valor != null ? lecturaTrae.valor : undefined;
  const compra = !noComprar && compraUnidad && compraUnidad !== unidad && unidad !== "al gusto" ? compraUnidad : undefined;
  // Uno nuevo, con la primera letra en mayúscula como los de la lista sugerida («kiwi» → «Kiwi»).
  const nombreLimpio = nuevo ? nombreDesdeBusqueda(nombre) : limpiarNombre(nombre);
  const necesitaTrae = !!compra && !compraDirecta({ nombre: nombreLimpio, unidad, compra: { unidad: compra } });
  const envase = COMPRAS.find((c) => c.valor === compra)?.uno ?? "envase";
  const errorTrae = necesitaTrae && (!lecturaTrae.ok || (trae == null && intento)) ? (!lecturaTrae.ok ? lecturaTrae.error : TEXTOS_ALIMENTOS.sinTrae(envase)) : null;

  const borrador: Alimento = {
    id: inicial.id,
    nombre: nombreLimpio,
    emoji: emoji || adivinarEmoji(nombreLimpio),
    categoria,
    porPersona: unidad === "al gusto" || !lectura.ok ? null : lectura.valor,
    unidad,
    ...(compra ? { compra: { unidad: compra, ...(necesitaTrae && trae != null ? { trae } : {}) } } : {}),
    ...(noComprar ? { noComprar: true as const } : {}),
  };
  const emojis = [...new Set([emoji, adivinarEmoji(nombreLimpio || "x"), ...EMOJIS_ALIMENTO].filter(Boolean))].slice(0, 16);

  const cambiarNombre = (t: string) => {
    setNombre(t);
    const l = limpiarNombre(t);
    if (emojiAuto) setEmoji(l ? adivinarEmoji(l) : "🍽️");
    if (categoriaAuto) setCategoria(l ? adivinarCategoria(l) : "Otros");
  };
  /** ¼ ⅓ ½ ⅔ ¾: queda el entero que había más la fracción («1» + ½ → «1 ½»). */
  const ponerFraccion = (g: string) => {
    const l = leerCantidad(textoCant, { unidad, cero: true });
    const entero = l.ok && l.valor != null ? Math.floor(l.valor + 1e-9) : 0;
    setTextoCant(entero > 0 ? `${entero} ${g}` : g);
    document.getElementById("ali-cant")?.focus();
  };
  const soltarCantidad = () =>
    setTimeout(() => {
      const a = document.activeElement;
      if (a?.id === "ali-cant" || a?.closest?.('[data-fracciones="ali-cant"]')) return;
      setConFracciones(false);
    }, 300);

  const guardar = async () => {
    if (ocupado.current) return;
    setIntento(true);
    setError(null);
    if (!lectura.ok || (borrador.porPersona == null && unidad !== "al gusto")) return setError(lectura.ok ? TEXTOS_ALIMENTOS.sinCantidad : lectura.error);
    if (necesitaTrae && trae == null) return setError(lecturaTrae.ok ? TEXTOS_ALIMENTOS.sinTrae(envase) : lecturaTrae.error);
    const p = problemaAlimento(borrador, alimentosDe(actual()));
    if (p) return setError(p);
    ocupado.current = true;
    setGuardando(true);
    try {
      const anterior = alimentosDe(actual()).find((x) => x.id === borrador.id);
      const res: { repetido?: Alimento; borrado?: boolean } = {};
      // Sobre lo último (con 409 se vuelve a aplicar): si entretanto otro equipo puso uno con el mismo nombre o
      // borró éste, no se pisa (se dice).
      const ok = await actualizar(
        "alimentos",
        editarCatalogo((lista) => {
          delete res.repetido;
          delete res.borrado;
          const otro = mismoNombre(lista, borrador.nombre, borrador.id);
          if (otro) {
            res.repetido = otro;
            return lista;
          }
          if (!nuevo && !revivir && !lista.some((x) => x.id === borrador.id)) {
            res.borrado = true;
            return lista;
          }
          return guardarAlimento(lista, borrador);
        }),
      );
      if (!ok) return setError(nube ? TEXTOS_ALIMENTOS.sinRed : TEXTOS_ALIMENTOS.sinEspacio);
      if (res.repetido) return setError(TEXTOS_ALIMENTOS.repetidoAfuera(res.repetido.nombre));
      if (res.borrado) {
        setRevivir(true);
        return setError(TEXTOS_ALIMENTOS.borradoAfuera);
      }
      // Cambió el nombre: el menú dice el nombre nuevo (lo que ven los equipos de antes y lo que queda si se borra).
      if (anterior && anterior.nombre !== borrador.nombre && renombrarEnPlan(actual().plan, borrador) !== actual().plan)
        void actualizar("plan", (plan) => renombrarEnPlan(plan, borrador));
      alGuardado(borrador);
    } finally {
      ocupado.current = false;
      setGuardando(false);
    }
  };

  const borrar = async () => {
    if (ocupado.current) return;
    ocupado.current = true;
    setGuardando(true);
    try {
      // El menú no se toca: donde estaba queda escrito su nombre.
      const ok = await actualizar("alimentos", editarCatalogo((l) => borrarAlimento(l, inicial.id)));
      if (!ok) {
        setConfirmar(false);
        return setError(nube ? TEXTOS_ALIMENTOS.sinRed : TEXTOS_ALIMENTOS.sinEspacio);
      }
      alCerrar();
    } finally {
      ocupado.current = false;
      setGuardando(false);
    }
  };
  const usos = confirmar ? usosAlimento(actual().plan, inicial.id).comidas.length : 0;

  const pie = (
    <>
      {error && (
        <p role="alert" className="basis-full text-base font-bold text-red-700 noche:text-red-300">
          ⚠ {error}
        </p>
      )}
      {!nuevo &&
        (confirmar ? (
          <div className="mr-auto flex flex-wrap items-center gap-2">
            <span className="text-base font-bold">{TEXTOS_ALIMENTOS.confirmarBorrar(usos)}</span>
            <Boton variante="peligro" disabled={guardando} onClick={() => void borrar()}>
              Sí
            </Boton>
            <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
              No
            </Boton>
          </div>
        ) : (
          <Boton variante="peligro" className="mr-auto" onClick={() => setConfirmar(true)}>
            {TEXTOS_ALIMENTOS.borrar}
          </Boton>
        ))}
      <Boton variante="fantasma" onClick={alCerrar}>
        Cancelar
      </Boton>
      <Boton variante="primario" disabled={guardando || confirmar || !nombreLimpio} onClick={() => void guardar()}>
        {guardando ? TEXTOS_ALIMENTOS.guardando : TEXTOS_ALIMENTOS.guardar}
      </Boton>
    </>
  );

  return (
    <Modal titulo={nuevo ? TEXTOS_ALIMENTOS.tituloNuevo : TEXTOS_ALIMENTOS.tituloCambiar(inicial.nombre)} alCerrar={alCerrar} pie={pie}>
      <div className="space-y-5 cel:space-y-4">
        <Campo etiqueta={TEXTOS_ALIMENTOS.nombre}>
          <Entrada
            value={nombre}
            maxLength={MAX_NOMBRE_ALIMENTO + 10}
            autoComplete="off"
            autoCapitalize="sentences"
            enterKeyHint="done"
            placeholder="Ej.: Kiwi"
            onChange={(e) => cambiarNombre(e.target.value)}
            onFocus={() => setConFracciones(false)}
          />
        </Campo>

        <div>
          <span className="mb-1.5 block text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm" id="ali-icono">
            {TEXTOS_ALIMENTOS.icono}
          </span>
          <div role="group" aria-labelledby="ali-icono" className="flex flex-wrap gap-1.5">
            {emojis.map((e) => (
              <button
                key={e}
                type="button"
                aria-label={`Ícono ${e}`}
                aria-pressed={e === emoji}
                onClick={() => {
                  setEmoji(e);
                  setEmojiAuto(false);
                  setOtroEmoji(false);
                }}
                className={cx(
                  "inline-flex size-12 items-center justify-center rounded-2xl border-[3px] text-2xl transition active:scale-95 cel:size-11 cel:rounded-xl cel:border-2",
                  e === emoji ? "border-acento bg-acento-suave" : "border-transparent bg-superficie-2",
                )}
              >
                {e}
              </button>
            ))}
            <button
              type="button"
              aria-expanded={otroEmoji}
              onClick={() => setOtroEmoji((v) => !v)}
              className="inline-flex min-h-12 items-center rounded-2xl bg-superficie-2 px-4 text-lg font-bold transition active:scale-95 cel:min-h-11 cel:rounded-xl cel:px-3"
            >
              {TEXTOS_ALIMENTOS.otroIcono}
            </button>
          </div>
          {otroEmoji && (
            <Entrada
              aria-label="Otro ícono (escribe o pega un emoji)"
              className="mt-2 max-w-60"
              placeholder="Pega un emoji"
              autoComplete="off"
              onChange={(e) => {
                const i = primerIcono(e.target.value);
                if (i) {
                  setEmoji(i);
                  setEmojiAuto(false);
                }
              }}
            />
          )}
        </div>

        <Campo etiqueta={TEXTOS_ALIMENTOS.categoria}>
          <Selector
            value={categoria}
            onChange={(e) => {
              setCategoria(e.target.value as CategoriaCompra);
              setCategoriaAuto(false);
            }}
            onFocus={() => setConFracciones(false)}
          >
            {CATEGORIAS.map((c) => (
              <option key={c.nombre} value={c.nombre}>
                {c.emoji} {c.nombre}
              </option>
            ))}
          </Selector>
        </Campo>

        <div>
          <span className="mb-1.5 block text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm" id="ali-por-persona">
            {TEXTOS_ALIMENTOS.porPersona}
          </span>
          <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2 md:grid-cols-[8rem_16rem]" role="group" aria-labelledby="ali-por-persona">
            <Entrada
              id="ali-cant"
              aria-label="Cantidad por persona"
              aria-invalid={!!errorCant}
              aria-describedby={errorCant ? "ali-cant-error" : undefined}
              className={cx(errorCant && "border-red-600 focus:border-red-600 noche:border-red-400")}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              enterKeyHint="done"
              placeholder="Cant."
              disabled={unidad === "al gusto"}
              value={unidad === "al gusto" ? "" : textoCant}
              onChange={(e) => setTextoCant(e.target.value)}
              onFocus={() => {
                setConFracciones(true);
                verFracciones("ali-cant");
              }}
              onBlur={soltarCantidad}
            />
            <Selector aria-label="Unidad" value={unidad} onChange={(e) => setUnidad(e.target.value as Unidad)} onFocus={() => setConFracciones(false)}>
              {UNIDADES.map((u) => (
                <option key={u.valor} value={u.valor}>
                  {u.nombre}
                </option>
              ))}
            </Selector>
          </div>
          {conFracciones && unidad !== "al gusto" && (
            <div data-fracciones="ali-cant" className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Fracciones">
              {FRACCIONES_BOTONES.map(([g, n]) => (
                <button
                  key={g}
                  type="button"
                  aria-label={n}
                  title={n}
                  // Sin quitarle el foco al campo (así no se cierra el teclado ni desaparecen los botones).
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => ponerFraccion(g)}
                  className="num inline-flex min-h-11 min-w-12 items-center justify-center rounded-xl bg-superficie-2 px-3 text-xl font-extrabold text-tinta shadow-sm transition active:scale-[0.96]"
                >
                  {g}
                </button>
              ))}
            </div>
          )}
          {errorCant && (
            <p id="ali-cant-error" className="mt-1.5 text-base font-bold text-red-700 noche:text-red-300">
              ⚠ {errorCant}
            </p>
          )}
        </div>

        <button
          type="button"
          role="checkbox"
          aria-checked={noComprar}
          onClick={() => setNoComprar((v) => !v)}
          onFocus={() => setConFracciones(false)}
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-superficie-2 px-3 py-2 text-left text-lg font-bold cel:min-h-11 cel:gap-2.5 cel:text-base"
        >
          <Casilla marcada={noComprar} />
          {TEXTOS_ALIMENTOS.noVaCasilla}
        </button>

        {!noComprar && unidad !== "al gusto" && (
          <div className="space-y-2">
            <Campo etiqueta={TEXTOS_ALIMENTOS.seCompraEn}>
              <Selector value={compraUnidad === unidad ? "" : compraUnidad} onChange={(e) => setCompraUnidad(e.target.value as Unidad | "")} onFocus={() => setConFracciones(false)}>
                <option value="">{TEXTOS_ALIMENTOS.igual}</option>
                {COMPRAS.filter((c) => c.valor !== unidad).map((c) => (
                  <option key={c.valor} value={c.valor}>
                    {c.nombre}
                  </option>
                ))}
              </Selector>
            </Campo>
            {necesitaTrae && (
              <label className="flex flex-wrap items-center gap-2 text-lg font-bold cel:text-base">
                <span>{TEXTOS_ALIMENTOS.trae(envase)}</span>
                <Entrada
                  aria-invalid={!!errorTrae}
                  className={cx("w-28", errorTrae && "border-red-600 focus:border-red-600 noche:border-red-400")}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="Ej.: 6"
                  value={textoTrae}
                  onChange={(e) => setTextoTrae(e.target.value)}
                  onFocus={() => setConFracciones(false)}
                />
                <span>{unidad === "unidad" ? "unidades" : palabraUnidad(unidad, trae ?? 2)}</span>
              </label>
            )}
            {errorTrae && <p className="text-base font-bold text-red-700 noche:text-red-300">⚠ {errorTrae}</p>}
          </div>
        )}

        {nombreLimpio && (borrador.porPersona != null || unidad === "al gusto") && (
          <div className="flex items-center gap-3 rounded-2xl border-2 border-dashed border-borde px-3 py-2">
            <span aria-hidden className="text-3xl">
              {borrador.emoji}
            </span>
            <div className="min-w-0 text-base cel:text-sm">
              <div className="text-lg font-extrabold cel:text-base">{nombreLimpio}</div>
              <div className="font-bold text-tinta-suave">
                {resumenAlimento(borrador)}
                {!noComprar && unidad !== "al gusto" && ` · ${TEXTOS_ALIMENTOS.paraFamilia(tamFamilia, textoTotal(borrador, tamFamilia))}`}
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
