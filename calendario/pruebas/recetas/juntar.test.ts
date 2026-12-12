// Arreglos de Recetas (parte 3), sin navegador:
// - juntar lo que cambiaron dos equipos en la misma receta (lib/recetas-juntar.ts → juntarRecetas, ponerReceta),
//   también con el reintento del store ante un 409 (modelo de la nube con versión);
// - una receta borrada en otro equipo no revive al guardarla;
// - borrar una receta deja su nombre en los menús pasados y la quita de los que vienen (lib/comidas.ts);
// - cambios sin guardar, buscar por ingrediente, el aviso de la foto;
// - la ventana de dictar: el paso de la nube y «Intentar de nuevo» con un error del audio mismo.
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/recetas/juntar.test.ts
import { buscarRecetas, diff3, hayCambiosReceta, huella, juntarRecetas, mensajeFotoNoSubio, ponerReceta, sinElegir } from "@/lib/recetas-juntar";
import { claveComida, itemsDe, nombreItem, quitarRecetaDelPlan } from "@/lib/comidas";
import { normalizarGuardado } from "@/lib/datos/normalizar";
import { AccesoRevocado, SinConexion } from "@/lib/datos/nube";
import type { Ingrediente, PlanComidas, Receta } from "@/lib/datos/tipos";
import { limpiarReceta } from "@/lib/dictados/revision";
import { TEXTOS, botonesDictado, vistaAvance } from "@/lib/dictados/textos";
import type { CodigoError, DictadoPublico } from "@/lib/dictados/tipos";
import { estadoEjemplo } from "@/lib/ejemplo";
import { caso, fin, igual, igualJSON, json, ok, seccion } from "../comidas/comun";

const ing = (id: string, nombre: string, cantidad: number | null, unidad: Ingrediente["unidad"] = "g", extra: Partial<Ingrediente> = {}): Ingrediente => ({
  id,
  nombre,
  cantidad,
  unidad,
  categoria: "Despensa",
  ...extra,
});

function base(): Receta {
  return {
    id: "rec_pastel",
    nombre: "Pastel de choclo",
    emoji: "🌽",
    porciones: 6,
    tiempoMin: 90,
    ingredientes: [
      ing("i_choclo", "Choclo", 1, "kg", { categoria: "Verduras y frutas" }),
      ing("i_carne", "Carne molida", 500, "g", { categoria: "Carnes y pescados" }),
      ing("i_cebolla", "Cebolla", 2, "unidad", { categoria: "Verduras y frutas" }),
      ing("i_albahaca", "Albahaca", 1, "atado", { categoria: "Verduras y frutas" }),
    ],
    pasos: ["Moler el choclo", "Hacer el pino", "Armar en la fuente", "Hornear 40 minutos"],
    nota: "Con azúcar arriba",
    dudas: ["¿Cuánta leche?", "¿Con aceitunas?"],
  };
}
const copia = (r: Receta): Receta => json(r);
const con = (r: Receta, f: (x: Receta) => void): Receta => {
  const c = copia(r);
  f(c);
  return c;
};
const ingDe = (r: Receta, id: string) => r.ingredientes.find((i) => i.id === id);

seccion("Lo que cambió uno solo se queda (campo por campo)");
await caso("campos distintos", () => {
  const b = base();
  const mia = con(b, (r) => {
    r.nombre = "Pastel de choclo de la abuela";
    r.porciones = 8;
  });
  const otra = con(b, (r) => {
    r.tiempoMin = 75;
    r.emoji = "🥧";
    r.nota = "Con azúcar flor arriba";
  });
  const j = juntarRecetas(b, mia, otra);
  ok("sin choques", j.choques.length === 0, j.choques);
  ok("nombre y porciones de este equipo", j.receta.nombre === "Pastel de choclo de la abuela" && j.receta.porciones === 8);
  ok("minutos, ícono y nota del otro", j.receta.tiempoMin === 75 && j.receta.emoji === "🥧" && j.receta.nota === "Con azúcar flor arriba");
  ok("conLoDelOtro", j.conLoDelOtro);
  const solo = juntarRecetas(b, mia, copia(b));
  ok("si el otro no cambió nada: queda lo mío tal cual y no dice que juntó", huella(solo.receta) === huella(mia) && !solo.conLoDelOtro);
  const nada = juntarRecetas(b, copia(b), otra);
  ok("si aquí no cambié nada: queda lo del otro", huella(nada.receta) === huella(otra) && nada.choques.length === 0);
});

await caso("el otro quitó la nota o los minutos", () => {
  const b = base();
  const otra = con(b, (r) => {
    delete r.nota;
    delete r.tiempoMin;
  });
  const mia = con(b, (r) => (r.nombre = "Pastel"));
  const j = juntarRecetas(b, mia, otra);
  ok("sin la nota ni los minutos (no quedan claves undefined)", !("nota" in j.receta) && !("tiempoMin" in j.receta), j.receta);
  ok("con el nombre de aquí", j.receta.nombre === "Pastel");
});

