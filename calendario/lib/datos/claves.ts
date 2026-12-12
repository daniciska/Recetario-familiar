import type { ClaveColeccion } from "./tipos";

/** Las colecciones que forman el estado (se guardan por separado, en el equipo o en la nube). */
export const CLAVES: ClaveColeccion[] = [
  "ajustes",
  "miembros",
  "eventos",
  "recetas",
  "plan",
  "compras",
  "tareas",
  "premios",
  "estrellas",
  // Esquema de datos 3: previstas para la etapa siguiente (todavía sin pantallas). Pueden no existir.
  "alimentos",
  "glosario",
  // 🐾 Regalones (opcionales, apagados por omisión): la versión publicada antes no las conoce ni las toca.
  "regalones",
  "energia",
];
