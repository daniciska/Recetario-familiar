"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { ConflictoVersion, DemasiadoGrande, crearRepositorio, type CalendarioConectado, type ClaveColeccion, type EstadoApp } from "./datos";
import { SinConexion, tomarAviso } from "./datos/nube";
import { normalizarGuardado } from "./datos/normalizar";
import { COLECCIONES_OPCIONALES } from "./datos/tipos";
import { estadoEjemplo } from "./ejemplo";
import { NOMBRES_COLECCION } from "./respaldo";

/** Por qué no se guardó: sin conexión, sin espacio en este equipo, o demasiado grande para la nube. */
export type MotivoFallo = "red" | "lleno" | "grande";

interface Contexto {
  estado: EstadoApp;
  /**
   * Cambia una colección y la guarda. Devuelve true si el cambio quedó aplicado (guardado, o sólo en
   * memoria si el navegador no deja guardar: eso ya lo avisa el banner) y false si no cupo (se deshace).
   */
  actualizar: <K extends ClaveColeccion>(clave: K, fn: (previo: EstadoApp[K]) => EstadoApp[K]) => Promise<boolean>;
  /** Reemplaza todo. Devuelve false si no cupo (queda todo como estaba); true si quedó aplicado. */
  reemplazarTodo: (estado: EstadoApp) => Promise<boolean>;
  /** Por qué falló lo último que no se pudo guardar de esa colección («todo»: el último reemplazar todo). */
  motivoFallo: (clave: ClaveColeccion | "todo") => MotivoFallo | undefined;
  errorGuardado: string | null;
  cerrarError: () => void;
  /** Hay cambios que viven sólo en memoria (el navegador no guarda nada): recargar los perdería. */
  sinGuardar: boolean;
  /** Familia en la nube a la que está conectado este equipo (null: los datos viven sólo aquí). */
  nube: { familia: { id: string; nombre: string }; conectado: boolean; calendarios: CalendarioConectado[]; revisar: () => Promise<void> } | null;
  /** El estado de este momento (después de un `await`, el `estado` de la pantalla puede ser el de antes). */
  actual: () => EstadoApp;
}

const Ctx = createContext<Contexto | null>(null);

const NOMBRES = NOMBRES_COLECCION;

/**
 * Lo nuevo al reemplazar todo: las colecciones que pueden faltar (un respaldo de antes no trae los alimentos
 * ni las palabras de la familia) se conservan como están.
 */
function conOpcionales(nuevo: EstadoApp, previo: EstadoApp | null): EstadoApp {
  if (!previo) return nuevo;
  const r = { ...nuevo };
  for (const c of COLECCIONES_OPCIONALES) if (r[c] === undefined && previo[c] !== undefined) (r as Record<string, unknown>)[c] = previo[c];
  return r;
}

/** Sin almacenamiento, el aviso cerrado vuelve con el primer cambio pasado este rato (no en cada toque). */
const RECORDAR_AVISO = 10 * 60_000;

/** La nube no acepta algo tan grande (hay un tope por colección): reintentar no sirve. */
export const TEXTO_GRANDE = "es demasiado para la nube de la familia (tiene un tope). Borra recetas o cosas que no uses e inténtalo de nuevo.";

const AVISO_SIN_ALMACENAMIENTO =
  "Este navegador no deja guardar datos (modo privado o almacenamiento bloqueado): los cambios se perderán al recargar.";

