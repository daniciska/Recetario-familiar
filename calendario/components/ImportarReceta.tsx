"use client";

// «📥 Importar receta»: traer una receta que ya está escrita, de tres maneras: una foto (la cámara o una
// captura de pantalla), el enlace de una página, o un texto pegado. Aquí sólo se elige y se sube
// (lib/dictados/cliente.ts, importarReceta); desde que llega a la nube es una más de la lista «🎙️ Dictadas
// e importadas»: Gemini la pasa en limpio y la familia la revisa igual que una dictada.
//
// A diferencia de un audio, no se guarda copia en el equipo: si la subida falla, lo que se eligió sigue en
// la ventana y se reintenta con el mismo identificador (así nunca queda duplicada).

import { useEffect, useRef, useState } from "react";
import { AccesoRevocado } from "@/lib/datos/nube";
import * as cliente from "@/lib/dictados/cliente";
import type { Importacion } from "@/lib/dictados/cliente";
import { TEXTOS, TEXTOS_IMPORTAR as T } from "@/lib/dictados/textos";
import { FOTO_LADO_MAX, MAX_AUDIO, MAX_TEXTO, MIN_TEXTO, type DictadoPublico, type EstadoGemini } from "@/lib/dictados/tipos";
import { TEXTOS_VARIAS } from "@/lib/varias-cliente";
import { AreaTexto, Boton, Entrada, Modal } from "./ui";

type Paso = "inicio" | "enlace" | "texto";

/** La foto como JPEG de a lo más `lado` px por lado y con fondo blanco (una captura PNG puede traer transparencia). */
async function comoJpeg(archivo: Blob, lado: number, calidad: number): Promise<Blob> {
  let fuente: ImageBitmap | HTMLImageElement;
  let liberar = () => {};
  try {
    // Respeta la orientación que anotó la cámara (una foto del cuaderno tomada con el teléfono de lado).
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
    const escala = Math.min(1, lado / Math.max(fuente.width, fuente.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(fuente.width * escala));
    c.height = Math.max(1, Math.round(fuente.height * escala));
    const g = c.getContext("2d");
    if (!g) throw new Error("sin lienzo");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(fuente, 0, 0, c.width, c.height);
    return await new Promise<Blob>((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error("sin imagen"))), "image/jpeg", calidad));
  } finally {
    liberar();
  }
}

/** Reduce la foto hasta que quepa en una subida (≈ 4 MB): casi siempre a la primera. */
export async function prepararFoto(archivo: Blob): Promise<Blob | "no_sirve" | "grande"> {
  const tope = MAX_AUDIO - 100_000;
  try {
    for (const [lado, calidad] of [
      [FOTO_LADO_MAX, 0.85],
      [FOTO_LADO_MAX, 0.7],
      [1400, 0.7],
    ] as const) {
      const b = await comoJpeg(archivo, lado, calidad);
      if (b.size <= tope) return b;
    }
    return "grande";
  } catch {
    return "no_sirve";
  }
}

