"use client";

// Compartir los datos entre equipos: crear la familia en la nube, invitar con un código (o un QR que
// se escanea con la cámara del iPhone) y unirse.

import { useEffect, useRef, useState } from "react";
import qrcode from "qrcode-generator";
import { useDatos } from "@/lib/store";
import {
  AccesoRevocado,
  SinConexion,
  anotarRecienUnido,
  api,
  borrarSesion,
  esIPhoneOIPad,
  esIconoDeInicioIOS,
  guardarSesion,
  leerSesion,
  nombreDeEsteEquipo,
  nombreFamiliaVisible,
} from "@/lib/datos/nube";
import { descargarRespaldo } from "@/lib/respaldo";
import { esFamiliaDeEjemplo } from "@/lib/ejemplo";
import { familiaNueva, nombresLimpios } from "@/lib/familiaNueva";
import { TEXTOS } from "@/lib/dictados/textos";
import { Boton, BotonIcono, Campo, Entrada, Modal, claseInput, cx } from "./ui";

const SIN_RED = "No hay conexión con la nube. Revisa el wifi e inténtalo de nuevo.";
const formatoCodigo = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);
const limpiarCodigo = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);

function mensajeDe(e: unknown, def: string) {
  if (e instanceof SinConexion) return SIN_RED;
  if (e instanceof AccesoRevocado) return e.message;
  return def;
}

/** Dónde se pide un código nuevo (en un equipo que ya está unido). */
export const DONDE_INVITAR = "⚙️\u00a0Familia → Compartir entre equipos → Invitar otro equipo";

/**
 * Para la app abierta desde el ícono de la pantalla de inicio del iPhone o iPad (esIconoDeInicioIOS):
 * guarda sus datos aparte de Safari, así que unirse con el QR de la Cámara (que abre Safari) no la une.
 */
export function textoIconoIOS(): string {
  return `En el ${equipoIOS()}, el ícono de la pantalla de inicio no comparte lo de Safari: aquí hay que unirse aparte, aunque te hayas unido en Safari. Escribe aquí el código de la invitación; si ya lo usaste en Safari, pide uno nuevo en otro equipo (${DONDE_INVITAR}).`;
}

/** textoIconoIOS en una línea: para la franja de arriba (el texto largo queda en «Unirme con un código»). */
export function textoIconoCorto(): string {
  return `En el ${equipoIOS()}, el ícono no comparte lo de Safari: únete aquí con el código.`;
}

/** El resto de textoIconoIOS, para el «¿Por qué?» de la franja (va después de textoIconoCorto). */
export function textoIconoPorQue(): string {
  return `Aunque te hayas unido en Safari, aquí hay que unirse de nuevo: el ícono funciona como otro equipo y no ve lo que se hizo en Safari. Si ya usaste el código en Safari, pide uno nuevo en un equipo ya unido (${DONDE_INVITAR}) y escríbelo aquí.`;
}

const equipoIOS = () => (nombreDeEsteEquipo() === "iPad" ? "iPad" : "iPhone");

/** El QR de un texto (una dirección), como SVG. */
function svgQR(texto: string): string {
  const q = qrcode(0, "M");
  q.addData(texto);
  q.make();
  return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
}

/** El campo del código de invitación (ABCD-2345) con su botón. */
function FormularioCodigo({
  valor,
  alCambiar,
  alEnviar,
  etiqueta,
  enfocar,
}: {
  valor: string;
  alCambiar: (v: string) => void;
  alEnviar: (codigo: string) => void;
  etiqueta: string;
  enfocar?: boolean;
}) {
  const limpio = limpiarCodigo(valor);
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (limpio.length === 8) alEnviar(limpio);
      }}
    >
      <span className="w-full text-base font-bold text-tinta-suave">{etiqueta}</span>
      <Entrada
        value={formatoCodigo(limpio)}
        onChange={(e) => alCambiar(e.target.value)}
        placeholder="ABCD-2345"
        aria-label="Código de invitación"
        autoCapitalize="characters"
        autoComplete="off"
        autoFocus={enfocar}
        className="num max-w-56 text-center text-2xl tracking-widest"
      />
      <Boton type="submit" variante={enfocar ? "primario" : "suave"} disabled={limpio.length !== 8}>
        Unirme
      </Boton>
    </form>
  );
}

