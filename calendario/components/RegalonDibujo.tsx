// 🐾 Regalones: el dibujo (SVG propio, hecho aquí, sin imágenes de afuera). Cinco animales chilenos de frente, con
// estilo de cuento: pudú, chinchilla, pingüino de Humboldt, zorro chilote y monito del monte. Cada uno en su lugar
// (bosque, cordillera o mar), que de noche es un cielo con luna y estrellas.
//
// Qué se dibuja lo decide lib/regalonesDibujo.ts (planDibujo): ojos, boca, pose, camita, gorros, rayitos… Nunca está
// triste: con poca energía bosteza, sin energía descansa acostado en su camita de musgo y de noche duerme con gorro.
// Crece (cría, joven, adulto: más grande, el pudú con cuernitos, el pingüino con su banda en el pecho) y luce lo que
// gana (bufanda, gorro de lana chilote, flor de copihue).
//
// Las animaciones son CSS (app/globals.css, «.reg-…») y sólo corren con prefers-reduced-motion: no-preference.
// Sin ids (puede haber varios en la misma pantalla) y sin texto: quien lo usa pone la etiqueta.

import type { ReactNode } from "react";
import type { AnimalRegalon } from "@/lib/datos/tipos";
import type { Animo, Detalle, Etapa } from "@/lib/regalones";
import { planDibujo, type Boca, type Ojos, type PlanDibujo, type Pose } from "@/lib/regalonesDibujo";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

