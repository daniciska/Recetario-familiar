// «📋 Varias recetas»: la revisión antes de guardar (lib/varias.ts). Las tarjetas (una por receta), lo que
// propone la app marcado «sugerido» sin tocar nunca lo escrito, las que ya existen (saltar / nueva / completar),
// las tandas para Gemini, lo que se guarda (recetas normales del esquema 3, sin pasos) y «Deshacer».
//   node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/varias/revision.test.ts
import { normalizarReceta } from "@/lib/datos/normalizar";
import type { Receta } from "@/lib/datos/tipos";
import { generarLista } from "@/lib/compras";
import {
  MAX_NOMBRE,
  MOTIVO_NO_CONOCIDO,
  MOTIVO_NO_PLATO,
  MOTIVO_SIN_NOMBRE,
  TANDA_GEMINI,
  aceptarFila,
  ajustarPorciones,
  aplicarGuardado,
  aplicarSugerencias,
  deshacerVarias,
  filaAIngrediente,
  leerVarias,
  marcarFallo,
  necesitaGemini,
  pedidoDe,
  porAceptar,
  porcionesFamilia,
  quitarCantidadSugerida,
  recetasAGuardar,
  resumenTarjeta,
  sinCantidad,
  sinDudas,
  tandas,
  tarjetasDe,
  textoGuardado,
  type RespuestaReceta,
  type Tarjeta,
} from "@/lib/varias";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

let n = 0;
const nuevoId = (p: string) => `${p}-${++n}`;

const EXISTENTES: Receta[] = [
  {
    id: "r-caz",
    nombre: "Cazuela",
    emoji: "🍲",
    porciones: 4,
    ingredientes: [{ id: "i1", nombre: "Pollo", cantidad: 1, unidad: "unidad", categoria: "Carnes y pescados" }],
    pasos: ["Cocinar."],
  },
];

const PEGADO = [
  "Cazuela: pollo, zapallo, papas", // ya existe
  "Porotos con riendas - 500 g porotos, ¼ zapallo, 200 g tallarines, 1 cebolla",
  "Charquicán", // sólo el nombre
  "Pebre\n- 3 tomates\n- lo que haya de cilantro en la feria, ojalá harto porque a todos les gusta", // una línea dudosa
].join("\n\n");

seccion("1. Tarjetas");
let tarjetas: Tarjeta[] = [];
await caso("tarjetasDe", () => {
  tarjetas = tarjetasDe(leerVarias(PEGADO), EXISTENTES, nuevoId);
  igual("nombres", tarjetas.map((t) => t.nombre), ["Cazuela", "Porotos con riendas", "Charquicán", "Pebre"]);
  const [caz, por, cha, peb] = tarjetas;
  ok("la que ya existe: marcada, sin incluir, «saltar»", caz.existente?.id === "r-caz" && !caz.incluir && caz.siExiste === "saltar", caz);
  ok("con ingredientes: lista", por.estado === "lista" && por.falta === "nada" && por.incluir, por);
  ok("sólo nombre: le faltan ingredientes", cha.falta === "ingredientes" && cha.estado === "pendiente", cha);
  ok("línea dudosa: «lineas»", peb.falta === "lineas" && peb.dudosas.length === 1, peb);
  ok("emoji por nombre", por.emoji === "🫘" && cha.emoji === "🍲", [por.emoji, cha.emoji]);
  ok("porciones: las de arriba (null)", tarjetas.every((t) => t.porciones === null));
  ok("claves distintas", new Set(tarjetas.map((t) => t.clave)).size === 4);
  ok("filas con id", tarjetas.flatMap((t) => t.ingredientes).every((f) => f.id && f.escrito));
});
await caso("necesitaGemini", () => {
  const [caz, por, cha, peb] = tarjetas;
  ok("la que se salta no", !necesitaGemini(caz));
  ok("la lista no", !necesitaGemini(por));
  ok("sólo nombre sí", necesitaGemini(cha));
  ok("dudosa sí", necesitaGemini(peb));
  ok("desmarcada no", !necesitaGemini({ ...cha, incluir: false }));
  ok("la que existe y se completa sí (si le falta)", necesitaGemini({ ...caz, incluir: true, siExiste: "completar", falta: "ingredientes", estado: "pendiente" }));
  ok("después de un fallo se puede reintentar", necesitaGemini(marcarFallo(cha, "x")));
});
await caso("pedidoDe", () => {
  const [, por, cha, peb] = tarjetas;
  igual("sólo nombre", pedidoDe(cha, 6), { clave: cha.clave, nombre: "Charquicán", porciones: 6 });
  igual("dudosa: manda las líneas", pedidoDe(peb, 4).lineas, peb.dudosas);
  igual("cantidades: sólo si se piden", pedidoDe(por, 4).sinCantidad, undefined);
  const conSin = leerVarias("Cazuela: pollo, papas, sal").recetas[0];
  const t = tarjetasDe({ recetas: [conSin], sobran: 0, largo: false, sinUsar: [] }, [], nuevoId)[0];
  igual("sin cantidad (sin «al gusto»)", sinCantidad(t).map((i) => i.nombre), ["Pollo", "Papas"]);
  igual("pedido con cantidades", pedidoDe(t, 4, true).sinCantidad, ["Pollo", "Papas"]);
  ok("porciones de la tarjeta mandan", pedidoDe({ ...cha, porciones: 2 }, 6).porciones === 2);
});
await caso("tandas", () => {
  igual(`de ${TANDA_GEMINI}`, tandas([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]).map((x) => x.length), [5, 5, 2]);
  igual("vacía", tandas([]), []);
});
await caso("porcionesFamilia", () => {
  igual("con familia", porcionesFamilia(5), 5);
  igual("sin familia: 4", porcionesFamilia(0), 4);
  igual("raro: 4", porcionesFamilia(50), 4);
});

