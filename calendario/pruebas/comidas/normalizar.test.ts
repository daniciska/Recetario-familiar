// normalizar.ts → plan(): lo guardado antes de los espacios se lee igual que antes, el formato nuevo
// (primer espacio en la raíz + `mas`) se conserva y lo dañado se repara sin caerse.
import { normalizarGuardado, normalizarRespaldo } from "@/lib/datos/normalizar";
import { estadoEjemplo } from "@/lib/ejemplo";
import { itemsDe } from "@/lib/comidas";
import { revincularAlimentos } from "@/lib/respaldo";
import type { Alimento, PlanComidas } from "@/lib/datos/tipos";
import { planViejo } from "./viejo";
import { caso, fin, igual, igualJSON, json, ok, seccion } from "./comun";

const base = estadoEjemplo().ajustes;
const plan = (x: unknown): PlanComidas => normalizarGuardado({ plan: x }, base).plan;

/** Un plan como lo guardaba la versión anterior (un ítem por comida), con sus rarezas. */
const VIEJO = {
  "2026-11-09|almuerzo": { recetaId: "rec_charquican", porciones: 4 },
  "2026-11-09|colacion": { texto: "Manzana y yogur", porciones: 2 },
  "2026-11-10|almuerzo": { recetaId: "rec_cazuela", texto: undefined, porciones: 4.4 },
  "2026-11-11|cena": { recetaId: "rec_porotos", porciones: 0 },
  "2026-11-12|once": { texto: "  ", porciones: 4 }, // vacío: no queda
  "2026-11-13|merienda": { texto: "No es un tipo", porciones: 4 }, // clave rara: no queda
  "2026-11-14|almuerzo": "dañado",
  "2026-11-15|almuerzo": { texto: "Donde la abuela 👵" }, // sin porciones
};

seccion("Lo guardado antes de los espacios");
await caso("viejo", () => {
  igual("se lee exactamente igual que con el normalizar anterior", plan(VIEJO), planViejo(VIEJO));
  igualJSON("y queda guardado igual (sin la clave mas)", plan(VIEJO), planViejo(VIEJO));
  ok("ninguna comida trae mas", Object.values(plan(VIEJO)).every((c) => !("mas" in c)));
  const p = plan(VIEJO);
  igual("cada comida queda en su primer espacio (almuerzo)", itemsDe(p["2026-11-09|almuerzo"], "almuerzo"), [{ recetaId: "rec_charquican" }, null, null, null]);
  igual("colación: el texto en el primero de 3", itemsDe(p["2026-11-09|colacion"], "colacion"), [{ texto: "Manzana y yogur" }, null, null]);
  ok("porciones reparadas como antes (4.4 → 4, 0 → 1, sin valor → 4)", p["2026-11-10|almuerzo"].porciones === 4 && p["2026-11-11|cena"].porciones === 1 && p["2026-11-15|almuerzo"].porciones === 4);
});

seccion("Formato nuevo");
await caso("nuevo", () => {
  const nuevo = {
    "2026-11-09|almuerzo": { recetaId: "rec_charquican", porciones: 4, mas: [null, { texto: "Ensalada" }, { recetaId: "rec_flan" }] },
    "2026-11-09|desayuno": { texto: "Pan con palta", porciones: 4, mas: [{ texto: "Plátano" }, { texto: "Leche" }, { texto: "Té" }] },
    "2026-11-10|cena": { porciones: 3, mas: [{ texto: "Arroz" }] }, // primer espacio vacío
  };
  igual("se conserva tal cual", plan(nuevo), {
    "2026-11-09|almuerzo": { recetaId: "rec_charquican", texto: undefined, porciones: 4, mas: [null, { texto: "Ensalada" }, { recetaId: "rec_flan" }] },
    "2026-11-09|desayuno": { recetaId: undefined, texto: "Pan con palta", porciones: 4, mas: [{ texto: "Plátano" }, { texto: "Leche" }, { texto: "Té" }] },
    "2026-11-10|cena": { recetaId: undefined, texto: undefined, porciones: 3, mas: [{ texto: "Arroz" }] },
  });
  igualJSON("ida y vuelta por JSON", plan(json(plan(nuevo))), nuevo);
  igual("normalizar dos veces da lo mismo", plan(plan(nuevo)), plan(nuevo));
});

