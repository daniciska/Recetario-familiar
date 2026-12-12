// Agregar a Compras sin repetir (lib/comprasAgregar.ts): lo mismo por comprar se junta o se avisa.
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/compras/agregar.test.ts
import { agregarSinRepetir, anotadoAMano, avisoAgregar, avisoAMano, igualesPorComprar, reponer } from "@/lib/comprasAgregar";
import type { ItemCompra, Unidad } from "@/lib/datos/tipos";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

let n = 0;
const item = (nombre: string, cantidad: number | null = null, unidad: Unidad = "unidad", extra: Partial<ItemCompra> = {}): ItemCompra => ({
  id: `c${n++}`,
  nombre,
  cantidad,
  unidad,
  categoria: "Otros",
  comprado: false,
  origen: "manual",
  ...extra,
});
const cant = (l: readonly ItemCompra[], nombre: string) => l.filter((c) => c.nombre === nombre).map((c) => `${c.cantidad ?? "-"} ${c.unidad}`);

seccion("Nada igual: se agrega al final");
await caso("nuevo", () => {
  const l = [item("Leche", 1, "l")];
  const r = agregarSinRepetir(l, item("Pan"));
  ok("tipo nuevo, al final y sin tocar lo demás", r.tipo === "nuevo" && r.lista.length === 2 && r.lista[1].nombre === "Pan" && r.lista[0] === l[0]);
  ok("sin aviso", avisoAgregar(r, "pan") === null);
  ok("la lista original no cambia", l.length === 1);
});

seccion("El mismo nombre escrito distinto cuenta como igual");
await caso("nombres", () => {
  const l = [item("Papas", 2, "kg"), item("Plátano"), item("Té")];
  ok("«papa» = «Papas»", igualesPorComprar(l, "papa").length === 1);
  ok("«PLATANOS» = «Plátano» (tildes y plural)", igualesPorComprar(l, "PLATANOS").length === 1);
  ok("«te» = «Té»", igualesPorComprar(l, "te").length === 1);
  ok("«pan» no es «Pan de molde»", igualesPorComprar([item("Pan de molde")], "pan").length === 0);
});

seccion("Escrito a mano: se junta");
await caso("sumar", () => {
  const l = [item("Papas", 2, "kg"), item("Pan")];
  const r = agregarSinRepetir(l, item("papas", 1, "kg"));
  ok("2 kg + 1 kg = 3 kg en el mismo ítem (mismo id y lugar)", r.tipo === "sumado" && r.lista.length === 2 && r.lista[0].id === l[0].id && r.lista[0].cantidad === 3 && r.lista[0].unidad === "kg", r);
  igual("el aviso", avisoAgregar(r, "1 kg papas"), "«Papas» ya estaba en la lista: lo junté y ahora dice 3 kg.");
  ok("guarda cómo estaba (para deshacer)", r.tipo === "sumado" && r.antes.cantidad === 2);

  const g = agregarSinRepetir([item("Harina", 1, "kg")], item("harina", 500, "g"));
  igual("1 kg + 500 g = 1,5 kg", g.tipo === "sumado" && cant(g.lista, "Harina"), ["1.5 kg"]);
  const g2 = agregarSinRepetir([item("Harina", 500, "g")], item("harina", 1, "kg"));
  igual("500 g + 1 kg = 1,5 kg (pasa a la unidad grande)", g2.tipo === "sumado" && cant(g2.lista, "Harina"), ["1.5 kg"]);
  const g3 = agregarSinRepetir([item("Queso", 200, "g")], item("queso", 300, "g"));
  igual("200 g + 300 g = 500 g", g3.tipo === "sumado" && cant(g3.lista, "Queso"), ["500 g"]);
  const ml = agregarSinRepetir([item("Crema", 600, "ml")], item("crema", 400, "ml"));
  igual("600 ml + 400 ml = 1 l", ml.tipo === "sumado" && cant(ml.lista, "Crema"), ["1 l"]);
  const dec = agregarSinRepetir([item("Jamón", 0.1, "kg")], item("jamon", 0.2, "kg"));
  igual("0,1 + 0,2 kg = 0,3 (sin 0,30000000000000004)", dec.tipo === "sumado" && cant(dec.lista, "Jamón"), ["0.3 kg"]);
  const u = agregarSinRepetir([item("Huevos", 6)], item("huevos", 12));
  igual("6 + 12 huevos = 18", u.tipo === "sumado" && cant(u.lista, "Huevos"), ["18 unidad"]);
});

await caso("sin cantidad", () => {
  const l = [item("Pan")];
  const r = agregarSinRepetir(l, item("pan"));
  ok("«pan» dos veces: no se agrega otro", r.tipo === "ya-esta" && r.item.id === l[0].id && !r.sePuedeIgual, r);
  igual("aviso sin ofrecer agregar igual", avisoAgregar(r, "pan"), "«Pan» ya está en la lista.");
  const r2 = agregarSinRepetir([item("Papas", 2, "kg")], item("papas"));
  ok("«papas» sin cantidad cuando ya hay 2 kg: no cambia nada", r2.tipo === "ya-esta" && r2.item.cantidad === 2 && !r2.sePuedeIgual);
  igual("…y dice cuánto hay", avisoAgregar(r2, "papas"), "«Papas» ya está en la lista (2 kg).");
  const r3 = agregarSinRepetir([item("Papas")], item("papas", 2, "kg"));
  ok("«papas» sin cantidad + «2 kg papas»: toma la cantidad", r3.tipo === "sumado" && r3.lista.length === 1 && r3.item.cantidad === 2 && r3.item.unidad === "kg");
});

