"use client";

// 📖 Palabras de la familia: la sub-pestaña «Palabras» de Recetas (la lista, en orden alfabético, y la lista para
// partir «¿Las dicen en su casa?»), el editor de una palabra (también lo abren las «palabras para explicar» que sugiere
// Gemini al revisar un dictado) y lo que se ve al leer una receta: las palabras subrayadas y, al tocarlas, qué
// significan. La lógica está en lib/glosario.ts; aquí sólo la pantalla. En la pared, agregar, cambiar y borrar pide el
// PIN (quien abre el editor lo hace con `proteger`); en el celular no.

import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import { useCandado } from "@/lib/candado";
import type { PalabraFamilia, Unidad } from "@/lib/datos/tipos";
import { UNIDADES } from "@/lib/compras";
import { leerCantidad, textoParaEditar } from "@/lib/cantidades";
import {
  MAX_CANTIDAD_MEDIDA,
  MAX_LARGO_PALABRA,
  MAX_SIGNIFICADO,
  UNIDADES_MEDIDA,
  borrarPalabra,
  buscarPalabras,
  clavePalabra,
  editarGlosario,
  esMedida,
  glosarioDe,
  guardarPalabra,
  idPalabra,
  limpiarPalabra,
  limpiarSignificado,
  medidaValida,
  mismaPalabra,
  palabraDeSemilla,
  problemaPalabra,
  semillaDisponible,
  sugerenciasPendientes,
  textoMedida,
  trozosConPalabras,
  type PalabraSugerida,
} from "@/lib/glosario";
import { GRUPOS_SEMILLA, type PalabraSemilla } from "@/lib/glosario-semilla";
import { FRACCIONES_BOTONES, verFracciones } from "./fracciones";
import { AreaTexto, Boton, BotonIcono, Campo, Casilla, Entrada, Modal, Selector, Vacio, cx } from "./ui";

/** Sin el punto del final («2 cdas.», «…de aceite.»), para seguir la frase sin «..». */
const sinPunto = (t: string) => t.replace(/[.\s]+$/, "");

/** Los textos de Palabras (también los usan las pruebas en el navegador). Nunca «glosario» en la pantalla. */
export const TEXTOS_PALABRAS = {
  pestana: "Palabras",
  nombre: "Palabras de la familia",
  nuevo: "＋ Palabra",
  buscar: "Buscar palabra",
  buscarEjemplo: "🔎 Buscar palabra…",
  intro: "Las palabras y medidas de la casa. Se subrayan al leer las recetas (tócalas para ver qué son) y Gemini las usa al pasar en limpio una receta.",
  vacio: "Todavía no hay palabras de la familia. Agrega las que usan en la casa o elige de la lista de abajo.",
  sinResultados: (q: string) => `No hay palabras con «${q}».`,
  agregar: (q: string) => `＋ Agregar «${q}» a Palabras`,
  semillaTitulo: "¿Las dicen en su casa?",
  semillaAyuda: "Toca «＋ Agregar» en las que usan. Después puedes cambiar lo que significan.",
  verSemilla: (n: number) => `¿Las dicen en su casa? Ver ${n} palabras`,
  ocultarSemilla: "Ocultar la lista",
  agregarSemilla: "＋ Agregar",
  agregarSemillaDe: (p: string) => `Agregar «${p}»`,
  agregada: (p: string) => `«${p}» quedó en las palabras de la familia.`,
  cambiar: "✏️ Cambiar",
  sinSubrayar: "sin subrayar",
  enEstaCasa: (m: string) => `En esta casa: ${m}`,
  /** Lo que lee el lector de pantalla en una fila: «un chorrito, en esta casa 2 cdas: Lo que cae…. Cambiar». */
  etiquetaFila: (palabra: string, medida: string, significado: string | undefined, sinSubrayar: boolean) =>
    [
      `${palabra}${medida ? `, en esta casa ${sinPunto(medida)}` : ""}${significado ? `: ${sinPunto(significado)}` : ""}`,
      sinSubrayar ? "sin subrayar" : "",
      "Cambiar",
    ]
      .filter(Boolean)
      .join(". "),
  // Editor
  tituloNuevo: "Nueva palabra",
  tituloCambiar: (p: string) => `Cambiar «${p}»`,
  palabra: "Palabra o expresión",
  palabraEjemplo: "Ej.: un chorrito",
  significado: "Qué quiere decir",
  significadoEjemplo: "Ej.: Lo que cae al inclinar la botella.",
  esMedida: "🥄 Es una medida de la casa",
  cuanto: "Cuánto es",
  medidaAyuda: (p: string) =>
    `Al leer las recetas y en la lista de compras, «${p || "esta palabra"}» vale esto (con ≈) en vez de la medida de siempre. Un número escrito en la receta manda.`,
  subrayar: "Subrayar al leer las recetas",
  sinCantidad: "Escribe cuánto es (o quita «Es una medida de la casa»).",
  muyGrande: `Esa medida es muy grande (hasta ${MAX_CANTIDAD_MEDIDA}): revisa el número.`,
  borrar: "🗑 Borrar",
  confirmarBorrar: "¿Borrar esta palabra? Ya no se subraya en las recetas.",
  guardar: "Guardar",
  guardando: "Guardando…",
  borradoAfuera: "Otro equipo borró esta palabra mientras la cambiabas. Toca Guardar para volver a agregarla.",
  sinRed: "No se pudo guardar: no hay conexión con la nube. Revisa el wifi e inténtalo de nuevo.",
  sinEspacio: "No se pudo guardar: el almacenamiento de este equipo está lleno.",
  // Al leer una receta
  queEs: "qué es",
  sinSignificado: "Todavía no tiene explicación. Se la puedes poner en Recetas → Palabras.",
  cerrar: "Cerrar",
  // Sugerencias de Gemini al revisar un dictado
  sugeridasTitulo: "📖 Palabras para explicar",
  sugeridasAyuda: "Gemini sugiere explicar estas palabras. Revisa lo que dicen antes de agregarlas: nada se guarda solo.",
  sugerencia: "sugerencia, confirmar",
  agregarSugerida: "＋ Agregar a Palabras",
  agregarSugeridaDe: (p: string) => `Agregar «${p}» a Palabras de la familia`,
  // En el editor de una receta
  medidaEnReceta: (palabra: string, medida: string, vale: string) =>
    `En esta casa «${palabra}» = ${medida}: al leer la receta y en la lista de compras vale ≈ ${vale}. Si escribes otra cantidad, manda la tuya.`,
};

