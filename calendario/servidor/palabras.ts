// 📖 Palabras de la familia para Gemini (dictar, importar y varias): se leen de la nube al momento de pedir la
// receta, no las manda el equipo. Así una corrida en segundo plano (y «Pedir otra versión») usa las últimas,
// y un equipo no puede meter otras. Siempre pasan por normalizar (topes, sin invisibles, sin repetidas) y por
// el tope de letras de contextoGemini (lib/glosario.ts).

import type { PalabraFamilia } from "../lib/datos/tipos";
import { normalizarGlosario } from "../lib/datos/normalizar";
import { contextoGemini } from "../lib/glosario";
import { leerColeccion } from "./comun";

export interface PalabrasParaGemini {
  /** Las palabras guardadas (normalizadas). Sin guardar, o si Blobs falla: []. */
  lista: PalabraFamilia[];
  /** La sección <palabras_de_la_familia> (o "" si no hay ninguna). */
  texto: string;
  /** Para el registro: «palabras 12/12» (las que cupieron / las guardadas). */
  resumen: string;
}

export async function palabrasParaGemini(familiaId: string, leer = leerColeccion): Promise<PalabrasParaGemini> {
  let lista: PalabraFamilia[] = [];
  try {
    lista = normalizarGlosario((await leer(familiaId, "glosario"))?.datos ?? []);
  } catch {
    lista = []; // sin las palabras, la receta sale igual (como antes de que existieran)
  }
  const c = contextoGemini(lista);
  return { lista, texto: c.texto, resumen: `palabras ${c.incluidas}/${c.total}` };
}
