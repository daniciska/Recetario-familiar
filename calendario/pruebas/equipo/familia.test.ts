// «Empezar mi familia» (lib/familiaNueva.ts) y el nombre de la familia al unirse (api-unirse.mts), con
// Blobs en memoria y las funciones de verdad.
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/equipo/familia.test.ts
import { reiniciarBlobs } from "@netlify/blobs";
import * as C from "@/servidor/comun";
import { familiaNueva, nombresLimpios } from "@/lib/familiaNueva";
import { COLORES_MIEMBRO, esFamiliaDeEjemplo, estadoEjemplo } from "@/lib/ejemplo";
import { nombreFamiliaVisible } from "@/lib/datos/nube";
import { CLAVES } from "@/lib/datos/claves";
import { ALIMENTOS_BASE } from "@/lib/alimentos";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

type Manejador = (req: Request, ctx?: unknown) => Promise<Response>;
const apiFamilia = (await import("@/netlify/functions/api-familia.mts")).default as unknown as Manejador;
const apiInvitar = (await import("@/netlify/functions/api-invitar.mts")).default as unknown as Manejador;
const apiUnirse = (await import("@/netlify/functions/api-unirse.mts")).default as unknown as Manejador;
const apiDatos = (await import("@/netlify/functions/api-datos.mts")).default as unknown as Manejador;