await caso("los dos cambiaron lo mismo igual: no es choque", () => {
  const b = base();
  const j = juntarRecetas(b, con(b, (r) => (r.porciones = 4)), con(b, (r) => (r.porciones = 4)));
  ok("sin choques y con 4", !j.choques.length && j.receta.porciones === 4);
});

seccion("Choques: sólo cuando los dos cambiaron lo mismo de distinta forma");
await caso("nombre", () => {
  const b = base();
  const mia = con(b, (r) => (r.nombre = "Pastel de choclo (Mamá)"));
  const otra = con(b, (r) => (r.nombre = "Pastel de choclo de la Tata"));
  const j = juntarRecetas(b, mia, otra);
  igual("un choque «Nombre»", j.choques.map((c) => [c.clave, c.etiqueta, c.mia, c.otra]), [["nombre", "Nombre", "«Pastel de choclo (Mamá)»", "«Pastel de choclo de la Tata»"]]);
  ok("por omisión queda lo de este equipo", j.receta.nombre === "Pastel de choclo (Mamá)");
  const otraVez = juntarRecetas(b, mia, otra, { nombre: "otra" });
  ok("elegida la del otro: queda la del otro", otraVez.receta.nombre === "Pastel de choclo de la Tata");
  ok("sinElegir: con la elección ya no queda nada por preguntar", sinElegir(otraVez.choques, { nombre: "otra" }).length === 0 && sinElegir(j.choques, {}).length === 1);
});

await caso("foto y porciones", () => {
  const b = base();
  const j = juntarRecetas(
    b,
    con(b, (r) => {
      r.foto = "data:image/jpeg;base64,AAA";
      r.porciones = 10;
    }),
    con(b, (r) => {
      r.foto = "/api/fotos/f/x";
      r.porciones = 12;
    }),
  );
  igual("choques de foto y porciones (en ese orden)", j.choques.map((c) => c.clave), ["foto", "porciones"]);
  ok("se muestran en palabras", j.choques[0].mia === "📷 con foto" && j.choques[1].otra === "12");
});

seccion("Ingredientes, por id");
await caso("cada uno cambió un ingrediente distinto, o algo distinto del mismo", () => {
  const b = base();
  const mia = con(b, (r) => {
    ingDe(r, "i_carne")!.cantidad = 600;
    ingDe(r, "i_choclo")!.nota = "pastelero";
  });
  const otra = con(b, (r) => {
    ingDe(r, "i_cebolla")!.cantidad = 3;
    ingDe(r, "i_choclo")!.categoria = "Congelados";
  });
  const j = juntarRecetas(b, mia, otra);
  ok("sin choques", !j.choques.length, j.choques);
  ok("carne 600 (aquí), cebolla 3 (allá)", ingDe(j.receta, "i_carne")!.cantidad === 600 && ingDe(j.receta, "i_cebolla")!.cantidad === 3);
  ok("choclo: nota de aquí y categoría de allá", ingDe(j.receta, "i_choclo")!.nota === "pastelero" && ingDe(j.receta, "i_choclo")!.categoria === "Congelados");
});

await caso("la cantidad va con su unidad", () => {
  const b = base();
  // Aquí: 1 kg → 2 kg. Allá: 1 kg → 4 unidades. Mezclar daría «2 unidades» o «4 kg»: es un choque.
  const mia = con(b, (r) => (ingDe(r, "i_choclo")!.cantidad = 2));
  const otra = con(b, (r) => {
    ingDe(r, "i_choclo")!.cantidad = 4;
    ingDe(r, "i_choclo")!.unidad = "unidad";
  });
  const j = juntarRecetas(b, mia, otra);
  igual("choque de cantidad", j.choques.map((c) => [c.clave, c.etiqueta, c.mia, c.otra]), [["ing:i_choclo:cantidad", "Choclo: cantidad", "2 kg", "4"]]);
  const o = juntarRecetas(b, mia, otra, { "ing:i_choclo:cantidad": "otra" });
  ok("elegida la del otro: cantidad Y unidad del otro", ingDe(o.receta, "i_choclo")!.cantidad === 4 && ingDe(o.receta, "i_choclo")!.unidad === "unidad");
  // Sólo la unidad allá y nada aquí: se toma completa.
  const u = juntarRecetas(b, copia(b), otra);
  ok("sin choque, se toma la de allá completa", !u.choques.length && ingDe(u.receta, "i_choclo")!.unidad === "unidad" && ingDe(u.receta, "i_choclo")!.cantidad === 4);
  // ≈ estimada va con la cantidad.
  const est = juntarRecetas(b, copia(b), con(b, (r) => (ingDe(r, "i_carne")!.estimado = true)));
  ok("«≈ estimada» del otro se toma", ingDe(est.receta, "i_carne")!.estimado === true);
  const sinEst = juntarRecetas(con(b, (r) => (ingDe(r, "i_carne")!.estimado = true)), con(b, (r) => (ingDe(r, "i_carne")!.estimado = true)), copia(b));
  ok("y se quita si allá la quitaron", !("estimado" in ingDe(sinEst.receta, "i_carne")!));
});