/** «Unirme con un código» del aviso de arriba: escribir el código y después confirmar (UnirseModal). */
export function UnirseConCodigoModal({ alCerrar }: { alCerrar: () => void }) {
  const [escrito, setEscrito] = useState("");
  const [codigo, setCodigo] = useState<string | null>(null);
  const [icono] = useState(esIconoDeInicioIOS);
  // Con «Cancelar» (p. ej. el código estaba mal escrito) se vuelve a este paso con lo escrito.
  if (codigo) return <UnirseModal codigo={codigo} alCerrar={() => setCodigo(null)} />;
  return (
    <Modal titulo="Unirme a la familia" alCerrar={alCerrar} ancho="max-w-lg">
      <div className="space-y-4 text-lg">
        {icono ? (
          <>
            <p className="rounded-2xl bg-acento-suave px-4 py-3">{textoIconoIOS()}</p>
            <p className="text-base text-tinta-suave">
              Si ya te uniste en Safari en este {equipoIOS()}, el código lo puedes pedir ahí mismo y volver al ícono a escribirlo.
            </p>
          </>
        ) : (
          <p>
            Pide el código en un equipo que ya esté unido a la familia: <strong>{DONDE_INVITAR}</strong>. Sirve una vez y vence en
            24 horas.
          </p>
        )}
        <FormularioCodigo valor={escrito} alCambiar={setEscrito} alEnviar={setCodigo} etiqueta="El código que muestra el otro equipo:" enfocar />
      </div>
    </Modal>
  );
}

/**
 * «Empezar mi familia» (desde la franja de la familia de ejemplo o desde Familia → Crear la familia en la
 * nube): una familia propia y vacía, sólo con los nombres que se escriben; la familia de ejemplo no se sube.
 * Se crea en la nube (la copia de este equipo se reemplaza por la familia nueva y se sube al abrir, como
 * «Crear y subir»). Si ya hay una familia en la nube, lleva a «Unirme con un código»; sin conexión con la
 * nube, ofrece empezarla sólo en este equipo.
 */