export default function ImportarReceta({
  gemini,
  alCerrar,
  alListo,
  alVarias,
}: {
  /** ¿Hay clave de Gemini? (de la lista de dictados; null: todavía no se sabe). */
  gemini: EstadoGemini | null;
  alCerrar: () => void;
  /** Ya está en la nube: la ventana se cierra y se sigue en la lista. */
  alListo: (d: DictadoPublico) => void;
  /** «📋 Varias recetas» (otra ventana; funciona también sin la nube). */
  alVarias?: () => void;
}) {
  const [paso, setPaso] = useState<Paso>("inicio");
  const [enlace, setEnlace] = useState("");
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null); // lo que se está haciendo, para mostrarlo
  const [aviso, setAviso] = useState<string | null>(null);
  // Lo último que no alcanzó a subir, con su identificador: «Reintentar» no la duplica.
  const [pendiente, setPendiente] = useState<{ que: Importacion; id: string } | null>(null);
  const [conNube] = useState(() => cliente.hayNube());
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  const subir = async (que: Importacion, id = cliente.nuevoIdDictado()) => {
    setAviso(null);
    setPendiente(null);
    setOcupado(que.fuente === "enlace" ? T.leyendoPagina : T.subiendo);
    try {
      const r = await cliente.importarReceta(que, id);
      if (!vivo.current) return;
      if (r.ok) return alListo(r.dictado);
      if (r.sinConexion) {
        setPendiente({ que, id });
        setAviso(T.sinConexion);
      } else setAviso(r.mensaje);
    } catch (e) {
      if (vivo.current) setAviso(e instanceof AccesoRevocado ? e.message : TEXTOS.algoFallo);
    } finally {
      if (vivo.current) setOcupado(null);
    }
  };

  const elegirFoto = async (archivo: File) => {
    setAviso(null);
    setPendiente(null);
    setOcupado(T.preparando);
    const foto = await prepararFoto(archivo);
    if (!vivo.current) return;
    if (foto === "no_sirve" || foto === "grande") {
      setOcupado(null);
      setAviso(foto === "grande" ? T.fotoGrande : T.fotoNoSirve);
      return;
    }
    await subir({ fuente: "foto", foto });
  };

  const mandarTexto = () => {
    const t = texto.trim();
    if (t.length < MIN_TEXTO) return setAviso(T.textoCorto);
    if (t.length > MAX_TEXTO) return setAviso(T.textoLargo);
    void subir({ fuente: "texto", texto: t });
  };
  const mandarEnlace = () => {
    const e = enlace.trim();
    if (e) void subir({ fuente: "enlace", enlace: e });
  };
  const pegar = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t.trim()) setTexto(t);
    } catch {
      /* sin permiso o sin portapapeles: se pega a mano */
    }
  };
  const volver = () => {
    setPaso("inicio");
    setAviso(null);
    setPendiente(null);
  };

  const entradaFoto = (etiqueta: string, camara: boolean, principal: boolean) => (
    <label
      className={
        "inline-flex min-h-16 cursor-pointer items-center justify-center gap-2 rounded-2xl px-6 text-xl font-bold transition active:scale-[0.97] cel:min-h-12 cel:px-5 " +
        (principal ? "bg-acento text-acento-tinta shadow-sm" : "bg-superficie-2") +
        (ocupado ? " pointer-events-none opacity-50" : "")
      }
    >
      {etiqueta}
      <input
        type="file"
        accept="image/*"
        {...(camara ? { capture: "environment" as const } : {})}
        className="sr-only"
        aria-label={etiqueta}
        disabled={!!ocupado}
        onChange={(e) => {
          const a = e.target.files?.[0];
          e.target.value = ""; // así se puede volver a elegir la misma
          if (a) void elegirFoto(a);
        }}
      />
    </label>
  );

  const avisos = (
    <>
      {aviso && (
        <p role="alert" className="rounded-2xl bg-red-600/15 px-4 py-2 font-bold text-red-700 noche:text-red-300">
          {aviso}
        </p>
      )}
      {pendiente && !ocupado && (
        <Boton variante="primario" onClick={() => void subir(pendiente.que, pendiente.id)}>
          {TEXTOS.reintentarAhora}
        </Boton>
      )}
      {ocupado && (
        <p role="status" className="rounded-2xl bg-acento-suave px-4 py-3 font-bold">
          {ocupado}
        </p>
      )}
    </>
  );

  // Varias recetas de una vez: se leen en el equipo (sin Gemini), así que va también sin la nube.
  const opcionVarias = alVarias && (
    <button
      type="button"
      disabled={!!ocupado}
      onClick={alVarias}
      className="w-full rounded-2xl border-2 border-acento bg-acento-suave p-3 text-left transition active:scale-[0.98] disabled:opacity-50"
    >
      <span className="block text-xl font-extrabold cel:text-lg">{TEXTOS_VARIAS.opcion}</span>
      <span className="block text-base text-tinta-suave cel:text-sm">{TEXTOS_VARIAS.opcionLinea}</span>
    </button>
  );

  if (!conNube)
    return (
      <Modal titulo={T.titulo} alCerrar={alCerrar}>
        <div className="space-y-4 text-lg cel:text-base">
          <p>{T.sinNube}</p>
          {opcionVarias}
          <Boton variante={opcionVarias ? "suave" : "primario"} onClick={alCerrar}>
            {TEXTOS.entendido}
          </Boton>
        </div>
      </Modal>
    );

  return (
    <Modal titulo={T.titulo} alCerrar={alCerrar}>
      <div className="space-y-4 text-lg cel:space-y-3 cel:text-base">
        {gemini !== null && gemini !== "ok" && <p className="rounded-2xl bg-acento-suave px-4 py-3 cel:px-3 cel:py-2 cel:text-[0.9375rem]">{T.geminiNoConectado}</p>}

        {paso === "inicio" && (
          <>
            <p>{T.inicio}</p>
            <section className="space-y-2 rounded-2xl bg-superficie-2/60 p-3">
              <h3 className="text-xl font-extrabold cel:text-lg">{T.foto}</h3>
              <p className="text-base text-tinta-suave cel:text-sm">{T.fotoLinea}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {entradaFoto(T.tomarFoto, true, true)}
                {entradaFoto(T.elegirFoto, false, false)}
              </div>
            </section>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={!!ocupado}
                onClick={() => setPaso("enlace")}
                className="rounded-2xl bg-superficie-2 p-3 text-left transition active:scale-[0.98] disabled:opacity-50"
              >
                <span className="block text-xl font-extrabold cel:text-lg">{T.enlace}</span>
                <span className="block text-base text-tinta-suave cel:text-sm">{T.enlaceLinea}</span>
              </button>
              <button
                type="button"
                disabled={!!ocupado}
                onClick={() => setPaso("texto")}
                className="rounded-2xl bg-superficie-2 p-3 text-left transition active:scale-[0.98] disabled:opacity-50"
              >
                <span className="block text-xl font-extrabold cel:text-lg">{T.texto}</span>
                <span className="block text-base text-tinta-suave cel:text-sm">{T.textoLinea}</span>
              </button>
            </div>
            {opcionVarias}
            {avisos}
            <p className="text-base text-tinta-suave cel:text-sm">{T.limites}</p>
            <p className="text-base text-tinta-suave cel:text-sm">{T.privacidad}</p>
          </>
        )}

        {paso === "enlace" && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              mandarEnlace();
            }}
          >
            <h3 className="text-xl font-extrabold cel:text-lg">{T.enlace}</h3>
            <Entrada
              // type="text": con "url" el navegador rechaza «www.ejemplo.cl/receta» pegada sin el https://.
              type="text"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              aria-label={T.enlaceLinea}
              placeholder={T.enlacePista}
              value={enlace}
              onChange={(e) => setEnlace(e.target.value)}
            />
            <p className="text-base text-tinta-suave cel:text-sm">{T.enlaceNota}</p>
            {avisos}
            <div className="flex flex-wrap gap-2">
              <Boton type="button" variante="fantasma" disabled={!!ocupado} onClick={volver}>
                {T.volver}
              </Boton>
              <Boton type="submit" variante="primario" disabled={!!ocupado || !enlace.trim()} className="ml-auto">
                {T.importar}
              </Boton>
            </div>
          </form>
        )}

        {paso === "texto" && (
          <div className="space-y-3">
            <h3 className="text-xl font-extrabold cel:text-lg">{T.texto}</h3>
            <AreaTexto rows={9} aria-label={T.textoPista} placeholder={T.textoPista} value={texto} maxLength={MAX_TEXTO + 2_000} onChange={(e) => setTexto(e.target.value)} />
            {avisos}
            <div className="flex flex-wrap gap-2">
              <Boton type="button" variante="fantasma" disabled={!!ocupado} onClick={volver}>
                {T.volver}
              </Boton>
              <Boton type="button" disabled={!!ocupado} onClick={() => void pegar()}>
                📋 Pegar
              </Boton>
              <Boton type="button" variante="primario" disabled={!!ocupado || !texto.trim()} onClick={mandarTexto} className="ml-auto">
                {T.importar}
              </Boton>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