await caso("agregar en los dos equipos", () => {
  const b = base();
  const mia = con(b, (r) => r.ingredientes.push(ing("i_huevo", "Huevo duro", 3, "unidad")));
  const otra = con(b, (r) => r.ingredientes.splice(2, 0, ing("i_aceituna", "Aceitunas", 12, "unidad")));
  const j = juntarRecetas(b, mia, otra);
  igual(
    "quedan los dos, el del otro donde lo pusieron (después de la carne)",
    j.receta.ingredientes.map((i) => i.id),
    ["i_choclo", "i_carne", "i_aceituna", "i_cebolla", "i_albahaca", "i_huevo"],
  );
  ok("sin choques", !j.choques.length);
  const primero = juntarRecetas(b, copia(b), con(b, (r) => r.ingredientes.unshift(ing("i_sal", "Sal", null, "al gusto"))));
  ok("uno nuevo al principio allá queda al principio", primero.receta.ingredientes[0].id === "i_sal");
});

await caso("quitar en un equipo", () => {
  const b = base();
  const sinAlbahaca = con(b, (r) => (r.ingredientes = r.ingredientes.filter((i) => i.id !== "i_albahaca")));
  const j = juntarRecetas(b, con(b, (r) => (ingDe(r, "i_carne")!.cantidad = 700)), sinAlbahaca);
  ok("allá quitaron la albahaca (aquí no la tocaron): se va", !ingDe(j.receta, "i_albahaca") && ingDe(j.receta, "i_carne")!.cantidad === 700 && !j.choques.length);
  const k = juntarRecetas(b, sinAlbahaca, con(b, (r) => (ingDe(r, "i_carne")!.cantidad = 700)));
  ok("aquí la quité (allá no la tocaron): se va", !ingDe(k.receta, "i_albahaca") && ingDe(k.receta, "i_carne")!.cantidad === 700 && !k.choques.length);
  const ambos = juntarRecetas(b, sinAlbahaca, sinAlbahaca);
  ok("los dos la quitaron: se va, sin choque", !ingDe(ambos.receta, "i_albahaca") && !ambos.choques.length);
});

await caso("cambiado aquí y quitado allá (y al revés)", () => {
  const b = base();
  const cambiada = con(b, (r) => (ingDe(r, "i_albahaca")!.cantidad = 2));
  const sin = con(b, (r) => (r.ingredientes = r.ingredientes.filter((i) => i.id !== "i_albahaca")));
  const j = juntarRecetas(b, cambiada, sin);
  igual("choque del ingrediente entero", j.choques.map((c) => [c.clave, c.etiqueta, c.mia, c.otra]), [["ing:i_albahaca", "Albahaca", "2 atados Albahaca", "(lo quitaron)"]]);
  ok("por omisión se queda (lo de aquí)", ingDe(j.receta, "i_albahaca")?.cantidad === 2);
  ok("elegido lo del otro: se va", !ingDe(juntarRecetas(b, cambiada, sin, { "ing:i_albahaca": "otra" }).receta, "i_albahaca"));
  const k = juntarRecetas(b, sin, cambiada);
  ok("al revés: por omisión se va (lo de aquí)", !ingDe(k.receta, "i_albahaca") && k.choques.length === 1 && k.choques[0].mia === "(lo quitaron)");
  ok("al revés, elegido lo del otro: vuelve", ingDe(juntarRecetas(b, sin, cambiada, { "ing:i_albahaca": "otra" }).receta, "i_albahaca")?.cantidad === 2);
});

seccion("Pasos y dudas, por su texto");
await caso("diff3", () => {
  const t = diff3(["a", "b", "c"], ["a", "B", "c"], ["a", "b", "c", "d"]);
  ok("partes estables y cambiadas", t.length === 4 && "estable" in t[0] && !("estable" in t[1]) && "estable" in t[2] && !("estable" in t[3]), t);
});

await caso("cada uno corrigió un paso distinto (también seguidos)", () => {
  const b = base();
  const mia = con(b, (r) => (r.pasos[1] = "Hacer el pino con comino"));
  const otra = con(b, (r) => (r.pasos[2] = "Armar en la fuente de greda"));
  const j = juntarRecetas(b, mia, otra);
  igual("los dos cambios, sin choque", [j.receta.pasos, j.choques.length], [["Moler el choclo", "Hacer el pino con comino", "Armar en la fuente de greda", "Hornear 40 minutos"], 0]);
});