await caso("otra unidad", () => {
  const l = [item("Tomates", 1, "kg")];
  const r = agregarSinRepetir(l, item("tomates", 4));
  ok("1 kg + 4 unidades: no se junta, se avisa y se ofrece agregar igual", r.tipo === "ya-esta" && r.sePuedeIgual && r.item.id === l[0].id, r);
  igual("el aviso", avisoAgregar(r, "4 tomates"), "«Tomates» ya está en la lista (1 kg). ¿Agrego igual «4 tomates»?");
});

seccion("Del menú: no se toca (Generar lista lo rehace), se avisa");
await caso("menu", () => {
  const delMenu = item("Leche", 1, "l", { origen: "menu", semana: "2026-12-07", detalle: "Flan" });
  const r = agregarSinRepetir([delMenu], item("leche"));
  ok("«leche» sin cantidad: ya está, sin agregar igual", r.tipo === "ya-esta" && r.item === delMenu && !r.sePuedeIgual);
  igual("el aviso dice que es del menú", avisoAgregar(r, "leche"), "«Leche» ya está en la lista (1 litro, del menú).");
  const r2 = agregarSinRepetir([delMenu], item("leche", 2, "l"));
  ok("«2 l leche»: no se suma al del menú, se ofrece agregar igual", r2.tipo === "ya-esta" && r2.sePuedeIgual && r2.item.cantidad === 1);
  const r3 = agregarSinRepetir([delMenu, item("Leche", 1, "l")], item("leche", 1, "l"));
  ok("si además hay uno a mano, se suma a ése", r3.tipo === "sumado" && r3.lista.length === 2 && r3.lista[0] === delMenu && r3.lista[1].cantidad === 2);
});

seccion("Lo del carro o lo sacado no cuenta");
await caso("carro", () => {
  const enCarro = item("Pan", null, "unidad", { comprado: true });
  const r = agregarSinRepetir([enCarro], item("pan"));
  ok("en el carro: hace falta otra vez, se agrega", r.tipo === "nuevo" && r.lista.length === 2 && !r.lista[1].comprado);
  const oculto = item("Leche", 1, "l", { origen: "menu", semana: "2026-12-07", comprado: true, oculto: true });
  const r2 = agregarSinRepetir([oculto], item("leche"));
  ok("sacado (oculto): se agrega", r2.tipo === "nuevo" && r2.lista.length === 2);
});

seccion("Deshacer: reponer lo quitado o sacado");
await caso("reponer", () => {
  const a = item("A"), b = item("B"), c = item("C", null, "unidad", { comprado: true }), d = item("D", 1, "l", { comprado: true, origen: "menu", semana: "2026-12-07" });
  const antes = [a, b, c, d];
  const sinB = antes.filter((x) => x.id !== b.id);
  igual("quitar B y deshacer: B vuelve a su lugar", reponer(sinB, antes, new Set([b.id])).map((x) => x.nombre), ["A", "B", "C", "D"]);
  // «Sacar comprados»: C se borra, D (del menú de esta semana) se oculta; mientras tanto otro equipo agregó E.
  const e = item("E");
  const sacado = [a, b, { ...d, oculto: true }, e];
  const r = reponer(sacado, antes, new Set([c.id, d.id]));
  igual("deshacer «Sacar comprados»: C vuelve y D vuelve a la vista; E se queda", r.map((x) => `${x.nombre}${x.oculto ? "(oculto)" : ""}`), ["A", "B", "C", "D", "E"]);
  ok("D vuelve tal cual estaba (comprado, del menú)", r.find((x) => x.id === d.id)?.comprado === true && r.find((x) => x.id === d.id)?.origen === "menu");
  igual("si lo que le seguía ya no está, va al final", reponer([a], [a, b, c], new Set([b.id])).map((x) => x.nombre), ["A", "B"]);
  igual("si ya está (otro equipo lo repuso), no se duplica", reponer(antes, antes, new Set([b.id])).length, 4);
});

seccion("«Generar lista» (Menú): avisa lo mismo anotado a mano, sin juntarlo");
await caso("a mano", () => {
  const l = [
    item("Papas", 1.5, "kg"),
    item("Leche", 1, "l", { origen: "menu", semana: "2026-12-07" }),
    item("Arroz", 1, "kg", { comprado: true }),
    item("Sal"),
  ];
  igual("«papa» del menú encuentra «Papas» escrita a mano", anotadoAMano(l, "papa")?.nombre, "Papas");
  igual("el aviso dice cuánto, con coma", avisoAMano(anotadoAMano(l, "Papas")!), "✍️ ya está en la lista (a mano, 1,5 kg)");
  igual("sin cantidad, sólo «a mano»", avisoAMano(anotadoAMano(l, "sal")!), "✍️ ya está en la lista (a mano)");
  ok("lo que vino del menú no cuenta como «a mano»", anotadoAMano(l, "leche") === undefined);
  ok("lo que ya está en el carro no cuenta", anotadoAMano(l, "arroz") === undefined);
  ok("otro nombre no calza", anotadoAMano(l, "camote") === undefined);
});

fin();