export function EmpezarFamiliaModal({ alCerrar }: { alCerrar: () => void }) {
  const { estado, reemplazarTodo } = useDatos();
  const [nombreFamilia, setNombreFamilia] = useState("");
  const [nombres, setNombres] = useState<string[]>(["", ""]);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  /** "ya-hay": la nube ya tiene una familia (sólo se puede unir); "sin-nube": no hay conexión con la nube. */
  const [problema, setProblema] = useState<"ya-hay" | "sin-nube" | null>(null);
  const [uniendo, setUniendo] = useState(false);
  const listos = nombresLimpios(nombres);

  if (uniendo) return <UnirseConCodigoModal alCerrar={alCerrar} />;

  const nueva = () => familiaNueva(nombreFamilia, nombres, estado.ajustes);

  const empezar = async () => {
    setOcupado(true);
    setMsg(null);
    try {
      const f = nueva();
      const { status, datos } = await api<{ token?: string; equipoId?: string; familia?: { id: string; nombre: string }; error?: string }>(
        "/api/familia",
        { metodo: "POST", cuerpo: { nombre: f.ajustes.nombreFamilia, nombreEquipo: nombreDeEsteEquipo() } },
      );
      if (status === 409) return setProblema("ya-hay");
      if (status === 404) return setProblema("sin-nube"); // un sitio sin las funciones de la nube
      if (status !== 201 || !datos.token) return setMsg(datos.error ?? "No se pudo crear la familia. Inténtalo de nuevo.");
      // La copia de este equipo pasa a ser la familia nueva (sin nada del ejemplo) y, al abrir, se sube.
      if (!(await reemplazarTodo(f))) return setMsg("No se pudo guardar en este equipo. Inténtalo de nuevo.");
      try {
        guardarSesion({ token: datos.token, equipoId: datos.equipoId!, familia: datos.familia!, pendienteSubir: true });
      } catch {
        return setMsg("Este navegador no deja guardar datos (¿ventana privada?): ábrela en una ventana normal para conectarla a la nube.");
      }
      anotarRecienUnido("creada");
      location.reload();
    } catch (e) {
      if (e instanceof SinConexion) setProblema("sin-nube");
      else setMsg(mensajeDe(e, "No se pudo crear la familia. Inténtalo de nuevo."));
    } finally {
      setOcupado(false);
    }
  };

  const soloAqui = async () => {
    setOcupado(true);
    const ok = await reemplazarTodo(nueva());
    setOcupado(false);
    if (ok) alCerrar();
    else setMsg("No se pudo guardar en este equipo.");
  };

  return (
    <Modal
      titulo="Empezar mi familia"
      alCerrar={alCerrar}
      ancho="max-w-lg"
      pie={
        problema === "ya-hay" ? (
          <>
            <Boton variante="fantasma" onClick={alCerrar}>
              Cerrar
            </Boton>
            <Boton variante="primario" onClick={() => setUniendo(true)}>
              Unirme con un código
            </Boton>
          </>
        ) : problema === "sin-nube" ? (
          <>
            <Boton variante="fantasma" onClick={() => setProblema(null)}>
              Volver
            </Boton>
            <Boton variante="primario" disabled={ocupado} onClick={soloAqui}>
              Empezarla sólo aquí
            </Boton>
          </>
        ) : (
          <>
            <Boton variante="fantasma" onClick={alCerrar}>
              Cancelar
            </Boton>
            <Boton variante="primario" disabled={!listos.length || ocupado} onClick={empezar}>
              {ocupado ? "Creando…" : "Empezar"}
            </Boton>
          </>
        )
      }
    >
      {problema === "ya-hay" ? (
        <div className="space-y-3 text-lg">
          <p className="font-bold">Ya hay una familia en la nube: la empezaron en otro equipo.</p>
          <p>
            Para usar la misma, únete con un código. Pídelo en el equipo donde la empezaron: <strong>{DONDE_INVITAR}</strong>.
          </p>
          <p className="text-base text-tinta-suave">No se cambió nada en este equipo.</p>
        </div>
      ) : problema === "sin-nube" ? (
        <div className="space-y-3 text-lg">
          <p className="font-bold">{SIN_RED}</p>
          <p>
            También puedes empezarla sólo en este equipo, con los mismos nombres. Después la subes a la nube desde ⚙️ Familia →
            Compartir entre equipos.
          </p>
        </div>
      ) : (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (listos.length && !ocupado) empezar();
          }}
        >
          <p className="text-lg">
            Se empieza vacía, sólo con los nombres que escribas. Lo de la familia de ejemplo no se guarda.
          </p>
          <Campo etiqueta="Nombre de la familia">
            <Entrada value={nombreFamilia} onChange={(e) => setNombreFamilia(e.target.value)} placeholder="Ej.: Familia Pérez" maxLength={60} autoComplete="off" />
          </Campo>
          <div>
            <span className="mb-1.5 block text-base font-bold text-tinta-suave cel:mb-1 cel:text-sm">¿Quiénes son? (después se cambian en Familia)</span>
            <div className="space-y-2">
              {nombres.map((n, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Entrada
                    value={n}
                    onChange={(e) => setNombres((l) => l.map((x, j) => (j === i ? e.target.value : x)))}
                    placeholder={i === 0 ? "Ej.: Ana" : "Otro nombre"}
                    aria-label={`Persona ${i + 1}`}
                    maxLength={40}
                    autoComplete="off"
                    autoCapitalize="words"
                  />
                  {nombres.length > 1 && (
                    <BotonIcono etiqueta={`Quitar a la persona ${i + 1}`} className="bg-transparent text-xl text-tinta-suave" onClick={() => setNombres((l) => l.filter((_, j) => j !== i))}>
                      ✕
                    </BotonIcono>
                  )}
                </div>
              ))}
            </div>
            {nombres.length < 12 && (
              <Boton className="mt-2" onClick={() => setNombres((l) => [...l, ""])}>
                ＋ Otra persona
              </Boton>
            )}
          </div>
          <p className="text-base text-tinta-suave">
            Queda en la nube, para que el teléfono, el tablet y la pantalla de la pared vean lo mismo. Después invitas a los demás
            equipos desde ⚙️ Familia.
          </p>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-base">
            <span>¿Ya la empezaron en otro equipo?</span>
            <Boton variante="suave" onClick={() => setUniendo(true)}>
              Unirme con un código
            </Boton>
          </p>
          {msg && (
            <p role="alert" className="text-lg font-bold">
              {msg}
            </p>
          )}
          {/* Enter en un campo envía; el botón de verdad está en el pie. */}
          <button type="submit" hidden />
        </form>
      )}
    </Modal>
  );
}