await caso("agregar al final en los dos y quitar uno", () => {
  const b = base();
  const mia = con(b, (r) => r.pasos.push("Servir con ensalada chilena"));
  const otra = con(b, (r) => {
    r.pasos.push("Dejar reposar 10 minutos");
    r.pasos.splice(0, 1); // quitaron «Moler el choclo»
  });
  const j = juntarRecetas(b, mia, otra);
  igual(
    "quedan los dos pasos nuevos (primero el de aquí) y se fue el quitado",
    j.receta.pasos,
    ["Hacer el pino", "Armar en la fuente", "Hornear 40 minutos", "Servir con ensalada chilena", "Dejar reposar 10 minutos"],
  );
  ok("sin choques", !j.choques.length, j.choques);
});

await caso("el mismo paso de distinta forma", () => {
  const b = base();
  const mia = con(b, (r) => (r.pasos[3] = "Hornear 30 minutos"));
  const otra = con(b, (r) => (r.pasos[3] = "Hornear 45 minutos a 180°"));
  const j = juntarRecetas(b, mia, otra);
  igual("choque «Paso 4»", j.choques.map((c) => [c.clave, c.etiqueta, c.mia, c.otra]), [["pasos:3", "Paso 4", "Hornear 30 minutos", "Hornear 45 minutos a 180°"]]);
  ok("por omisión el de aquí; elegido, el de allá", j.receta.pasos[3] === "Hornear 30 minutos" && juntarRecetas(b, mia, otra, { "pasos:3": "otra" }).receta.pasos[3] === "Hornear 45 minutos a 180°");
  // Aquí se reescribieron dos pasos en uno; allá se corrigió uno de esos dos.
  const junto = con(b, (r) => r.pasos.splice(1, 2, "Hacer el pino y armar en la fuente"));
  const k = juntarRecetas(b, junto, otra.pasos[3] ? con(b, (r) => (r.pasos[2] = "Armar en fuente honda")) : otra);
  ok("varios pasos: un choque «Pasos 2 y 3»", k.choques.length === 1 && k.choques[0].etiqueta === "Pasos 2 y 3", k.choques);
});

await caso("dudas resueltas en los dos equipos", () => {
  const b = base();
  const j = juntarRecetas(b, con(b, (r) => (r.dudas = ["¿Con aceitunas?"])), con(b, (r) => (r.dudas = ["¿Cuánta leche?"])));
  ok("quedan sin dudas (y sin la clave)", !("dudas" in j.receta) && !j.choques.length, j.receta.dudas);
  const k = juntarRecetas(b, con(b, (r) => (r.dudas = ["¿Con aceitunas?"])), copia(b));
  igual("resuelta aquí, intacta allá: queda resuelta", k.receta.dudas, ["¿Con aceitunas?"]);
});

await caso("el audio de una receta dictada", () => {
  const b = con(base(), (r) => (r.dictado = { id: "d1", fecha: "2026-12-01T10:00:00Z" }));
  const sinAudio = con(b, (r) => delete r.dictado);
  ok("borrado allá: se va", !("dictado" in juntarRecetas(b, con(b, (r) => (r.nombre = "x")), sinAudio).receta));
  ok("borrado aquí: se va", !("dictado" in juntarRecetas(b, sinAudio, con(b, (r) => (r.nombre = "x"))).receta));
  ok("nadie lo tocó: queda", juntarRecetas(b, copia(b), copia(b)).receta.dictado?.id === "d1");
});

seccion("Guardar en la lista (ponerReceta): no revive lo borrado");
await caso("ponerReceta", () => {
  const b = base();
  const otraReceta: Receta = { ...base(), id: "rec_otra", nombre: "Cazuela" };
  const mia = con(b, (r) => (r.nombre = "Pastel"));
  const borrada = ponerReceta([otraReceta], mia, { base: b, existia: true });
  ok("editada y borrada en otro equipo: no se agrega y lo dice", borrada.borrada && borrada.lista.length === 1 && borrada.lista[0].id === "rec_otra");
  const revive = ponerReceta([otraReceta], mia, { base: b, existia: true, revivir: true });
  ok("«Guardarla de nuevo»: se agrega", !revive.borrada && revive.lista.some((x) => x.nombre === "Pastel"));
  const nueva = ponerReceta([otraReceta], { ...mia, id: "rec_nueva" }, {});
  ok("una nueva se agrega", nueva.lista.length === 2 && !nueva.borrada);
  const junta = ponerReceta([otraReceta, con(b, (r) => (r.porciones = 2))], mia, { base: b, existia: true });
  ok("existe y cambió allá: se juntan", junta.lista[1].nombre === "Pastel" && junta.lista[1].porciones === 2 && junta.conLoDelOtro);
  ok("la otra receta no se toca", junta.lista[0] === otraReceta);
  // Dictada: la base es el borrador de Gemini; si otro equipo ya la guardó, se juntan las dos revisiones.
  const borrador = con(b, (r) => (r.id = "rec_d1"));
  const otroGuardo = con(borrador, (r) => (ingDe(r, "i_carne")!.cantidad = 450));
  const yo = con(borrador, (r) => (r.nombre = "Pastel de choclo de la Mamá"));
  const d = ponerReceta([otroGuardo], yo, { base: borrador, existia: false });
  ok("dictada guardada en dos equipos: se juntan las correcciones", d.lista.length === 1 && d.lista[0].nombre === "Pastel de choclo de la Mamá" && ingDe(d.lista[0], "i_carne")!.cantidad === 450);
  const dNueva = ponerReceta([], yo, { base: borrador, existia: false });
  ok("dictada que nadie guardó: se agrega", dNueva.lista.length === 1 && !dNueva.borrada);
});