seccion("2. Sugerencias de la app (nunca cambia lo escrito)");
await caso("sólo nombre: todo sugerido", () => {
  const cha = tarjetas[2];
  const r: RespuestaReceta = {
    clave: cha.clave,
    ok: true,
    emoji: "🥔",
    ingredientes: [
      { nombre: "Papas", cantidad: 1, unidad: "kg", categoria: "Verduras y frutas", sugerido: true, estimado: true },
      { nombre: "Zapallo", cantidad: 500, unidad: "g", categoria: "Verduras y frutas", sugerido: true, estimado: true },
      { nombre: "Sal", cantidad: null, unidad: "al gusto", categoria: "Condimentos y especias", sugerido: true, estimado: false },
    ],
  };
  const t = aplicarSugerencias(cha, r, nuevoId);
  ok("lista", t.estado === "lista" && t.falta === "nada", t);
  ok("todas marcadas «sugerido»", t.ingredientes.length === 3 && t.ingredientes.every((f) => f.sugerido), t.ingredientes);
  ok("cantidad sugerida marcada (no en «al gusto»)", t.ingredientes[0].cantidadSugerida && !t.ingredientes[2].cantidadSugerida);
  ok("emoji de la app si no había otro", t.emoji === "🥔", t.emoji);
  ok("al guardar: estimado", filaAIngrediente(t.ingredientes[0]).estimado === true && !("sugerido" in filaAIngrediente(t.ingredientes[0])));
  tarjetas[2] = t;
});
await caso("lo escrito nunca cambia", () => {
  const base = tarjetasDe(leerVarias("Cazuela de vacuno: 1 kg de osobuco, papas, sal"), [], nuevoId)[0];
  const antes = JSON.stringify(base.ingredientes);
  const r: RespuestaReceta = {
    clave: base.clave,
    ok: true,
    ingredientes: [
      { nombre: "Osobuco", cantidad: 2, unidad: "kg", categoria: "Carnes y pescados", sugerido: false, estimado: true }, // escrito con cantidad: no se toca
      { nombre: "papa", cantidad: 6, unidad: "unidad", categoria: "Verduras y frutas", sugerido: false, estimado: true }, // escrito sin cantidad: sólo la cantidad
      { nombre: "Sal", cantidad: 1, unidad: "cdta", categoria: "Condimentos y especias", sugerido: false, estimado: true }, // «al gusto»: no se toca
      { nombre: "Choclo", cantidad: 2, unidad: "unidad", categoria: "Verduras y frutas", sugerido: true, estimado: true },
    ],
  };
  const t = aplicarSugerencias(base, r, nuevoId);
  const [oso, pap, sal, cho] = t.ingredientes;
  ok("osobuco igual", oso.cantidad === 1 && oso.unidad === "kg" && !oso.cantidadSugerida, oso);
  ok("papas: nombre como lo escribió, cantidad sugerida", pap.nombre === "Papas" && pap.cantidad === 6 && pap.cantidadSugerida && !pap.sugerido, pap);
  ok("sal sigue al gusto", sal.unidad === "al gusto" && sal.cantidad == null, sal);
  ok("choclo agregado como sugerido", cho?.nombre === "Choclo" && cho.sugerido, cho);
  ok("la tarjeta original no se tocó", JSON.stringify(base.ingredientes) === antes);
  ok("papas y choclo quedan por aceptar; osobuco y sal no", porAceptar(pap) && porAceptar(cho) && !porAceptar(oso) && !porAceptar(sal));
  const papA = aceptarFila(pap);
  ok("aceptar la cantidad: queda 6 con «≈» y sin marcas", papA.cantidad === 6 && papA.estimado === true && !porAceptar(papA) && papA.nombre === "Papas", papA);
  const choA = aceptarFila(cho);
  ok("aceptar un sugerido: queda como ingrediente, la cantidad con «≈»", choA.nombre === "Choclo" && choA.cantidad === 2 && choA.estimado === true && !porAceptar(choA), choA);
  const papQ = quitarCantidadSugerida(pap);
  ok("quitar la cantidad propuesta: vuelve a como estaba escrito", papQ.nombre === "Papas" && papQ.cantidad === null && papQ.unidad === "unidad" && !porAceptar(papQ) && !papQ.estimado, papQ);
  ok("…y se puede volver a pedir la cantidad", sinCantidad({ ...t, ingredientes: [papQ] }).length === 1);
});
await caso("un plato que la app no reconoció no se vuelve a pedir", () => {
  const sola = tarjetasDe(leerVarias("Cosa rica de la Meche"), [], nuevoId)[0];
  const t = marcarFallo(sola, MOTIVO_NO_CONOCIDO);
  ok("no necesita Gemini", !necesitaGemini(t));
  ok("…pero otro fallo (sin conexión) sí", necesitaGemini(marcarFallo(sola, "Sin conexión")));
});
await caso("líneas dudosas: se reemplazan por lo leído", () => {
  const peb = tarjetas[3];
  const r: RespuestaReceta = {
    clave: peb.clave,
    ok: true,
    ingredientes: [{ nombre: "Cilantro", cantidad: 1, unidad: "atado", categoria: "Verduras y frutas", sugerido: false, estimado: true, comoLoDijo: "harto" }],
  };
  const t = aplicarSugerencias(peb, r, nuevoId);
  ok("sin dudosas", t.dudosas.length === 0 && t.falta === "nada", t);
  ok("el tomate escrito sigue primero", t.ingredientes[0].nombre === "Tomates" && t.ingredientes[0].cantidad === 3, t.ingredientes);
  ok("cilantro leído de la línea: no «sugerido», cantidad «≈»", !t.ingredientes[1].sugerido && t.ingredientes[1].cantidadSugerida, t.ingredientes[1]);
  tarjetas[3] = t;
});
await caso("fallo: queda para completar a mano", () => {
  const t = aplicarSugerencias(tarjetas[1], { clave: tarjetas[1].clave, ok: false, motivo: "No se pudo" }, nuevoId);
  ok("fallo con aviso", t.estado === "fallo" && t.aviso === "No se pudo");
  ok("ingredientes intactos", t.ingredientes === tarjetas[1].ingredientes || JSON.stringify(t.ingredientes) === JSON.stringify(tarjetas[1].ingredientes));
});

