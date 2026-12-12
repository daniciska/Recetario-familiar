"use client";

// «📋 Varias recetas»: pegar muchas recetas de una vez (sólo los nombres, o con sus ingredientes), revisarlas y
// guardarlas juntas. Lo pegado lo lee el equipo sin red (lib/varias.ts); la app (Gemini, por /api/varias) sólo
// completa lo que falta: los ingredientes de las que vienen con el nombre solo, las líneas que no se entendieron
// y, si se pide, las cantidades. Todo lo propuesto se ve «sugerido» y se puede quitar o aceptar; lo que escribió
// la familia no se cambia. Se guarda con un solo toque y se puede deshacer (components/VistaRecetas.tsx).
//
// Mientras se revisa, lo pegado y lo revisado quedan en este equipo (lib/varias-cliente.ts): si la ventana se
// cierra sin querer, al volver a abrirla sigue donde iba.

import { useEffect, useMemo, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import type { CategoriaIngrediente, Unidad } from "@/lib/datos/tipos";
import { AccesoRevocado, leerSesion } from "@/lib/datos/nube";
import { CATEGORIAS_INGREDIENTE, UNIDADES, adivinarCategoriaIngrediente, textoCantidad } from "@/lib/compras";
import { leerCantidad, textoParaEditar } from "@/lib/cantidades";
import { conAprox } from "@/lib/dictados/textos";
import { nuevoId } from "@/lib/ejemplo";
import {
  MAX_NOMBRE,
  MAX_PORCIONES,
  MOTIVO_NO_CONOCIDO,
  MOTIVO_NO_PLATO,
  MOTIVO_SIN_NOMBRE,
  MOTIVO_SIN_RESPUESTA,
  aceptarFila,
  ajustarPorciones,
  aplicarGuardado,
  aplicarSugerencias,
  leerVarias,
  marcarFallo,
  necesitaGemini,
  nombreParaPedir,
  pedidoDe,
  porAceptar,
  porcionesDe,
  quitarCantidadSugerida,
  porcionesFamilia,
  recetasAGuardar,
  resumenTarjeta,
  sinCantidad,
  sinDudas,
  tandas,
  tarjetasDe,
  type FilaVarias,
  type Guardado,
  type SiExiste,
  type Tarjeta,
} from "@/lib/varias";
import {
  DETIENEN,
  REINTENTAR_AL_TIRO,
  TEXTOS_VARIAS as T,
  completarTanda,
  guardarBorradorVarias,
  leerBorradorVarias,
  type BorradorVarias,
} from "@/lib/varias-cliente";
import { FRACCIONES_BOTONES, verFracciones } from "./fracciones";
import { AreaTexto, Boton, BotonIcono, Casilla, Contador, Entrada, Modal, Selector, cx } from "./ui";

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Como en una receta y en el menú (lib/varias.ts, MAX_PORCIONES).
const MAX_PORCIONES_PANTALLA = MAX_PORCIONES;
const emojiCategoria = (c: CategoriaIngrediente) => CATEGORIAS_INGREDIENTE.find((x) => x.nombre === c)?.emoji ?? "🛒";
/** Se guarda (incluida y, si ya existía, no se salta). */
const seGuarda = (t: Tarjeta) => t.incluir && !(t.existente && t.siExiste === "saltar");

export default function VariasRecetas({
  alCerrar,
  alGuardado,
}: {
  alCerrar: () => void;
  /** Con lo revisado (para que «Deshacer» lo deje de vuelta en este equipo). */
  alGuardado: (g: Guardado, revisado: BorradorVarias) => void;
}) {
  const { estado, actualizar, nube, motivoFallo } = useDatos();
  const [inicio] = useState(() => leerBorradorVarias());
  const [texto, setTexto] = useState(inicio?.texto ?? "");
  const [porciones, setPorciones] = useState(() => inicio?.porciones ?? porcionesFamilia(estado.miembros.length));
  const [tarjetas, setTarjetas] = useState<Tarjeta[] | null>(inicio?.tarjetas ?? null);
  const [restaurado, setRestaurado] = useState(!!inicio);
  const [extra, setExtra] = useState<{ sobran: number; sinUsar: string[] }>({ sobran: 0, sinUsar: [] });
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [progreso, setProgreso] = useState<{ listas: number; total: number } | null>(null);
  const [editando, setEditando] = useState<Set<string>>(new Set());
  const [errores, setErrores] = useState<Set<string>>(new Set());
  const [guardando, setGuardando] = useState(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [conNube] = useState(() => leerSesion() !== null);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  // Lo pegado y lo revisado quedan en este equipo hasta guardar.
  useEffect(() => {
    guardarBorradorVarias({ texto, porciones, tarjetas });
  }, [texto, porciones, tarjetas]);

  const cambiar = (clave: string, fn: (t: Tarjeta) => Tarjeta) => setTarjetas((ts) => ts && ts.map((t) => (t.clave === clave ? fn(t) : t)));
  // Las porciones de arriba de ahora (lo que vuelve de la app se ajusta a éstas, aunque se cambien mientras tanto).
  const porcionesAhora = useRef(porciones);
  porcionesAhora.current = porciones;
  /** Porciones de arriba: las cantidades que propuso la app en las tarjetas que usan éstas se vuelven a calcular. */
  const cambiarPorciones = (v: number) => {
    setPorciones(v);
    setTarjetas((ts) => ts && ts.map((t) => (t.porciones == null ? ajustarPorciones(t, v) : t)));
  };

  /** Pide a la app (en tandas) lo que les falta a estas tarjetas: ingredientes y líneas, o sólo cantidades. */
  const completar = async (todas: Tarjeta[], soloCantidades: boolean) => {
    // Sin nombre (vacío o sólo un emoji) no se pide: la tarjeta dice «Ponle nombre».
    const objetivo = todas.filter((t) => nombreParaPedir(t.nombre));
    if (!objetivo.length || progreso) return;
    const pedidos = objetivo.map((t) => pedidoDe(t, porciones, soloCantidades));
    const pedidoPor = new Map(pedidos.map((p) => [p.clave, p]));
    const claves = new Set(objetivo.map((t) => t.clave));
    setTarjetas((ts) => ts && ts.map((t) => (claves.has(t.clave) ? { ...t, estado: "completando", aviso: undefined } : t)));
    setProgreso({ listas: 0, total: pedidos.length });
    // Si algo no se arregla reintentando (falta la clave, sin cuota, sin nube), se avisa y no se sigue.
    const fallar = (cuales: Set<string>, aviso: string) =>
      setTarjetas(
        (ts) =>
          ts &&
          ts.map((t) =>
            !cuales.has(t.clave) ? t : soloCantidades ? { ...t, estado: "lista", aviso } : marcarFallo({ ...t, estado: "pendiente" }, aviso),
          ),
      );
    let listas = 0;
    const grupos = tandas(pedidos);
    try {
      for (const [n, tanda] of grupos.entries()) {
        if (!vivo.current) return;
        let r = await completarTanda(tanda);
        if (r.tipo === "error" && REINTENTAR_AL_TIRO.includes(r.codigo)) {
          await dormir(2_500);
          if (!vivo.current) return;
          r = await completarTanda(tanda);
        }
        if (!vivo.current) return;
        const deTanda = new Set(tanda.map((p) => p.clave));
        if (r.tipo === "ok") {
          const porClave = new Map(r.recetas.map((x) => [x.clave, x]));
          setTarjetas(
            (ts) =>
              ts &&
              ts.map((t) => {
                if (!deTanda.has(t.clave)) return t;
                const resp = porClave.get(t.clave) ?? { clave: t.clave, ok: false as const, motivo: MOTIVO_SIN_RESPUESTA };
                if (soloCantidades && !resp.ok) return { ...t, estado: "lista", aviso: resp.motivo };
                const listo = aplicarSugerencias(t, resp, nuevoId, pedidoPor.get(t.clave)?.porciones);
                return ajustarPorciones(listo, porcionesDe(listo, porcionesAhora.current));
              }),
          );
        } else {
          fallar(deTanda, r.mensaje);
          if (DETIENEN.includes(r.codigo)) {
            fallar(new Set(grupos.slice(n + 1).flatMap((g) => g.map((p) => p.clave))), r.mensaje);
            break;
          }
        }
        listas += tanda.length;
        setProgreso({ listas, total: pedidos.length });
      }
    } catch (e) {
      if (vivo.current) fallar(claves, e instanceof AccesoRevocado ? e.message : T.errores.interno);
    } finally {
      if (vivo.current) setProgreso(null);
    }
  };

  const leer = () => {
    setMensaje(null);
    if (!texto.trim()) return setMensaje(T.vacio);
    const l = leerVarias(texto);
    if (l.largo) return setMensaje(T.largo);
    if (!l.recetas.length) return setMensaje(T.nada);
    const ts = tarjetasDe(l, estado.recetas, nuevoId);
    setExtra({ sobran: l.sobran, sinUsar: l.sinUsar });
    setTarjetas(ts);
    setEditando(new Set());
    setErrores(new Set());
    setRestaurado(false);
    // Con la familia en la nube, lo que falta se completa al tiro (es lo que se vino a hacer).
    if (conNube) void completar(ts.filter(necesitaGemini), false);
  };

  const pegar = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) setTexto((x) => (x.trim() ? `${x.trimEnd()}\n\n${t}` : t));
    } catch {
      /* sin permiso: se pega a mano */
    }
  };

  const empezarDeNuevo = () => {
    setTexto("");
    setTarjetas(null);
    setRestaurado(false);
    setMensaje(null);
    setExtra({ sobran: 0, sinUsar: [] });
  };

  // Lo que se guardaría (para el botón) y lo que todavía no se puede.
  const vista = useMemo(() => (tarjetas ? recetasAGuardar(tarjetas, porciones, estado.recetas, () => "x") : null), [tarjetas, porciones, estado.recetas]);
  const cuantas = vista ? vista.nuevas.length + vista.completadas.length : 0;
  const pendientes = tarjetas?.filter(necesitaGemini) ?? [];
  const sinCant = (tarjetas ?? []).filter((t) => seGuarda(t) && t.falta === "nada" && t.estado !== "completando").flatMap(sinCantidad);
  const conSinCantidad = (tarjetas ?? []).filter((t) => seGuarda(t) && t.falta === "nada" && t.estado !== "completando" && sinCantidad(t).length);
  const sinIngredientes = (tarjetas ?? []).filter((t) => seGuarda(t) && !t.ingredientes.length).length;

  const guardar = async () => {
    if (!tarjetas || guardando || progreso || errores.size || !cuantas) return;
    setGuardando(true);
    setErrorGuardar(null);
    const hecho: { g?: Guardado } = {};
    const ok = await actualizar("recetas", (lista) => {
      // Sobre la lista de ahora (si otro equipo cambió algo entre medio, se vuelve a calcular).
      hecho.g = recetasAGuardar(tarjetas, porciones, lista, nuevoId);
      return aplicarGuardado(lista, hecho.g);
    });
    if (!vivo.current) return;
    setGuardando(false);
    if (!ok || !hecho.g) return setErrorGuardar(motivoFallo("recetas") === "grande" ? T.noSeGuardoGrande : nube ? T.noSeGuardo : T.noSeGuardoLocal);
    guardarBorradorVarias(null);
    alGuardado(hecho.g, { texto, porciones, tarjetas });
  };

  // ---------- Paso 1: pegar ----------
  if (!tarjetas)
    return (
      <Modal
        titulo={T.titulo}
        tituloCorto={T.tituloCorto}
        alCerrar={alCerrar}
        ancho="max-w-3xl"
        pie={
          <>
            <Boton onClick={() => void pegar()} className="mr-auto">
              {T.pegar}
            </Boton>
            <Boton variante="primario" onClick={leer} disabled={!texto.trim()}>
              {T.leer}
            </Boton>
          </>
        }
      >
        <div className="space-y-3 text-lg cel:text-base">
          {restaurado && texto.trim() && (
            <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-acento-suave px-4 py-2 font-bold cel:px-3">
              <span className="flex-1">{T.seguias}</span>
              <Boton variante="fantasma" onClick={empezarDeNuevo}>
                {T.empezarDeNuevo}
              </Boton>
            </p>
          )}
          <p>{T.ayuda}</p>
          <AreaTexto
            rows={9}
            aria-label={T.etiquetaTexto}
            placeholder={T.ejemplo}
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value);
              setMensaje(null);
            }}
            className="min-h-48 cel:min-h-40"
          />
          <p className={cx("text-base cel:text-sm", texto.length > 20_000 ? "font-bold text-red-700 noche:text-red-300" : "text-tinta-suave")}>{T.letras(texto.length)}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-superficie-2 p-3 cel:p-2.5">
            <span className="text-lg font-bold cel:text-base">{T.porciones}</span>
            <Contador valor={porciones} alCambiar={cambiarPorciones} max={MAX_PORCIONES_PANTALLA} etiqueta="porciones" />
            <span className="basis-full text-base text-tinta-suave cel:text-sm">{T.porcionesAyuda(estado.miembros.length)}</span>
          </div>
          {mensaje && (
            <p role="alert" className="rounded-2xl bg-red-600/15 px-4 py-2 font-bold text-red-700 noche:text-red-300">
              {mensaje}
            </p>
          )}
          {!conNube && <p className="text-base text-tinta-suave cel:text-sm">{T.sinNube}</p>}
        </div>
      </Modal>
    );

  // ---------- Paso 2: revisar ----------
  return (
    <Modal
      titulo={T.titulo}
      tituloCorto={T.tituloCorto}
      alCerrar={alCerrar}
      ancho="max-w-4xl"
      pie={
        <>
          <Boton variante="fantasma" onClick={() => setTarjetas(null)} disabled={!!progreso || guardando} className="mr-auto" aria-label={T.volver}>
            {/* Teléfono angosto: «← Volver» (que quepa en una fila con «Guardar N recetas»). */}
            {/* Un solo hijo: el botón separa sus hijos con gap y dejaba un espacio doble. */}
            <span>
              ← Volver<span className="cel:max-[22rem]:hidden"> al texto</span>
            </span>
          </Boton>
          <Boton variante="primario" onClick={() => void guardar()} disabled={!cuantas || !!progreso || guardando || errores.size > 0}>
            {progreso ? T.esperar : cuantas ? T.guardar(cuantas) : T.nadaQueGuardar}
          </Boton>
        </>
      }
    >
      <div className="space-y-3 text-lg cel:space-y-2.5 cel:text-base">
        {restaurado && (
          <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-acento-suave px-4 py-2 font-bold cel:px-3">
            <span className="flex-1">{T.seguias}</span>
            <Boton variante="fantasma" onClick={empezarDeNuevo}>
              {T.empezarDeNuevo}
            </Boton>
          </p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-superficie-2 p-3 cel:p-2.5">
          <span className="text-lg font-bold cel:text-base">{T.porciones}</span>
          <Contador valor={porciones} alCambiar={cambiarPorciones} max={MAX_PORCIONES_PANTALLA} etiqueta="porciones" />
          <span className="ml-auto font-bold text-tinta-suave cel:ml-0 cel:basis-full cel:text-sm">{T.resumen(tarjetas.length, sinIngredientes)}</span>
        </div>

        {progreso && (
          <div role="status" className="space-y-2 rounded-2xl bg-acento-suave px-4 py-3 font-bold cel:px-3 cel:py-2">
            <p>{T.completando(progreso.listas, progreso.total)}</p>
            <div className="h-2 overflow-hidden rounded-full bg-superficie" aria-hidden>
              <div className="h-full rounded-full bg-acento transition-all" style={{ width: `${Math.max(6, (100 * progreso.listas) / progreso.total)}%` }} />
            </div>
          </div>
        )}
        {!conNube && (pendientes.length > 0 || sinIngredientes > 0) && <p className="rounded-2xl bg-acento-suave px-4 py-2 cel:px-3">{T.sinNube}</p>}
        {conNube && !progreso && pendientes.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Boton variante="primario" onClick={() => void completar(pendientes, false)}>
              {T.completar(pendientes.length)}
            </Boton>
            <span className="text-base text-tinta-suave cel:text-sm">{T.completarAyuda}</span>
          </div>
        )}
        {conNube && !progreso && sinCant.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <Boton onClick={() => void completar(conSinCantidad, true)}>{T.proponerCantidades(sinCant.length)}</Boton>
            <span className="text-base text-tinta-suave cel:text-sm">{T.proponerCantidadesAyuda}</span>
          </div>
        )}
        {extra.sobran > 0 && <p className="rounded-2xl bg-acento-suave px-4 py-2 font-bold cel:px-3">{T.sobran(extra.sobran)}</p>}
        {extra.sinUsar.length > 0 && (
          <div className="rounded-2xl bg-superficie-2 px-4 py-2 text-base cel:px-3 cel:text-sm">
            <p className="font-bold">{T.sinUsar}</p>
            <ul className="list-disc pl-5 text-tinta-suave">
              {extra.sinUsar.map((l, n) => (
                <li key={n} className="break-words">
                  {l}
                </li>
              ))}
            </ul>
          </div>
        )}
        {errorGuardar && (
          <p role="alert" className="rounded-2xl bg-red-600/15 px-4 py-2 font-bold text-red-700 noche:text-red-300">
            {errorGuardar}
          </p>
        )}

        {!progreso && tarjetas.some((t) => seGuarda(t) && t.ingredientes.some(porAceptar)) && (
          <p className="rounded-2xl bg-superficie-2 px-4 py-2 text-base cel:px-3 cel:text-sm">
            <span className="mr-1.5 rounded-full bg-superficie px-2 py-0.5 text-sm font-bold uppercase tracking-wide text-tinta-suave">{T.sugerido}</span>
            {T.leyendaSugerido}
          </p>
        )}
        {tarjetas.map((t) => (
          <TarjetaVarias
            key={t.clave}
            t={t}
            arriba={porciones}
            editando={editando.has(t.clave)}
            conNube={conNube}
            ocupado={!!progreso}
            alCambiar={(fn) => cambiar(t.clave, fn)}
            alEditar={() =>
              setEditando((s) => {
                const x = new Set(s);
                if (x.has(t.clave)) x.delete(t.clave);
                else x.add(t.clave);
                return x;
              })
            }
            alReintentar={() => void completar([t], false)}
            alError={(id, hay) =>
              setErrores((s) => {
                if (s.has(id) === hay) return s;
                const x = new Set(s);
                if (hay) x.add(id);
                else x.delete(id);
                return x;
              })
            }
          />
        ))}
        {conNube && <p className="text-base text-tinta-suave cel:text-sm">{T.privacidad}</p>}
      </div>
    </Modal>
  );
}