seccion("Dos equipos a la vez contra una nube con versión (como el store: 409 → vuelve a aplicar sobre lo último)");
/** Una nube mínima: guarda la lista con una versión; un guardado con versión vieja recibe 409 y lo último. */
function nube(inicial: Receta[]) {
  let datos = json(inicial);
  let version = 1;
  return {
    leer: () => ({ datos: json(datos), version }),
    guardar(v: number, nuevos: Receta[]): { ok: true } | { ok: false; datos: Receta[]; version: number } {
      if (v !== version) return { ok: false, datos: json(datos), version };
      datos = json(nuevos);
      version++;
      return { ok: true };
    },
  };
}
/** Como lib/store.tsx: aplica fn sobre lo que tiene el equipo; ante 409, sobre lo último (hasta 4 reintentos). */
function actualizar(n: ReturnType<typeof nube>, local: { datos: Receta[]; version: number }, fn: (l: Receta[]) => Receta[]) {
  for (let i = 0; i < 5; i++) {
    const nuevos = fn(local.datos);
    const r = n.guardar(local.version, nuevos);
    if (r.ok) return true;
    local.datos = normalizarGuardado({ recetas: r.datos }, estadoEjemplo().ajustes).recetas;
    local.version = r.version;
  }
  return false;
}
await caso("el segundo en guardar ya no pisa al primero", () => {
  const b = base();
  const n = nube([b]);
  // Los dos abren la receta con la versión 1.
  const equipoA = n.leer();
  const equipoB = n.leer();
  const deA = con(b, (r) => {
    r.nombre = "Pastel de choclo de la Tata";
    ingDe(r, "i_carne")!.cantidad = 600;
  });
  const deB = con(b, (r) => {
    r.pasos.push("Servir caliente");
    ingDe(r, "i_cebolla")!.nota = "en pluma";
  });
  let choquesB: string[] = [];
  ok("A guarda", actualizar(n, equipoA, (l) => ponerReceta(l, limpiarReceta(deA), { base: b, existia: true }).lista));
  ok(
    "B guarda (recibe 409 y vuelve a juntar sobre lo de A)",
    actualizar(n, equipoB, (l) => {
      const p = ponerReceta(l, limpiarReceta(deB), { base: b, existia: true });
      choquesB = p.choques.map((c) => c.clave);
      return p.lista;
    }),
  );
  const final = n.leer().datos[0];
  ok("quedó lo de A", final.nombre === "Pastel de choclo de la Tata" && ingDe(final, "i_carne")!.cantidad === 600, final);
  ok("y lo de B", final.pasos.at(-1) === "Servir caliente" && ingDe(final, "i_cebolla")!.nota === "en pluma", final);
  ok("sin choques", choquesB.length === 0, choquesB);
});

await caso("borrada en un equipo mientras el otro la editaba", () => {
  const b = base();
  const n = nube([b, { ...base(), id: "rec_x", nombre: "Charquicán" }]);
  const equipoA = n.leer();
  const equipoB = n.leer();
  ok("A la borra", actualizar(n, equipoA, (l) => l.filter((x) => x.id !== b.id)));
  let borrada = false;
  ok(
    "B guarda sus cambios",
    actualizar(n, equipoB, (l) => {
      const p = ponerReceta(l, con(b, (r) => (r.nombre = "Pastel")), { base: b, existia: true });
      borrada = p.borrada;
      return p.lista;
    }),
  );
  ok("no revivió (y se avisa)", borrada && !n.leer().datos.some((x) => x.id === b.id) && n.leer().datos.length === 1);
});