const pedir = async (f: Manejador, metodo: string, ruta: string, cuerpo?: unknown, token?: string, params: Record<string, string> = {}) => {
  const r = await f(
    new Request(`http://sitio.test${ruta}`, {
      method: metodo,
      headers: { ...(cuerpo !== undefined ? { "content-type": "application/json" } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    }),
    { params },
  );
  return { status: r.status, datos: (await r.json().catch(() => ({}))) as Record<string, any> };
};

seccion("familiaNueva: vacía, sólo con sus nombres");
await caso("familiaNueva", () => {
  const base = estadoEjemplo();
  const f = familiaNueva("  Familia   Pérez ", ["Ana", "  Juan  Carlos ", "", "   ", "Sofía"], { ...base.ajustes, ciudad: "Temuco", pin: "huella" });
  igual("los nombres, limpios y en orden (sin los vacíos)", f.miembros.map((m) => m.nombre), ["Ana", "Juan Carlos", "Sofía"]);
  ok("cada uno con un color distinto y el avatar 🙂", new Set(f.miembros.map((m) => m.color)).size === 3 && f.miembros.every((m, i) => m.color === COLORES_MIEMBRO[i] && m.emoji === "🙂"));
  ok("ids nuevos (ninguno del ejemplo)", f.miembros.every((m) => m.id.startsWith("mie") && !base.miembros.some((x) => x.id === m.id)));
  ok("nada del ejemplo: eventos, recetas, menú, compras, tareas, premios y estrellas vacíos", [f.eventos, f.recetas, f.compras, f.tareas, f.premios, f.estrellas].every((l) => l.length === 0) && Object.keys(f.plan).length === 0);
  igual("el nombre de la familia, limpio", f.ajustes.nombreFamilia, "Familia Pérez");
  ok("se quedan la ciudad y el PIN de este equipo", f.ajustes.ciudad === "Temuco" && f.ajustes.pin === "huella");
  ok("no cuenta como la familia de ejemplo", !esFamiliaDeEjemplo(f));
  ok("trae todas las colecciones", CLAVES.every((c) => c in f));
  // Alimentos de la casa (13 dic 2026): parte con una copia nueva de la lista sugerida (no los de este equipo).
  ok("alimentos: la lista sugerida; palabras de la familia: vacías (no hereda las de este equipo al reemplazar todo)", JSON.stringify(f.alimentos) === JSON.stringify(ALIMENTOS_BASE) && f.glosario?.length === 0);
  const conIgnorados = familiaNueva("X", ["Ana"], { ...base.ajustes, textosIgnorados: ["Jalea"] });
  ok("lo marcado «No es un alimento» en este equipo no pasa a la familia nueva", !("textosIgnorados" in conIgnorados.ajustes));
  igual("sin nombre de familia: «Mi familia»", familiaNueva("   ", ["Ana"], base.ajustes).ajustes.nombreFamilia, "Mi familia");
  ok("más de 8 personas: los colores vuelven a empezar", familiaNueva("X", Array.from({ length: COLORES_MIEMBRO.length + 1 }, (_, i) => `P${i}`), base.ajustes).miembros.at(-1)!.color === COLORES_MIEMBRO[0]);
  igual("nombresLimpios corta en 40 letras", nombresLimpios(["a".repeat(50)])[0].length, 40);
});

seccion("nombreFamiliaVisible");
await caso("nombre", () => {
  igual("manda el de Familia → Nombre de la familia", nombreFamiliaVisible("Familia Pérez", "Familia Rojas"), "Familia Pérez");
  igual("si está vacío, el de la nube", nombreFamiliaVisible("  ", "Familia Rojas"), "Familia Rojas");
});

seccion("Crear la familia, invitar y unirse (funciones de verdad)");
await caso("nube", async () => {
  reiniciarBlobs();
  const f = familiaNueva("Familia Pérez", ["Ana", "Juan"], estadoEjemplo().ajustes);
  const creada = await pedir(apiFamilia, "POST", "/api/familia", { nombre: f.ajustes.nombreFamilia, nombreEquipo: "iPhone" });
  ok("se crea la familia (201) con el nombre escrito", creada.status === 201 && creada.datos.familia?.nombre === "Familia Pérez", creada);
  const token = creada.datos.token as string;
  const subida = await pedir(apiDatos, "PUT", "/api/datos", { estado: f }, token);
  ok("se sube la familia nueva", subida.status === 200, subida);
  const leida = await pedir(apiDatos, "GET", "/api/datos", undefined, token);
  igual("en la nube quedan sólo sus integrantes", (leida.datos.colecciones.miembros.datos as { nombre: string }[]).map((m) => m.nombre), ["Ana", "Juan"]);
  ok("…y nada del ejemplo", ["eventos", "recetas", "compras", "tareas", "premios"].every((c) => (leida.datos.colecciones[c].datos as unknown[]).length === 0));

  const otra = await pedir(apiFamilia, "POST", "/api/familia", { nombre: "Familia Soto", nombreEquipo: "Tablet" });
  ok("una segunda familia en el mismo sitio: 409 con «Únete con un código»", otra.status === 409 && /Únete con un código/.test(otra.datos.error), otra);

  const inv = await pedir(apiInvitar, "POST", "/api/invitar", undefined, token);
  const codigo = inv.datos.codigo as string;
  let vista = await pedir(apiUnirse, "GET", `/api/unirse?codigo=${codigo}`);
  igual("al unirse se ve el nombre de la familia", vista.datos.familia?.nombre, "Familia Pérez");

  // La familia se cambia el nombre en Familia → «Nombre de la familia» (colección ajustes).
  const aj = await pedir(apiDatos, "GET", "/api/datos?claves=ajustes", undefined, token);
  const cambio = await pedir(apiDatos, "PUT", "/api/datos/ajustes", { datos: { ...aj.datos.colecciones.ajustes.datos, nombreFamilia: "Los Pérez Soto" }, versionBase: aj.datos.colecciones.ajustes.version, esquema: 2 }, token, { clave: "ajustes" });
  ok("cambio de nombre guardado", cambio.status === 200, cambio);
  vista = await pedir(apiUnirse, "GET", `/api/unirse?codigo=${codigo}`);
  igual("el otro equipo ve el nombre de hoy, no el de cuando se creó", vista.datos.familia?.nombre, "Los Pérez Soto");
  const unido = await pedir(apiUnirse, "POST", "/api/unirse", { codigo, nombreEquipo: "Teléfono Android" });
  ok("se une (201) y el código queda gastado", unido.status === 201 && typeof unido.datos.token === "string" && (await pedir(apiUnirse, "GET", `/api/unirse?codigo=${codigo}`)).status === 404, unido);

  // Una familia sin ajustes guardados (o con el nombre vacío): el de la nube.
  const acceso = await C.leerAcceso(creada.datos.familia.id);
  await C.reemplazarColeccion(creada.datos.familia.id, "ajustes", { ...aj.datos.colecciones.ajustes.datos, nombreFamilia: "  " });
  const inv2 = await pedir(apiInvitar, "POST", "/api/invitar", undefined, token);
  vista = await pedir(apiUnirse, "GET", `/api/unirse?codigo=${inv2.datos.codigo}`);
  igual("con el nombre vacío en Familia, el de la nube", vista.datos.familia?.nombre, acceso?.familia.nombre);
});

fin();
