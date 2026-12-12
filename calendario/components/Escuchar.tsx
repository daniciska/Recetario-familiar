"use client";

// Escuchar el audio de una receta dictada y ver lo que se dijo (la transcripción). El audio vive en la nube
// (Blobs) y se baja con la clave del equipo: un <audio src="/api/…"> no la manda, así que se pide con fetch
// y se reproduce desde una dirección blob: que se libera al cerrar. Un audio que todavía está sólo en este
// equipo (sin subir) se toca desde IndexedDB.

import { useEffect, useRef, useState } from "react";
import { AccesoRevocado, SinConexion } from "@/lib/datos/nube";
import { RechazoDictado, bajarOriginal, leerTexto } from "@/lib/dictados/cliente";
import * as pendientes from "@/lib/dictados/pendientes";
import { TEXTOS, textosDe, verPagina } from "@/lib/dictados/textos";
import type { Fuente } from "@/lib/dictados/tipos";
import { Boton, cx } from "./ui";

/** Mensaje para mostrar de un error al hablar con la nube por un dictado. */
export function mensajeNube(e: unknown): string {
  if (e instanceof SinConexion) return TEXTOS.sinRed;
  if (e instanceof RechazoDictado || e instanceof AccesoRevocado) return e.message;
  return TEXTOS.algoFallo;
}

/**
 * [▶️ Escuchar el audio]: al tocarlo baja el audio y muestra un reproductor. `enEquipo`: el audio todavía
 * está sólo en este equipo (lo lee de IndexedDB, no de la nube).
 */
