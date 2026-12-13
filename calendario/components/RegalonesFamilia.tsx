"use client";

// 🐾 Regalones en Familia: un interruptor por persona para activarlo, adoptar (elegir el animal con su dibujo y
// ponerle nombre, con uno sugerido), cambiar el nombre o el animal, y quitarlo (con confirmación: se pierde su
// energía). Adoptar, cambiar y quitar pasan por el PIN de la pared (`proteger`), como los demás cambios.

import { useState } from "react";
import { useDatos } from "@/lib/store";
import { useCandado } from "@/lib/candado";
import type { AnimalRegalon, Miembro, Regalon } from "@/lib/datos/tipos";
import { ANIMAL_POR_OMISION, ANIMALES, MAX_NOMBRE_REGALON, infoAnimal, nombreEsElAnimal, sugerirNombre } from "@/lib/regalones";
import { useAccionesRegalones, useEstadoRegalon, useRegalones } from "@/lib/regalonesHooks";
import { DibujoRegalon } from "./RegalonDibujo";
import { Avatar, Boton, Entrada, Modal, cx } from "./ui";

const NO_SE_PUDO = "No se pudo guardar (sin conexión o sin espacio en este equipo). Inténtalo de nuevo.";

export function SeccionRegalones() {
  const { estado } = useDatos();
  const { proteger } = useCandado();
  const { de } = useRegalones();
  const [editando, setEditando] = useState<Miembro | null>(null);
  const [quitando, setQuitando] = useState<{ miembro: Miembro; regalon: Regalon } | null>(null);

  const abrir = (m: Miembro) => proteger(() => setEditando(m));
  const alternar = (m: Miembro) => {
    const r = de(m.id);
    if (r) proteger(() => setQuitando({ miembro: m, regalon: r }));
    else abrir(m);
  };

  return (
    <div className="rounded-3xl bg-superficie p-4" data-seccion="regalones">
      <h2 className="mb-1 text-xl font-extrabold">🐾 Regalones</h2>
      <p className="mb-3 text-base text-tinta-suave">Una mascota que gana energía cuando su dueño hace tareas. Actívala para cada niño (es opcional).</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {estado.miembros.map((m) => (
          <FilaRegalon key={m.id} miembro={m} regalon={de(m.id)} alAbrir={() => abrir(m)} alAlternar={() => alternar(m)} />
        ))}
      </div>
      {editando && (
        <EditorRegalon
          miembro={editando}
          alCerrar={() => setEditando(null)}
          alQuitar={(r) => {
            setEditando(null);
            setQuitando({ miembro: editando, regalon: r });
          }}
        />
      )}
      {quitando && <QuitarRegalon {...quitando} alCerrar={() => setQuitando(null)} />}
    </div>
  );
}