seccion("3. Guardar");
let guardado: ReturnType<typeof recetasAGuardar>;
await caso("recetasAGuardar con «saltar»", () => {
  guardado = recetasAGuardar(tarjetas, 4, EXISTENTES, nuevoId);
  igual("nuevas", guardado.nuevas.map((r) => r.nombre), ["Porotos con riendas", "Charquicán", "Pebre"]);
  ok("saltada 1 (Cazuela)", guardado.saltadas === 1 && guardado.completadas.length === 0, guardado.saltadas);
  for (const r of guardado.nuevas) {
    const norm = normalizarReceta(JSON.parse(JSON.stringify(r)));
    ok(`«${r.nombre}» es una receta válida (esquema 3) sin pasos`, norm && norm.pasos.length === 0 && norm.ingredientes.length === r.ingredientes.length, norm);
    ok(`«${r.nombre}» sin marcas de la revisión`, r.ingredientes.every((i) => !("sugerido" in i) && !("escrito" in i) && !("cantidadSugerida" in i)));
  }
  ok("porciones de arriba", guardado.nuevas.every((r) => r.porciones === 4));
  igual("texto", textoGuardado(guardado), "Se agregaron 3 recetas");
});
await caso("«agregar como nueva»", () => {
  const t = tarjetas.map((x) => (x.existente ? { ...x, incluir: true, siExiste: "nueva" as const } : x));
  const g = recetasAGuardar(t, 4, EXISTENTES, nuevoId);
  ok("4 nuevas, una Cazuela más", g.nuevas.length === 4 && g.nuevas[0].nombre === "Cazuela" && g.nuevas[0].id !== "r-caz", g.nuevas.map((r) => r.id));
});
await caso("«completar ingredientes»", () => {
  const t = tarjetas.map((x) => (x.existente ? { ...x, incluir: true, siExiste: "completar" as const, porciones: 8 } : x));
  const caz = t[0];
  caz.ingredientes = [
    { ...caz.ingredientes[0] }, // Pollo: ya lo tiene
    { id: "f1", nombre: "Papas", cantidad: 8, unidad: "unidad", categoria: "Verduras y frutas" },
  ];
  const g = recetasAGuardar(t, 4, EXISTENTES, nuevoId);
  ok("una completada", g.completadas.length === 1 && g.nuevas.length === 3, g);
  const d = g.completadas[0].despues;
  ok("agrega sólo lo que falta", d.ingredientes.map((i) => i.nombre).join(",") === "Pollo,Papas", d.ingredientes);
  ok("escalado a sus porciones (8 → 4)", d.ingredientes[1].cantidad === 4, d.ingredientes[1]);
  ok("no toca lo demás", d.pasos[0] === "Cocinar." && d.ingredientes[0].id === "i1");
  igual("texto", textoGuardado(g), "Se agregaron 3 recetas y se completó 1 que ya estaba");
  const lista = aplicarGuardado(EXISTENTES, g);
  ok("lista: 4 recetas, la cazuela cambiada", lista.length === 4 && lista[0].ingredientes.length === 2);
  const des = deshacerVarias(lista, g, new Set());
  ok("deshacer: vuelve a como estaba", des.lista.length === 1 && JSON.stringify(des.lista[0]) === JSON.stringify(EXISTENTES[0]) && des.deshechas === 4, des);
});
await caso("filas sin nombre no se guardan; desmarcadas tampoco", () => {
  const t = tarjetas.map((x, i) => (i === 1 ? { ...x, ingredientes: [...x.ingredientes, { id: "v", nombre: "  ", cantidad: 1, unidad: "unidad" as const, categoria: "Otros" as const }] } : i === 2 ? { ...x, incluir: false } : x));
  const g = recetasAGuardar(t, 4, EXISTENTES, nuevoId);
  ok("sin la desmarcada", g.nuevas.length === 2 && g.saltadas === 2, g);
  ok("sin la fila vacía", g.nuevas[0].ingredientes.every((i) => i.nombre.trim()));
});
await caso("líneas que nadie entendió quedan como dudas de la receta", () => {
  const t = tarjetas.map((x, i) => (i === 1 ? { ...x, dudosas: ["y eso que la abuela le echaba"] } : x));
  const g = recetasAGuardar(t, 4, EXISTENTES, nuevoId);
  igual("dudas", g.nuevas[0].dudas, ["No se entendió: «y eso que la abuela le echaba»"]);
  ok("las demás sin dudas", g.nuevas.slice(1).every((r) => !r.dudas));
  const norm = normalizarReceta(JSON.parse(JSON.stringify(g.nuevas[0])));
  ok("válida en el esquema 3", norm?.dudas?.length === 1, norm);
});

