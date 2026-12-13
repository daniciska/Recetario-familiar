// 🐾 Regalones: los dibujos (lib/regalonesDibujo.ts y components/RegalonDibujo.tsx) y sus animaciones (app/globals.css).
// Sin navegador: el SVG se arma con react-dom/server (el .tsx lo transpila pruebas/hooks.mjs).
//   cd calendario && node --experimental-transform-types --no-warnings --import ./pruebas/registrar.mjs pruebas/regalones/dibujo.test.ts
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { BANDA_PINGUINO, DibujoRegalon, ESPECIES, NOCHE } from "../../components/RegalonDibujo.tsx";
import { ANIMALES, ANIMO_CORTO, DETALLES, ETAPAS, NOMBRE_ANIMO, type Animo, type Detalle } from "../../lib/regalones";
import { BOCAS, COLOR_NIVEL, EMOJI_ANIMO, OJOS, planDibujo, POSES } from "../../lib/regalonesDibujo";
import { caso, fin, igual, ok, seccion } from "../comidas/comun";

const ANIMOS: Animo[] = ["lleno", "bien", "poca", "sin", "durmiendo"];
const ETAPA_IDS = ETAPAS.map((e) => e.id);
const DETALLE_IDS = DETALLES.map((d) => d.id) as Detalle[];
/** Sin nada, sólo bufanda, y todo. */
const JUEGOS: Detalle[][] = [[], ["bufanda"], DETALLE_IDS];
const REACCIONES = [
  { carino: false, gana: false },
  { carino: true, gana: false },
  { carino: false, gana: true },
];

/** Todas las combinaciones que puede pedir una pantalla. */
function* todas() {
  for (const a of ANIMALES)
    for (const etapa of ETAPA_IDS)
      for (const detalles of JUEGOS) for (const animo of ANIMOS) for (const r of REACCIONES) yield { animal: a.id, etapa, detalles, animo, ...r };
}