await caso("al azar: cambios en campos distintos nunca se pierden", () => {
  let semilla = 7;
  const azar = (n: number) => {
    semilla = (semilla * 1103515245 + 12345) % 2147483648;
    return semilla % n;
  };
  const cambios: ((r: Receta, k: number) => string)[] = [
    (r, k) => ((r.nombre = `Nombre ${k}`), "nombre"),
    (r, k) => ((r.porciones = 2 + k), "porciones"),
    (r, k) => ((r.tiempoMin = 10 + k), "tiempoMin"),
    (r, k) => ((r.nota = `Nota ${k}`), "nota"),
    (r, k) => ((ingDe(r, "i_carne")!.cantidad = 100 + k), "carne"),
    (r, k) => ((ingDe(r, "i_cebolla")!.nota = `nota ${k}`), "cebolla"),
    (r, k) => ((r.pasos[0] = `Paso uno ${k}`), "paso0"),
    (r, k) => ((r.pasos[3] = `Paso cuatro ${k}`), "paso3"),
    (r) => ((r.ingredientes = r.ingredientes.filter((i) => i.id !== "i_albahaca")), "albahaca"),
    (r, k) => (r.ingredientes.push(ing(`i_nuevo${k}`, `Nuevo ${k}`, k + 1)), `nuevo${k}`),
  ];
  let malos = 0;
  for (let vuelta = 0; vuelta < 300; vuelta++) {
    const b = base();
    const a = azar(cambios.length);
    let c = azar(cambios.length);
    if (c === a) c = (c + 1) % cambios.length;
    const mia = copia(b);
    const otra = copia(b);
    cambios[a](mia, 1);
    cambios[c](otra, 2);
    const j = juntarRecetas(b, mia, otra);
    // Lo que queda tiene que tener lo de cada lado: aplicar los dos cambios a la base da lo mismo (en un orden).
    const esperado = copia(b);
    cambios[a](esperado, 1);
    cambios[c](esperado, 2);
    const ordenado = (r: Receta) => ({ ...r, ingredientes: [...r.ingredientes].sort((x, y) => x.id.localeCompare(y.id)) });
    if (j.choques.length || huella(ordenado(j.receta)) !== huella(ordenado(esperado))) {
      malos++;
      if (malos < 3) console.log("  diferencia", a, c, JSON.stringify(j.choques));
    }
  }
  ok("300 pares de cambios distintos: siempre quedan los dos, sin choques", malos === 0, malos);
});

seccion("¿Hay cambios sin guardar? (preguntar antes de cerrar)");
await caso("hayCambiosReceta", () => {
  const nueva: Receta = { id: "rec_n", nombre: "", emoji: "🍲", porciones: 4, ingredientes: [ing("i1", "", null)], pasos: [""] };
  ok("recién abierta: no", !hayCambiosReceta(nueva, copia(nueva)));
  ok("otra fila vacía: no", !hayCambiosReceta(nueva, con(nueva, (r) => (r.ingredientes.push(ing("i2", " ", null)), r.pasos.push("  ")))));
  ok("escribir y borrar: no", !hayCambiosReceta(nueva, con(nueva, (r) => (r.nombre = "  "))));
  ok("un nombre: sí", hayCambiosReceta(nueva, con(nueva, (r) => (r.nombre = "Sopaipillas"))));
  ok("cambiar el ícono: sí", hayCambiosReceta(nueva, con(nueva, (r) => (r.emoji = "🥞"))));
  const b = base();
  ok("guardada sin tocar: no", !hayCambiosReceta(b, copia(b)));
  ok("una porción más: sí", hayCambiosReceta(b, con(b, (r) => (r.porciones = 7))));
  ok("una nota de ingrediente: sí", hayCambiosReceta(b, con(b, (r) => (ingDe(r, "i_carne")!.nota = "posta"))));
});