seccion("4. Deshacer");
await caso("deshacer quita las nuevas", () => {
  const lista = aplicarGuardado(EXISTENTES, guardado);
  const d = deshacerVarias(lista, guardado, new Set());
  ok("vuelve a la lista de antes", JSON.stringify(d.lista) === JSON.stringify(EXISTENTES), d);
  ok("3 deshechas", d.deshechas === 3 && d.quedan === 0);
});
await caso("las que ya están en el menú o se editaron se quedan", () => {
  const lista = aplicarGuardado(EXISTENTES, guardado);
  const editada = lista.map((r) => (r.id === guardado.nuevas[1].id ? { ...r, nombre: "Charquicán de la mamá" } : r));
  const d = deshacerVarias(editada, guardado, new Set([guardado.nuevas[0].id]));
  ok("se quita sólo la que sigue igual y no está en el menú", d.deshechas === 1 && d.quedan === 2 && d.lista.length === 3, d);
});


seccion("4b. Arreglos de la revisión (verificadoras)");
await caso("cambiar las porciones después de proponer cantidades las vuelve a calcular (F2)", () => {
  const [t0] = tarjetasDe(leerVarias("Cazuela de prueba: zapallo, papas, choclo, pollo"), [], nuevoId);
  const pedido = pedidoDe(t0, 5, true);
  igual("pide las 4 cantidades para 5", [pedido.porciones, pedido.sinCantidad?.length], [5, 4]);
  const resp: RespuestaReceta = {
    clave: t0.clave,
    ok: true,
    ingredientes: [
      { nombre: "zapallo", cantidad: 500, unidad: "g", categoria: "Verduras y frutas", sugerido: false, estimado: true },
      { nombre: "papas", cantidad: 5, unidad: "unidad", categoria: "Verduras y frutas", sugerido: false, estimado: true },
      { nombre: "choclo", cantidad: 2, unidad: "unidad", categoria: "Verduras y frutas", sugerido: false, estimado: true },
      { nombre: "pollo", cantidad: 1, unidad: "kg", categoria: "Carnes y pescados", sugerido: false, estimado: true },
    ],
  };
  const t = aplicarSugerencias(t0, resp, nuevoId, 5);
  ok("cada cantidad propuesta recuerda para cuántas porciones era", t.ingredientes.every((f) => f.escala?.porciones === 5), t.ingredientes);
  const t8 = ajustarPorciones(t, 8);
  const c = (x: Tarjeta, n: string) => x.ingredientes.find((f) => f.nombre.toLowerCase() === n)?.cantidad;
  igual("para 8: 800 g de zapallo, 8 papas, 3 choclos (½ arriba de 3 no), 1,6 kg de pollo", [c(t8, "zapallo"), c(t8, "papas"), c(t8, "choclo"), c(t8, "pollo")], [800, 8, 3, 1.6]);
  const de5 = ajustarPorciones(t8, 5);
  igual("volver a 5 deja lo propuesto, exacto", [c(de5, "zapallo"), c(de5, "papas"), c(de5, "choclo"), c(de5, "pollo")], [500, 5, 2, 1]);
  // Se guarda con 8 aunque la tarjeta no se haya ajustado en pantalla (la de arriba cambió después).
  const g = recetasAGuardar([t], 8, [], nuevoId);
  const r = g.nuevas[0];
  igual("se guarda para 8 con las cantidades de 8", [r.porciones, r.ingredientes.find((i) => i.nombre.toLowerCase() === "papas")?.cantidad], [8, 8]);
  ok("y quedan con ≈", r.ingredientes.every((i) => i.estimado), r.ingredientes);
  // Lo que escribió la familia no se escala: si cambia la cantidad, deja de recordar la propuesta.
  const escrita = { ...t, ingredientes: t.ingredientes.map((f) => (f.nombre.toLowerCase() === "papas" ? { ...f, cantidad: 3, escala: undefined, cantidadSugerida: undefined } : f)) };
  igual("una cantidad escrita a mano no cambia al cambiar las porciones", c(ajustarPorciones(escrita, 10), "papas"), 3);
  ok("quitar la cantidad propuesta también olvida la escala", !quitarCantidadSugerida(t.ingredientes[0]).escala);
});
await caso("al cambiar porciones, lo propuesto se redondea como en la cocina (ronda 3)", () => {
  const [t0] = tarjetasDe(leerVarias("Humitas"), [], nuevoId);
  const ing = (nombre: string, cantidad: number, unidad: "g" | "atado" | "unidad") => ({ nombre, cantidad, unidad, categoria: "Verduras y frutas" as const, sugerido: true, estimado: true });
  const t = aplicarSugerencias(t0, { clave: t0.clave, ok: true, ingredientes: [ing("Albahaca", 1, "atado"), ing("Papas", 2, "unidad"), ing("Zapallo", 300, "g"), ing("Mantequilla", 50, "g")] }, nuevoId, 4);
  const c = (x: Tarjeta, n: string) => x.ingredientes.find((f) => f.nombre === n)?.cantidad;
  const t5 = ajustarPorciones(t, 5);
  igual("para 5: 1 ½ atado (no 1 ¼), 3 papas (no 2 ½), 400 g (no 380), 75 g (no 60)", [c(t5, "Albahaca"), c(t5, "Papas"), c(t5, "Zapallo"), c(t5, "Mantequilla")], [1.5, 3, 400, 75]);
  const t3 = ajustarPorciones(t, 3);
  igual("para 3: 1 atado, 2 papas, 225 g → 250 g, 37,5 g → 50 g", [c(t3, "Albahaca"), c(t3, "Papas"), c(t3, "Zapallo"), c(t3, "Mantequilla")], [1, 2, 250, 50]);
  igual("en sus propias porciones, exacto", [c(ajustarPorciones(t5, 4), "Albahaca"), c(ajustarPorciones(t5, 4), "Zapallo")], [1, 300]);
});
await caso("lo propuesto con las porciones de la tarjeta, al completar una receta que ya existe (F2)", () => {
  const ex: Receta = { ...EXISTENTES[0], id: "r-caz2", nombre: "Cazuela vieja", porciones: 8, ingredientes: [] };
  const [t0] = tarjetasDe(leerVarias("Cazuela vieja: papas"), [ex], nuevoId);
  const t = aplicarSugerencias(
    { ...t0, siExiste: "completar", incluir: true, porciones: 3 },
    { clave: t0.clave, ok: true, ingredientes: [{ nombre: "papas", cantidad: 3, unidad: "unidad", categoria: "Verduras y frutas", sugerido: false, estimado: true }] },
    nuevoId,
    3,
  );
  const g = recetasAGuardar([t], 4, [ex], nuevoId);
  igual("3 papas para 3 → 8 papas para las 8 porciones de la receta guardada", g.completadas[0]?.despues.ingredientes[0]?.cantidad, 8);
});
await caso("lo que la app no reconoce y venía sólo con el nombre queda sin marcar (F1)", () => {
  const [beso, lentejas] = tarjetasDe(leerVarias("Lo de la tía Marta\n\nLentejas: lentejas, arroz"), [], nuevoId);
  const tb = aplicarSugerencias(beso, { clave: beso.clave, ok: false, motivo: MOTIVO_NO_CONOCIDO }, nuevoId, 4);
  ok("sólo el nombre: sin marcar, con el aviso, y no se vuelve a pedir", !tb.incluir && tb.aviso === MOTIVO_NO_PLATO && !necesitaGemini({ ...tb, incluir: true }), tb);
  igual("no se guarda", recetasAGuardar([tb], 4, [], nuevoId).nuevas.length, 0);
  const tl = aplicarSugerencias({ ...lentejas, dudosas: ["algo raro"], falta: "lineas" }, { clave: lentejas.clave, ok: false, motivo: MOTIVO_NO_CONOCIDO }, nuevoId, 4);
  ok("una con ingredientes escritos sigue marcada", tl.incluir && tl.aviso === MOTIVO_NO_CONOCIDO, tl);
});
await caso("una fila vacía o un nombre larguísimo no rompen «Proponer cantidades» (D1)", () => {
  const [t0] = tarjetasDe(leerVarias("Charquicán: zapallo"), [], nuevoId);
  const t: Tarjeta = {
    ...t0,
    ingredientes: [
      ...t0.ingredientes,
      { id: "vacia", nombre: "   ", cantidad: null, unidad: "unidad", categoria: "Otros" },
      { id: "larga", nombre: "x".repeat(MAX_NOMBRE + 10), cantidad: null, unidad: "unidad", categoria: "Otros" },
      { id: "numeros", nombre: "123", cantidad: null, unidad: "unidad", categoria: "Otros" },
    ],
  };
  igual("sólo se cuenta y se pide el zapallo", [sinCantidad(t).length, pedidoDe(t, 4, true).sinCantidad], [1, ["Zapallo"]]);
});