export function ProveedorDatos({ children }: { children: React.ReactNode }) {
  const repo = useMemo(() => crearRepositorio(), []);
  const [estado, setEstado] = useState<EstadoApp | null>(null);
  const [errorGuardado, setError] = useState<string | null>(null);
  const estadoRef = useRef<EstadoApp | null>(null);
  /** Lo último que quedó guardado de verdad, para deshacer si un guardado falla. */
  const persistido = useRef<EstadoApp | null>(null);
  /** Colecciones que no se pudieron guardar y por qué ("lleno": no cupo en el equipo; "red": sin conexión con la nube). */
  const fallidas = useRef(new Map<ClaveColeccion, MotivoFallo>());
  const falloTodo = useRef<MotivoFallo | undefined>(undefined);
  const [conectado, setConectado] = useState(true);
  const [calendarios, setCalendarios] = useState<CalendarioConectado[]>([]);
  const sinAlmacenamiento = useRef(false);
  /** Cuándo se cerró el aviso de "no se guarda" (0: nunca). */
  const avisoCerradoEn = useRef(0);

  const refrescarAviso = useCallback(() => {
    if (sinAlmacenamiento.current) return setError(AVISO_SIN_ALMACENAMIENTO);
    const lleno = [...fallidas.current].filter(([, m]) => m === "lleno").map(([c]) => NOMBRES[c]);
    const red = [...fallidas.current].filter(([, m]) => m === "red").map(([c]) => NOMBRES[c]);
    const grande = [...fallidas.current].filter(([, m]) => m === "grande").map(([c]) => NOMBRES[c]);
    // «No se pudo guardar el menú» / «No se pudieron guardar las recetas» / «… los eventos y el menú».
    const noSe = (l: string[]) =>
      `No se ${l.length > 1 || /^l[oa]s /.test(l[0]) ? "pudieron" : "pudo"} guardar ${l.length > 1 ? `${l.slice(0, -1).join(", ")} y ${l[l.length - 1]}` : l[0]}`;
    const partes = [
      lleno.length &&
        `${noSe(lleno)}: el almacenamiento de este equipo está lleno. Prueba quitando fotos de recetas o usando fotos más chicas.`,
      red.length &&
        `${noSe(red)}: no hay conexión con la nube. Revisa el wifi e inténtalo de nuevo; lo demás está a salvo.`,
      grande.length && `${noSe(grande)}: ${TEXTO_GRANDE}`,
    ].filter(Boolean);
    setError(partes.length ? partes.join(" ") : null);
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const base = estadoEjemplo();
      let guardado: EstadoApp | null = null;
      const aviso = tomarAviso();
      try {
        guardado = await repo.cargar();
      } catch {
        sinAlmacenamiento.current = true;
      }
      const final = guardado ? normalizarGuardado(guardado, base.ajustes) : base;
      if (!vivo) return;
      // Primero se muestra la app; guardar no puede dejarla en "Cargando…".
      estadoRef.current = final;
      persistido.current = guardado ? final : null;
      setEstado(final);
      if (!guardado) {
        try {
          await repo.reemplazarTodo(final);
          persistido.current = final;
        } catch (e) {
          // Sin conexión con la nube no es "el navegador no guarda": se reintenta al guardar.
          if (!(e instanceof SinConexion)) sinAlmacenamiento.current = true;
        }
      }
      if (vivo) {
        refrescarAviso();
        if (aviso) setError(aviso);
      }
    })();
    const sinConexion = repo.alCambiarConexion?.((c) => vivo && setConectado(c));
    const sinCalendarios = repo.alCambiarCalendarios?.((c) => vivo && setCalendarios(c));
    const desuscribir = repo.suscribir((nuevo) => {
      const n = normalizarGuardado(nuevo, estadoEjemplo().ajustes);
      persistido.current = n;
      estadoRef.current = n;
      setEstado(n);
    });
    return () => {
      vivo = false;
      desuscribir();
      sinConexion?.();
      sinCalendarios?.();
    };
  }, [repo, refrescarAviso]);

  const actualizar = useCallback<Contexto["actualizar"]>(
    async (clave, fn) => {
      for (let intento = 0; ; intento++) {
        const previo = estadoRef.current;
        if (!previo) return false;
        const valor = fn(previo[clave]);
        const siguiente = { ...previo, [clave]: valor };
        estadoRef.current = siguiente;
        setEstado(siguiente);
        try {
          await repo.guardar(clave, valor);
          if (persistido.current) persistido.current = { ...persistido.current, [clave]: valor };
          if (fallidas.current.delete(clave)) refrescarAviso();
          return true;
        } catch (e) {
          // Otro equipo la cambió antes: se toma lo último de la nube y se vuelve a aplicar este cambio encima.
          if (e instanceof ConflictoVersion && intento < 4 && estadoRef.current) {
            const ultimo = normalizarGuardado({ [clave]: e.datos } as Partial<EstadoApp>, estadoRef.current.ajustes)[clave];
            estadoRef.current = { ...estadoRef.current, [clave]: ultimo };
            if (persistido.current) persistido.current = { ...persistido.current, [clave]: ultimo };
            continue;
          }
          // No hay dónde guardar: el cambio sigue en memoria y cuenta como hecho. Si cerraron el aviso,
          // vuelve con el primer cambio pasados unos minutos (no en cada casilla marcada, que en el
          // teléfono taparía la lista), para que nadie crea que quedó guardado.
          if (sinAlmacenamiento.current) {
            if (Date.now() - avisoCerradoEn.current >= RECORDAR_AVISO) refrescarAviso();
            return true;
          }
          // No cupo: se deshace para no mostrar algo que se perdería al recargar. Una colección opcional que nunca se
          // guardó (una familia de antes que adopta su primer regalón sin red) vuelve a quedar sin valor: si no, el
          // regalón se vería sólo en este equipo y lo que se marcara le daría energía que no es de nadie.
          const guardadoAntes = persistido.current?.[clave];
          const opcional = (COLECCIONES_OPCIONALES as readonly string[]).includes(clave);
          if (estadoRef.current && persistido.current && (guardadoAntes !== undefined || opcional)) {
            const deshecho = { ...estadoRef.current, [clave]: guardadoAntes };
            estadoRef.current = deshecho;
            setEstado(deshecho);
          }
          fallidas.current.set(clave, e instanceof DemasiadoGrande ? "grande" : e instanceof SinConexion ? "red" : "lleno");
          refrescarAviso();
          return false;
        }
      }
    },
    [repo, refrescarAviso],
  );

  const reemplazarTodo = useCallback(
    async (entrante: EstadoApp) => {
      const nuevo = conOpcionales(entrante, estadoRef.current);
      falloTodo.current = undefined;
      try {
        await repo.reemplazarTodo(nuevo);
      } catch (e) {
        falloTodo.current = e instanceof DemasiadoGrande ? "grande" : e instanceof SinConexion ? "red" : "lleno";
        if (!sinAlmacenamiento.current) return false;
        estadoRef.current = nuevo; // sólo en memoria: se vuelve a mostrar el aviso
        setEstado(nuevo);
        refrescarAviso();
        return true;
      }
      persistido.current = nuevo;
      estadoRef.current = nuevo;
      setEstado(nuevo);
      fallidas.current.clear();
      refrescarAviso();
      return true;
    },
    [repo, refrescarAviso],
  );

  const cerrarError = useCallback(() => {
    fallidas.current.clear();
    if (sinAlmacenamiento.current) avisoCerradoEn.current = Date.now();
    setError(null);
  }, []);

  if (!estado) {
    return <div className="flex h-dvh items-center justify-center text-3xl text-tinta-suave">Cargando…</div>;
  }

  return (
    <Ctx.Provider
      value={{
        estado,
        actualizar,
        reemplazarTodo,
        errorGuardado,
        cerrarError,
        // Un guardado que no cupo ya se deshizo: en memoria queda lo mismo que en el equipo.
        sinGuardar: sinAlmacenamiento.current,
        nube: repo.familia ? { familia: repo.familia, conectado, calendarios, revisar: () => repo.revisar?.() ?? Promise.resolve() } : null,
        actual: () => estadoRef.current ?? estado,
        motivoFallo: (clave) => (clave === "todo" ? falloTodo.current : fallidas.current.get(clave)),
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useDatos() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useDatos fuera de ProveedorDatos");
  return c;
}