seccion("Borrar una receta: su nombre queda en los menús pasados y sale de los que vienen");
await caso("quitarRecetaDelPlan", () => {
  const k = claveComida;
  const plan: PlanComidas = {
    [k("2026-12-01", "almuerzo")]: { recetaId: "rec_pastel", porciones: 4, mas: [{ texto: "Arroz" }, null, { texto: "Fruta" }] },
    [k("2026-12-12", "cena")]: { recetaId: "rec_pastel", porciones: 2 },
    [k("2026-12-13", "almuerzo")]: { texto: "Sopa", porciones: 4, mas: [{ recetaId: "rec_pastel" }] },
    [k("2026-12-14", "almuerzo")]: { recetaId: "rec_pastel", porciones: 4 },
    [k("2026-12-15", "almuerzo")]: { recetaId: "rec_otra", porciones: 4, mas: [{ recetaId: "rec_pastel" }, { texto: "Ensalada" }] },
    [k("2026-11-30", "once")]: { texto: "Sopaipillas", porciones: 6 },
  };
  const antes = json(plan);
  const n = quitarRecetaDelPlan(plan, "rec_pastel", { hasta: "2026-12-12", nombre: "Pastel de choclo" });
  igualJSON("no cambia el plan que recibe", plan, antes);
  igualJSON(
    "un día pasado: queda el nombre como texto, en el mismo espacio",
    n[k("2026-12-01", "almuerzo")],
    { texto: "Pastel de choclo", porciones: 4, mas: [{ texto: "Arroz" }, null, { texto: "Fruta" }] },
  );
  igualJSON("hoy: también queda el nombre", n[k("2026-12-12", "cena")], { texto: "Pastel de choclo", porciones: 2 });
  igualJSON("mañana: se quita (el otro espacio queda)", n[k("2026-12-13", "almuerzo")], { texto: "Sopa", porciones: 4 });
  ok("un día que venía sólo con la receta: la comida se quita", !(k("2026-12-14", "almuerzo") in n));
  igualJSON("en otro espacio: se vacía ese espacio y lo demás queda en su lugar", n[k("2026-12-15", "almuerzo")], { recetaId: "rec_otra", porciones: 4, mas: [null, { texto: "Ensalada" }] });
  ok("lo que no tenía la receta queda igual (el mismo objeto)", n[k("2026-11-30", "once")] === plan[k("2026-11-30", "once")]);
  const recetas = new Map<string, Receta>();
  ok("el menú pasado se sigue viendo con su nombre", nombreItem(itemsDe(n[k("2026-12-01", "almuerzo")], "almuerzo")[0]!, recetas) === "Pastel de choclo");
  ok("y ya no apunta a la receta borrada", !JSON.stringify(n).includes("rec_pastel"));
  const viejo = quitarRecetaDelPlan(plan, "rec_pastel");
  ok("sin fecha (como antes): se quita de todos", !JSON.stringify(viejo).includes("rec_pastel") && !JSON.stringify(viejo).includes("Pastel de choclo"));
  const vuelta = normalizarGuardado({ plan: json(n) }, estadoEjemplo().ajustes).plan;
  igualJSON("lo que queda pasa igual por normalizar (lo que trae la nube)", vuelta, json(n));
});

seccion("Buscar por nombre o por ingrediente");
await caso("buscarRecetas", () => {
  const recetas: Receta[] = [
    base(),
    { ...base(), id: "r2", nombre: "Charquicán", ingredientes: [ing("a", "Papas", 1, "kg"), ing("b", "Zapallo", 500), ing("c", "Carne molida", 300)] },
    { ...base(), id: "r3", nombre: "Papas duquesas", ingredientes: [ing("d", "Papa", 1, "kg"), ing("e", "Mantequilla", 50)] },
    { ...base(), id: "r4", nombre: "Cazuela de ave", ingredientes: [ing("f", "Pollo", 1, "kg"), ing("g", "Papas", 4, "unidad"), ing("h", "Zapallo", 300), ing("i", "Choclo", 2, "unidad")] },
  ];
  const nombres = (q: string) => buscarRecetas(recetas, q).map((x) => x.receta.nombre);
  igual("sin búsqueda: todas por nombre", nombres(""), ["Cazuela de ave", "Charquicán", "Papas duquesas", "Pastel de choclo"]);
  igual("«papas»: primero por nombre, después por ingrediente", nombres("papas"), ["Papas duquesas", "Cazuela de ave", "Charquicán"]);
  igual("«papa» encuentra «Papas»", nombres("PAPA"), ["Papas duquesas", "Cazuela de ave", "Charquicán"]);
  igual("sin tildes: «charquican»", nombres("charquican"), ["Charquicán"]);
  igual("dos palabras: en el nombre o en los ingredientes", nombres("cazuela zapallo"), ["Cazuela de ave"]);
  igual("«zapallo choclo»: las que tienen las dos", nombres("zapallo choclo"), ["Cazuela de ave"]);
  igual("lo que lleva, para mostrarlo", buscarRecetas(recetas, "zapallo").map((x) => x.lleva), [["Zapallo"], ["Zapallo"]]);
  ok("por nombre no dice «lleva»", buscarRecetas(recetas, "pastel")[0].lleva === undefined);
  igual("nada", nombres("lasaña"), []);
  // «tres» no se acorta a «tr» (calzaba con «trigo», «trucha»); los plurales cortos sí encuentran el singular.
  const otras: Receta[] = [
    { ...base(), id: "t1", nombre: "Pan de trigo", ingredientes: [ing("t", "Harina", 1, "kg")] },
    { ...base(), id: "t2", nombre: "Torta tres leches", ingredientes: [ing("u", "Leche", 1, "l")] },
    { ...base(), id: "t3", nombre: "Tortilla de trucha", ingredientes: [ing("v", "Trucha", 1, "unidad")] },
    { ...base(), id: "t4", nombre: "Ensalada de frutas", ingredientes: [ing("w", "Uva", 1, "kg"), ing("x", "Ají", 1, "unidad")] },
    { ...base(), id: "t5", nombre: "Sopaipillas", ingredientes: [ing("y", "Pan", 1, "unidad")] },
  ];
  const en = (q: string) => buscarRecetas(otras, q).map((x) => x.receta.nombre);
  igual("«tres» sólo la de tres leches", en("tres"), ["Torta tres leches"]);
  igual("«uvas» encuentra «Uva»", en("uvas"), ["Ensalada de frutas"]);
  igual("«ajíes» encuentra «Ají»", en("ajíes"), ["Ensalada de frutas"]);
  igual("«panes» encuentra «Pan»", en("panes"), ["Pan de trigo", "Sopaipillas"]);
});