export function BotonEscuchar({
  dictadoId,
  etiqueta = TEXTOS.escucharAudio,
  titulo,
  enEquipo = false,
  className,
  claseBoton,
  enLinea = false,
  fuente,
}: {
  /** Receta importada de una foto: los textos hablan de «la foto» y lo que se baja se muestra como imagen. */
  fuente?: Fuente;
  dictadoId: string;
  etiqueta?: string;
  /** Nombre accesible cuando `etiqueta` es sólo un ícono («▶️»). */
  titulo?: string;
  enEquipo?: boolean;
  className?: string;
  /** Clases del botón (p. ej. otro fondo cuando va sobre bg-superficie-2). */
  claseBoton?: string;
  /** Va dentro de una fila flex-wrap: sin contenedor propio (el reproductor ocupa una línea entera). */
  enLinea?: boolean;
}) {
  const T = textosDe(fuente);
  const [url, setUrl] = useState<string | null>(null);
  const [esImagen, setEsImagen] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  // La dirección blob: se libera al cambiarla o al cerrar.
  useEffect(() => {
    if (!url) return;
    return () => URL.revokeObjectURL(url);
  }, [url]);

  const escuchar = async () => {
    setError(null);
    setCargando(true);
    try {
      let u: string | "borrado";
      let tipo = "";
      if (enEquipo) {
        const p = await pendientes.leer(dictadoId);
        u = p ? URL.createObjectURL(p.blob) : "borrado";
      } else {
        const r = await bajarOriginal(dictadoId);
        u = r === "borrado" ? r : r.url;
        tipo = r === "borrado" ? "" : r.tipo;
      }
      if (!vivo.current) {
        if (u !== "borrado") URL.revokeObjectURL(u);
        return;
      }
      if (u === "borrado") setError(T.audioBorrado);
      else if (tipo.startsWith("text/")) {
        // El original es un texto (una receta importada que perdió su marca): se lee con «Ver el texto original».
        URL.revokeObjectURL(u);
        setError(T.noReproduce);
      } else {
        // Lo que manda es lo que llegó: una foto se muestra aunque la receta no diga que es importada.
        setEsImagen(tipo.startsWith("image/"));
        setUrl(u);
      }
    } catch (e) {
      if (vivo.current) setError(mensajeNube(e));
    } finally {
      if (vivo.current) setCargando(false);
    }
  };

  if (url && esImagen)
    return (
      <div className={cx("w-full min-w-0", enLinea && "order-last", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={titulo ?? etiqueta}
          className="max-h-[75vh] w-full rounded-2xl bg-superficie object-contain"
          onError={() => {
            setUrl(null);
            setError(T.noReproduce);
          }}
        />
      </div>
    );
  if (url)
    return (
      <div className={cx("w-full min-w-0", enLinea && "order-last", className)}>
        {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
        <audio
          controls
          autoPlay
          src={url}
          aria-label={titulo ?? etiqueta}
          className="w-full"
          onError={() => {
            setUrl(null);
            setError(T.noReproduce);
          }}
        />
      </div>
    );
  const boton = (
    <Boton onClick={escuchar} disabled={cargando} aria-label={titulo} title={titulo} className={claseBoton}>
      {cargando ? T.cargandoAudio : etiqueta}
    </Boton>
  );
  const aviso = error && (
    <p role="status" className={cx("text-base font-bold text-tinta-suave", enLinea && "order-last basis-full")}>
      {error}
    </p>
  );
  if (enLinea)
    return (
      <>
        {boton}
        {aviso}
      </>
    );
  return (
    <div className={cx("flex flex-wrap items-center gap-2", className)}>
      {boton}
      {aviso}
    </div>
  );
}

/**
 * «📝 Ver lo que se dijo»: un plegable que muestra la transcripción. Si no viene en `texto`, la pide a la
 * nube la primera vez que se abre.
 */
export function VerLoQueSeDijo({
  dictadoId,
  texto,
  titulo = TEXTOS.verLoQueSeDijo,
  className,
  noEsta = TEXTOS.textoNoEsta,
}: {
  /** Lo que se dice si el texto ya no está en la nube. */
  noEsta?: string;
  dictadoId?: string;
  texto?: string;
  titulo?: string;
  className?: string;
}) {
  const [leido, setLeido] = useState<string | null>(texto?.trim() ? texto : null);
  const [estado, setEstado] = useState<"nada" | "cargando" | "listo">(texto?.trim() ? "listo" : "nada");
  const [error, setError] = useState<string | null>(null);

  const abrir = async () => {
    if (estado !== "nada" || !dictadoId) return;
    setEstado("cargando");
    setError(null);
    try {
      const t = await leerTexto(dictadoId);
      setLeido(t?.transcripcion.trim() ? t.transcripcion : null);
      if (!t?.transcripcion.trim()) setError(noEsta);
      setEstado("listo");
    } catch (e) {
      setError(mensajeNube(e));
      setEstado("nada"); // se puede volver a intentar cerrando y abriendo
    }
  };

  return (
    <details
      className={cx("rounded-2xl bg-superficie-2 p-3 text-base", className)}
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open) void abrir();
      }}
    >
      {/* 44 px de alto o más (se toca con el dedo), también en la pared. */}
      <summary className="-my-1 min-h-11 cursor-pointer py-2 text-lg font-bold">{titulo}</summary>
      {estado === "cargando" && <p className="mt-2 text-tinta-suave">{TEXTOS.cargando}</p>}
      {error && <p className="mt-2 font-bold text-tinta-suave">{error}</p>}
      {leido && <p className="mt-2 whitespace-pre-wrap text-lg leading-relaxed">{leido}</p>}
    </details>
  );
}

/**
 * El original de una receta, según de dónde salió: el audio y lo que se dijo (dictada); la foto y lo que se
 * leyó (importada de una foto); o el texto original y, si vino de un enlace, la página (importada de un texto).
 * `etiqueta`: el texto del botón del audio o la foto. `children`: algo más para la misma fila (p. ej. «Borrar»).
 */
export function OriginalReceta({
  dictadoId,
  fuente,
  enlace,
  etiqueta,
  texto,
  children,
}: {
  dictadoId: string;
  fuente?: Fuente;
  enlace?: string;
  etiqueta?: string;
  /** La transcripción, si ya se tiene (si no, se pide al abrir). */
  texto?: string;
  children?: React.ReactNode;
}) {
  const T = textosDe(fuente);
  return (
    <>
      <div className="flex flex-wrap items-start gap-2">
        {fuente !== "texto" && <BotonEscuchar dictadoId={dictadoId} fuente={fuente} etiqueta={etiqueta ?? T.escucharAudio} enLinea />}
        {fuente === "texto" && enlace && (
          <a
            href={enlace}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center rounded-2xl bg-superficie px-4 text-lg font-bold underline cel:min-h-11 cel:text-[0.9375rem]"
          >
            {verPagina(enlace)}
          </a>
        )}
        {children}
      </div>
      <VerLoQueSeDijo dictadoId={dictadoId} texto={texto} titulo={T.verLoQueSeDijo} noEsta={T.textoNoEsta} className="bg-superficie" />
    </>
  );
}
