"use client";

import { useEffect, useRef, useState } from "react";
import { useDatos } from "@/lib/store";
import { TecladoPin, codigoDestrabe, huellaPin, useCandado, usePedirPinEnEquipo } from "@/lib/candado";
import type { EstadoApp, Miembro, Tema } from "@/lib/datos/tipos";
import { COLECCIONES_OPCIONALES, opcionalesVacias } from "@/lib/datos/tipos";
import { normalizarRespaldo } from "@/lib/datos/normalizar";
import { nombreFamiliaVisible } from "@/lib/datos/nube";
import { COLORES_MIEMBRO, EMOJIS_MIEMBRO, estadoEjemplo, nuevoId } from "@/lib/ejemplo";
import { DESHACER_RESPALDO_MS, cambiadasDesde, descargarRespaldo, deshacerSalvo, listaNombres, revincularAlimentos, vencerDeshacer } from "@/lib/respaldo";
import { TEXTO_GRANDE } from "@/lib/store";
import { sinEnergiaDe, sinRegalon } from "@/lib/regalones";
import type { ClaveColeccion } from "@/lib/datos/tipos";
import { SeccionNube } from "./Nube";
import { SeccionRegalones } from "./RegalonesFamilia";
import { SeccionGemini } from "./GeminiAjustes";
import { TEXTOS as TEXTOS_DICTADOS } from "@/lib/dictados/textos";
import { SeccionGoogle } from "./CalendarioGoogle";
import { SeccionICloud } from "./CalendarioICloud";
import { useModoPared } from "@/lib/hooks";
import { Avatar, Boton, Campo, Entrada, Modal, Segmentos, Selector, SelectorHora, cx } from "./ui";

const CIUDADES: { nombre: string; lat: number; lon: number }[] = [
  { nombre: "Arica", lat: -18.4783, lon: -70.3126 },
  { nombre: "Iquique", lat: -20.2307, lon: -70.1357 },
  { nombre: "Antofagasta", lat: -23.6509, lon: -70.3975 },
  { nombre: "Copiapó", lat: -27.3668, lon: -70.3323 },
  { nombre: "La Serena", lat: -29.9027, lon: -71.2519 },
  { nombre: "Valparaíso", lat: -33.0472, lon: -71.6127 },
  { nombre: "Viña del Mar", lat: -33.0245, lon: -71.5518 },
  { nombre: "Santiago", lat: -33.4489, lon: -70.6693 },
  { nombre: "Rancagua", lat: -34.1708, lon: -70.7444 },
  { nombre: "Talca", lat: -35.4264, lon: -71.6554 },
  { nombre: "Chillán", lat: -36.6066, lon: -72.1034 },
  { nombre: "Concepción", lat: -36.827, lon: -73.0503 },
  { nombre: "Temuco", lat: -38.7359, lon: -72.5904 },
  { nombre: "Valdivia", lat: -39.8142, lon: -73.2459 },
  { nombre: "Osorno", lat: -40.5739, lon: -73.1336 },
  { nombre: "Puerto Montt", lat: -41.4693, lon: -72.9424 },
  { nombre: "Coyhaique", lat: -45.5712, lon: -72.0685 },
  { nombre: "Punta Arenas", lat: -53.1638, lon: -70.9171 },
];