function FilaRegalon({ miembro, regalon, alAbrir, alAlternar }: { miembro: Miembro; regalon?: Regalon; alAbrir: () => void; alAlternar: () => void }) {
  const r = useEstadoRegalon(regalon ? miembro.id : undefined);
  return (
    <div className="flex min-w-0 items-center gap-1 rounded-2xl bg-superficie-2 p-1.5 cel:rounded-xl cel:p-1">
      <button
        type="button"
        onClick={alAbrir}
        aria-label={regalon ? `Cambiar a ${regalon.nombre}, el regalón de ${miembro.nombre}` : `Adoptar un regalón para ${miembro.nombre}`}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 text-left transition active:scale-[0.98] cel:min-h-12 cel:gap-2.5"
      >
        {r ? (
          <DibujoRegalon animal={r.regalon.animal} etapa={r.etapa.id} detalles={r.detalles} animo={r.animo} className="size-14 shrink-0 cel:size-12" />
        ) : (
          <span className="flex size-14 shrink-0 items-center justify-center cel:size-12">
            <Avatar miembro={miembro} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xl font-extrabold leading-tight cel:text-[1.0625rem]">{miembro.nombre}</span>
          {regalon ? (
            // El lápiz primero y siempre a la vista; en un celular angosto (320 px) queda «✏️ Bellotita» (el animal ya
            // se ve en el dibujo y toda la fila es el botón «Cambiar a …»). Con el nombre igual al animal no se repite.
            <span className="flex min-w-0 items-center gap-1 text-base font-bold text-tinta-suave cel:text-sm">
              <span aria-hidden className="shrink-0">
                ✏️
              </span>
              <span className="min-w-0 truncate">{regalon.nombre}</span>
              {!nombreEsElAnimal(regalon.nombre, regalon.animal) && <span className="shrink-0 max-[22rem]:hidden">· {infoAnimal(regalon.animal).corto}</span>}
              <span className="shrink-0 max-[22rem]:hidden">· Cambiar</span>
            </span>
          ) : (
            <span className="block truncate text-base font-bold text-tinta-suave cel:text-sm">Sin regalón</span>
          )}
        </span>
      </button>
      <Interruptor activo={!!regalon} etiqueta={`Regalón de ${miembro.nombre}`} alCambiar={alAlternar} />
    </div>
  );
}

/** Interruptor (sí / no) de 44 px o más para el dedo. */
function Interruptor({ activo, etiqueta, alCambiar }: { activo: boolean; etiqueta: string; alCambiar: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      aria-label={etiqueta}
      onClick={alCambiar}
      className="flex min-h-12 min-w-16 shrink-0 items-center justify-center rounded-xl cel:min-h-11 cel:min-w-14"
    >
      <span className={cx("relative h-8 w-14 rounded-full transition-colors motion-reduce:transition-none cel:h-7 cel:w-12", activo ? "bg-ok" : "bg-borde")}>
        <span
          className={cx(
            "absolute left-1 top-1 size-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none cel:size-5",
            activo && "translate-x-6 cel:translate-x-5",
          )}
        />
      </span>
    </button>
  );
}

/** Adoptar (sin regalón) o cambiar el nombre o el animal (con regalón: la energía y lo que creció siguen). */
function EditorRegalon({ miembro, alCerrar, alQuitar }: { miembro: Miembro; alCerrar: () => void; alQuitar: (r: Regalon) => void }) {
  const { proteger } = useCandado();
  const { de, activos } = useRegalones();
  const { adoptar, cambiar } = useAccionesRegalones();
  const actual = de(miembro.id);
  const est = useEstadoRegalon(actual ? miembro.id : undefined);
  const usados = activos.filter((r) => r.miembroId !== miembro.id).map((r) => r.nombre);
  const [animal, setAnimal] = useState<AnimalRegalon>(actual?.animal ?? ANIMAL_POR_OMISION);
  const [idea, setIdea] = useState(0);
  const [nombre, setNombre] = useState(() => actual?.nombre ?? sugerirNombre(actual?.animal ?? ANIMAL_POR_OMISION, usados));
  /** Escribió un nombre propio (o ya tenía uno): elegir otro animal no se lo cambia. */
  const [propio, setPropio] = useState(!!actual);
  const [error, setError] = useState<string | null>(null);
  const info = infoAnimal(animal);

  const elegir = (a: AnimalRegalon) => {
    setAnimal(a);
    if (!propio) {
      setIdea(0);
      setNombre(sugerirNombre(a, usados));
    }
  };
  const otraIdea = () => {
    // La siguiente sugerencia de ese animal (que no use otro regalón), distinta de la que está escrita.
    for (let k = idea + 1; k <= idea + info.nombres.length; k++) {
      const n = sugerirNombre(animal, usados, k);
      if (n !== nombre) {
        setIdea(k);
        setNombre(n);
        setPropio(false);
        return;
      }
    }
  };
  const guardar = () =>
    proteger(async () => {
      setError(null);
      const ok = actual ? await cambiar(actual.id, { nombre, animal }) : await adoptar(miembro.id, animal, nombre);
      if (ok) alCerrar();
      else setError(NO_SE_PUDO);
    });

  return (
    <Modal
      titulo={actual ? `Cambiar a ${actual.nombre}` : `Un regalón para ${miembro.nombre}`}
      tituloCorto={actual ? `Cambiar a ${actual.nombre}` : `Regalón de ${miembro.nombre}`}
      alCerrar={alCerrar}
      ancho="max-w-3xl"
      pie={
        <>
          {actual && (
            <Boton variante="peligro" className="mr-auto" onClick={() => alQuitar(actual)}>
              Quitar
            </Boton>
          )}
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton variante="primario" onClick={guardar}>
            {actual ? "Guardar" : "🐾 Adoptar"}
          </Boton>
        </>
      }
    >
      {/* En un celular de 320 × 568 todo un poco más junto: el nombre se ve sin deslizar. */}
      <div className="space-y-5 cel:space-y-4 cel:max-[22rem]:space-y-3">
        {error && <p role="alert" className="rounded-2xl bg-red-600/15 px-4 py-2 text-lg font-bold text-red-700 noche:text-red-300">{error}</p>}
        {!actual && (
          <>
            <p className="text-lg cel:hidden">
              Gana energía cada vez que <strong>{miembro.nombre}</strong> hace una tarea, y crece. Si pasan días sin tareas le falta energía y
              descansa hasta que vuelvan. Las estrellas y los premios siguen igual.
            </p>
            {/* Celular: corto, para que «¿Cómo se va a llamar?» se vea sin deslizar (también en uno chico de 320 × 568). */}
            <p className="hidden text-base cel:block">
              Gana energía con cada tarea de <strong>{miembro.nombre}</strong> y crece.
            </p>
          </>
        )}
        <div>
          <span className="mb-1.5 block text-base font-bold text-tinta-suave">{actual ? "Animal" : "Elige un animal"}</span>
          <div className="grid grid-cols-3 gap-2 cel:max-[22rem]:gap-1.5 md:grid-cols-5">
            {ANIMALES.map((a) => {
              const elegido = a.id === animal;
              return (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={elegido}
                  aria-label={a.nombre}
                  onClick={() => elegir(a.id)}
                  className={cx(
                    "flex min-w-0 flex-col items-center gap-1 rounded-2xl border-[3px] p-1.5 pb-2 transition active:scale-95 cel:rounded-xl cel:border-2 cel:p-1 cel:pb-1.5",
                    elegido ? "border-acento bg-acento-suave" : "border-transparent bg-superficie-2",
                  )}
                >
                  <DibujoRegalon animal={a.id} etapa={est?.etapa.id ?? "cria"} detalles={est?.detalles ?? []} animo={elegido ? "lleno" : "bien"} className="size-20 cel:size-16 cel:max-[22rem]:size-14" />
                  <span className="max-w-full truncate text-base font-extrabold cel:text-sm">{a.corto}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-base text-tinta-suave cel:text-sm">
            <strong className="text-tinta">{info.nombre}:</strong> {info.dato}
          </p>
        </div>
        <div>
          <label htmlFor="nombre-regalon" className="mb-1.5 block text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm">
            ¿Cómo se va a llamar?
          </label>
          <div className="flex gap-2">
            <Entrada
              id="nombre-regalon"
              value={nombre}
              maxLength={MAX_NOMBRE_REGALON}
              autoComplete="off"
              placeholder={info.corto}
              onChange={(e) => {
                setNombre(e.target.value);
                setPropio(true);
              }}
            />
            <Boton onClick={otraIdea} aria-label="Otra idea de nombre" className="shrink-0">
              🎲<span className="cel:hidden">Otra idea</span>
            </Boton>
          </div>
          {actual && <p className="mt-2 text-base text-tinta-suave cel:text-sm">Su energía y lo que ha crecido siguen igual.</p>}
        </div>
      </div>
    </Modal>
  );
}

/** Confirmar antes de quitarlo: se pierde su energía y lo que creció (las estrellas no cambian). */
function QuitarRegalon({ miembro, regalon, alCerrar }: { miembro: Miembro; regalon: Regalon; alCerrar: () => void }) {
  const { proteger } = useCandado();
  const { quitar } = useAccionesRegalones();
  const r = useEstadoRegalon(miembro.id);
  const [error, setError] = useState<string | null>(null);
  const confirmar = () =>
    proteger(async () => {
      setError(null);
      if (await quitar(miembro.id)) alCerrar();
      else setError(NO_SE_PUDO);
    });
  return (
    <Modal
      titulo={`¿Quitar a ${regalon.nombre}?`}
      alCerrar={alCerrar}
      ancho="max-w-lg"
      pie={
        <>
          <Boton variante="fantasma" onClick={alCerrar}>
            Cancelar
          </Boton>
          <Boton variante="peligro" onClick={confirmar}>
            Sí, quitar
          </Boton>
        </>
      }
    >
      <div className="space-y-3">
        {error && <p role="alert" className="rounded-2xl bg-red-600/15 px-4 py-2 text-lg font-bold text-red-700 noche:text-red-300">{error}</p>}
        <div className="flex items-center gap-3">
          {r && <DibujoRegalon animal={regalon.animal} etapa={r.etapa.id} detalles={r.detalles} animo="bien" className="size-20 shrink-0 cel:size-16" />}
          <p className="text-lg cel:text-base">
            {regalon.nombre} deja de estar en las tareas de {miembro.nombre} y <strong>se pierde su energía y lo que ha crecido</strong>. Si después
            adoptan otro, parte de cero.
          </p>
        </div>
        <p className="text-base text-tinta-suave cel:text-sm">Las estrellas y los premios de {miembro.nombre} no cambian.</p>
      </div>
    </Modal>
  );
}