/** Contorno (su color cambia con el tema: .reg-l en globals.css). */
const L = { className: "reg-l", strokeWidth: 1.6, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const Lf = (w: number) => ({ ...L, strokeWidth: w });

type Fondo = "bosque" | "cordillera" | "mar";

interface Especie {
  fondo: Fondo;
  /** Lo que va detrás del cuerpo (la cola). */
  detras?: (e: Etapa) => ReactNode;
  /** Cuerpo, guata y patas (acostado no se ven las patas). */
  cuerpo: (e: Etapa, pose: Pose) => ReactNode;
  /** Orejas, cabeza, hocico y nariz (sin ojos ni boca). */
  cabeza: (e: Etapa) => ReactNode;
  cara: {
    /** Alto de los ojos, su distancia al centro y su tamaño. */
    y: number;
    dx: number;
    rx: number;
    ry: number;
    /** Alto de la boca. */
    boca: number;
    /** Mejillas: distancia al centro y alto. */
    mejilla: [number, number];
    /** Color de los ojos cerrados (claro si van sobre pelo oscuro). */
    cerrado?: string;
    /** Un círculo claro detrás de cada ojo (el pingüino, de cara negra). */
    fondoOjo?: string;
    /** En vez de boca, pico. */
    pico?: boolean;
  };
  cuello: { y: number; ancho: number };
  coronilla: { y: number; ancho: number };
  flor: { x: number; y: number; giro: number };
  centroCabeza: [number, number];
}

// ---------- Pudú: el ciervo más chico, café rojizo, orejas redondas; la cría con pintitas, el adulto con cuernitos ----------

const PUDU_PELO = "#a8643a";
const PUDU: Especie = {
  fondo: "bosque",
  cuerpo: (e, pose) => (
    <>
      <ellipse cx={60} cy={84} rx={21} ry={19} fill={PUDU_PELO} {...L} />
      <ellipse cx={60} cy={89.5} rx={12} ry={12.5} fill="#e6bd94" />
      {e === "cria" && (
        <g fill="#f8ead8">
          {[
            [45.5, 79, 2.2],
            [49.5, 72, 1.7],
            [45, 88, 1.6],
            [74.5, 79, 2.2],
            [70.5, 72, 1.7],
            [75, 88, 1.6],
          ].map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
        </g>
      )}
      {pose !== "acostado" && (
        <>
          <ellipse cx={51.5} cy={102} rx={5.8} ry={3.9} fill="#4b3326" {...L} />
          <ellipse cx={68.5} cy={102} rx={5.8} ry={3.9} fill="#4b3326" {...L} />
        </>
      )}
    </>
  ),
  cabeza: (e) => (
    <>
      {/* cuernitos: nubes en el joven, puntas cortas en el adulto (asoman por los lados del gorro) */}
      {e === "adulto" && (
        <g>
          <path d="M 52 37 L 47.5 21.5 M 68 37 L 72.5 21.5" fill="none" {...Lf(5)} />
          <path d="M 52 37 L 47.5 21.5 M 68 37 L 72.5 21.5" fill="none" stroke="#7b5538" strokeWidth={2.8} strokeLinecap="round" />
        </g>
      )}
      {e === "joven" && (
        <g>
          <circle cx={52} cy={33.4} r={2.7} fill="#7b5538" {...Lf(1.2)} />
          <circle cx={68} cy={33.4} r={2.7} fill="#7b5538" {...Lf(1.2)} />
        </g>
      )}
      <ellipse cx={38.5} cy={44} rx={11.5} ry={6.4} transform="rotate(-24 38.5 44)" fill={PUDU_PELO} {...L} />
      <ellipse cx={39.5} cy={44.6} rx={7} ry={3.4} transform="rotate(-24 39.5 44.6)" fill="#f0b3a2" />
      <ellipse cx={81.5} cy={44} rx={11.5} ry={6.4} transform="rotate(24 81.5 44)" fill={PUDU_PELO} {...L} />
      <ellipse cx={80.5} cy={44.6} rx={7} ry={3.4} transform="rotate(24 80.5 44.6)" fill="#f0b3a2" />
      <ellipse cx={60} cy={50} rx={20} ry={18} fill={PUDU_PELO} {...L} />
      {/* el mechoncito de la frente */}
      <path d="M 55.5 34 Q 60 27.5 64.5 34 Q 60 31.6 55.5 34 Z" fill="#7a4426" />
      <ellipse cx={60} cy={59.2} rx={9.6} ry={7.2} fill="#e6bd94" />
      <ellipse cx={60} cy={55.8} rx={4.4} ry={3.1} fill="#2d2024" />
      <ellipse cx={58.7} cy={54.9} rx={1.3} ry={0.8} fill="#fff" opacity={0.7} />
    </>
  ),
  cara: { y: 48, dx: 9.5, rx: 3.5, ry: 4.3, boca: 62.6, mejilla: [14.5, 55.5] },
  cuello: { y: 67.5, ancho: 30 },
  coronilla: { y: 35.5, ancho: 28 },
  flor: { x: 30.5, y: 40.5, giro: -32 },
  centroCabeza: [60, 50],
};

// ---------- Chinchilla: gris, orejas redondas grandes, bigotes y cola tupida ----------

const CHIN_PELO = "#a9afb8";
const CHINCHILLA: Especie = {
  fondo: "cordillera",
  detras: (e) => {
    const d = "M 74 97 C 94 99 99 82 94 70 C 91 63 85 62 83 66";
    const w = e === "cria" ? 10 : 12.5;
    return (
      <>
        <path d={d} fill="none" {...Lf(w + 3.2)} />
        <path d={d} fill="none" stroke="#8f959e" strokeWidth={w} strokeLinecap="round" />
        <path d="M 89 92 Q 93 89 95 84 M 93 80 Q 96 76 95.5 72" fill="none" stroke="#7d838c" strokeWidth={1.2} strokeLinecap="round" />
      </>
    );
  },
  cuerpo: (_e, pose) => (
    <>
      <ellipse cx={60} cy={85} rx={21} ry={18.5} fill={CHIN_PELO} {...L} />
      <ellipse cx={60} cy={90} rx={13} ry={12} fill="#eef0f2" />
      {pose !== "acostado" && (
        <>
          <ellipse cx={53.5} cy={80.5} rx={3.9} ry={3.1} fill="#cdd1d7" {...Lf(1.2)} />
          <ellipse cx={66.5} cy={80.5} rx={3.9} ry={3.1} fill="#cdd1d7" {...Lf(1.2)} />
          <ellipse cx={51} cy={102} rx={6.6} ry={3.7} fill="#c3c7ce" {...L} />
          <ellipse cx={69} cy={102} rx={6.6} ry={3.7} fill="#c3c7ce" {...L} />
        </>
      )}
    </>
  ),
  cabeza: () => (
    <>
      <circle cx={41} cy={31.5} r={12.5} fill={CHIN_PELO} {...L} />
      <circle cx={41.5} cy={32.5} r={8} fill="#f3bfc8" />
      <circle cx={79} cy={31.5} r={12.5} fill={CHIN_PELO} {...L} />
      <circle cx={78.5} cy={32.5} r={8} fill="#f3bfc8" />
      <ellipse cx={60} cy={52} rx={20.5} ry={17.5} fill={CHIN_PELO} {...L} />
      <ellipse cx={55} cy={58.6} rx={5.7} ry={4.4} fill="#eef0f2" />
      <ellipse cx={65} cy={58.6} rx={5.7} ry={4.4} fill="#eef0f2" />
      <path d="M 57.8 55.4 L 62.2 55.4 L 60 58 Z" fill="#e88b9b" stroke="#e88b9b" strokeWidth={1} strokeLinejoin="round" />
      <g stroke="#6b707a" strokeWidth={0.9} strokeLinecap="round">
        <path d="M 50.5 57.5 L 37.5 54.5" />
        <path d="M 50.5 60.2 L 37.5 61.5" />
        <path d="M 69.5 57.5 L 82.5 54.5" />
        <path d="M 69.5 60.2 L 82.5 61.5" />
      </g>
    </>
  ),
  cara: { y: 49.5, dx: 9, rx: 4.1, ry: 4.7, boca: 61.4, mejilla: [14.5, 55] },
  cuello: { y: 68.5, ancho: 30 },
  coronilla: { y: 37, ancho: 25 },
  flor: { x: 33.5, y: 23.5, giro: -18 },
  centroCabeza: [60, 52],
};

// ---------- Pingüino de Humboldt: negro y blanco, banda blanca que rodea la cara, rosado junto al pico y
// la banda negra del pecho (más marcada cuando crece) ----------

const NEGRO = "#2c3140";
const BLANCO = "#fbfbfd";
/** La banda blanca de la cara del pingüino de Humboldt (pruebas/regalones/dibujo.test.ts revisa que no tenga puntas junto a los ojos). */
export const BANDA_PINGUINO =
  "M 60 30.6 C 50 30.2 42.4 35 41.6 43 C 40.6 52 46 59 52 62.6 Q 60 65.6 68 62.6 C 74 59 79.4 52 78.4 43 C 77.6 35 70 30.2 60 30.6";
const PINGUINO: Especie = {
  fondo: "mar",
  cuerpo: (e, pose) => (
    <>
      <ellipse cx={38} cy={78} rx={6} ry={15} transform="rotate(16 38 78)" fill={NEGRO} {...L} />
      <ellipse cx={82} cy={78} rx={6} ry={15} transform="rotate(-16 82 78)" fill={NEGRO} {...L} />
      <ellipse cx={60} cy={76.5} rx={23.5} ry={28.5} fill={NEGRO} {...L} />
      <ellipse cx={60} cy={84} rx={16.5} ry={20} fill={BLANCO} />
      {e !== "cria" && (
        <path
          d="M 45.8 97 C 43 81 50.5 70.5 60 70.5 C 69.5 70.5 77 81 74.2 97"
          fill="none"
          stroke={e === "adulto" ? NEGRO : "#626879"}
          strokeWidth={e === "adulto" ? 3.6 : 2.4}
          strokeLinecap="round"
        />
      )}
      {e === "adulto" && (
        <g fill={NEGRO}>
          <circle cx={55} cy={88} r={1.2} />
          <circle cx={65.5} cy={91.5} r={1} />
          <circle cx={58.6} cy={96} r={0.9} />
        </g>
      )}
      {pose !== "acostado" && (
        <>
          <ellipse cx={51} cy={104} rx={7} ry={3.4} fill="#d98c99" {...L} />
          <ellipse cx={69} cy={104} rx={7} ry={3.4} fill="#d98c99" {...L} />
        </>
      )}
    </>
  ),
  cabeza: (e) => (
    <>
      {e === "cria" && <path d="M 54.5 29.8 q 2.8 -6.5 5.5 -0.6 q 2.8 -6.5 5.5 0.6" fill="none" stroke={NEGRO} strokeWidth={2.6} strokeLinecap="round" />}
      <circle cx={60} cy={46} r={19} fill={NEGRO} {...L} />
      {/* la banda blanca: un aro que nace en la coronilla, rodea la cara por los lados y se junta en la garganta.
          Sin puntas junto a los ojos (con puntas que suben desde el pico se leían como cejas de enojo). */}
      <path d={BANDA_PINGUINO} fill="none" stroke={BLANCO} strokeWidth={3.4} strokeLinecap="round" />
      <ellipse cx={60} cy={52.4} rx={6.4} ry={3.2} fill="#f2a0ad" />
    </>
  ),
  cara: { y: 45, dx: 8, rx: 3, ry: 3.6, boca: 52, mejilla: [13, 56], pico: true, fondoOjo: BLANCO },
  cuello: { y: 64.5, ancho: 34 },
  coronilla: { y: 31, ancho: 29 },
  flor: { x: 40, y: 31, giro: -42 },
  centroCabeza: [60, 46],
};

// ---------- Zorro chilote (zorro de Darwin): gris oscuro, cara chica, orejas y patas cortas color óxido ----------

const ZORRO_PELO = "#585c66";
const ZORRO_CLARO = "#e0d9ce";
const ZORRO: Especie = {
  fondo: "bosque",
  detras: (e) => {
    const d = "M 70 99 C 88 105 101 97 99 84 C 98 77 92 75 88.5 79";
    const w = e === "cria" ? 10 : 13;
    return (
      <>
        <path d={d} fill="none" {...Lf(w + 3.2)} />
        <path d={d} fill="none" stroke="#464951" strokeWidth={w} strokeLinecap="round" />
      </>
    );
  },
  cuerpo: (_e, pose) => (
    <>
      <ellipse cx={60} cy={86} rx={20} ry={17} fill={ZORRO_PELO} {...L} />
      <ellipse cx={60} cy={84.5} rx={9} ry={11} fill={ZORRO_CLARO} />
      {pose !== "acostado" && (
        <>
          <rect x={48.5} y={92} width={9} height={12.5} rx={4.5} fill="#9c5c40" {...L} />
          <rect x={62.5} y={92} width={9} height={12.5} rx={4.5} fill="#9c5c40" {...L} />
        </>
      )}
    </>
  ),
  cabeza: () => (
    <>
      <path d="M 43 39 L 40.5 19 L 56 31 Z" fill={ZORRO_PELO} {...L} />
      <path d="M 44.6 35.4 L 43.2 24.6 L 52.4 31.4 Z" fill="#b5704f" />
      <path d="M 77 39 L 79.5 19 L 64 31 Z" fill={ZORRO_PELO} {...L} />
      <path d="M 75.4 35.4 L 76.8 24.6 L 67.6 31.4 Z" fill="#b5704f" />
      <path d="M 39 45 C 39 34 49 29.5 60 29.5 C 71 29.5 81 34 81 45 C 81 54 72 61 60 66.5 C 48 61 39 54 39 45 Z" fill={ZORRO_PELO} {...L} />
      <path d="M 51.5 51 Q 60 48.4 68.5 51 Q 67 61 60 65.4 Q 53 61 51.5 51 Z" fill={ZORRO_CLARO} />
      <ellipse cx={60} cy={56.8} rx={3.6} ry={2.6} fill="#1f1b1e" />
      <ellipse cx={58.9} cy={56} rx={1.1} ry={0.7} fill="#fff" opacity={0.6} />
    </>
  ),
  cara: { y: 44.5, dx: 9, rx: 3.3, ry: 4, boca: 60.4, mejilla: [14, 51.5], cerrado: "#efe9df" },
  cuello: { y: 67, ancho: 27 },
  coronilla: { y: 33, ancho: 26 },
  flor: { x: 36.5, y: 30.5, giro: -24 },
  centroCabeza: [60, 46],
};

// ---------- Monito del monte: chiquitito, ojos grandes con antifaz, orejas redondas y cola enrollada ----------

const MONITO_PELO = "#9e8f83";
const MONITO_CLARO = "#f1eadf";
const MONITO: Especie = {
  fondo: "bosque",
  detras: () => {
    const d = "M 71 98 C 90 101 99 86 92 77 C 87 71 79 75 82 81.5 C 84.5 86 90.5 83.5 88.5 79.5";
    return (
      <>
        <path d={d} fill="none" {...Lf(8.2)} />
        <path d={d} fill="none" stroke="#8b7c70" strokeWidth={5} strokeLinecap="round" />
      </>
    );
  },
  cuerpo: (_e, pose) => (
    <>
      <ellipse cx={60} cy={86} rx={18.5} ry={17.5} fill={MONITO_PELO} {...L} />
      <ellipse cx={60} cy={89.5} rx={10.5} ry={11} fill={MONITO_CLARO} />
      {pose !== "acostado" && (
        <>
          <ellipse cx={53.5} cy={81.5} rx={3.5} ry={2.8} fill="#f1b9b4" {...Lf(1.2)} />
          <ellipse cx={66.5} cy={81.5} rx={3.5} ry={2.8} fill="#f1b9b4" {...Lf(1.2)} />
          <ellipse cx={52} cy={102.5} rx={5.8} ry={3.5} fill="#f1b9b4" {...L} />
          <ellipse cx={68} cy={102.5} rx={5.8} ry={3.5} fill="#f1b9b4" {...L} />
        </>
      )}
    </>
  ),
  cabeza: () => (
    <>
      <circle cx={43.5} cy={37} r={7.6} fill={MONITO_PELO} {...L} />
      <circle cx={43.8} cy={37.6} r={4.4} fill="#ebb7b1" />
      <circle cx={76.5} cy={37} r={7.6} fill={MONITO_PELO} {...L} />
      <circle cx={76.2} cy={37.6} r={4.4} fill="#ebb7b1" />
      <ellipse cx={60} cy={52} rx={20} ry={18} fill={MONITO_PELO} {...L} />
      <ellipse cx={60} cy={57.5} rx={13.5} ry={10.2} fill={MONITO_CLARO} />
      <ellipse cx={51.5} cy={50} rx={7.4} ry={7} fill="#6a5448" />
      <ellipse cx={68.5} cy={50} rx={7.4} ry={7} fill="#6a5448" />
      <ellipse cx={60} cy={58.6} rx={2.7} ry={1.9} fill="#e39a9f" />
    </>
  ),
  cara: { y: 50, dx: 8.5, rx: 4.6, ry: 5, boca: 61.8, mejilla: [13.5, 60.5], cerrado: "#f3ede6" },
  cuello: { y: 68.5, ancho: 26 },
  coronilla: { y: 36, ancho: 26 },
  flor: { x: 37.5, y: 33, giro: -20 },
  centroCabeza: [60, 52],
};

export const ESPECIES: Readonly<Record<AnimalRegalon, Especie>> = { pudu: PUDU, chinchilla: CHINCHILLA, pinguino: PINGUINO, zorro: ZORRO, monito: MONITO };

// ---------- Cara ----------

const OSCURO = "#241d2a";

function Ojo({ x, y, c, ojos }: { x: number; y: number; c: Especie["cara"]; ojos: Ojos }) {
  const { rx, ry } = c;
  const linea = c.cerrado ?? OSCURO;
  switch (ojos) {
    case "abiertos":
      return (
        <g className="reg-parpadeo">
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={OSCURO} />
          <circle cx={x + rx * 0.35} cy={y - ry * 0.38} r={rx * 0.42} fill="#fff" />
        </g>
      );
    case "brillantes":
      return (
        <g>
          <ellipse cx={x} cy={y} rx={rx * 1.08} ry={ry * 1.12} fill={OSCURO} />
          <circle cx={x + rx * 0.35} cy={y - ry * 0.4} r={rx * 0.46} fill="#fff" />
          <circle cx={x - rx * 0.38} cy={y + ry * 0.45} r={rx * 0.22} fill="#fff" />
        </g>
      );
    case "entrecerrados":
      // Con sueño: el párpado baja hasta la mitad y queda una media luna de ojo abajo. El borde del párpado es una
      // curva hacia abajo (relajada): ni recto (aburrido), ni inclinado (enojado o pena), y sin cejas.
      return (
        <g>
          <path d={`M ${x - rx} ${y + ry * 0.05} Q ${x} ${y + ry * 0.62} ${x + rx} ${y + ry * 0.05} A ${rx} ${ry * 0.92} 0 0 1 ${x - rx} ${y + ry * 0.05} Z`} fill={OSCURO} />
          <path d={`M ${x - rx - 1.1} ${y - ry * 0.05} Q ${x} ${y + ry * 0.66} ${x + rx + 1.1} ${y - ry * 0.05}`} fill="none" stroke={linea} strokeWidth={1.9} strokeLinecap="round" />
        </g>
      );
    case "cerrados":
      // ‿ : dormido, tranquilo.
      return <path d={`M ${x - rx} ${y - 0.5} Q ${x} ${y + ry * 1.05} ${x + rx} ${y - 0.5}`} fill="none" stroke={linea} strokeWidth={1.9} strokeLinecap="round" />;
    case "felices":
      // ^ : contento.
      return <path d={`M ${x - rx - 0.3} ${y + ry * 0.4} Q ${x} ${y - ry * 1.15} ${x + rx + 0.3} ${y + ry * 0.4}`} fill="none" stroke={linea} strokeWidth={2.1} strokeLinecap="round" />;
  }
}

const BOCA = "#3b2a33";
function Boca({ y, boca }: { y: number; boca: Boca }) {
  switch (boca) {
    case "sonrisa":
      return <path d={`M 55.6 ${y} Q 57.8 ${y + 2.7} 60 ${y} Q 62.2 ${y + 2.7} 64.4 ${y}`} fill="none" stroke={BOCA} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />;
    case "abierta":
      return (
        <g>
          <path d={`M 55 ${y - 0.6} Q 60 ${y + 8.4} 65 ${y - 0.6} Z`} fill="#6b2c3a" stroke={BOCA} strokeWidth={1.2} strokeLinejoin="round" />
          <ellipse cx={60} cy={y + 3.9} rx={2.6} ry={1.5} fill="#f28aa0" />
        </g>
      );
    case "bostezo":
      return (
        <g className="reg-bostezo">
          <ellipse cx={60} cy={y + 2} rx={2.7} ry={3.6} fill="#6b2c3a" stroke={BOCA} strokeWidth={1.1} />
          <ellipse cx={60} cy={y + 3.7} rx={1.6} ry={1.1} fill="#f28aa0" />
        </g>
      );
    case "tranquila":
      return <path d={`M 57.4 ${y + 0.4} Q 60 ${y + 2.4} 62.6 ${y + 0.4}`} fill="none" stroke={BOCA} strokeWidth={1.4} strokeLinecap="round" />;
  }
}

/** El pico del pingüino: cerrado (sonrisa o tranquilo) o abierto (riendo o bostezando). */
function Pico({ boca }: { boca: Boca }) {
  const abierto = boca === "abierta" || boca === "bostezo";
  if (!abierto)
    return (
      <g>
        {/* cerrado: sin raya clara (parecía una fila de dientes) */}
        <path d="M 55 52 Q 60 49.6 65 52 L 60 59.6 Z" fill="#3a3a44" {...Lf(1)} />
      </g>
    );
  const a = boca === "bostezo" ? 4.5 : 2.8;
  return (
    <g className={boca === "bostezo" ? "reg-bostezo" : undefined}>
      <path d={`M 56 54.5 L 64 54.5 L 60 ${57.5 + a} Z`} fill="#f07f95" />
      <path d="M 55 52 Q 60 49.6 65 52 L 60 56.6 Z" fill="#3a3a44" {...Lf(1)} />
      <path d={`M 56.6 ${55.6 + a * 0.6} L 63.4 ${55.6 + a * 0.6} L 60 ${58.8 + a} Z`} fill="#3a3a44" {...Lf(1)} />
    </g>
  );
}

function Cara({ c, ojos, boca }: { c: Especie["cara"]; ojos: Ojos; boca: Boca }) {
  const fuerte = ojos === "felices" || boca === "abierta";
  return (
    <g>
      {c.fondoOjo && (
        <>
          <circle cx={60 - c.dx} cy={c.y} r={c.rx + 1.8} fill={c.fondoOjo} />
          <circle cx={60 + c.dx} cy={c.y} r={c.rx + 1.8} fill={c.fondoOjo} />
        </>
      )}
      <ellipse cx={60 - c.mejilla[0]} cy={c.mejilla[1]} rx={3.8} ry={2.3} fill="#ff8fa8" opacity={fuerte ? 0.75 : 0.5} />
      <ellipse cx={60 + c.mejilla[0]} cy={c.mejilla[1]} rx={3.8} ry={2.3} fill="#ff8fa8" opacity={fuerte ? 0.75 : 0.5} />
      <Ojo x={60 - c.dx} y={c.y} c={c} ojos={ojos} />
      <Ojo x={60 + c.dx} y={c.y} c={c} ojos={ojos} />
      {c.pico ? <Pico boca={boca} /> : <Boca y={c.boca} boca={boca} />}
    </g>
  );
}

// ---------- Lo que gana con las tareas, y lo de dormir ----------

function Bufanda({ y, ancho }: { y: number; ancho: number }) {
  const x0 = 60 - ancho / 2;
  const xe = 60 + ancho / 2 - 8;
  return (
    <g>
      <rect x={x0} y={y - 4.3} width={ancho} height={8.6} rx={4.3} fill="#d8443c" {...Lf(1.3)} />
      <path d={`M ${x0 + 3.5} ${y} L ${x0 + ancho - 3.5} ${y}`} stroke="#f6d48f" strokeWidth={1.6} strokeDasharray="2.6 2" strokeLinecap="round" />
      <path d={`M ${xe - 3} ${y + 1.5} L ${xe - 4.6} ${y + 15.5} L ${xe + 3} ${y + 16} L ${xe + 4} ${y + 1.5} Z`} fill="#d8443c" {...Lf(1.3)} />
      <path d={`M ${xe - 3.6} ${y + 8.4} L ${xe + 3.5} ${y + 8.8}`} stroke="#f6d48f" strokeWidth={1.6} strokeLinecap="round" />
      <path
        d={`M ${xe - 3.8} ${y + 16.2} l -0.4 3 M ${xe - 1.2} ${y + 16.4} l -0.1 3 M ${xe + 1.4} ${y + 16.5} l 0.2 3`}
        stroke="#d8443c"
        strokeWidth={1.4}
        strokeLinecap="round"
      />
    </g>
  );
}

/** Gorro de lana chilote: lana café y cruda, con una greca en zigzag, el borde con rombos rojos y un pompón. */
function GorroLana({ y, ancho }: { y: number; ancho: number }) {
  const x0 = 60 - ancho / 2;
  const x1 = 60 + ancho / 2;
  const h = ancho * 0.52;
  const zig: string[] = [];
  for (let x = x0 + 3.5, i = 0; x <= x1 - 3.4; x += 3.2, i++) zig.push(`${i ? "L" : "M"} ${x.toFixed(1)} ${(y - h * 0.42 + (i % 2 ? -1.8 : 1.8)).toFixed(1)}`);
  const rombos: number[] = [];
  for (let x = x0 + 3.5; x <= x1 - 3; x += 5.2) rombos.push(x);
  return (
    <g>
      <circle cx={60} cy={y - h * 0.86 - 2.5} r={4.8} fill="#f4ead8" {...Lf(1.3)} />
      <path d={`M ${x0} ${y} C ${x0} ${y - h * 1.15} ${x1} ${y - h * 1.15} ${x1} ${y} Z`} fill="#8a5a3b" {...Lf(1.3)} />
      <path d={zig.join(" ")} fill="none" stroke="#f4ead8" strokeWidth={1.7} strokeLinejoin="round" />
      <path d={`M ${x0 + 5} ${y - h * 0.7} Q 60 ${y - h * 0.86} ${x1 - 5} ${y - h * 0.7}`} fill="none" stroke="#d0503f" strokeWidth={1.5} strokeLinecap="round" />
      <rect x={x0 - 1.6} y={y - 3.6} width={ancho + 3.2} height={7.2} rx={3.6} fill="#f4ead8" {...Lf(1.3)} />
      <g fill="#c8443a">
        {rombos.map((x) => (
          <path key={x} d={`M ${x} ${y - 2.1} l 1.8 2.1 l -1.8 2.1 l -1.8 -2.1 Z`} />
        ))}
      </g>
    </g>
  );
}

/** Flor de copihue: la campana roja, larga y cerosa, con la boca en puntas, su cáliz y una hoja. */
function Copihue({ x, y, giro }: { x: number; y: number; giro: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${giro})`}>
      <path d="M -1 -1.2 Q -9.5 -7 -13 -0.6 Q -5.8 2.2 -1 -1.2 Z" fill="#4f9a4a" {...Lf(1)} />
      <path
        d="M -2.3 0 C -3 4.5 -5.9 9.5 -5.5 14.2 L -3.5 13 L -1.8 14.8 L 0 13.2 L 1.8 14.8 L 3.5 13 L 5.5 14.2 C 5.9 9.5 3 4.5 2.3 0 Q 0 -1.2 -2.3 0 Z"
        fill="#d7263d"
        {...Lf(1.1)}
      />
      <path d="M -1 1.6 Q -2.3 7 -2.8 12 M 1 1.6 Q 2.3 7 2.8 12" stroke="#f47a8b" strokeWidth={0.8} fill="none" strokeLinecap="round" />
      <path d="M -2.6 0.2 L 0 -2.8 L 2.6 0.2 Z" fill="#5d9e48" {...Lf(0.8)} />
    </g>
  );
}

/** Gorro de dormir (de noche), con la punta caída y un pompón. */
function GorroDormir({ y, ancho }: { y: number; ancho: number }) {
  const x0 = 60 - ancho / 2 - 1;
  const x1 = 60 + ancho / 2 + 1;
  return (
    <g>
      <path d={`M ${x1} ${y} C ${x1 - 2} ${y - 17} ${58} ${y - 25} ${x0 - 11} ${y - 16} C ${x0 - 4} ${y - 11.5} ${x0 - 1.5} ${y - 6} ${x0} ${y} Z`} fill="#8b7ff0" {...Lf(1.3)} />
      <g fill="#fff3c4">
        <Estrella x={x1 - 9} y={y - 9} r={1.8} />
        <Estrella x={60 - 4} y={y - 14} r={1.5} />
        <Estrella x={x0 + 4} y={y - 6.5} r={1.4} />
      </g>
      <circle cx={x0 - 11} cy={y - 16} r={4.2} fill="#fff3c4" {...Lf(1.2)} />
      <rect x={x0 - 1} y={y - 3.6} width={x1 - x0 + 2} height={7.2} rx={3.6} fill="#c7c0fa" {...Lf(1.3)} />
    </g>
  );
}

function Estrella({ x, y, r, className }: { x: number; y: number; r: number; className?: string }) {
  const k = r * 0.28;
  return <path className={className} d={`M ${x} ${y - r} Q ${x + k} ${y - k} ${x + r} ${y} Q ${x + k} ${y + k} ${x} ${y + r} Q ${x - k} ${y + k} ${x - r} ${y} Q ${x - k} ${y - k} ${x} ${y - r} Z`} />;
}

// ---------- Fondo: su lugar, o el cielo de noche ----------

/**
 * El cielo de noche (el fondo es un círculo de r 56 centrado en (60, 62)): estrellas [x, y, r], puntitos, la luna (la
 * medialuna que queda de un círculo `c` al que le falta el círculo `corte`) y dónde van las «z» cuando duerme. Todo
 * queda dentro del círculo y las «z» no tocan la luna (pruebas/regalones/dibujo.test.ts).
 */
export const NOCHE = {
  estrellas: [
    [24, 36, 2.4],
    [38, 18, 1.7],
    [100, 58, 1.8],
  ],
  puntos: [
    [18, 60, 0.9],
    [76, 13, 0.8],
    [104, 40, 0.8],
  ],
  luna: {
    c: { cx: 90, cy: 30, r: 9.5 },
    corte: { cx: 94.5, cy: 26.5, r: 8.6 },
    // De la punta de arriba (88.17, 20.68) por el borde de afuera hasta la de abajo (98.59, 34.07), y de vuelta por el corte.
    d: "M 88.17 20.68 A 9.5 9.5 0 1 0 98.59 34.07 A 8.6 8.6 0 0 1 88.17 20.68 Z",
  },
  /** Las dos «z» [x, y, tamaño] de noche: a la derecha de la cabeza y bajo la luna. */
  zetas: [
    [86, 50, 2.6],
    [97, 46, 3.4],
  ],
} as const;

function FondoLugar({ fondo, noche }: { fondo: Fondo; noche: boolean }) {
  // Círculo de r 56 centrado en (60, 62); el suelo es el casquete de abajo (desde y ≈ 86).
  const suelo = "M 9.4 86 Q 60 77 110.6 86 A 56 56 0 0 1 9.4 86 Z";
  if (noche)
    return (
      <g>
        <circle cx={60} cy={62} r={56} className="reg-cielo" />
        <g className="reg-estrellas" fill="#fff1b8">
          {NOCHE.estrellas.map(([x, y, r], i) => (
            <Estrella key={i} x={x} y={y} r={r} className={["reg-brillo", "reg-brillo reg-d2", "reg-brillo reg-d3"][i]} />
          ))}
          {NOCHE.puntos.map(([x, y, r], i) => (
            <circle key={i} cx={x} cy={y} r={r} />
          ))}
        </g>
        {/* luna en cuarto creciente: una medialuna dibujada (dentro del círculo del cielo, sin tapar nada) */}
        <path d={NOCHE.luna.d} fill="#fff1b8" />
        <path d={suelo} className="reg-suelo-noche" />
      </g>
    );
  return (
    <g>
      <circle cx={60} cy={62} r={56} className={`reg-fondo-${fondo}`} />
      {fondo === "cordillera" && (
        <g>
          <path d="M 10 80 L 30 52 L 42 66 L 60 40 L 80 66 L 92 54 L 112 80 Z" className="reg-cerro" />
          <path d="M 54.5 48 L 60 40 L 65.5 48 L 62 46.5 L 60 49 L 57.5 46.5 Z M 27 56.2 L 30 52 L 33 56 L 31 55 L 29.5 57 Z" className="reg-nieve" />
        </g>
      )}
      {fondo === "bosque" && (
        <g className="reg-arbol">
          <ellipse cx={20} cy={70} rx={10} ry={14} />
          <ellipse cx={101} cy={68} rx={9} ry={13} />
          <ellipse cx={30} cy={76} rx={8} ry={10} />
        </g>
      )}
      {fondo === "mar" && (
        <g fill="none" className="reg-ola" strokeWidth={1.8} strokeLinecap="round">
          <path d="M 14 70 q 6 -4 12 0 t 12 0 t 12 0" />
          <path d="M 72 64 q 6 -4 12 0 t 12 0 t 12 0" />
        </g>
      )}
      <path d={suelo} className={`reg-suelo-${fondo}`} />
    </g>
  );
}

/** La camita de musgo donde descansa cuando le falta energía. */
function Cama() {
  return (
    <g>
      <ellipse cx={60} cy={103.5} rx={35} ry={7.5} className="reg-musgo" />
      <g className="reg-musgo-claro">
        <circle cx={33} cy={101} r={3} />
        <circle cx={44} cy={98.6} r={3.4} />
        <circle cx={78} cy={98.8} r={3.2} />
        <circle cx={88} cy={101.2} r={2.8} />
      </g>
    </g>
  );
}

function Zeta({ x, y, t, className }: { x: number; y: number; t: number; className?: string }) {
  return <path className={className} d={`M ${x - t} ${y - t} L ${x + t} ${y - t} L ${x - t} ${y + t} L ${x + t} ${y + t}`} fill="none" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" />;
}

function Corazon({ x, y, s, className }: { x: number; y: number; s: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path className={className} d="M 0 3.4 C -5.8 -0.5 -4.6 -6 0 -3 C 4.6 -6 5.8 -0.5 0 3.4 Z" fill="#ff6f91" stroke="#c9426a" strokeWidth={0.8} />
    </g>
  );
}

function Rayo({ x, y, giro, className }: { x: number; y: number; giro: number; className?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${giro})`}>
      <path className={className} d="M 1.6 -7.5 L -4.2 1.2 L -0.4 1.2 L -2.2 7.5 L 4.2 -1.6 L 0.4 -1.6 Z" fill="#ffc83d" stroke="#a86b12" strokeWidth={0.9} strokeLinejoin="round" />
    </g>
  );
}