/** Lo que abre el editor: una palabra guardada, o una nueva (vacía, desde lo buscado o desde una sugerencia). */
export type EdicionPalabra = { palabra: PalabraFamilia; nuevo: boolean };

/** Una palabra nueva con lo que se sabe (lo buscado, o lo que sugirió Gemini). */
export function palabraNueva(datos: Partial<PalabraSugerida> = {}): PalabraFamilia {
  const palabra = limpiarPalabra(datos.palabra ?? "");
  const medida = medidaValida(datos.cantidad, datos.unidad);
  const significado = limpiarSignificado(datos.significado ?? "");
  return { id: idPalabra(), palabra, ...(significado ? { significado } : {}), ...(medida ?? {}) };
}

type AvisoPal = { texto: string; cambiar?: PalabraFamilia };

/**
 * Lo de la sub-pestaña Palabras que abre ventanas: el editor (nuevo, cambiar) y el aviso después de agregar una de la
 * lista para partir («✏️ Cambiar» lo que significa). Quien llama pone `proteger`.
 */
export function useEdicionPalabras() {
  const { actualizar, actual, nube } = useDatos();
  const [edicion, setEdicion] = useState<EdicionPalabra | null>(null);
  const [aviso, setAviso] = useState<AvisoPal | null>(null);
  const reloj = useRef<ReturnType<typeof setTimeout>>(undefined);
  const ocupado = useRef(false);
  useEffect(() => () => clearTimeout(reloj.current), []);
  const ponerAviso = (a: AvisoPal | null) => {
    clearTimeout(reloj.current);
    setAviso(a);
    if (a) reloj.current = setTimeout(() => setAviso(null), a.cambiar ? 10_000 : 6_000);
  };

  const nuevo = (datos: Partial<PalabraSugerida> = {}) => setEdicion({ palabra: palabraNueva(datos), nuevo: true });
  const editar = (p: PalabraFamilia) => setEdicion({ palabra: p, nuevo: false });
  /** «＋ Agregar» de la lista para partir: de un toque, sobre lo último (si ya está, no se repite). */
  const agregarSemilla = async (s: PalabraSemilla) => {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      const p = palabraDeSemilla(s);
      let quedo: PalabraFamilia | undefined;
      const ok = await actualizar(
        "glosario",
        editarGlosario((lista) => {
          quedo = mismaPalabra(lista, p.palabra);
          if (quedo || problemaPalabra(p, lista)) return lista;
          quedo = p;
          return guardarPalabra(lista, p);
        }),
      );
      if (!ok) return ponerAviso({ texto: nube ? TEXTOS_PALABRAS.sinRed : TEXTOS_PALABRAS.sinEspacio });
      if (!quedo) return ponerAviso({ texto: problemaPalabra(p, glosarioDe(actual())) ?? TEXTOS_PALABRAS.sinRed });
      ponerAviso({ texto: TEXTOS_PALABRAS.agregada(quedo.palabra), cambiar: quedo });
    } finally {
      ocupado.current = false;
    }
  };

  const modales = edicion && (
    <EditorPalabra
      key={edicion.palabra.id}
      inicial={edicion.palabra}
      nuevo={edicion.nuevo}
      alCerrar={() => setEdicion(null)}
      alGuardado={(p) => {
        setEdicion(null);
        if (edicion.nuevo) ponerAviso({ texto: TEXTOS_PALABRAS.agregada(p.palabra) });
      }}
    />
  );
  return { nuevo, editar, agregarSemilla, modales, aviso, ponerAviso };
}