// ---------- Una tarjeta ----------

function TarjetaVarias({
  t,
  arriba,
  editando,
  conNube,
  ocupado,
  alCambiar,
  alEditar,
  alReintentar,
  alError,
}: {
  t: Tarjeta;
  arriba: number;
  editando: boolean;
  conNube: boolean;
  ocupado: boolean;
  alCambiar: (fn: (t: Tarjeta) => Tarjeta) => void;
  alEditar: () => void;
  alReintentar: () => void;
  alError: (id: string, hay: boolean) => void;
}) {
  const guarda = seGuarda(t);
  // Sin nombre (vacío o sólo un emoji) no se guarda: la casilla se ve sin marcar (cuadra con «Guardar N») y el
  // aviso viejo de la nube no se muestra (su «Reintentar» no la puede completar sin nombre).
  const conNombre = !!nombreParaPedir(t.nombre);
  const setFila = (id: string, cambios: Partial<FilaVarias>) =>
    alCambiar((x) => ({ ...x, ingredientes: x.ingredientes.map((f) => (f.id === id ? { ...f, ...cambios } : f)) }));
  const quitarFila = (id: string) => {
    alError(id, false);
    alCambiar((x) => ({ ...x, ingredientes: x.ingredientes.filter((f) => f.id !== id) }));
  };
  const cambiarFila = (id: string, fn: (f: FilaVarias) => FilaVarias) =>
    alCambiar((x) => ({ ...x, ingredientes: x.ingredientes.map((f) => (f.id === id ? fn(f) : f)) }));
  const haySugeridos = t.ingredientes.some(porAceptar);
  // Sin nada que revisar, la tarjeta empieza plegada (un resumen de una línea que se abre al tocarlo). Si después
  // aparece algo que revisar (una falla, lo que propone la app), se abre sola; si se arregla mientras está
  // abierta, no se pliega de golpe bajo el dedo.
  const [abierta, setAbierta] = useState(() => !sinDudas(t));
  if (!abierta && !sinDudas(t)) setAbierta(true); // apareció algo que revisar: queda abierta desde ahora
  const plegable = sinDudas(t) && !editando;
  const plegada = plegable && !abierta;
  const opciones: [SiExiste, string][] = [
    ["saltar", T.saltar],
    ["nueva", T.nueva],
    ["completar", T.completarExistente],
  ];

  return (
    <article
      aria-label={t.nombre.trim() || T.sinNombre}
      className={cx("space-y-2 rounded-3xl border-2 border-transparent bg-superficie-2 p-3 cel:rounded-2xl cel:p-2.5", !guarda && "opacity-70")}
    >
      <div className="flex items-center gap-2">
        {!t.existente && (
          <button
            type="button"
            role="checkbox"
            aria-checked={t.incluir && conNombre}
            aria-label={`${T.incluir}: ${t.nombre}`}
            // Marcar una que la app creyó que no era un plato: queda para escribir sus ingredientes a mano. Sin
            // nombre, la casilla abre el nombre para escribirlo.
            onClick={() =>
              conNombre ? alCambiar((x) => ({ ...x, incluir: !x.incluir, ...(!x.incluir && x.aviso === MOTIVO_NO_PLATO ? { aviso: MOTIVO_NO_CONOCIDO } : {}) })) : !editando && alEditar()
            }
            className="-m-1 inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl cel:min-h-11 cel:min-w-11"
          >
            <Casilla marcada={t.incluir && conNombre} />
          </button>
        )}
        <span className="text-3xl cel:text-2xl" aria-hidden>
          {t.emoji}
        </span>
        {editando ? (
          <Entrada
            aria-label={T.nombreReceta}
            className="min-w-0 flex-1"
            value={t.nombre}
            maxLength={80}
            onChange={(e) => alCambiar((x) => ({ ...x, nombre: e.target.value }))}
          />
        ) : (
          // Teléfono: las porciones van debajo del nombre (al lado no le dejan espacio).
          <div className="min-w-0 flex-1">
            <h3 className={cx("break-words text-xl font-extrabold leading-tight cel:text-lg", !guarda && "line-through decoration-2", !t.nombre.trim() && "italic text-tinta-suave")}>
              {t.nombre.trim() || T.sinNombre}
            </h3>
            <span className="num hidden text-sm font-bold text-tinta-suave cel:block">👥 {T.porcionesDe(porcionesDe(t, arriba))}</span>
          </div>
        )}
        {!editando && <span className="num shrink-0 text-base font-bold text-tinta-suave cel:hidden">👥 {porcionesDe(t, arriba)}</span>}
        {guarda && (
          // Teléfono angosto (≤ 352 px): sólo el lápiz.
          <Boton variante="fantasma" className="shrink-0 cel:max-[22rem]:px-2.5" onClick={alEditar} disabled={t.estado === "completando"} aria-label={editando ? T.listo : T.editar}>
            {editando ? (
              T.listo
            ) : (
              <>
                ✏️<span className="cel:max-[22rem]:hidden"> {T.editarPalabra}</span>
              </>
            )}
          </Boton>
        )}
      </div>

      {t.existente && (
        <div className="space-y-2 rounded-2xl bg-acento-suave p-2.5 cel:p-2">
          <p className="font-bold">{T.existe(t.existente.nombre)}</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={T.existe(t.existente.nombre)}>
            {opciones.map(([v, texto]) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={t.siExiste === v}
                onClick={() => alCambiar((x) => ({ ...x, siExiste: v, incluir: v !== "saltar" }))}
                className={cx(
                  "min-h-11 rounded-xl px-3 text-base font-bold transition active:scale-[0.97]",
                  t.siExiste === v ? "bg-acento text-acento-tinta shadow-sm" : "bg-superficie text-tinta",
                )}
              >
                {texto}
              </button>
            ))}
          </div>
        </div>
      )}

      {!guarda && t.aviso === MOTIVO_NO_PLATO && <p className="rounded-xl bg-superficie px-3 py-2 text-base font-bold cel:text-sm">{t.aviso}</p>}
      {guarda && (
        <>
          {editando && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">{T.porciones}</span>
              <Contador valor={porcionesDe(t, arriba)} alCambiar={(v) => alCambiar((x) => ajustarPorciones({ ...x, porciones: v }, v))} max={MAX_PORCIONES_PANTALLA} etiqueta="porciones" />
            </div>
          )}
          {!editando && !nombreParaPedir(t.nombre) && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-red-600/10 px-3 py-2">
              <span className="min-w-0 flex-1 text-base font-bold text-red-700 noche:text-red-300 cel:text-sm">{MOTIVO_SIN_NOMBRE}</span>
              <Boton onClick={alEditar}>{T.editar}</Boton>
            </div>
          )}
          {plegable && (
            <button
              type="button"
              aria-expanded={!plegada}
              onClick={() => setAbierta(plegada)}
              className="flex min-h-11 w-full items-center gap-2 rounded-xl bg-superficie px-3 text-left text-base transition active:scale-[0.99] cel:text-sm"
            >
              <span className={cx("min-w-0 flex-1", plegada ? "truncate" : "font-bold text-tinta-suave")}>
                {/* Abierta: sólo cuántos («3 ingredientes (1 sin cantidad)»), la lista va abajo. */}
                {plegada ? resumenTarjeta(t) : resumenTarjeta(t).split(":")[0]}
              </span>
              <span className="shrink-0 font-bold text-tinta-suave">{plegada ? `${T.verIngredientes} ▾` : `${T.ocultarIngredientes} ▴`}</span>
            </button>
          )}
          {!plegada && t.veces > 1 && <p className="text-base text-tinta-suave cel:text-sm">{T.veces(t.veces)}</p>}
          {t.estado === "completando" && (
            <p role="status" className="animate-pulse font-bold text-tinta-suave">
              {T.buscando}
            </p>
          )}
          {conNombre && t.aviso && t.aviso !== MOTIVO_SIN_NOMBRE && t.estado !== "completando" && (
            <div className={cx("flex flex-wrap items-center gap-2 rounded-xl px-3 py-2", t.estado === "fallo" ? "bg-red-600/10" : "bg-superficie")}>
              <span className={cx("min-w-0 flex-1 text-base cel:text-sm", t.estado === "fallo" && "font-bold text-red-700 noche:text-red-300")}>{t.aviso}</span>
              {t.estado === "fallo" && conNube && t.aviso !== MOTIVO_NO_CONOCIDO && (
                <Boton onClick={alReintentar} disabled={ocupado}>
                  {T.reintentar}
                </Boton>
              )}
            </div>
          )}
          {t.dudosas.length > 0 && t.estado !== "completando" && (
            <div className="rounded-xl bg-superficie px-3 py-2">
              <p className="text-base font-bold cel:text-sm">{T.noEntendi}</p>
              <ul className="space-y-1">
                {t.dudosas.map((d, n) => (
                  <li key={`${n}:${d}`} className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 break-words text-base italic cel:text-sm">«{d}»</span>
                    <BotonIcono
                      etiqueta={T.quitarLinea}
                      onClick={() =>
                        alCambiar((x) => {
                          const dudosas = x.dudosas.filter((_, k) => k !== n);
                          return { ...x, dudosas, ...(dudosas.length || x.falta !== "lineas" ? {} : { falta: "nada" as const, estado: "lista" as const, aviso: undefined }) };
                        })
                      }
                    >
                      ✕
                    </BotonIcono>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {editando ? (
            <div className="space-y-2">
              {t.ingredientes.map((f) => (
                <FilaEditable
                  key={f.id}
                  f={f}
                  alCambiar={(c) => setFila(f.id, c)}
                  alAceptar={() => cambiarFila(f.id, aceptarFila)}
                  alQuitar={() => quitarFila(f.id)}
                  alError={(hay) => alError(f.id, hay)}
                />
              ))}
              <Boton
                onClick={() =>
                  alCambiar((x) => ({ ...x, ingredientes: [...x.ingredientes, { id: nuevoId("ing"), nombre: "", cantidad: null, unidad: "unidad", categoria: "Otros" }] }))
                }
              >
                {T.ingrediente}
              </Boton>
            </div>
          ) : (
            !plegada &&
            t.ingredientes.length > 0 && (
              <ul className="space-y-1">
                {t.ingredientes.map((f) => (
                  <FilaLeida
                    key={f.id}
                    f={f}
                    alAceptar={() => cambiarFila(f.id, aceptarFila)}
                    alQuitar={() => (f.sugerido ? quitarFila(f.id) : cambiarFila(f.id, quitarCantidadSugerida))}
                  />
                ))}
              </ul>
            )
          )}
          {!t.ingredientes.length && t.estado !== "completando" && !editando && t.falta !== "lineas" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="min-w-0 flex-1 text-base text-tinta-suave cel:text-sm">{T.sinIngredientes}</span>
              <Boton onClick={alEditar}>{T.ingrediente}</Boton>
            </div>
          )}
          {haySugeridos && !editando && t.estado !== "completando" && (
            <Boton onClick={() => alCambiar((x) => ({ ...x, ingredientes: x.ingredientes.map((f) => (porAceptar(f) ? aceptarFila(f) : f)) }))}>
              {T.aceptarTodo}
            </Boton>
          )}
          {!plegada && t.pasos.length > 0 && <p className="text-base text-tinta-suave cel:text-sm">{T.conPasos(t.pasos.length)}</p>}
        </>
      )}
    </article>
  );
}

/**
 * Un ingrediente para mirar: cantidad, categoría y nombre. Lo que propuso la app se ve con borde punteado y
 * «sugerido», para aceptarlo (✓) o quitarlo (✕): el ingrediente entero si lo propuso la app, o sólo la cantidad
 * si el ingrediente estaba escrito sin cantidad. Todo en una fila, también en el teléfono: ahí la palabra
 * «sugerido» la dice el borde punteado (y la leyenda de arriba; el lector de pantalla la oye igual) y, en uno
 * angosto (≤ 352 px), la categoría se esconde para dejarle lugar al nombre.
 */
function FilaLeida({ f, alAceptar, alQuitar }: { f: FilaVarias; alAceptar: () => void; alQuitar: () => void }) {
  const cant = f.unidad !== "al gusto" && f.cantidad == null ? "" : conAprox(textoCantidad(f.cantidad, f.unidad), (f.estimado || f.cantidadSugerida) && f.cantidad != null);
  const soloCantidad = !f.sugerido && !!f.cantidadSugerida;
  return (
    <li
      className={cx(
        "flex min-h-11 items-center gap-x-2 rounded-xl px-2",
        f.sugerido ? "border-2 border-dashed border-borde text-tinta-suave" : "bg-superficie",
        porAceptar(f) && "py-0.5",
      )}
    >
      <span className={cx("num w-24 shrink-0 font-extrabold cel:w-[4.75rem] cel:text-[0.9375rem]", soloCantidad && "rounded-lg border-2 border-dashed border-borde px-1 text-tinta-suave")}>
        {cant || <span className="font-normal text-tinta-suave">—</span>}
      </span>
      <span className={cx("shrink-0", porAceptar(f) && "cel:max-[22rem]:hidden")} title={f.categoria} aria-label={f.categoria}>
        {emojiCategoria(f.categoria)}
      </span>
      <span className="min-w-0 flex-1 break-words py-1">
        {f.nombre}
        {f.nota && <span className="text-tinta-suave"> — {f.nota}</span>}
      </span>
      {porAceptar(f) && (
        <span className="ml-auto flex shrink-0 items-center gap-1">
          <span className="rounded-full bg-superficie-2 px-2 py-0.5 text-sm font-bold uppercase tracking-wide text-tinta-suave cel:sr-only">{T.sugerido}</span>
          <BotonIcono etiqueta={`${soloCantidad ? T.aceptarCantidad : T.aceptar}: ${f.nombre}`} onClick={alAceptar} className="cel:size-11">
            ✓
          </BotonIcono>
          <BotonIcono etiqueta={`${soloCantidad ? T.quitarCantidad : T.quitar}: ${f.nombre}`} onClick={alQuitar} className="cel:size-11">
            ✕
          </BotonIcono>
        </span>
      )}
    </li>
  );
}

/** Un ingrediente para corregir: cantidad (con el lector de cantidades y los botones ¼ ⅓ ½ ⅔ ¾), unidad, nombre y categoría. */
function FilaEditable({
  f,
  alCambiar,
  alAceptar,
  alQuitar,
  alError,
}: {
  f: FilaVarias;
  alCambiar: (c: Partial<FilaVarias>) => void;
  alAceptar: () => void;
  alQuitar: () => void;
  alError: (hay: boolean) => void;
}) {
  const [textoCant, setTextoCant] = useState(() => textoParaEditar(f.cantidad, f.unidad));
  const [error, setError] = useState<string | null>(null);
  const [fracciones, setFracciones] = useState(false);
  const idCant = `vcant-${f.id}`;
  // Cambiar algo de lo sugerido es aceptarlo (la cantidad propuesta queda con «≈» si no se cambió).
  const acepta: Partial<FilaVarias> = porAceptar(f) ? { sugerido: undefined, cantidadSugerida: undefined, ...(f.cantidadSugerida && f.cantidad != null ? { estimado: true } : {}) } : {};

  const escribir = (t: string, unidad: Unidad = f.unidad) => {
    setTextoCant(t);
    const l = leerCantidad(t, { unidad });
    if (!l.ok) {
      setError(l.error);
      alError(true);
      return;
    }
    setError(null);
    alError(false);
    if (l.valor !== f.cantidad) alCambiar({ ...acepta, cantidad: l.valor, estimado: undefined, cantidadSugerida: undefined, escala: undefined });
  };
  const ponerFraccion = (g: string) => {
    const l = leerCantidad(textoCant, { unidad: f.unidad, cero: true });
    const entero = l.ok && l.valor != null ? Math.floor(l.valor + 1e-9) : 0;
    escribir(entero > 0 ? `${entero} ${g}` : g);
    document.getElementById(idCant)?.focus();
  };
  const soltar = () =>
    setTimeout(() => {
      const a = document.activeElement;
      if (a?.id === idCant || a?.closest?.(`[data-fracciones="${f.id}"]`)) return;
      setFracciones(false);
    }, 300);
  const alGusto = f.unidad === "al gusto";
  const ayuda = (fracciones && !alGusto) || (!!error && !alGusto);
  const sugerida = porAceptar(f);

  return (
    <div
      className={cx(
        "grid grid-cols-[5.5rem_minmax(0,1fr)_auto] gap-2 rounded-2xl p-2 md:grid-cols-[minmax(0,1fr)_6rem_9rem_13rem_auto]",
        sugerida ? "border-2 border-dashed border-borde bg-superficie/60" : "bg-superficie",
      )}
    >
      <Entrada
        aria-label="Ingrediente"
        placeholder="Ingrediente"
        className="col-span-2 col-start-1 row-start-1 md:col-span-1"
        maxLength={MAX_NOMBRE}
        value={f.nombre}
        onChange={(e) => {
          const nombre = e.target.value;
          const auto = f.categoria === "Otros" || f.categoria === adivinarCategoriaIngrediente(f.nombre);
          alCambiar({ nombre, ...(auto ? { categoria: adivinarCategoriaIngrediente(nombre) } : {}), ...acepta });
        }}
        onFocus={() => setFracciones(false)}
      />
      <Entrada
        id={idCant}
        aria-label="Cantidad"
        aria-invalid={!!error && !alGusto}
        className={cx("col-start-1 row-start-2 md:col-start-2 md:row-start-1", error && !alGusto && "border-red-600 focus:border-red-600 noche:border-red-400")}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="Cant."
        disabled={alGusto}
        value={alGusto ? "" : textoCant}
        onChange={(e) => escribir(e.target.value)}
        onFocus={() => {
          setFracciones(true);
          verFracciones(f.id);
        }}
        onBlur={soltar}
      />
      <Selector
        aria-label="Unidad"
        className="col-span-2 col-start-2 row-start-2 md:col-span-1 md:col-start-3 md:row-start-1"
        value={f.unidad}
        onChange={(e) => {
          const u = e.target.value as Unidad;
          alCambiar({ ...acepta, unidad: u, cantidad: u === "al gusto" ? null : f.cantidad, estimado: undefined, cantidadSugerida: undefined, escala: undefined });
          if (u === "al gusto") {
            setTextoCant("");
            setError(null);
            alError(false);
          } else escribir(textoCant, u);
        }}
        onFocus={() => setFracciones(false)}
      >
        {UNIDADES.map((u) => (
          <option key={u.valor} value={u.valor}>
            {u.nombre}
          </option>
        ))}
      </Selector>
      <Selector
        aria-label="Categoría"
        className={cx("col-span-3 col-start-1 md:col-span-1 md:col-start-4 md:row-start-1", ayuda || sugerida ? "row-start-4" : "row-start-3")}
        value={f.categoria}
        onChange={(e) => alCambiar({ categoria: e.target.value as CategoriaIngrediente, ...acepta })}
        onFocus={() => setFracciones(false)}
      >
        {CATEGORIAS_INGREDIENTE.map((c) => (
          <option key={c.nombre} value={c.nombre}>
            {c.emoji} {c.nombre}
          </option>
        ))}
      </Selector>
      <BotonIcono etiqueta={`${T.quitar}: ${f.nombre || "ingrediente"}`} className="col-start-3 row-start-1 md:col-start-5" onClick={alQuitar}>
        ✕
      </BotonIcono>
      {(ayuda || sugerida) && (
        // Teléfono: justo bajo la cantidad (antes de la categoría), para que el teclado no tape las fracciones.
        <div className="col-span-3 col-start-1 row-start-3 flex flex-wrap items-center gap-2 md:col-span-5 md:row-start-2">
          {sugerida && (
            <>
              <span className="rounded-full bg-superficie-2 px-2 py-0.5 text-sm font-bold uppercase tracking-wide text-tinta-suave">{T.sugerido}</span>
              <Boton onClick={alAceptar}>✓ {f.sugerido ? T.aceptar : T.aceptarCantidad}</Boton>
            </>
          )}
          {fracciones && !alGusto && (
            <div data-fracciones={f.id} className="flex flex-wrap gap-1.5" role="group" aria-label="Fracciones">
              {FRACCIONES_BOTONES.map(([g, nombre]) => (
                <button
                  key={g}
                  type="button"
                  aria-label={nombre}
                  title={nombre}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => ponerFraccion(g)}
                  className="num inline-flex min-h-11 min-w-12 items-center justify-center rounded-xl bg-superficie-2 px-3 text-xl font-extrabold text-tinta shadow-sm transition active:scale-[0.96] cel:max-[22rem]:min-w-11 cel:max-[22rem]:px-2"
                >
                  {g}
                </button>
              ))}
            </div>
          )}
          {error && !alGusto && <span className="basis-full text-base font-bold text-red-700 noche:text-red-300">⚠ {error}</span>}
        </div>
      )}
    </div>
  );
}