// ---------- El dibujo completo ----------

const ESCALA: Readonly<Record<Etapa, number>> = { cria: 0.8, joven: 0.9, adulto: 1 };
/** La cría tiene la cabeza más grande en proporción. */
const CABEZA: Readonly<Record<Etapa, number>> = { cria: 1.14, joven: 1.06, adulto: 1 };

export interface PropsDibujo {
  animal: AnimalRegalon;
  etapa: Etapa;
  detalles?: readonly (Detalle | { id: Detalle })[];
  animo: Animo;
  /** Le están haciendo cariño: `carino` cambia en cada toque (reinicia la animación). */
  carino?: number | null;
  /** Acaba de ganar energía (rayitos y un salto). */
  gana?: boolean;
  className?: string;
  /** Si se da, el dibujo es una imagen con esa descripción; si no, es decorativo (aria-hidden). */
  titulo?: string;
}

export function DibujoRegalon({ animal, etapa, detalles = [], animo, carino, gana, className, titulo }: PropsDibujo) {
  const p: PlanDibujo = planDibujo({ animal, etapa, detalles, animo, carino: carino != null, gana });
  const s = ESPECIES[animal] ?? PUDU;
  const [hx, hy] = s.centroCabeza;
  const k = ESCALA[etapa];
  const kc = CABEZA[etapa];
  // Acostado: el cuerpo se aplana y la cabeza descansa sobre él. Durmiendo: la cabeza se ladea un poco.
  const tCuerpo = p.pose === "acostado" ? "translate(60 104) scale(1.14 0.78) translate(-60 -104)" : undefined;
  const tCabeza =
    p.pose === "acostado" ? `translate(2 14) rotate(-11 ${hx} ${hy})` : p.pose === "dormido" ? `translate(-1 3) rotate(-9 ${hx} ${hy})` : undefined;
  const reaccion = carino != null ? "reg-carino" : gana ? "reg-gana" : undefined;
  return (
    <svg
      viewBox="0 0 120 120"
      className={cx("reg-svg", `reg-mov-${p.movimiento}`, className)}
      role={titulo ? "img" : undefined}
      aria-label={titulo}
      aria-hidden={titulo ? undefined : true}
      focusable="false"
      data-animal={animal}
      data-etapa={etapa}
      data-pose={p.pose}
      data-ojos={p.ojos}
      data-boca={p.boca}
      data-animo={animo}
    >
      <FondoLugar fondo={s.fondo} noche={p.noche} />
      {p.cama && (
        <g data-pieza="cama">
          <Cama />
        </g>
      )}
      <ellipse cx={60} cy={105} rx={p.pose === "acostado" ? 30 : 23} ry={3.4} className="reg-sombra" />
      <g key={carino ?? (gana ? "gana" : "quieto")} className={cx("reg-animal", reaccion)}>
        <g transform={k === 1 ? undefined : `translate(60 104) scale(${k}) translate(-60 -104)`}>
          <g className="reg-cuerpo">
            {s.detras?.(etapa)}
            <g transform={tCuerpo}>
              {s.cuerpo(etapa, p.pose)}
              {p.bufanda && (
                <g data-pieza="bufanda">
                  <Bufanda {...s.cuello} />
                </g>
              )}
            </g>
            <g transform={tCabeza}>
              <g className="reg-cabeza" transform={kc === 1 ? undefined : `translate(${hx} ${hy}) scale(${kc}) translate(${-hx} ${-hy})`}>
                {s.cabeza(etapa)}
                <Cara c={s.cara} ojos={p.ojos} boca={p.boca} />
                {p.gorroLana && (
                  <g data-pieza="gorro">
                    <GorroLana {...s.coronilla} />
                  </g>
                )}
                {p.gorroDormir && (
                  <g data-pieza="gorro-dormir">
                    <GorroDormir {...s.coronilla} />
                  </g>
                )}
                {p.copihue && (
                  <g data-pieza="copihue">
                    <Copihue {...s.flor} />
                  </g>
                )}
              </g>
            </g>
          </g>
        </g>
      </g>
      {p.zetas > 0 && (
        <g className={p.noche ? "reg-zeta-noche" : "reg-zeta-dia"}>
          <Zeta x={p.noche ? NOCHE.zetas[0][0] : 86} y={p.noche ? NOCHE.zetas[0][1] : 64} t={2.6} className="reg-zeta" />
          {p.zetas > 1 && <Zeta x={p.noche ? NOCHE.zetas[1][0] : 95} y={p.noche ? NOCHE.zetas[1][1] : 54} t={3.4} className="reg-zeta reg-d2" />}
        </g>
      )}
      {p.chispas && (
        <g fill="#ffc83d">
          <Estrella x={22} y={42} r={4} className="reg-brillo" />
          <Estrella x={99} y={38} r={3.4} className="reg-brillo reg-d2" />
          <Estrella x={101} y={74} r={2.8} className="reg-brillo reg-d3" />
          <Estrella x={19} y={74} r={2.6} className="reg-brillo reg-d2" />
        </g>
      )}
      {p.corazones && (
        <g key={`c${carino}`}>
          <Corazon x={41} y={30} s={1.15} className="reg-corazon" />
          <Corazon x={60} y={19} s={1.45} className="reg-corazon reg-d1" />
          <Corazon x={79} y={30} s={1.15} className="reg-corazon reg-d2" />
        </g>
      )}
      {p.rayos && (
        <g>
          <Rayo x={22} y={40} giro={-16} className="reg-rayo" />
          <Rayo x={98} y={38} giro={16} className="reg-rayo reg-d1" />
          <Rayo x={60} y={14} giro={0} className="reg-rayo reg-d2" />
        </g>
      )}
    </svg>
  );
}