export type EdicionPalabras = ReturnType<typeof useEdicionPalabras>;

/** El aviso de la sub-pestaña («quedó en las palabras de la familia · ✏️ Cambiar»). */
export function AvisoPalabras({ pal }: { pal: EdicionPalabras }) {
  const { proteger } = useCandado();
  const { actual } = useDatos();
  const a = pal.aviso;
  if (!a) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-2xl bg-acento-suave px-4 py-2 text-lg font-bold cel:gap-2 cel:py-1 cel:pl-3 cel:pr-1 cel:text-[0.9375rem] cel:leading-snug"
    >
      <span className="min-w-0 flex-1 cel:py-1.5">{a.texto}</span>
      {a.cambiar && (
        <Boton
          variante="primario"
          className="shrink-0"
          onClick={() =>
            proteger(() => {
              // La de ahora (pudo cambiar en otro equipo); si ya no está, no se revive sin querer.
              const p = glosarioDe(actual()).find((x) => x.id === a.cambiar!.id);
              pal.ponerAviso(null);
              if (p) pal.editar(p);
            })
          }
        >
          {TEXTOS_PALABRAS.cambiar}
        </Boton>
      )}
    </div>
  );
}

// ---------- La lista ----------

const chipMedida = "ml-2 inline-block whitespace-nowrap rounded-full bg-acento-suave px-2 text-sm font-bold text-tinta cel:ml-1.5 cel:text-[0.8125rem]";
const chipSuave = "ml-2 inline-block whitespace-nowrap rounded-full bg-superficie-2 px-2 text-sm font-bold text-tinta-suave cel:ml-1.5 cel:text-[0.8125rem]";