seccion("Dañado o raro");
await caso("dañado", () => {
  const raro = {
    a: 1,
    "2026-11-09|almuerzo": { recetaId: "r1", porciones: 4, mas: "no es lista" },
    "2026-11-09|cena": { recetaId: "r1", porciones: 4, mas: [5, "texto", { recetaId: 7 }, { texto: "  " }, {}, { texto: "Fruta", extra: 1 }, null, null] },
    "2026-11-10|cena": { porciones: 4, mas: [null, {}, { texto: "" }] }, // nada de nada: se quita
    "2026-11-11|cena": { porciones: 4, mas: Array.from({ length: 30 }, (_, i) => ({ texto: `x${i}` })) },
    "2026-11-12|cena": { texto: "Sopa", porciones: 4, mas: [] },
  };
  const p = plan(raro);
  igual("mas que no es lista: se ignora", p["2026-11-09|almuerzo"], { recetaId: "r1", texto: undefined, porciones: 4 });
  igual("ítems dañados → vacíos; campos extra fuera; vacíos del final fuera", p["2026-11-09|cena"].mas, [null, null, null, null, null, { texto: "Fruta" }]);
  ok("comida sin nada en ningún espacio: se quita", !("2026-11-10|cena" in p));
  ok("máximo 12 ítems por comida", p["2026-11-11|cena"].mas!.length === 11, p["2026-11-11|cena"].mas!.length);
  ok("mas vacío: sin la clave", !("mas" in p["2026-11-12|cena"]));
  ok("no se cae con cualquier cosa", [null, 3, "x", [], [1, 2]].every((x) => Object.keys(plan(x)).length === 0));
});

seccion("Respaldo");
await caso("respaldo", () => {
  const e = estadoEjemplo();
  const r = normalizarRespaldo(json(e), base);
  ok("el respaldo con el formato nuevo se carga", "estado" in r);
  if ("estado" in r) igualJSON("el plan del ejemplo (con varios ítems) vuelve igual", r.estado.plan, e.plan);
  ok("el ejemplo tiene comidas con varios ítems", Object.values(e.plan).some((c) => (c.mas?.length ?? 0) >= 2));
});

// Ronda 3: las porciones del plan no tenían tope (1e9 rompía la lista de compras) y los ids repetidos sólo se
// arreglaban en recetas y compras: dos eventos, tareas o premios con el mismo id se editaban juntos.
seccion("Topes e ids repetidos");
await caso("porciones del plan y ids únicos", () => {
  const p = plan({
    "2026-11-09|almuerzo": { recetaId: "r1", porciones: 1e9 },
    "2026-11-09|cena": { texto: "Sopa", porciones: 101.4 },
    "2026-11-10|cena": { texto: "Sopa", porciones: 100 },
    "2026-11-11|cena": { texto: "Sopa", porciones: -3 },
  });
  igual("1e9 porciones → 100", p["2026-11-09|almuerzo"].porciones, 100);
  igual("101,4 → 100", p["2026-11-09|cena"].porciones, 100);
  igual("100 se queda", p["2026-11-10|cena"].porciones, 100);
  igual("negativo → 1", p["2026-11-11|cena"].porciones, 1);
  const e = estadoEjemplo();
  const crudo = json({
    ...e,
    eventos: [e.eventos[0], { ...e.eventos[1], id: e.eventos[0].id }],
    tareas: [e.tareas[0], { ...e.tareas[1], id: e.tareas[0].id }],
    premios: [e.premios[0], { ...e.premios[1], id: e.premios[0].id }],
  });
  for (const [nombre, n] of [["guardado", normalizarGuardado(crudo, base)], ["respaldo", (normalizarRespaldo(crudo, base) as { estado: ReturnType<typeof estadoEjemplo> }).estado]] as const) {
    for (const c of ["eventos", "tareas", "premios"] as const) {
      const l = n[c] as { id: string; titulo?: string; nombre?: string }[];
      igual(`${nombre}: ${c} siguen siendo 2`, l.length, 2);
      ok(`${nombre}: ${c} con ids distintos`, new Set(l.map((x) => x.id)).size === 2, l.map((x) => x.id));
      igual(`${nombre}: ${c}: el primero conserva su id`, l[0].id, (crudo[c] as { id: string }[])[0].id);
    }
  }
  // Lo mismo guardado da los mismos ids cada vez que se lee (con la nube se vuelve a leer a cada rato).
  igualJSON("los ids nuevos son estables", normalizarGuardado(crudo, base).eventos.map((x) => x.id), normalizarGuardado(json(crudo), base).eventos.map((x) => x.id));
  const tres = normalizarGuardado({ premios: [{ ...e.premios[0], id: "p" }, { ...e.premios[1], id: "p" }, { ...e.premios[0], id: "p-2" }] }, base).premios.map((x) => x.id);
  igual("un «-2» que ya existe no se repite", tres, ["p", "p-3", "p-2"]);
});