/** Sección de Familia → "Compartir entre equipos". */
export function SeccionNube() {
  const { nube } = useDatos();
  return (
    <div className="rounded-3xl bg-superficie p-4">
      <h2 className="mb-1 text-xl font-extrabold">☁️ Compartir entre equipos</h2>
      {nube ? <FamiliaConectada /> : <Conectar />}
    </div>
  );
}

function Conectar() {
  const { estado } = useDatos();
  // Con la familia de ejemplo no se sube nada: se empieza una familia propia, vacía (EmpezarFamiliaModal).
  // Se decide al tocar el botón (al empezarla, deja de ser la de ejemplo y no debe cambiar de ventana).
  const [creando, setCreando] = useState<false | "empezar" | "subir">(false);
  const [codigo, setCodigo] = useState("");
  const [uniendo, setUniendo] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [icono] = useState(esIconoDeInicioIOS);

  const crear = async () => {
    setOcupado(true);
    setMsg(null);
    try {
      const { status, datos } = await api<{ token?: string; equipoId?: string; familia?: { id: string; nombre: string }; error?: string }>(
        "/api/familia",
        { metodo: "POST", cuerpo: { nombre: estado.ajustes.nombreFamilia, nombreEquipo: nombreDeEsteEquipo() } },
      );
      if (status !== 201 || !datos.token) {
        setCreando(false);
        return setMsg(datos.error ?? "No se pudo crear la familia.");
      }
      // Se guarda la conexión al tiro (si se corta, al volver a abrir termina de subir los datos).
      guardarSesion({ token: datos.token, equipoId: datos.equipoId!, familia: datos.familia!, pendienteSubir: true });
      anotarRecienUnido("creada");
      location.reload();
    } catch (e) {
      setMsg(mensajeDe(e, "No se pudo crear la familia."));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <>
      <p className="mb-3 text-base text-tinta-suave">
        Hoy los datos viven sólo en este equipo. Conéctalo a la nube para que el iPhone, el iPad y la pantalla de la pared
        vean y cambien lo mismo.
      </p>
      {icono && <p className="mb-3 rounded-2xl bg-acento-suave px-4 py-3 text-lg">{textoIconoIOS()}</p>}
      <div className="flex flex-wrap gap-3">
        <Boton variante="primario" onClick={() => setCreando(esFamiliaDeEjemplo(estado) ? "empezar" : "subir")}>
          ☁️ Crear la familia en la nube
        </Boton>
      </div>
      <div className="mt-4">
        <FormularioCodigo
          valor={codigo}
          alCambiar={setCodigo}
          alEnviar={setUniendo}
          etiqueta="¿Ya hay una familia? Únete con el código que muestra otro equipo:"
        />
      </div>
      {msg && <p className="mt-3 text-lg font-bold">{msg}</p>}

      {creando === "empezar" && <EmpezarFamiliaModal alCerrar={() => setCreando(false)} />}
      {creando === "subir" && (
        <Modal
          titulo="Crear la familia en la nube"
          alCerrar={() => setCreando(false)}
          ancho="max-w-lg"
          pie={
            <>
              <Boton variante="fantasma" onClick={() => setCreando(false)}>
                Cancelar
              </Boton>
              <Boton variante="primario" disabled={ocupado} onClick={crear}>
                {ocupado ? "Creando…" : "Crear y subir"}
              </Boton>
            </>
          }
        >
          <div className="space-y-3 text-lg">
            <p>
              Se suben los datos de este equipo: integrantes, eventos, menú, recetas (con sus fotos), compras, quehaceres y
              premios.
            </p>
            <p>Después, desde aquí mismo, invitas a los demás equipos con un código o un QR.</p>
          </div>
        </Modal>
      )}
      {uniendo && <UnirseModal codigo={uniendo} alCerrar={() => setUniendo(null)} />}
    </>
  );
}

/** Confirmar la unión a una familia (con el código escrito o desde el enlace del QR). */
export function UnirseModal({ codigo, alCerrar }: { codigo: string; alCerrar: () => void }) {
  const { estado, nube } = useDatos();
  const [familia, setFamilia] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // En Safari del iPhone o iPad (el QR de Invitar abre ahí) se recomienda la app del ícono, que guarda sus
  // datos aparte: unirse aquí gastaría el código para el ícono. «Unirme aquí en Safari» sigue a la mano.
  const [safariIOS] = useState(() => esIPhoneOIPad() && !esIconoDeInicioIOS());

  useEffect(() => {
    if (nube) return;
    let vivo = true;
    api<{ familia?: { nombre: string }; error?: string }>(`/api/unirse?codigo=${encodeURIComponent(codigo)}`)
      .then(({ status, datos }) => vivo && (status === 200 && datos.familia ? setFamilia(datos.familia.nombre) : setMsg(datos.error ?? "Ese código no sirve.")))
      .catch((e) => vivo && setMsg(mensajeDe(e, "Ese código no sirve.")));
    return () => {
      vivo = false;
    };
  }, [codigo, nube]);

  const unirse = async () => {
    setOcupado(true);
    try {
      const { status, datos } = await api<{ token?: string; equipoId?: string; familia?: { id: string; nombre: string }; error?: string }>(
        "/api/unirse",
        { metodo: "POST", cuerpo: { codigo, nombreEquipo: nombreDeEsteEquipo() } },
      );
      if (status !== 201 || !datos.token) return setMsg(datos.error ?? "No se pudo unir este equipo.");
      guardarSesion({ token: datos.token, equipoId: datos.equipoId!, familia: datos.familia! });
      anotarRecienUnido("unido");
      location.reload();
    } catch (e) {
      setMsg(mensajeDe(e, "No se pudo unir este equipo."));
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Modal
      titulo="Unir este equipo"
      alCerrar={alCerrar}
      ancho="max-w-lg"
      pie={
        <>
          <Boton variante="fantasma" onClick={alCerrar}>
            {nube ? "Cerrar" : "Cancelar"}
          </Boton>
          {!nube && (
            <Boton variante={safariIOS ? "suave" : "primario"} disabled={!familia || ocupado} onClick={unirse}>
              {ocupado ? "Uniendo…" : safariIOS ? "Unirme aquí en Safari" : "Unirme"}
            </Boton>
          )}
        </>
      }
    >
      {nube ? (
        <p className="text-lg">
          Este equipo ya está conectado a «{nombreFamiliaVisible(estado.ajustes.nombreFamilia, nube.familia.nombre)}». Para unirlo a otra familia, primero desconéctalo en Familia →
          Compartir entre equipos.
        </p>
      ) : msg ? (
        <p className="text-lg font-bold">{msg}</p>
      ) : !familia ? (
        <p className="text-lg text-tinta-suave">Buscando la familia…</p>
      ) : (
        <div className="space-y-4 text-lg">
          {safariIOS && (
            <div className="space-y-2 rounded-2xl bg-acento-suave px-4 py-3" data-guia="como-app">
              <p className="font-extrabold">¿La quieres como app, con su ícono? (recomendado)</p>
              <ol className="list-decimal space-y-1 pl-6">
                <li>
                  Toca Compartir <span aria-hidden>(□↑)</span> → <strong>Agregar a pantalla de inicio</strong>.
                </li>
                <li>Ábrela desde el ícono y toca «Unirme con un código».</li>
                <li>
                  Escribe <strong className="num whitespace-nowrap text-xl tracking-widest">{formatoCodigo(limpiarCodigo(codigo))}</strong>
                </li>
              </ol>
              <p className="text-base text-tinta-suave">
                El código sirve una sola vez: si te unes aquí en Safari, para el ícono habrá que pedir otro.
              </p>
            </div>
          )}
          <p>
            {safariIOS ? "Si la vas a usar aquí en Safari: este" : "Este"} equipo va a ver y cambiar los datos de{" "}
            <strong>«{familia}»</strong>.
          </p>
          {/* Con la familia de ejemplo no hay nada que guardar. */}
          {!esFamiliaDeEjemplo(estado) && (
            <>
              <p className="rounded-2xl bg-acento-suave px-4 py-3">
                Lo que hay ahora en este equipo se reemplaza por lo de la familia. Si quieres guardarlo, descarga una copia antes.
              </p>
              <Boton onClick={() => descargarRespaldo(estado)}>⬇️ Descargar una copia de este equipo</Boton>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

interface EquipoLista {
  id: string;
  nombre: string;
  creado: string;
  esEste: boolean;
}

function FamiliaConectada() {
  const { estado, nube } = useDatos();
  const [equipos, setEquipos] = useState<EquipoLista[] | null>(null);
  const [invitando, setInvitando] = useState(false);
  const [quitar, setQuitar] = useState<EquipoLista | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const sesion = leerSesion();

  useEffect(() => {
    if (!sesion) return;
    let vivo = true;
    api<{ equipos: EquipoLista[] }>("/api/equipos", { token: sesion.token })
      .then(({ status, datos }) => vivo && status === 200 && setEquipos(datos.equipos))
      .catch((e) => vivo && setMsg(mensajeDe(e, "No se pudo ver la lista de equipos.")));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelta]);

  const sacar = async (e: EquipoLista) => {
    if (!sesion) return;
    try {
      const { status } = await api(`/api/equipos/${e.id}`, { metodo: "DELETE", token: sesion.token });
      if (e.esEste || status === 200) {
        if (e.esEste) {
          borrarSesion();
          location.reload();
          return;
        }
        setQuitar(null);
        setVuelta((n) => n + 1);
      }
    } catch (err) {
      if (e.esEste && err instanceof AccesoRevocado) {
        borrarSesion();
        location.reload();
        return;
      }
      setMsg(mensajeDe(err, "No se pudo quitar el acceso."));
      setQuitar(null);
    }
  };

  if (!nube) return null;
  return (
    <>
      <p className="mb-3 text-lg">
        Conectado a <strong>«{nombreFamiliaVisible(estado.ajustes.nombreFamilia, nube.familia.nombre)}»</strong>{" "}
        <span className={cx("ml-1 whitespace-nowrap text-base font-bold", nube.conectado ? "text-ok" : "text-tinta-suave")}>
          {nube.conectado ? "● en línea" : "● sin conexión (se muestra la copia de este equipo)"}
        </span>
      </p>
      <p className="mb-3 text-base text-tinta-suave">
        Lo que se cambia en un equipo aparece en los demás en unos segundos. Los ajustes de “Este equipo” (pared, PIN que se
        pide) son de cada equipo.
      </p>
      <Boton variante="primario" onClick={() => setInvitando(true)}>
        📲 Invitar otro equipo
      </Boton>

      <h3 className="mb-2 mt-5 text-lg font-extrabold uppercase text-tinta-suave">Equipos conectados</h3>
      {!equipos && !msg && <p className="text-base text-tinta-suave">Cargando…</p>}
      <ul className="space-y-2">
        {equipos?.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-superficie-2 px-4 py-2 cel:gap-x-2 cel:gap-y-0.5 cel:rounded-xl cel:px-3 cel:pb-1.5">
            {/* Celular: el nombre en su línea y el botón debajo (si no, quedan apretados). */}
            <span className="min-w-0 flex-1 text-lg font-bold cel:basis-full">
              {e.nombre} {e.esEste && <span className="font-normal text-tinta-suave">(este)</span>}
            </span>
            <Boton variante={e.esEste ? "fantasma" : "peligro"} onClick={() => setQuitar(e)}>
              {e.esEste ? "Desconectar este equipo" : "Quitar acceso"}
            </Boton>
          </li>
        ))}
      </ul>
      {msg && <p className="mt-3 text-lg font-bold">{msg}</p>}

      {invitando && sesion && <InvitarModal token={sesion.token} alCerrar={() => setInvitando(false)} />}
      {quitar && (
        <Modal
          titulo={quitar.esEste ? "¿Desconectar este equipo?" : `¿Quitarle el acceso a “${quitar.nombre}”?`}
          alCerrar={() => setQuitar(null)}
          ancho="max-w-md"
          pie={
            <>
              <Boton variante="fantasma" onClick={() => setQuitar(null)}>
                Cancelar
              </Boton>
              <Boton variante="peligro" onClick={() => sacar(quitar)}>
                {quitar.esEste ? "Desconectar" : "Quitar acceso"}
              </Boton>
            </>
          }
        >
          <p className="text-lg">
            {quitar.esEste
              ? `Este equipo deja de ver los cambios de la familia y se queda con una copia de lo que hay ahora. Para volver, hace falta un código nuevo. ${TEXTOS.respaldo}`
              : "Ese equipo deja de ver y cambiar los datos de la familia (sirve si se perdió un teléfono). Se queda con una copia de lo que tenía."}
          </p>
        </Modal>
      )}
    </>
  );
}

function InvitarModal({ token, alCerrar }: { token: string; alCerrar: () => void }) {
  const [inv, setInv] = useState<{ codigo: string; expira: string } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [copiada, setCopiada] = useState<boolean | null>(null);
  const campoDireccion = useRef<HTMLInputElement>(null);
  const direccion = location.origin;

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(direccion);
      setCopiada(true);
    } catch {
      // Sin permiso para copiar: queda marcada, para copiarla a mano (mantener apretado → Copiar).
      campoDireccion.current?.select();
      let ok = false;
      try {
        ok = document.execCommand("copy");
      } catch {
        /* nada */
      }
      setCopiada(ok);
    }
  };

  useEffect(() => {
    let vivo = true;
    api<{ codigo?: string; expira?: string; error?: string }>("/api/invitar", { metodo: "POST", token })
      .then(({ status, datos }) =>
        vivo && (status === 201 && datos.codigo ? setInv({ codigo: datos.codigo, expira: datos.expira! }) : setMsg(datos.error ?? "No se pudo crear la invitación.")),
      )
      .catch((e) => vivo && setMsg(mensajeDe(e, "No se pudo crear la invitación.")));
    return () => {
      vivo = false;
    };
  }, [token]);

  // El QR lleva la invitación (…/#unirse=CÓDIGO). Escanearlo no gasta el código: abre la ventana de
  // «Unir este equipo», que primero pregunta. En Safari del iPhone o iPad esa ventana explica cómo dejarla
  // como app (el ícono guarda sus datos aparte) y muestra el código para escribirlo ahí.
  const svgUnirse = inv ? svgQR(`${direccion}/#unirse=${inv.codigo}`) : "";

  return (
    <Modal titulo="📲 Invitar otro equipo" alCerrar={alCerrar} ancho="max-w-lg">
      {msg ? (
        <p className="text-lg font-bold">{msg}</p>
      ) : !inv ? (
        <p className="text-lg text-tinta-suave">Creando el código…</p>
      ) : (
        <div className="space-y-4 text-center">
          <div className="mx-auto w-60 rounded-2xl bg-white p-2" role="img" aria-label="Código QR para unirse" dangerouslySetInnerHTML={{ __html: svgUnirse }} />
          <p className="text-lg">
            En el otro teléfono o tablet, abre la <strong>Cámara</strong> y apunta a este código.
          </p>
          <p className="text-base text-tinta-suave">O en el otro equipo toca «Unirme con un código» y escribe:</p>
          <p className="num font-display text-4xl font-semibold tracking-widest">{formatoCodigo(inv.codigo)}</p>
          <p className="text-base text-tinta-suave">Sirve una vez y vence en 24 horas.</p>
          <div className="space-y-3 rounded-2xl bg-acento-suave px-4 py-3 text-left text-base" data-guia="como-app">
            <p>
              <strong>En el iPhone o iPad</strong> el código se abre en Safari, y ahí mismo explica cómo dejarla como app (con su
              ícono) antes de unirse. Escanearlo no gasta el código.
            </p>
            <p className="text-tinta-suave">O manden la dirección (por WhatsApp, por ejemplo) junto con el código:</p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={campoDireccion}
                readOnly
                value={direccion}
                aria-label="Dirección del panel"
                onFocus={(e) => e.currentTarget.select()}
                className={cx(claseInput, "min-w-0 flex-1 basis-56")}
              />
              <Boton onClick={copiar}>{copiada ? "✓ Copiada" : "📋 Copiar"}</Boton>
            </div>
            {copiada === false && <p className="text-tinta-suave">No se pudo copiar sola: mantén apretada la dirección y elige Copiar.</p>}
          </div>
        </div>
      )}
    </Modal>
  );
}