/** La sub-pestaña «Palabras» de Recetas: las de la familia (A–Z) y la lista para partir. */
export function ListaPalabras({ busqueda, pal }: { busqueda: string; pal: EdicionPalabras }) {
  const { estado } = useDatos();
  const { proteger } = useCandado();
  const glosario = glosarioDe(estado);
  const q = busqueda.trim();
  const lista = buscarPalabras(glosario, q);
  // La lista para partir: abierta si la familia todavía no tiene palabras (o si se está buscando).
  const [verSemilla, setVerSemilla] = useState(false);
  const k = clavePalabra(q);
  const semilla = semillaDisponible(glosario).filter((s) => !k || clavePalabra(s.palabra).includes(k) || clavePalabra(s.significado).includes(k));
  const semillaAbierta = verSemilla || glosario.length === 0 || !!k;
  const nuevaDesdeBusqueda = limpiarPalabra(q);

  return (
    <div className="space-y-3 cel:space-y-2.5">
      {glosario.length === 0 && !q ? (
        <Vacio emoji="📖" texto={TEXTOS_PALABRAS.vacio}>
          <Boton variante="primario" onClick={() => proteger(() => pal.nuevo())}>
            {TEXTOS_PALABRAS.nuevo}
          </Boton>
        </Vacio>
      ) : lista.length === 0 ? (
        <Vacio emoji="🔎" texto={TEXTOS_PALABRAS.sinResultados(q)}>
          {nuevaDesdeBusqueda && !mismaPalabra(glosario, nuevaDesdeBusqueda) && (
            <Boton variante="primario" onClick={() => proteger(() => pal.nuevo({ palabra: nuevaDesdeBusqueda }))}>
              {TEXTOS_PALABRAS.agregar(nuevaDesdeBusqueda)}
            </Boton>
          )}
        </Vacio>
      ) : (
        <>
          {!q && <p className="px-1 text-base text-tinta-suave cel:text-sm">{TEXTOS_PALABRAS.intro}</p>}
          <ul className="columns-1 gap-3 md:columns-2 xl:columns-3" aria-label={TEXTOS_PALABRAS.nombre}>
            {lista.map((p) => {
              const medida = textoMedida(p);
              return (
                <li key={p.id} className="mb-2 break-inside-avoid cel:mb-1.5">
                  <button
                    type="button"
                    onClick={() => proteger(() => pal.editar(p))}
                    aria-label={TEXTOS_PALABRAS.etiquetaFila(p.palabra, medida, p.significado, p.subrayar === false)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-superficie px-4 py-2 text-left transition active:bg-superficie-2 cel:min-h-12 cel:gap-2 cel:rounded-xl cel:px-3 cel:py-1.5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-xl font-extrabold leading-tight cel:text-[1.0625rem] cel:leading-snug">
                        {p.palabra}
                        {medida && <span className={chipMedida}>🥄 {medida}</span>}
                        {p.subrayar === false && <span className={chipSuave}>{TEXTOS_PALABRAS.sinSubrayar}</span>}
                      </span>
                      {p.significado && <span className="line-clamp-2 block text-base text-tinta-suave cel:text-sm">{p.significado}</span>}
                    </span>
                    <span aria-hidden className="shrink-0 text-2xl text-tinta-suave">
                      ›
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {semilla.length > 0 && (
        <section aria-labelledby="semilla-titulo" className="rounded-3xl bg-superficie p-3 cel:rounded-2xl cel:px-2 cel:py-2">
          {semillaAbierta ? (
            <>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 cel:px-1.5">
                <h2 id="semilla-titulo" className="min-w-0 flex-1 text-xl font-extrabold cel:text-[1.0625rem]">
                  {TEXTOS_PALABRAS.semillaTitulo}
                </h2>
                {glosario.length > 0 && !k && (
                  <Boton variante="fantasma" onClick={() => setVerSemilla(false)}>
                    {TEXTOS_PALABRAS.ocultarSemilla}
                  </Boton>
                )}
                <p className="basis-full text-base text-tinta-suave cel:text-sm">{TEXTOS_PALABRAS.semillaAyuda}</p>
              </div>
              <div className="mt-2 columns-1 gap-3 md:columns-2 xl:columns-3">
                {GRUPOS_SEMILLA.map((g) => {
                  const items = semilla.filter((s) => s.grupo === g.id);
                  if (!items.length) return null;
                  return (
                    <div key={g.id} className="mb-3 break-inside-avoid cel:mb-2">
                      <h3 className="mb-1 px-1 text-lg font-extrabold uppercase text-tinta-suave cel:px-1.5 cel:text-[0.8125rem] cel:tracking-wide">
                        <span aria-hidden>{g.emoji} </span>
                        {g.nombre}
                      </h3>
                      <ul className="divide-y divide-borde">
                        {items.map((s) => {
                          const medida = textoMedida(s);
                          return (
                            <li key={s.palabra} className="flex items-center gap-3 py-1.5 pl-1 cel:gap-2 cel:pl-1.5">
                              <span className="min-w-0 flex-1">
                                <span className="block break-words text-lg font-extrabold leading-snug cel:text-base">
                                  {s.palabra}
                                  {medida && <span className={chipMedida}>🥄 {medida}</span>}
                                </span>
                                <span className="block text-base text-tinta-suave cel:text-sm">{s.significado}</span>
                              </span>
                              <Boton
                                className="shrink-0"
                                aria-label={TEXTOS_PALABRAS.agregarSemillaDe(s.palabra)}
                                onClick={() => proteger(() => void pal.agregarSemilla(s))}
                              >
                                {TEXTOS_PALABRAS.agregarSemilla}
                              </Boton>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <button
              type="button"
              id="semilla-titulo"
              aria-expanded={false}
              onClick={() => setVerSemilla(true)}
              className="flex min-h-12 w-full items-center gap-2 rounded-2xl px-2 text-left text-lg font-bold text-acento cel:min-h-11 cel:text-base"
            >
              <span className="min-w-0 flex-1">{TEXTOS_PALABRAS.verSemilla(semilla.length)}</span>
              <span aria-hidden>›</span>
            </button>
          )}
        </section>
      )}
    </div>
  );
}

// ---------- El editor ----------

const NOMBRE_UNIDAD = new Map(UNIDADES.map((u) => [u.valor, u.nombre]));

/**
 * El editor de una palabra (nueva o guardada). Guarda con `editarGlosario` sobre lo último (si otro equipo cambió otra
 * palabra, no se pisa; si puso la misma, o borró ésta, se dice). `alGuardado` sólo si quedó guardada; sin red no se
 * cierra y dice por qué.
 */
export function EditorPalabra({
  inicial,
  nuevo,
  alCerrar,
  alGuardado,
}: {
  inicial: PalabraFamilia;
  nuevo: boolean;
  alCerrar: () => void;
  alGuardado: (p: PalabraFamilia) => void;
}) {
  const { actualizar, actual, nube } = useDatos();
  const [palabra, setPalabra] = useState(inicial.palabra);
  const [significado, setSignificado] = useState(inicial.significado ?? "");
  const [conMedida, setConMedida] = useState(esMedida(inicial));
  const [unidad, setUnidad] = useState<Unidad>(inicial.unidad && inicial.unidad !== "al gusto" ? inicial.unidad : "cda");
  const [textoCant, setTextoCant] = useState(() => (inicial.cantidad != null ? textoParaEditar(inicial.cantidad, unidad) : ""));
  const [conFracciones, setConFracciones] = useState(false);
  const [subrayar, setSubrayar] = useState(inicial.subrayar !== false);
  const [error, setError] = useState<string | null>(null);
  const [intento, setIntento] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const [revivir, setRevivir] = useState(false);
  const ocupado = useRef(false);
  const idBase = useId();
  const idCant = `${idBase}-cant`;

  const lectura = leerCantidad(textoCant, { unidad });
  const cantidad = lectura.ok && lectura.valor != null ? lectura.valor : null;
  const errorCant = !conMedida
    ? null
    : !lectura.ok
      ? lectura.error
      : cantidad != null && cantidad > MAX_CANTIDAD_MEDIDA
        ? TEXTOS_PALABRAS.muyGrande
        : cantidad == null && intento
          ? TEXTOS_PALABRAS.sinCantidad
          : null;
  const palabraLimpia = limpiarPalabra(palabra);
  const medida = conMedida ? medidaValida(cantidad, unidad) : null;
  const borrador: PalabraFamilia = {
    id: inicial.id,
    palabra: palabraLimpia,
    ...(limpiarSignificado(significado) ? { significado: limpiarSignificado(significado) } : {}),
    ...(medida ?? {}),
    ...(subrayar ? {} : { subrayar: false as const }),
  };

  /** ¼ ⅓ ½ ⅔ ¾: queda el entero que había más la fracción («1» + ½ → «1 ½»). */
  const ponerFraccion = (g: string) => {
    const l = leerCantidad(textoCant, { unidad, cero: true });
    const entero = l.ok && l.valor != null ? Math.floor(l.valor + 1e-9) : 0;
    setTextoCant(entero > 0 ? `${entero} ${g}` : g);
    document.getElementById(idCant)?.focus();
  };
  const soltarCantidad = () =>
    setTimeout(() => {
      const a = document.activeElement;
      if (a?.id === idCant || a?.closest?.(`[data-fracciones="${idCant}"]`)) return;
      setConFracciones(false);
    }, 300);

  const guardar = async () => {
    if (ocupado.current) return;
    setIntento(true);
    setError(null);
    if (conMedida && (!lectura.ok || cantidad == null || !medida)) return setError(!lectura.ok ? lectura.error : cantidad != null && cantidad > MAX_CANTIDAD_MEDIDA ? TEXTOS_PALABRAS.muyGrande : TEXTOS_PALABRAS.sinCantidad);
    const p = problemaPalabra(borrador, glosarioDe(actual()));
    if (p) return setError(p);
    ocupado.current = true;
    setGuardando(true);
    try {
      const res: { problema?: string; borrado?: boolean } = {};
      // Sobre lo último (con 409 se vuelve a aplicar): si entretanto otro equipo puso la misma palabra o borró ésta, no
      // se pisa (se dice).
      const ok = await actualizar(
        "glosario",
        editarGlosario((lista) => {
          delete res.problema;
          delete res.borrado;
          if (!nuevo && !revivir && !lista.some((x) => x.id === borrador.id)) {
            res.borrado = true;
            return lista;
          }
          const problema = problemaPalabra(borrador, lista);
          if (problema) {
            res.problema = problema;
            return lista;
          }
          return guardarPalabra(lista, borrador);
        }),
      );
      if (!ok) return setError(nube ? TEXTOS_PALABRAS.sinRed : TEXTOS_PALABRAS.sinEspacio);
      if (res.problema) return setError(res.problema);
      if (res.borrado) {
        setRevivir(true);
        return setError(TEXTOS_PALABRAS.borradoAfuera);
      }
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
      const ok = await actualizar("glosario", editarGlosario((l) => borrarPalabra(l, inicial.id)));
      if (!ok) {
        setConfirmar(false);
        return setError(nube ? TEXTOS_PALABRAS.sinRed : TEXTOS_PALABRAS.sinEspacio);
      }
      alCerrar();
    } finally {
      ocupado.current = false;
      setGuardando(false);
    }
  };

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
            <span className="text-base font-bold">{TEXTOS_PALABRAS.confirmarBorrar}</span>
            <Boton variante="peligro" disabled={guardando} onClick={() => void borrar()}>
              Sí
            </Boton>
            <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
              No
            </Boton>
          </div>
        ) : (
          <Boton variante="peligro" className="mr-auto" onClick={() => setConfirmar(true)}>
            {TEXTOS_PALABRAS.borrar}
          </Boton>
        ))}
      <Boton variante="fantasma" onClick={alCerrar}>
        Cancelar
      </Boton>
      <Boton variante="primario" disabled={guardando || confirmar || !palabraLimpia} onClick={() => void guardar()}>
        {guardando ? TEXTOS_PALABRAS.guardando : TEXTOS_PALABRAS.guardar}
      </Boton>
    </>
  );

  return (
    <Modal titulo={nuevo ? TEXTOS_PALABRAS.tituloNuevo : TEXTOS_PALABRAS.tituloCambiar(inicial.palabra)} alCerrar={alCerrar} pie={pie}>
      <div className="space-y-5 cel:space-y-4">
        <Campo etiqueta={TEXTOS_PALABRAS.palabra}>
          <Entrada
            value={palabra}
            maxLength={MAX_LARGO_PALABRA + 10}
            autoComplete="off"
            autoCapitalize="none"
            enterKeyHint="next"
            placeholder={TEXTOS_PALABRAS.palabraEjemplo}
            onChange={(e) => setPalabra(e.target.value)}
            onFocus={() => setConFracciones(false)}
          />
        </Campo>
        <Campo etiqueta={TEXTOS_PALABRAS.significado}>
          <AreaTexto
            crece
            value={significado}
            maxLength={MAX_SIGNIFICADO}
            autoCapitalize="sentences"
            placeholder={TEXTOS_PALABRAS.significadoEjemplo}
            onChange={(e) => setSignificado(e.target.value.replace(/\n+/g, " "))}
            onFocus={() => setConFracciones(false)}
          />
        </Campo>

        <div className="space-y-2">
          <button
            type="button"
            role="checkbox"
            aria-checked={conMedida}
            onClick={() => setConMedida((v) => !v)}
            onFocus={() => setConFracciones(false)}
            className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-superficie-2 px-3 py-2 text-left text-lg font-bold cel:min-h-11 cel:gap-2.5 cel:text-base"
          >
            <Casilla marcada={conMedida} />
            {TEXTOS_PALABRAS.esMedida}
          </button>
          {conMedida && (
            <div className="space-y-2 rounded-2xl border-2 border-dashed border-borde p-3 cel:p-2.5">
              <span className="block text-base font-bold text-tinta-suave cel:text-sm" id={`${idBase}-cuanto`}>
                {TEXTOS_PALABRAS.cuanto}
              </span>
              <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2 md:grid-cols-[8rem_16rem]" role="group" aria-labelledby={`${idBase}-cuanto`}>
                <Entrada
                  id={idCant}
                  aria-label="Cantidad"
                  aria-invalid={!!errorCant}
                  aria-describedby={errorCant ? `${idCant}-error` : undefined}
                  className={cx(errorCant && "border-red-600 focus:border-red-600 noche:border-red-400")}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  enterKeyHint="done"
                  placeholder="Cant."
                  value={textoCant}
                  onChange={(e) => setTextoCant(e.target.value)}
                  onFocus={() => {
                    setConFracciones(true);
                    verFracciones(idCant);
                  }}
                  onBlur={soltarCantidad}
                />
                <Selector aria-label="Unidad" value={unidad} onChange={(e) => setUnidad(e.target.value as Unidad)} onFocus={() => setConFracciones(false)}>
                  {UNIDADES_MEDIDA.map((u) => (
                    <option key={u} value={u}>
                      {NOMBRE_UNIDAD.get(u) ?? u}
                    </option>
                  ))}
                </Selector>
              </div>
              {conFracciones && (
                <div data-fracciones={idCant} className="flex flex-wrap gap-1.5" role="group" aria-label="Fracciones">
                  {FRACCIONES_BOTONES.map(([g, n]) => (
                    <button
                      key={g}
                      type="button"
                      aria-label={n}
                      title={n}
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
                <p id={`${idCant}-error`} className="text-base font-bold text-red-700 noche:text-red-300">
                  ⚠ {errorCant}
                </p>
              )}
              <p className="text-base text-tinta-suave cel:text-sm">{TEXTOS_PALABRAS.medidaAyuda(palabraLimpia)}</p>
            </div>
          )}
        </div>

        <button
          type="button"
          role="checkbox"
          aria-checked={subrayar}
          onClick={() => setSubrayar((v) => !v)}
          onFocus={() => setConFracciones(false)}
          className="flex min-h-12 w-full items-center gap-3 rounded-2xl bg-superficie-2 px-3 py-2 text-left text-lg font-bold cel:min-h-11 cel:gap-2.5 cel:text-base"
        >
          <Casilla marcada={subrayar} />
          <span className="underline decoration-acento decoration-dotted decoration-2 underline-offset-4">{TEXTOS_PALABRAS.subrayar}</span>
        </button>
      </div>
    </Modal>
  );
}

// ---------- Al leer una receta: subrayadas y qué son ----------

/**
 * El texto con las palabras de la familia subrayadas (punteado): tocar una muestra qué es. Sin palabras en el texto,
 * el mismo texto de siempre (nada cambia en la pantalla). Las subrayadas son botones dentro del texto: su alto es el
 * de la línea (la excepción «en línea» de WCAG 2.5.8), marcados con `data-en-linea`.
 */
export function ConPalabras({ texto, palabras }: { texto: string; palabras: readonly PalabraFamilia[] }) {
  if (!palabras.length || !texto) return <>{texto}</>;
  const trozos = trozosConPalabras(texto, palabras);
  if (!trozos.some((t) => t.palabra)) return <>{texto}</>;
  return (
    <>
      {trozos.map((t, n) => (t.palabra ? <PalabraSubrayada key={n} texto={t.texto} palabra={t.palabra} /> : <Fragment key={n}>{t.texto}</Fragment>))}
    </>
  );
}

function PalabraSubrayada({ texto, palabra }: { texto: string; palabra: PalabraFamilia }) {
  const [abierta, setAbierta] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={boton}
        type="button"
        data-en-linea=""
        aria-haspopup="dialog"
        aria-expanded={abierta}
        onClick={(e) => {
          e.stopPropagation();
          setAbierta((v) => !v);
        }}
        className="inline cursor-help rounded-sm bg-transparent p-0 text-left [font:inherit] [text-decoration-line:inherit] underline decoration-acento decoration-dotted decoration-2 underline-offset-[0.2em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-acento"
      >
        {texto}
        <span className="sr-only"> ({TEXTOS_PALABRAS.queEs})</span>
      </button>
      {abierta && (
        <ExplicaPalabra
          palabra={palabra}
          ancla={boton}
          alCerrar={(devolverFoco) => {
            setAbierta(false);
            if (devolverFoco) boton.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}

/**
 * Qué es una palabra: un recuadro chico junto a la palabra (abajo, o arriba si no cabe), dentro de la pantalla aun a
 * 320 px; al desplazar, la sigue. Se cierra con ✕, con Escape (sin cerrar la ventana de la receta), tocando afuera,
 * si la palabra sale de la pantalla o al salir con Tab; el foco vuelve a la palabra.
 */
function ExplicaPalabra({
  palabra,
  ancla,
  alCerrar,
}: {
  palabra: PalabraFamilia;
  ancla: React.RefObject<HTMLButtonElement | null>;
  alCerrar: (devolverFoco: boolean) => void;
}) {
  const caja = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const idTitulo = useId();
  const cerrar = useRef(alCerrar);
  cerrar.current = alCerrar;

  /** Junto a la palabra (abajo, o arriba si no cabe). false si la palabra ya no se ve (se desplazó fuera). */
  const colocar = useRef<() => boolean>(() => true);
  colocar.current = () => {
    const a = ancla.current?.getBoundingClientRect();
    const c = caja.current;
    if (!a || !c) return false;
    const vv = window.visualViewport;
    const alto = vv?.height ?? window.innerHeight;
    const ancho = document.documentElement.clientWidth || window.innerWidth;
    if (a.bottom < 0 || a.top > alto || (!a.width && !a.height)) return false;
    const w = c.offsetWidth;
    const h = c.offsetHeight;
    const margen = 12;
    let top = a.bottom + 8;
    if (top + h > alto - margen) top = a.top - 8 - h;
    if (top < margen) top = Math.max(margen, alto - margen - h);
    const left = Math.min(Math.max(margen, a.left + a.width / 2 - w / 2), Math.max(margen, ancho - margen - w));
    setPos((p) => (p && p.top === top && p.left === left ? p : { top, left }));
    return true;
  };
  useLayoutEffect(() => {
    colocar.current();
  }, []);
  // El foco entra cuando ya se ve (un elemento invisible no recibe el foco): el lector lee la palabra y qué es.
  const visto = pos != null;
  useEffect(() => {
    if (visto) caja.current?.focus({ preventScroll: true });
  }, [visto]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Antes que la ventana de la receta (que también escucha Escape en window): sólo se cierra esto.
      e.stopPropagation();
      e.preventDefault();
      cerrar.current(true);
    };
    const toque = (e: PointerEvent) => {
      const t = e.target as Node;
      if (caja.current?.contains(t) || ancla.current?.contains(t)) return;
      cerrar.current(false);
    };
    // Al desplazar (o girar el teléfono), el recuadro sigue a la palabra; si la palabra sale de la pantalla, se cierra.
    const mover = (e: Event) => {
      if (caja.current?.contains(e.target as Node)) return;
      if (!colocar.current()) cerrar.current(false);
    };
    window.addEventListener("keydown", tecla, true);
    document.addEventListener("pointerdown", toque, true);
    window.addEventListener("scroll", mover, true);
    window.addEventListener("resize", mover);
    return () => {
      window.removeEventListener("keydown", tecla, true);
      document.removeEventListener("pointerdown", toque, true);
      window.removeEventListener("scroll", mover, true);
      window.removeEventListener("resize", mover);
    };
  }, [ancla]);

  const medida = textoMedida(palabra);
  return (
    <span
      ref={caja}
      role="dialog"
      aria-modal="false"
      aria-labelledby={idTitulo}
      tabIndex={-1}
      data-explica=""
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => {
        const a = e.relatedTarget as Node | null;
        if (a && !caja.current?.contains(a) && a !== ancla.current) cerrar.current(false);
      }}
      style={pos ? { top: pos.top, left: pos.left } : { top: 0, left: 0, visibility: "hidden" }}
      className="fixed z-[60] block w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border-2 border-acento bg-superficie p-3 text-left text-lg font-normal leading-snug text-tinta no-underline shadow-2xl outline-none [text-decoration-line:none] cel:p-2.5 cel:text-base"
    >
      <span className="flex items-start gap-2">
        <span id={idTitulo} className="min-w-0 flex-1 break-words pt-2 text-xl font-extrabold cel:pt-2.5 cel:text-[1.0625rem]">
          {palabra.palabra}
        </span>
        <BotonIcono etiqueta={TEXTOS_PALABRAS.cerrar} onClick={() => cerrar.current(true)} className="-mr-1 -mt-1 bg-transparent text-xl text-tinta-suave">
          ✕
        </BotonIcono>
      </span>
      {palabra.significado ? <span className="block">{palabra.significado}</span> : !medida && <span className="block text-tinta-suave">{TEXTOS_PALABRAS.sinSignificado}</span>}
      {medida && <span className="mt-1 block font-bold">🥄 {TEXTOS_PALABRAS.enEstaCasa(medida)}</span>}
    </span>
  );
}

// ---------- «Palabras para explicar» al revisar un dictado ----------

/**
 * Lo que sugirió Gemini (en gris: «sugerencia, confirmar»), sin las que la familia ya tiene. «＋ Agregar a Palabras»
 * abre el editor con lo sugerido para revisarlo; nada se guarda solo.
 */
export function SugerenciasPalabras({ sugeridas, alAgregar }: { sugeridas: readonly PalabraSugerida[] | undefined; alAgregar: (s: PalabraSugerida) => void }) {
  const { estado } = useDatos();
  const pendientes = sugerenciasPendientes(sugeridas, glosarioDe(estado));
  if (!pendientes.length) return null;
  return (
    <section aria-labelledby="sugeridas-titulo" className="space-y-1 rounded-2xl bg-superficie p-3 cel:p-2.5">
      <h3 id="sugeridas-titulo" className="font-extrabold">
        {TEXTOS_PALABRAS.sugeridasTitulo}
      </h3>
      <p className="text-base text-tinta-suave cel:text-sm">{TEXTOS_PALABRAS.sugeridasAyuda}</p>
      <ul className="divide-y divide-borde">
        {pendientes.map((s) => {
          const medida = textoMedida(s);
          return (
            <li key={s.palabra} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 cel:gap-x-2">
              <span className="min-w-0 flex-[1_1_12rem]">
                <span className="block break-words font-extrabold">
                  {s.palabra}
                  <span className={chipSuave}>{TEXTOS_PALABRAS.sugerencia}</span>
                </span>
                {(s.significado || medida) && (
                  <span className="block text-base italic text-tinta-suave cel:text-sm">
                    {[s.significado, medida && `🥄 ${medida}`].filter(Boolean).join(" · ")}
                  </span>
                )}
              </span>
              <Boton className="shrink-0" aria-label={TEXTOS_PALABRAS.agregarSugeridaDe(s.palabra)} onClick={() => alAgregar(s)}>
                {TEXTOS_PALABRAS.agregarSugerida}
              </Boton>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