seccion("Aviso cuando la foto no se sube");
await caso("mensajeFotoNoSubio", () => {
  ok("sin red: dice que no hay conexión", /no hay conexión/.test(mensajeFotoNoSubio(new SinConexion())));
  const grande = mensajeFotoNoSubio(new Error("La foto es demasiado grande"));
  ok("rechazada por la nube: no dice «no hay conexión» y dice por qué", !/conexión/.test(grande) && /demasiado grande/.test(grande) && /otra foto/.test(grande), grande);
  const tipo = mensajeFotoNoSubio(new Error("Sólo fotos (JPG, PNG, WebP o GIF)"));
  ok("otro formato", !/conexión/.test(tipo) && /JPG/.test(tipo), tipo);
  ok("sin acceso: lo dice", /ya no tiene acceso/.test(mensajeFotoNoSubio(new AccesoRevocado())));
  ok("error sin motivo: no inventa uno", mensajeFotoNoSubio(new Error("No se pudo subir la foto")) === "La nube no aceptó la foto. Prueba con otra foto o quítala para guardar la receta.");
});

seccion("Ventana de dictar");
const dic = (estado: DictadoPublico["estado"], extra: Partial<DictadoPublico> = {}): DictadoPublico =>
  ({ id: "d", estado, creado: "2026-12-01T10:00:00Z", actualizado: "2026-12-01T10:00:00Z", intentos: 0, ...extra }) as DictadoPublico;
const conError = (codigo: CodigoError) => dic("error", { error: { codigo } } as Partial<DictadoPublico>);
await caso("«Intentar de nuevo» con un error del audio mismo pregunta antes", () => {
  igual("formato → intentar_igual", botonesDictado(conError("formato")), ["intentar_igual"]);
  igual("bloqueado → intentar_igual", botonesDictado(conError("bloqueado")), ["intentar_igual"]);
  igual("audio perdido → nada", botonesDictado(conError("audio_perdido")), []);
  igual("se cortó, clave inválida → intentar (sin preguntar)", [botonesDictado(conError("se_corto")), botonesDictado(conError("clave_invalida"))], [["intentar"], ["intentar"]]);
  ok("la pregunta dice que va a dar lo mismo", /lo mismo/.test(TEXTOS.confirmarIntentarIgual) && /Intentar igual/.test(TEXTOS.confirmarIntentarIgual));
});
await caso("el paso de la nube dice lo que pasa de verdad", () => {
  const v = (subida: Parameters<typeof vistaAvance>[0]["subida"], d: DictadoPublico | null = null) => vistaAvance({ enEquipo: true, subida, dictado: d }).nube;
  igual("subiendo: «Subiendo…» y late", v({ e: "subiendo" }), { texto: TEXTOS.subiendo, actual: true });
  igual("nube llena: no dice «Subiendo»", v({ e: "rechazo", motivo: "lleno", mensaje: "Hay 20…" }), { texto: TEXTOS.esperaCupo, actual: false, tono: "espera" });
  igual("sin internet", v({ e: "sin_conexion" }), { texto: TEXTOS.esperaInternet, actual: false, tono: "espera" });
  igual("rechazado", v({ e: "rechazo", motivo: "rechazado", mensaje: "muy grande" }), { texto: TEXTOS.noSubio, actual: false, tono: "alerta" });
  igual("ya en la nube", v({ e: "ok" }, dic("subido")), { texto: TEXTOS.guardadoNube, actual: false });
  igual("ya guardada", v({ e: "rechazo", motivo: "ya_guardada", mensaje: "Ya está" }), { texto: TEXTOS.guardadoNube, actual: false });
  ok("ninguno de los que esperan dice «Subiendo»", ![TEXTOS.esperaCupo, TEXTOS.esperaInternet, TEXTOS.noSubio].some((t) => /Subiendo/.test(t)));
});

seccion("Textos de Recetas");
await caso("estado vacío", () => {
  ok("no manda a «🎙️ Dictar receta» (en el celular el botón dice «🎙️ Dictar»)", !/Dictar receta/.test(TEXTOS.vacio), TEXTOS.vacio);
  ok("nombra ＋ Receta y 🎙️, que están en el celular y en la pared", /＋ Receta/.test(TEXTOS.vacio) && /🎙️/.test(TEXTOS.vacio));
});

fin();