export default function VistaAjustes() {
  const { estado, actualizar, reemplazarTodo, sinGuardar, nube, actual, motivoFallo } = useDatos();
  // Si este navegador no deja guardar, cada "✓" lo recuerda.
  const noGuarda = sinGuardar ? " Ojo: este navegador no guarda datos; se perderá al cerrar o recargar." : "";
  const [editando, setEditando] = useState<Miembro | "nuevo" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmarReset, setConfirmarReset] = useState(false);
  /**
   * Lo que había antes de cargar un respaldo o volver al ejemplo, para «Deshacer»: durante 2 minutos
   * (DESHACER_RESPALDO_MS, hasta `deshacerHasta`) y mientras no se salga de Familia.
   */
  const [anterior, setAnterior] = useState<EstadoApp | null>(null);
  const [deshacerHasta, setDeshacerHasta] = useState(0);
  /** Lo que quedó al cargar (para ver si alguien cambió algo después, antes de deshacer). */
  const [cargado, setCargado] = useState<EstadoApp | null>(null);
  /** Deshacer encontró cambios hechos después de cargar: se pregunta qué hacer. */
  const [dudaDeshacer, setDudaDeshacer] = useState<{ cambiadas: ClaveColeccion[]; ahora: EstadoApp } | null>(null);
  /** Con la nube, un respaldo ya leído que espera la confirmación (cambia los datos de todos los equipos). */
  const [porCargar, setPorCargar] = useState<{ estado: EstadoApp; archivo: string } | null>(null);
  // «↩ Deshacer» se esconde a los 2 minutos (después pisaría lo que la familia hizo entretanto). Mientras está
  // abierta la pregunta «¿Deshacer el respaldo?» no se esconde; al salir de Familia se cancela el temporizador.
  useEffect(() => {
    if (!anterior || dudaDeshacer) return;
    return vencerDeshacer(deshacerHasta, Date.now(), () => {
      setAnterior(null);
      setCargado(null);
    });
  }, [anterior, dudaDeshacer, deshacerHasta]);
  const [modoPared, setModoPared] = useModoPared();
  const { proteger } = useCandado();
  const archivo = useRef<HTMLInputElement>(null);
  const a = estado.ajustes;
  const setA = (cambios: Partial<EstadoApp["ajustes"]>) => actualizar("ajustes", (p) => ({ ...p, ...cambios }));
  const nombreNube = nube ? nombreFamiliaVisible(a.nombreFamilia, nube.familia.nombre) : "";

  const exportar = () => descargarRespaldo(estado);

  /** Reemplaza todo y deja «Deshacer» a mano. */
  const reemplazar = async (nuevo: EstadoApp, listo: string, fallo: string) => {
    // Al reemplazar todo, una colección que no viene se conserva (alimentos y palabras de la familia,
    // esquema 3): si lo nuevo la trae y aquí no había, «Deshacer» la deja vacía, como estaba.
    const antes: EstadoApp = { ...estado };
    for (const c of COLECCIONES_OPCIONALES) if (antes[c] === undefined && nuevo[c] !== undefined) antes[c] = [];
    const ok = await reemplazarTodo(nuevo);
    setAnterior(ok ? antes : null);
    setCargado(ok ? actual() : null);
    setDeshacerHasta(ok ? Date.now() + DESHACER_RESPALDO_MS : 0);
    setMsg(ok ? listo + noGuarda : motivoFallo("todo") === "grande" ? `No se pudo: ${TEXTO_GRANDE} Tus datos siguen como estaban.` : fallo);
  };

  const volverA = async (destino: EstadoApp) => {
    setDudaDeshacer(null);
    const ok = await reemplazarTodo(destino);
    if (ok) {
      setAnterior(null);
      setCargado(null);
    }
    setMsg(
      ok
        ? "↩ Listo: quedó como estaba."
        : motivoFallo("todo") === "grande"
          ? `No se pudo deshacer: ${TEXTO_GRANDE}`
          : nube
            ? "No se pudo deshacer: no hay conexión con la nube. Inténtalo de nuevo."
            : "No se pudo deshacer. Inténtalo de nuevo.",
    );
  };

  const deshacer = async () => {
    if (!anterior) return;
    // Con la nube, otro equipo pudo cambiar algo después de cargar: deshacer todo lo borraría. Se pregunta.
    if (nube && cargado) {
      await nube.revisar().catch(() => {});
      const ahora = actual();
      const cambiadas = cambiadasDesde(cargado, ahora);
      if (cambiadas.length) return setDudaDeshacer({ cambiadas, ahora });
    }
    await volverA(anterior);
  };

  const cargarRespaldo = (respaldo: EstadoApp) => {
    // Un respaldo de antes de los alimentos de la casa (no los trae) dejó el menú sin `alimentoId`: «Yogur» vuelve
    // a su alimento por el nombre, con los alimentos que la familia tiene ahora (se conservan al cargarlo).
    const nuevo = respaldo.alimentos === undefined ? { ...respaldo, plan: revincularAlimentos(respaldo.plan, actual().alimentos ?? []) } : respaldo;
    return reemplazar(
      nuevo,
      nube ? "✓ Respaldo cargado en todos los equipos." : "✓ Respaldo cargado.",
      nube
        ? "No se pudo cargar: no hay conexión con la nube. Tus datos siguen como estaban."
        : "No se pudo cargar: no cabe en el almacenamiento de este equipo (las fotos ocupan mucho). Tus datos siguen como estaban.",
    );
  };

  const importar = async (f: File) => {
    let crudo: unknown;
    try {
      crudo = JSON.parse(await f.text());
    } catch {
      return setMsg("Ese archivo no parece un respaldo de esta app.");
    }
    const r = normalizarRespaldo(crudo, estadoEjemplo().ajustes);
    if ("error" in r) return setMsg(r.error);
    // El PIN es de la casa, no de los datos: un respaldo no lo quita ni pone uno que nadie conoce.
    const nuevo = { ...r.estado, ajustes: { ...r.estado.ajustes, pin: estado.ajustes.pin } };
    // Con la nube cambia los datos de todos los equipos: primero se confirma. Mientras tanto se trae lo
    // último de los otros equipos, para que «Deshacer» vuelva a eso y no a una copia de hace unos segundos.
    if (nube) {
      nube.revisar();
      return setPorCargar({ estado: nuevo, archivo: f.name });
    }
    await cargarRespaldo(nuevo);
  };

  return (
    <section className="desliza h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl space-y-4 pb-6">
        <h1 className="font-display text-2xl font-semibold md:text-3xl cel:text-[1.375rem]">Familia y ajustes</h1>

        <div className="rounded-3xl bg-superficie p-4">
          <Campo etiqueta="Nombre de la familia">
            <Entrada value={a.nombreFamilia} onChange={(e) => setA({ nombreFamilia: e.target.value })} />
          </Campo>
        </div>

        <div className="rounded-3xl bg-superficie p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl font-extrabold">Integrantes</h2>
            <Boton variante="primario" onClick={() => setEditando("nuevo")}>
              ＋ Persona
            </Boton>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {estado.miembros.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setEditando(m)}
                className="flex items-center gap-3 rounded-2xl border-[3px] p-2 text-left transition active:scale-[0.98] cel:min-h-14 cel:rounded-xl cel:border-2 cel:px-1.5 cel:py-1"
                style={{ borderColor: m.color }}
              >
                <Avatar miembro={m} tam="lg" />
                <span className="flex-1 text-2xl font-extrabold cel:text-[1.0625rem]">{m.nombre}</span>
                <span className="pr-2 text-xl text-tinta-suave cel:text-base">✏️</span>
              </button>
            ))}
          </div>
        </div>

        <SeccionRegalones />

        <div className="grid gap-4 rounded-3xl bg-superficie p-4 md:grid-cols-2">
          <Campo etiqueta="Ciudad (para el clima)">
            <Selector
              value={a.ciudad}
              onChange={(e) => {
                const c = CIUDADES.find((x) => x.nombre === e.target.value);
                if (c) setA({ ciudad: c.nombre, latitud: c.lat, longitud: c.lon });
              }}
            >
              {!CIUDADES.some((c) => c.nombre === a.ciudad) && <option value={a.ciudad}>{a.ciudad}</option>}
              {CIUDADES.map((c) => (
                <option key={c.nombre} value={c.nombre}>
                  {c.nombre}
                </option>
              ))}
            </Selector>
          </Campo>
          <div>
            <span className="mb-1.5 block text-base font-bold text-tinta-suave">Colores de la pantalla</span>
            <Segmentos<Tema>
              valor={a.tema}
              alCambiar={(tema) => setA({ tema })}
              opciones={[
                { valor: "auto", texto: "🌗 Auto" },
                { valor: "claro", texto: "☀️ Claro" },
                { valor: "noche", texto: "🌙 Noche" },
              ]}
            />
          </div>
          <div className="md:col-span-2">
            <span className="mb-1.5 block text-base font-bold text-tinta-suave">Este equipo</span>
            <Segmentos<"pared" | "normal">
              valor={modoPared ? "pared" : "normal"}
              alCambiar={(v) =>
                v === "normal" && estado.ajustes.pin ? proteger(() => setModoPared(false), { siempre: true }) : setModoPared(v === "pared")
              }
              opciones={[
                { valor: "pared", texto: "🖼️ Pared" },
                { valor: "normal", texto: "📱 Teléfono u otro" },
              ]}
            />
            <p className="mt-1.5 text-base text-tinta-suave">
              Si este equipo es la pantalla de la pared y nadie la toca en 5 minutos, vuelve sola al calendario de esta semana
              (salvo que haya una ventana abierta). Este ajuste es sólo de este equipo.
            </p>
          </div>
          {a.tema === "auto" && (
            <div className="grid grid-cols-2 gap-3 md:col-span-2">
              <div>
                <span className="mb-1.5 block text-base font-bold text-tinta-suave">Modo noche desde</span>
                <SelectorHora etiqueta="Modo noche desde" valor={a.nocheDesde} alCambiar={(v) => v && setA({ nocheDesde: v })} />
              </div>
              <div>
                <span className="mb-1.5 block text-base font-bold text-tinta-suave">Hasta</span>
                <SelectorHora etiqueta="Modo noche hasta" valor={a.nocheHasta} alCambiar={(v) => v && setA({ nocheHasta: v })} />
              </div>
            </div>
          )}
        </div>

        <SeccionNube />

        <SeccionGemini />

        <SeccionGoogle />

        <SeccionICloud />

        <SeccionPin />

        <div className="rounded-3xl bg-superficie p-4">
          <h2 className="mb-1 text-xl font-extrabold">Respaldo</h2>
          <p className="mb-3 text-base text-tinta-suave">
            {nube
              ? `Los datos de «${nombreNube}» están en la nube y se ven en todos los equipos unidos. Igual conviene descargar un respaldo de vez en cuando, por si algo se borra sin querer. ${TEXTOS_DICTADOS.respaldo}`
              : "Por ahora los datos se guardan en este dispositivo. Descarga un respaldo para pasarlos a otro (p. ej. del tablet al teléfono) o por si se borra el navegador."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Boton onClick={exportar}>⬇️ Descargar respaldo</Boton>
            <Boton
              onClick={() => {
                setMsg(null);
                archivo.current?.click();
              }}
            >
              ⬆️ Cargar respaldo
            </Boton>
            <input
              ref={archivo}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = ""; // así se puede volver a elegir el mismo archivo
                if (f) importar(f);
              }}
            />
            {/* Con la nube no se ofrece: borraría los datos de todos los equipos de la familia. */}
            {!nube &&
              (confirmarReset ? (
                <>
                  <Boton
                    variante="peligro"
                    onClick={async () => {
                      const ejemplo = estadoEjemplo();
                      setConfirmarReset(false);
                      // «Borrar todo» también vacía los alimentos, las palabras de la familia y los regalones (si no
                      // vienen, se conservan). El ejemplo no trae regalones: quedan apagados.
                      await reemplazar(
                        { ...ejemplo, ...opcionalesVacias(), ajustes: { ...ejemplo.ajustes, pin: estado.ajustes.pin } },
                        "✓ Datos de ejemplo restaurados.",
                        "No se pudo guardar en este equipo.",
                      );
                    }}
                  >
                    Sí, borrar todo
                  </Boton>
                  <Boton variante="fantasma" onClick={() => setConfirmarReset(false)}>
                    No
                  </Boton>
                </>
              ) : (
                <Boton variante="peligro" onClick={() => setConfirmarReset(true)}>
                  ↺ Volver a los datos de ejemplo
                </Boton>
              ))}
          </div>
          {msg && (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2" role="status">
              <p className="text-lg font-bold">{msg}</p>
              {anterior && <Boton onClick={deshacer}>↩ Deshacer</Boton>}
            </div>
          )}
        </div>
      </div>

      {editando && <EditorMiembro miembro={editando === "nuevo" ? undefined : editando} alCerrar={() => setEditando(null)} />}
      {dudaDeshacer && anterior && (
        <Modal
          titulo="¿Deshacer el respaldo?"
          alCerrar={() => setDudaDeshacer(null)}
          ancho="max-w-lg"
          pie={
            <>
              <Boton variante="fantasma" onClick={() => setDudaDeshacer(null)}>
                Cancelar
              </Boton>
              <Boton variante="primario" onClick={() => void volverA(deshacerSalvo(anterior, dudaDeshacer.ahora, dudaDeshacer.cambiadas))}>
                Deshacer lo demás
              </Boton>
            </>
          }
        >
          <div className="space-y-3 text-lg">
            <p>
              Desde que cargaste el respaldo cambiaron <strong>{listaNombres(dudaDeshacer.cambiadas)}</strong> (en este equipo o en otro).
            </p>
            <p>
              «Deshacer lo demás» deja eso como está ahora y devuelve todo lo otro a como estaba antes del respaldo.
            </p>
            <Boton variante="peligro" onClick={() => void volverA(anterior)}>
              Deshacer todo igual (se pierde ese cambio)
            </Boton>
          </div>
        </Modal>
      )}
      {porCargar && nube && (
        <Modal
          titulo="¿Cargar el respaldo para toda la familia?"
          tituloCorto="¿Cargar el respaldo?"
          alCerrar={() => setPorCargar(null)}
          ancho="max-w-lg"
          pie={
            <>
              <Boton variante="fantasma" onClick={() => setPorCargar(null)}>
                Cancelar
              </Boton>
              <Boton
                variante="peligro"
                onClick={async () => {
                  const nuevo = porCargar.estado;
                  setPorCargar(null);
                  await cargarRespaldo(nuevo);
                }}
              >
                Sí, cargar para todos
              </Boton>
            </>
          }
        >
          <div className="space-y-3 text-lg">
            <p>
              Todo lo de <strong>«{nombreNube}»</strong> se reemplaza por lo del respaldo{" "}
              <strong className="break-all">{porCargar.archivo}</strong> <strong>en todos los equipos unidos</strong>: integrantes,
              eventos, menú, recetas, compras, quehaceres y premios.
            </p>
            <p className="text-base text-tinta-suave">El respaldo trae {resumenRespaldo(porCargar.estado)}.</p>
            <Boton onClick={exportar}>⬇️ Descargar antes una copia de lo de ahora</Boton>
            <p className="text-base text-tinta-suave">Si te equivocas, toca «Deshacer» enseguida: se puede durante 2 minutos, antes de salir de Familia.</p>
          </div>
        </Modal>
      )}
    </section>
  );
}