await caso("una tarjeta que es charla queda sin marcar y no se le pide a la app (ronda 3)", () => {
  // Llega por la planilla (el lector de texto ya la deja fuera) o por «Receta: …»: sin ingredientes y con nombre de charla.
  const ts = tarjetasDe(leerVarias("Gracias abuelita\t\nCarbonada\t\nDe nada mijita, un beso\t"), [], nuevoId);
  igual("nombres", ts.map((t) => t.nombre), ["Gracias abuelita", "Carbonada", "De nada mijita, un beso"]);
  const [g, c, d] = ts;
  ok("«Gracias abuelita»: sin marcar, con el aviso de no-plato y sin Gemini", !g.incluir && g.aviso === MOTIVO_NO_PLATO && g.estado === "fallo" && !necesitaGemini(g), g);
  ok("«De nada mijita, un beso»: igual", !d.incluir && d.aviso === MOTIVO_NO_PLATO && !necesitaGemini(d), d);
  ok("el plato sí se pide", c.incluir && necesitaGemini(c), c);
  ok("si la marcan a mano tampoco se pide (se completa a mano)", !necesitaGemini({ ...g, incluir: true, aviso: MOTIVO_NO_CONOCIDO }));
  igual("sin nube: «Guardar 1 receta», no 3", recetasAGuardar(ts, 4, [], nuevoId).nuevas.map((r) => r.nombre), ["Carbonada"]);
});
await caso("un nombre vacío o sólo con emoji no se pide ni se guarda (ronda 3)", () => {
  const ts = tarjetasDe(leerVarias("Charquicán\nLentejas\nCazuela\nPastel de choclo"), [], nuevoId);
  const emoji = { ...ts[0], nombre: "❤️🍲" };
  const vacio = { ...ts[1], nombre: "  " };
  ok("no van a la tanda de «✨ Completar»", !necesitaGemini(emoji) && !necesitaGemini(vacio) && necesitaGemini(ts[2]) && necesitaGemini(ts[3]));
  igual("no se guardan (la tarjeta dice «Ponle nombre»)", recetasAGuardar([emoji, vacio, ts[2]], 4, [], nuevoId).nuevas.map((r) => r.nombre), ["Cazuela"]);
  ok("el motivo dice qué hacer", /Ponle nombre/.test(MOTIVO_SIN_NOMBRE));
});