seccion("1. Qué se dibuja (planDibujo)");
await caso("nunca triste", () => {
  let n = 0;
  const malos: string[] = [];
  for (const c of todas()) {
    const p = planDibujo(c);
    n++;
    if (!OJOS.includes(p.ojos) || !BOCAS.includes(p.boca) || !POSES.includes(p.pose)) malos.push(`${c.animal}/${c.animo}: ${p.ojos} ${p.boca} ${p.pose}`);
  }
  ok(`${n} combinaciones, todas con ojos, boca y pose de las permitidas (sin boca hacia abajo, lágrimas ni cejas de pena)`, malos.length === 0 && n === 5 * 3 * 3 * 5 * 3, malos);
  igual("las bocas posibles", [...BOCAS], ["sonrisa", "abierta", "bostezo", "tranquila"]);
  igual("los ojos posibles", [...OJOS], ["abiertos", "brillantes", "entrecerrados", "cerrados", "felices"]);
});
await caso("de noche duerme (y no es lo mismo que «sin energía»)", () => {
  const malos: string[] = [];
  for (const c of todas()) {
    const p = planDibujo(c);
    if (c.animo === "durmiendo") {
      if (!(p.noche && p.gorroDormir && !p.gorroLana && p.pose === "dormido" && p.ojos === "cerrados" && p.zetas === 2 && !p.cama)) malos.push(`durmiendo ${JSON.stringify(c)}`);
    } else if (p.noche || p.gorroDormir || p.pose === "dormido") malos.push(`de día con cosas de noche ${JSON.stringify(c)}`);
    if (c.animo === "sin" && !c.gana && !(p.cama && p.pose === "acostado" && !p.noche)) malos.push(`sin energía sin camita ${JSON.stringify(c)}`);
    if (p.cama && c.animo !== "sin") malos.push(`camita fuera de «sin» ${JSON.stringify(c)}`);
  }
  ok("durmiendo: cielo de noche, gorro de dormir, sentado con la cabeza ladeada y 2 «z»; sin energía: acostado en su camita de día", malos.length === 0, malos.slice(0, 5));
  const dormido = planDibujo({ animal: "pudu", etapa: "cria", detalles: [], animo: "durmiendo" });
  const sin = planDibujo({ animal: "pudu", etapa: "cria", detalles: [], animo: "sin" });
  ok("se distinguen a simple vista (fondo, pose y gorro)", dormido.noche !== sin.noche && dormido.pose !== sin.pose && dormido.gorroDormir !== sin.gorroDormir);
});
await caso("los estados de día", () => {
  const p = (animo: Animo, extra = {}) => planDibujo({ animal: "zorro", etapa: "joven", detalles: [], animo, ...extra });
  ok("lleno: salta con brillitos y ojos brillantes", p("lleno").movimiento === "saltar" && p("lleno").chispas && p("lleno").ojos === "brillantes");
  ok("bien: respira, sonríe, ojos abiertos", p("bien").movimiento === "respirar" && p("bien").boca === "sonrisa" && p("bien").ojos === "abiertos");
  ok("poca: lento, bosteza, ojos con sueño", p("poca").movimiento === "lento" && p("poca").boca === "bostezo" && p("poca").ojos === "entrecerrados");
  ok("sin: descansa (ojos cerrados, boca tranquila, 1 «z»)", p("sin").ojos === "cerrados" && p("sin").boca === "tranquila" && p("sin").zetas === 1);
  ok("cariño: corazones y se alegra (también con poca energía)", p("poca", { carino: true }).corazones && p("poca", { carino: true }).ojos === "felices" && !p("poca").corazones);
  ok("cariño sin energía: abre un ojito y sonríe, sin despertar del todo", p("sin", { carino: true }).ojos === "entrecerrados" && p("sin", { carino: true }).boca === "sonrisa" && p("sin", { carino: true }).cama);
  ok("cariño de noche: sigue durmiendo, sonríe", p("durmiendo", { carino: true }).ojos === "cerrados" && p("durmiendo", { carino: true }).boca === "sonrisa");
  ok("gana energía: rayitos y salta", p("bien", { gana: true }).rayos && p("bien", { gana: true }).movimiento === "saltar" && !p("bien").rayos);
});
await caso("lo que gana se ve", () => {
  const malos: string[] = [];
  for (const c of todas()) {
    const p = planDibujo(c);
    const tiene = (d: Detalle) => c.detalles.includes(d);
    if (p.bufanda !== tiene("bufanda") || p.copihue !== tiene("copihue")) malos.push(`bufanda/copihue ${JSON.stringify(c)}`);
    if (p.gorroLana !== (tiene("gorro") && c.animo !== "durmiendo")) malos.push(`gorro ${JSON.stringify(c)}`);
  }
  ok("bufanda y copihue siempre; el gorro de lana salvo durmiendo (ahí va el de dormir)", malos.length === 0, malos.slice(0, 5));
});