/** «4 integrantes, 12 eventos y 6 recetas». */
function resumenRespaldo(e: EstadoApp): string {
  const n = (k: number, uno: string, varios: string) => `${k} ${k === 1 ? uno : varios}`;
  return `${n(e.miembros.length, "integrante", "integrantes")}, ${n(e.eventos.length, "evento", "eventos")} y ${n(e.recetas.length, "receta", "recetas")}`;
}

function EditorMiembro({ miembro, alCerrar }: { miembro?: Miembro; alCerrar: () => void }) {
  const { estado, actualizar } = useDatos();
  const usados = new Set(estado.miembros.map((m) => m.color));
  const [m, setM] = useState<Miembro>(
    () =>
      miembro ?? {
        id: nuevoId("mie"),
        nombre: "",
        color: COLORES_MIEMBRO.find((c) => !usados.has(c)) ?? COLORES_MIEMBRO[0],
        emoji: "🙂",
      },
  );
  const [confirmar, setConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guardar = async () => {
    const limpio = { ...m, nombre: m.nombre.trim() };
    const nueva = !estado.miembros.some((x) => x.id === limpio.id);
    const anteriores = estado.miembros.map((x) => x.id);
    // Una persona nueva también es parte de los eventos "para todos" (si no, pasarían a ser de los demás
    // y en iCloud se les agregarían emojis a todos). Primero los eventos y después la persona: mientras
    // no está en la familia, su id en un evento no cambia nada (ni en iCloud), así que si una
    // sincronización cae entre los dos guardados, o falla el segundo, no se sube nada de más.
    const okEventos =
      !nueva ||
      anteriores.length < 2 ||
      (await actualizar("eventos", (l) =>
        l.map((e) => (anteriores.every((id) => e.miembros.includes(id)) && !e.miembros.includes(limpio.id) ? { ...e, miembros: [...e.miembros, limpio.id] } : e)),
      ));
    const ok =
      okEventos &&
      (await actualizar("miembros", (l) => (l.some((x) => x.id === limpio.id) ? l.map((x) => (x.id === limpio.id ? limpio : x)) : [...l, limpio])));
    if (ok) alCerrar();
    else setError("No se pudo guardar (sin conexión o sin espacio en este equipo). Inténtalo de nuevo.");
  };

  const borrar = () => {
    actualizar("miembros", (l) => l.filter((x) => x.id !== m.id));
    // Saca a la persona de los eventos; los que quedan sin nadie se borran (salvo los que también están
    // en iCloud: esos quedan para todos, así no se borran de los iPhone).
    const quedan = estado.miembros.filter((x) => x.id !== m.id).map((x) => x.id);
    const ahora = new Date().toISOString();
    actualizar("eventos", (l) =>
      l
        .map((e) => {
          if (!e.miembros.includes(m.id)) return e;
          const miembros = e.miembros.filter((id) => id !== m.id);
          return { ...e, miembros: miembros.length || !e.externo ? miembros : quedan, actualizado: ahora };
        })
        .filter((e) => e.miembros.length > 0),
    );
    actualizar("tareas", (l) => l.map((t) => (t.miembroId === m.id ? { ...t, miembroId: undefined } : t)));
    actualizar("premios", (l) => l.map((p) => (p.miembroId === m.id ? { ...p, miembroId: undefined } : p)));
    // 🐾 Su regalón y su energía se van con la persona (sólo si tenía: sin regalones no se guarda nada más).
    if (estado.regalones?.some((r) => r.miembroId === m.id)) actualizar("regalones", (l) => sinRegalon(l, m.id));
    if (estado.energia?.some((x) => x.miembroId === m.id)) actualizar("energia", (l) => sinEnergiaDe(l, m.id));
    alCerrar();
  };

  return (
    <Modal
      titulo={miembro ? `Editar a ${miembro.nombre}` : "Nueva persona"}
      alCerrar={alCerrar}
      pie={
        <>
          {miembro &&
            (confirmar ? (
              <div className="mr-auto flex items-center gap-2">
                <span className="text-base font-bold">¿Seguro?</span>
                <Boton variante="peligro" onClick={borrar}>
                  Sí, borrar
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
          <Boton variante="primario" disabled={!m.nombre.trim()} onClick={guardar}>
            Guardar
          </Boton>
        </>
      }
    >
      <div className="space-y-5">
        {error && <p role="alert" className="rounded-2xl bg-red-600/15 px-4 py-2 text-lg font-bold text-red-700 noche:text-red-300">{error}</p>}
        <div className="flex items-center gap-4">
          <Avatar miembro={m} tam="lg" />
          <Campo etiqueta="Nombre">
            <Entrada autoFocus={!miembro} value={m.nombre} onChange={(e) => setM({ ...m, nombre: e.target.value })} />
          </Campo>
        </div>
        <div>
          <span className="mb-1.5 block text-base font-bold text-tinta-suave">Color</span>
          <div className="flex flex-wrap gap-2">
            {COLORES_MIEMBRO.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() => setM({ ...m, color: c })}
                className={cx("size-14 rounded-full transition active:scale-95", m.color === c && "ring-4 ring-tinta ring-offset-2 ring-offset-superficie")}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        <div>
          <span className="mb-1.5 block text-base font-bold text-tinta-suave">Avatar</span>
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS_MIEMBRO.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setM({ ...m, emoji: e })}
                className={cx("size-14 rounded-2xl text-3xl", m.emoji === e ? "bg-acento-suave ring-[3px] ring-acento" : "bg-superficie-2")}
              >
                {e}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

/** PIN para que en la pantalla de la pared los niños puedan mirar y marcar quehaceres, pero no cambiar todo. */
function SeccionPin() {
  const { estado, actualizar, nube } = useDatos();
  const { proteger } = useCandado();
  const [pedir, setPedir] = usePedirPinEnEquipo();
  const [modoPared, setModoPared] = useModoPared();
  const [paso, setPaso] = useState<null | { primero?: string }>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [numero, setNumero] = useState("");
  const tiene = !!estado.ajustes.pin;

  const elegido = async (pin: string) => {
    if (!paso?.primero) return setPaso({ primero: pin });
    setPaso(null);
    if (pin !== paso.primero) return setMsg("Los dos PIN no coinciden. Prueba de nuevo.");
    // Lo que decide si este equipo pide el PIN queda anotado: así no cambia al girar el tablet.
    setModoPared(modoPared);
    setPedir(pedir);
    const ok = await actualizar("ajustes", (a) => ({ ...a, pin: huellaPin(pin) }));
    setMsg(ok ? "✓ PIN guardado." : "No se pudo guardar.");
  };

  return (
    <div className="rounded-3xl bg-superficie p-4">
      <h2 className="mb-1 text-xl font-extrabold">🔒 PIN para hacer cambios</h2>
      <p className="mb-3 text-base text-tinta-suave">
        Con PIN, en la pantalla de la pared se pide para crear o cambiar eventos, el menú y las recetas, administrar
        quehaceres y premios, canjear premios y entrar a Familia. Mirar todo, marcar quehaceres y agregar a Compras no lo
        piden. Después de ponerlo queda abierto 5 minutos.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {tiene ? (
          <>
            <Boton onClick={() => proteger(() => setPaso({}), { siempre: true })}>Cambiar PIN</Boton>
            <Boton
              variante="peligro"
              onClick={() =>
                proteger(
                  async () => {
                    const ok = await actualizar("ajustes", (a) => ({ ...a, pin: undefined }));
                    setMsg(ok ? "PIN quitado: cualquiera puede hacer cambios." : "No se pudo guardar.");
                  },
                  { siempre: true },
                )
              }
            >
              Quitar PIN
            </Boton>
          </>
        ) : (
          <Boton variante="primario" onClick={() => setPaso({})}>
            Definir PIN
          </Boton>
        )}
      </div>
      {tiene && (
        <div className="mt-4">
          <span className="mb-1.5 block text-base font-bold text-tinta-suave">¿Pedir el PIN en este equipo?</span>
          <Segmentos<"si" | "no">
            valor={pedir ? "si" : "no"}
            alCambiar={(v) => (v === "no" ? proteger(() => setPedir(false), { siempre: true }) : setPedir(true))}
            opciones={[
              { valor: "si", texto: "Sí" },
              { valor: "no", texto: "No" },
            ]}
          />
          <p className="mt-1.5 text-base text-tinta-suave">
            Por defecto lo pide sólo la pantalla de la pared, no el teléfono.{" "}
            {nube
              ? "Con la familia en la nube, el PIN es el mismo en todos los equipos: si lo olvidas, cámbialo desde el teléfono."
              : "Cada equipo guarda su propio PIN. Si lo olvidas, toca «¿Olvidaste el PIN?» en el teclado de ese equipo."}
          </p>
        </div>
      )}
      <div className="mt-4">
        <span className="mb-1.5 block text-base font-bold text-tinta-suave">Destrabar otro equipo que olvidó el PIN</span>
        <Entrada
          inputMode="numeric"
          autoComplete="off"
          value={numero}
          onChange={(e) => setNumero(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder="Número que muestra el otro equipo"
          aria-label="Número del otro equipo"
          className="num max-w-80"
        />
        {numero.length === 6 && (
          <p className="mt-2 text-lg">
            Escribe allá este código: <strong className="num font-display text-2xl tracking-widest">{codigoDestrabe(numero)}</strong>
          </p>
        )}
      </div>
      {msg && <p className="mt-3 text-lg font-bold">{msg}</p>}
      {paso && (
        <TecladoPin
          titulo={paso.primero ? "Repite el PIN" : "Elige un PIN de 4 dígitos"}
          ayuda={paso.primero ? "Para confirmar." : "Lo pedirá la pantalla de la pared para hacer cambios."}
          alElegir={elegido}
          alCancelar={() => setPaso(null)}
          key={paso.primero ? "2" : "1"}
        />
      )}
    </div>
  );
}
