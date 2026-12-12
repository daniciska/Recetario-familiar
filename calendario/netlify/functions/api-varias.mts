// «📋 Varias recetas»: Gemini completa los ingredientes que faltaron al leer lo pegado (nombres solos, líneas que
// no se entendieron, cantidades). Pide la clave del equipo (Bearer). Todo está en servidor/varias.ts.
import type { Config } from "@netlify/functions";
import { depsVariasReales, manejarVarias } from "../../servidor/varias";

export default manejarVarias(depsVariasReales());

export const config: Config = { path: "/api/varias" };