// Ronda 3: en el teléfono la revisión era larguísima. Una tarjeta sin nada que revisar se ve plegada, con un
// resumen de una línea; las que tienen dudas, sugerencias, avisos o falta algo se ven abiertas.
await caso("plegar las tarjetas sin dudas (ronda 3)", () => {
  const ts = tarjetasDe(
    leerVarias(
      [
        "Cazuela de vacuno: 1 kg de pollo, 4 papas, zapallo",
        "Charquicán",
        "Pebre\n- 3 tomates\n- lo que haya de cilantro en la feria, ojalá harto porque a todos les gusta",
        "Cazuela: 1 kg de pollo, 1 zapallo",
        "Leche asada: 1 l de leche, 6 huevos, 1 taza de azúcar",
      ].join("\n\n"),
    ),
    EXISTENTES,
    nuevoId,
  );
  igual("nombres", ts.map((t) => t.nombre), ["Cazuela de vacuno", "Charquicán", "Pebre", "Cazuela", "Leche asada"]);
  const [cazuela, charquican, pebre, yaEsta, leche] = ts;
  ok("con todo leído y nada que revisar: plegada", sinDudas(cazuela) && sinDudas(leche), [cazuela, leche]);
  ok("sólo el nombre (falta todo): abierta", !sinDudas(charquican), charquican);
  ok("una línea que no se entendió: abierta", pebre.dudosas.length > 0 && !sinDudas(pebre), pebre.dudosas);
  ok("ya existe (hay que elegir): abierta", !!yaEsta.existente && !sinDudas({ ...yaEsta, incluir: true, siExiste: "nueva" }), yaEsta);
  const conSugerido = { ...cazuela, ingredientes: cazuela.ingredientes.map((f, i) => (i === 2 ? { ...f, cantidad: 500, unidad: "g" as const, cantidadSugerida: true } : f)) };
  ok("con una cantidad sugerida por aceptar: abierta", !sinDudas(conSugerido));
  ok("aceptada la sugerencia: plegada otra vez", sinDudas({ ...conSugerido, ingredientes: conSugerido.ingredientes.map(aceptarFila) }));
  ok("con un aviso (no se pudo completar): abierta", !sinDudas({ ...cazuela, estado: "fallo", aviso: "Sin conexión" }));
  ok("buscando: abierta", !sinDudas({ ...cazuela, estado: "completando" }));
  ok("sin nombre: abierta", !sinDudas({ ...cazuela, nombre: "🍲" }));
  // Ronda 3b: un plato entre los ingredientes puede ser otra receta que el lector juntó: la tarjeta no se pliega
  // (plegada, «3 ingredientes (3 sin cantidad): L…» escondía los platos perdidos).
  const conPlato = { ...cazuela, ingredientes: cazuela.ingredientes.map((f, i) => (i === 1 ? { ...f, nombre: "Ensalada chilena", cantidad: null } : f)) };
  ok("con un plato entre los ingredientes: abierta", !sinDudas(conPlato), conPlato.ingredientes.map((f) => f.nombre));
  ok("«500 g porotos granados» (con cantidad) es un ingrediente: plegada", sinDudas({ ...cazuela, ingredientes: cazuela.ingredientes.map((f, i) => (i === 1 ? { ...f, nombre: "Porotos granados", cantidad: 500, unidad: "g" } : f)) }));
  ok("«Crema de leche» es un ingrediente, no un plato: plegada", sinDudas({ ...cazuela, ingredientes: cazuela.ingredientes.map((f, i) => (i === 1 ? { ...f, nombre: "Crema de leche" } : f)) }));
  // El resumen dice cuántos ingredientes, cuáles y si alguno va sin cantidad.
  igual("resumen", resumenTarjeta(cazuela), "3 ingredientes (1 sin cantidad): Pollo, Papas, Zapallo");
  igual("resumen sin «sin cantidad»", resumenTarjeta(leche), "3 ingredientes: Leche, Huevos, Azúcar");
  igual("resumen de uno", resumenTarjeta({ ...leche, ingredientes: leche.ingredientes.slice(0, 1) }), "1 ingrediente: Leche");
  const conPasos = tarjetasDe(leerVarias("Sopaipillas\nIngredientes:\n500 g de harina\n1 taza de zapallo\nPreparación:\n1. Cocer el zapallo\n2. Amasar"), [], nuevoId)[0];
  igual("resumen con pasos", resumenTarjeta(conPasos), "2 ingredientes: Harina, Zapallo · 2 pasos");
});

seccion("5. Las recetas guardadas sirven en el Menú y en Generar lista");
await caso("generarLista con recetas sin pasos", () => {
  const lista = aplicarGuardado(EXISTENTES, guardado);
  const por = lista.find((r) => r.nombre === "Porotos con riendas")!;
  const plan = { "2026-12-14|almuerzo": { recetaId: por.id, porciones: 8 } };
  const items = generarLista(plan, lista, "2026-12-14");
  const nombres = items.map((i) => i.nombre.toLowerCase());
  ok("porotos en la lista", nombres.some((x) => x.includes("poroto")), items);
  const porotos = items.find((i) => i.nombre.toLowerCase().includes("poroto"));
  ok("escalado ×2 (4 → 8 porciones)", porotos && ((porotos.unidad === "kg" && porotos.cantidad === 1) || (porotos.unidad === "g" && porotos.cantidad === 1000)), porotos);
  ok("dice de qué receta", porotos?.recetas.includes("Porotos con riendas"), porotos);
});

fin();