// Ronda 3: un respaldo de antes de los alimentos de la casa (esquema 2) guardó el menú sin `alimentoId` (un
// equipo viejo lo descarta y deja sólo el nombre en `texto`). Al cargarlo, «Yogur» vuelve a su alimento por el
// nombre, como el agua vuelve a «No se compra».
seccion("Respaldo viejo: los alimentos del menú");
await caso("revincularAlimentos", () => {
  const alimentos: Alimento[] = [
    { id: "ali-yogur", nombre: "Yogur", emoji: "🥛", categoria: "Lácteos y huevos", porPersona: 1, unidad: "unidad" },
    { id: "ali-pan", nombre: "Pan amasado", emoji: "🍞", categoria: "Panadería", porPersona: 2, unidad: "unidad" },
    { id: "ali-te-1", nombre: "Té", emoji: "🍵", categoria: "Despensa", porPersona: 1, unidad: "unidad" },
    { id: "ali-te-2", nombre: "te", emoji: "🍵", categoria: "Despensa", porPersona: 1, unidad: "unidad" },
  ];
  const viejo: PlanComidas = {
    "2026-12-12|once": { texto: "Yogur", porciones: 4, mas: [{ texto: "  pan  AMASADO " }, null, { texto: "Pan" }, { recetaId: "r1", texto: "Yogur" }] },
    "2026-12-12|desayuno": { texto: "Té", porciones: 2 },
    "2026-12-12|almuerzo": { recetaId: "r1", porciones: 4 },
    "2026-12-12|cena": { texto: "Yogur", alimentoId: "otro", porciones: 4 },
  };
  const antes = JSON.stringify(viejo);
  const r = revincularAlimentos(viejo, alimentos);
  igualJSON("el primer espacio vuelve a su alimento", r["2026-12-12|once"].alimentoId, "ali-yogur");
  igualJSON("en «mas», sin tildes ni mayúsculas ni espacios de más", r["2026-12-12|once"].mas?.[0], { texto: "  pan  AMASADO ", alimentoId: "ali-pan" });
  igualJSON("un espacio vacío sigue vacío", r["2026-12-12|once"].mas?.[1], null);
  igualJSON("otro nombre («Pan» no es «Pan amasado») queda como texto", r["2026-12-12|once"].mas?.[2], { texto: "Pan" });
  igualJSON("con receta no se toca", r["2026-12-12|once"].mas?.[3], { recetaId: "r1", texto: "Yogur" });
  ok("dos alimentos con el mismo nombre: no se adivina", !r["2026-12-12|desayuno"].alimentoId, r["2026-12-12|desayuno"]);
  igualJSON("una receta queda igual", r["2026-12-12|almuerzo"], viejo["2026-12-12|almuerzo"]);
  igualJSON("un alimento que ya tenía se conserva", r["2026-12-12|cena"].alimentoId, "otro");
  igual("no cambia lo que recibe", JSON.stringify(viejo), antes);
  igualJSON("sin alimentos, igual", revincularAlimentos(viejo, []), viejo);
});

fin();