seccion("2. El SVG");
await caso("todas las combinaciones se dibujan", () => {
  let n = 0;
  const malos: string[] = [];
  for (const c of todas()) {
    const p = planDibujo(c);
    const svg = renderToStaticMarkup(createElement(DibujoRegalon, { ...c, carino: c.carino ? 1 : null }));
    n++;
    const tiene = (pieza: string) => svg.includes(`data-pieza="${pieza}"`);
    const fallas = [
      !svg.startsWith("<svg") && "no empieza con <svg",
      !svg.includes('viewBox="0 0 120 120"') && "viewBox",
      / id="/.test(svg) && "tiene id (se repetiría con varios en la pantalla)",
      /<text\b/.test(svg) && "tiene <text>",
      !svg.includes('aria-hidden="true"') && "sin aria-hidden (la tarjeta ya lo describe)",
      !svg.includes(`data-animal="${c.animal}"`) && "data-animal",
      !svg.includes(`data-etapa="${c.etapa}"`) && "data-etapa",
      !svg.includes(`data-animo="${c.animo}"`) && "data-animo",
      !svg.includes(`data-pose="${p.pose}"`) && "data-pose",
      !svg.includes(`data-ojos="${p.ojos}"`) && "data-ojos",
      !svg.includes(`data-boca="${p.boca}"`) && "data-boca",
      !svg.includes(`reg-mov-${p.movimiento}`) && "movimiento",
      tiene("bufanda") !== p.bufanda && "bufanda",
      tiene("gorro") !== p.gorroLana && "gorro de lana",
      tiene("copihue") !== p.copihue && "copihue",
      tiene("gorro-dormir") !== p.gorroDormir && "gorro de dormir",
      tiene("cama") !== p.cama && "camita",
      svg.includes("reg-corazon") !== p.corazones && "corazones",
      svg.includes("reg-rayo") !== p.rayos && "rayitos",
      svg.includes("reg-cielo") !== p.noche && "cielo de noche",
      svg.includes('class="reg-zeta') !== p.zetas > 0 && "zetas",
      /NaN|undefined/.test(svg) && "NaN o undefined en el dibujo",
    ].filter(Boolean);
    if (fallas.length) malos.push(`${c.animal}/${c.etapa}/${c.animo}${c.carino ? "/cariño" : ""}${c.gana ? "/gana" : ""}: ${fallas.join(", ")}`);
  }
  ok(`${n} dibujos: sin id ni texto, con sus datos y lo que corresponde (bufanda, gorros, copihue, camita, corazones, rayitos, noche)`, malos.length === 0, malos.slice(0, 6));
});
await caso("cada animal es distinto", () => {
  ok("hay un dibujo para cada uno de los 5 animales", ANIMALES.every((a) => ESPECIES[a.id]) && Object.keys(ESPECIES).length === 5);
  const svgs = ANIMALES.map((a) => renderToStaticMarkup(createElement(DibujoRegalon, { animal: a.id, etapa: "adulto", animo: "bien" })).replace(/data-animal="[^"]+"/, ""));
  ok("ningún par de animales se dibuja igual", new Set(svgs).size === 5);
  const etapas = ETAPA_IDS.map((e) => renderToStaticMarkup(createElement(DibujoRegalon, { animal: "pudu", etapa: e, animo: "bien" })).replace(/data-etapa="[^"]+"/, ""));
  ok("cría, joven y adulto se ven distintos", new Set(etapas).size === 3);
  const fondos = new Set(ANIMALES.map((a) => ESPECIES[a.id].fondo));
  ok("cada uno en su lugar: bosque, cordillera y mar", ["bosque", "cordillera", "mar"].every((f) => fondos.has(f as never)));
});
await caso("con título se anuncia como imagen", () => {
  const svg = renderToStaticMarkup(createElement(DibujoRegalon, { animal: "pinguino", etapa: "cria", animo: "poca", titulo: "Pingüi, pingüino de Humboldt" }));
  ok('role="img" y aria-label', svg.includes('role="img"') && svg.includes('aria-label="Pingüi, pingüino de Humboldt"') && !svg.includes("aria-hidden"));
});
await caso("un cariño nuevo vuelve a empezar la animación", () => {
  // `carino` es un número distinto en cada toque: la clave del grupo cambia y React lo vuelve a montar.
  const a = renderToStaticMarkup(createElement(DibujoRegalon, { animal: "monito", etapa: "joven", animo: "bien", carino: 1 }));
  const b = renderToStaticMarkup(createElement(DibujoRegalon, { animal: "monito", etapa: "joven", animo: "bien", carino: 2 }));
  ok("los dos con corazones y la reacción «reg-carino»", a.includes("reg-carino") && b.includes("reg-carino") && a.includes("reg-corazon"));
});

await caso("el pingüino no se ve enojado (verificadora: la banda blanca parecía cejas fruncidas)", () => {
  // La banda es un aro: empieza y termina en la coronilla (y < 32), lejos de los ojos (en (52, 45) y (68, 45)).
  const nums = (BANDA_PINGUINO.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const inicio = [nums[0], nums[1]];
  const final = nums.slice(-2);
  ok("empieza y termina sobre la coronilla, en el mismo punto (un aro, sin puntas)", inicio[1] < 32 && final[1] < 32 && inicio[0] === final[0] && inicio[1] === final[1], { inicio, final });
  const ojos = [
    [52, 45],
    [68, 45],
  ];
  const lejos = [inicio, final].every(([x, y]) => ojos.every(([ox, oy]) => Math.hypot(x - ox, y - oy) > 12));
  ok("sin extremos cerca de los ojos", lejos);
  const cabeza = renderToStaticMarkup(createElement("svg", null, ESPECIES.pinguino.cabeza("joven")));
  ok("la cabeza usa esa banda", cabeza.includes(`d="${BANDA_PINGUINO}"`));
  const mancha = /<ellipse cx="60" cy="([\d.]+)" rx="([\d.]+)" ry="([\d.]+)" fill="#f2a0ad"/.exec(cabeza);
  ok("la mancha rosada es chica (no parece una mueca)", !!mancha && Number(mancha[2]) <= 6.5 && Number(mancha[3]) <= 3.3, mancha?.[0]);
  for (const animo of ["bien", "sin", "durmiendo"] as const) {
    const svg = renderToStaticMarkup(createElement(DibujoRegalon, { animal: "pinguino", etapa: "cria", animo }));
    ok(`pico cerrado (${animo}) sin raya clara (parecía dientes)`, !svg.includes("#d6d3dc"));
  }
});
await caso("el cielo de noche queda dentro de su círculo y las «z» no tapan la luna", () => {
  // El fondo es un círculo de r 56 centrado en (60, 62).
  const dentro = (x: number, y: number, r: number) => Math.hypot(x - 60, y - 62) + r <= 56;
  const { c, corte, d } = NOCHE.luna;
  ok("la luna (todo su círculo) queda dentro del cielo", dentro(c.cx, c.cy, c.r), Math.hypot(c.cx - 60, c.cy - 62) + c.r);
  ok("las estrellas y los puntitos también", [...NOCHE.estrellas, ...NOCHE.puntos].every(([x, y, r]) => dentro(x, y, r)));
  // Las puntas de la medialuna están en los dos círculos (el de la luna y el del corte).
  const puntas = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  const [x1, y1] = [puntas[0], puntas[1]];
  const [x2, y2] = [puntas[7], puntas[8]];
  const en = (x: number, y: number, k: { cx: number; cy: number; r: number }) => Math.abs(Math.hypot(x - k.cx, y - k.cy) - k.r) < 0.05;
  ok("la medialuna: sus puntas están donde se cruzan la luna y el corte", en(x1, y1, c) && en(x1, y1, corte) && en(x2, y2, c) && en(x2, y2, corte), { x1, y1, x2, y2 });
  ok("ya no hay un círculo «tapador» del color del cielo (asomaba fuera del cielo)", !renderToStaticMarkup(createElement(DibujoRegalon, { animal: "pudu", etapa: "cria", animo: "durmiendo" })).includes('cx="96.5"'));
  // Cada «z» es un cuadrado de lado 2t (más el grosor del trazo): ninguno toca el círculo de la luna ni sale del cielo.
  const zetas = NOCHE.zetas.map(([x, y, t]) => ({ x, y, t: t + 1 }));
  const tocaLuna = zetas.filter(({ x, y, t }) => {
    const px = Math.max(x - t, Math.min(c.cx, x + t));
    const py = Math.max(y - t, Math.min(c.cy, y + t));
    return Math.hypot(px - c.cx, py - c.cy) < c.r + 0.5;
  });
  ok("las «z» no tocan la luna", tocaLuna.length === 0, tocaLuna);
  ok("las «z» quedan dentro del cielo", zetas.every(({ x, y, t }) => [[x - t, y - t], [x + t, y - t], [x - t, y + t], [x + t, y + t]].every(([a, b]) => dentro(a, b, 0))));
  const svg = renderToStaticMarkup(createElement(DibujoRegalon, { animal: "monito", etapa: "joven", animo: "durmiendo" }));
  ok("el dibujo de noche usa esas «z»", svg.includes(`M ${NOCHE.zetas[0][0] - 2.6} ${NOCHE.zetas[0][1] - 2.6}`) && svg.includes(NOCHE.luna.d));
});

seccion("3. Animaciones y textos");
await caso("se apagan con «reducir movimiento»", () => {
  const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  /** Las reglas de primer nivel (y las de dentro de cada @media), con el @media donde están. */
  const reglas: { selector: string; cuerpo: string; media: string }[] = [];
  const recorrer = (texto: string, media: string) => {
    let i = 0;
    while (i < texto.length) {
      const abre = texto.indexOf("{", i);
      if (abre < 0) break;
      const selector = texto.slice(i, abre).trim();
      let prof = 1;
      let j = abre + 1;
      while (j < texto.length && prof > 0) {
        if (texto[j] === "{") prof++;
        else if (texto[j] === "}") prof--;
        j++;
      }
      const cuerpo = texto.slice(abre + 1, j - 1);
      if (selector.startsWith("@media") || selector.startsWith("@supports") || selector.startsWith("@layer")) recorrer(cuerpo, `${media} ${selector}`.trim());
      else reglas.push({ selector, cuerpo, media });
      i = j;
    }
  };
  recorrer(css, "");
  const conAnimacion = reglas.filter((r) => /\.reg-/.test(r.selector) && /(^|[;\s])animation(-name)?\s*:/.test(r.cuerpo));
  ok("hay animaciones de los regalones", conAnimacion.length >= 10, conAnimacion.length);
  const fuera = conAnimacion.filter((r) => !/prefers-reduced-motion:\s*no-preference/.test(r.media));
  ok("todas dentro de @media (prefers-reduced-motion: no-preference)", fuera.length === 0, fuera.map((r) => r.selector));
  const usadas = new Set(conAnimacion.flatMap((r) => [...r.cuerpo.matchAll(/animation:\s*([\w-]+)/g)].map((m) => m[1])));
  const definidas = new Set([...css.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]));
  const faltan = [...usadas].filter((k) => !definidas.has(k));
  ok("cada animación tiene su @keyframes", faltan.length === 0, faltan);
  const transiciones = reglas.filter((r) => /\.reg-/.test(r.selector) && /transition\s*:/.test(r.cuerpo) && !/prefers-reduced-motion/.test(r.media));
  ok("tampoco hay transiciones sueltas", transiciones.length === 0, transiciones.map((r) => r.selector));
  const noche = reglas.filter((r) => /\[data-tema="?noche"?\][^{]*\.reg-/.test(r.selector));
  ok("los dibujos tienen colores de noche (línea, fondo, suelo)", noche.length >= 5, noche.length);
});
await caso("textos cortos y nunca tristes", () => {
  const prohibidas = /trist|llor|enferm|muer|muri|se va\b|se fue|abandon|hambre|tamagotchi|huevo/i;
  const textos = [...Object.values(ANIMO_CORTO), ...Object.values(NOMBRE_ANIMO)];
  ok("sin palabras tristes", textos.every((t) => !prohibidas.test(t)), textos.filter((t) => prohibidas.test(t)));
  ok("los cortos caben en una tarjeta chica (≤ 11 letras)", Object.values(ANIMO_CORTO).every((t) => [...t].length <= 11), ANIMO_CORTO);
  ok("cada ánimo con su emoji, texto corto y largo", ANIMOS.every((a) => EMOJI_ANIMO[a] && ANIMO_CORTO[a] && NOMBRE_ANIMO[a]));
  ok("cuatro colores de barra distintos (siempre van con el número)", new Set(Object.values(COLOR_NIVEL)).size === 4);
  ok("«durmiendo» y «sin energía» se dicen distinto", ANIMO_CORTO.durmiendo !== ANIMO_CORTO.sin && EMOJI_ANIMO.durmiendo !== EMOJI_ANIMO.sin);
});

fin();
